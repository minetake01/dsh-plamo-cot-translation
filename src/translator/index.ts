/** Local PLaMo 3 Translate over an OpenAI-compatible server, with durable Session results. */
import { addAbortListener } from 'node:events'
import { Context, Service, type Volatile } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import type {} from '@deepseek-ai/dsh-settings'
import type { TranslationProvider, TranslationRequest, TranslationSpec } from './types.ts'
import { TranslationError } from './error.ts'
import { TranslationStorage, type TranslationLog } from './storage.ts'
import { plamoRecipe, pfml3Prompt, probePlamo, requestTranslation, type PlamoConfig } from './plamo.ts'
import { endpointUrl } from './endpoint.ts'
import { RequestLimiter } from './limiter.ts'
import { MAX_TRANSLATION_CONCURRENCY, MIN_TRANSLATION_CONCURRENCY, TRANSLATION_CONCURRENCY_DEFAULT } from '../preferences.ts'

export type * from './types.ts'
export { TranslationError } from './error.ts'
export { normalizeLanguageTag } from './languages.ts'
export { endpointUrl } from './endpoint.ts'
export { pfml3Prompt, stripTerminator } from './plamo.ts'
export { RequestLimiter } from './limiter.ts'

declare module '@deepseek-ai/cordis' {
  interface Context {
    /** Local PLaMo 3 Translate with optional durable Session reuse. */
    plamoTranslator: Translator
  }
}

/**
 * Routing, endpoint, and bounds for the locally hosted translation model.
 * Fields typed {@link Volatile} are read through `.get()` at request time so
 * the settings page can change them without restarting this service.
 */
export interface Config {
  /** Provider selected when a consumer omits it. */
  provider: string
  /** Live base URL of the OpenAI-compatible server, without a trailing slash. */
  plamoEndpoint: Volatile<string>
  /** Live served model name; must match the server's `--served-model-name`. */
  plamoModel: Volatile<string>
  /** Live BOS handling: true for vLLM, false for llama.cpp and other auto-BOS servers. */
  plamoAddSpecialTokens: Volatile<boolean>
  /** Deadline for a single translation, in milliseconds. */
  plamoTimeoutMs: number
  /** Requested output-token cap per fragment. */
  plamoMaxOutputTokens: number
  /** Maximum UTF-16 code units per request; at least two to admit one supplementary-plane character. */
  maxTextChars: number
  /** Live number of translation requests dispatched at once, from 1 to 16. */
  translationConcurrency: Volatile<number>
  /** Deadline for the availability probe, in milliseconds. */
  probeTimeoutMs: number
  /** Maximum accepted response-body size in bytes. */
  maxResponseBytes: number
}

/** One Host service with explicit routing, cancellation and quiescent unload. */
export default class Translator extends Service {
  static Config = z.object({
    provider: z.string().default('plamo'),
    // A transform cannot survive the settings form's schema projection, so the URL is
    // normalized when it is read for a request instead of when the config is parsed.
    plamoEndpoint: z.string().default('http://127.0.0.1:8000/v1').volatile(),
    plamoModel: z.string().default('plamo-3-translate').volatile(),
    plamoAddSpecialTokens: z.boolean().default(true).volatile(),
    plamoTimeoutMs: z.natural().min(1).max(2_147_483_647).default(30_000),
    plamoMaxOutputTokens: z.natural().min(1).default(2_048),
    probeTimeoutMs: z.natural().min(1).max(2_147_483_647).default(2_000),
    maxTextChars: z.natural().min(2).default(4_000),
    translationConcurrency: z.natural().min(MIN_TRANSLATION_CONCURRENCY).max(MAX_TRANSLATION_CONCURRENCY)
      .default(TRANSLATION_CONCURRENCY_DEFAULT).volatile(),
    maxResponseBytes: z.natural().min(1).default(1024 * 1024),
  })

  private readonly lifetime = new AbortController()
  private readonly pending = new Set<Promise<void>>()
  private readonly storage: TranslationStorage
  private readonly limiter: RequestLimiter

  constructor(ctx: Context, private readonly config: Config) {
    super(ctx, 'plamoTranslator')
    this.limiter = new RequestLimiter(() => this.config.translationConcurrency.get())
    this.storage = new TranslationStorage(ctx)
    // The bundle page renders this entry's live fields; no schema-generated page exists.
    ctx.inject(['settings'], (child) => { child.effect(() => child.settings.configure({ auto: false }, ctx.fiber)) })
    ctx.effect(() => async () => {
      this.lifetime.abort(new Error('Translator service disposed'))
      await Promise.allSettled(this.pending)
    })
  }

  /** Maximum UTF-16 code units accepted by one request. */
  get maxTextChars(): number { return this.config.maxTextChars }

  /** Live number of requests the limiter dispatches at once. */
  get maxConcurrency(): number { return this.config.translationConcurrency.get() }

  /**
   * Inspect the local server without sending text.
   * @param signal - optional caller cancellation, combined with service disposal.
   * @returns the local route when the server serves the configured model, otherwise no route.
   */
  async availableProviders(signal?: AbortSignal): Promise<readonly TranslationProvider[]> {
    const combined = this.signal(signal)
    const probeSignal = AbortSignal.any([combined, AbortSignal.timeout(this.config.probeTimeoutMs)])
    const task = Promise.resolve().then(async (): Promise<readonly TranslationProvider[]> => {
      // An unusable endpoint is a connection problem the settings page must still be able to fix.
      let plamo: PlamoConfig
      try { plamo = this.plamoConfig() } catch (_invalid) { return [] }
      return await probePlamo(plamo, probeSignal) ? ['plamo'] : []
    })
    this.track(task)
    return task
  }

  /**
   * Resolve provider and source-language defaults without sending text.
   * @param request - consumer text, destination and optional routing choices.
   * @returns a complete specification; exceeding `maxTextChars` throws `TRANSLATION_TEXT_LIMIT`.
   */
  resolve(request: TranslationRequest): TranslationSpec {
    this.lifetime.signal.throwIfAborted()
    this.assertTextLimit(request.text)
    const provider = request.provider ?? this.config.provider
    if (provider !== 'plamo') {
      throw new TranslationError('TRANSLATION_UNAVAILABLE', `Unsupported translation provider: ${provider}`)
    }
    return { text: request.text, targetLanguage: request.targetLanguage,
      sourceLanguage: request.sourceLanguage ?? 'auto', provider,
      ...request.sessionId === undefined ? {} : { sessionId: request.sessionId } }
  }

  /**
   * Translate one resolved specification; the local model receives its text.
   * @param spec - complete routing and language choices from `resolve()`.
   * @param signal - optional caller cancellation, combined with service disposal.
   * @returns translated plain text, durably retained before return when a Session is supplied.
   * Rejects provider/storage/limit failures and preserves cancellation reasons.
   */
  async translate(spec: TranslationSpec, signal?: AbortSignal): Promise<string> {
    this.assertTextLimit(spec.text)
    const combined = this.signal(signal)
    if (spec.text === '') return ''
    // One snapshot keeps the request and its cache identity on the same endpoint and model
    // even when the settings page saves during the request.
    const plamo = this.plamoConfig()
    const identity = { provider: spec.provider, text: spec.text, sourceLanguage: spec.sourceLanguage,
      targetLanguage: spec.targetLanguage, recipe: plamoRecipe(plamo) }
    const attempt = async (log?: TranslationLog): Promise<string> => {
      const prompt = pfml3Prompt(spec)
      const requestSeq = log === undefined ? undefined : await log.request(identity)
      combined.throwIfAborted()
      // The deadline starts when the request leaves this queue, so waiting for a slot
      // cannot consume a fragment's timeout.
      const text = await this.limiter.run(combined, async () => {
        const timer = AbortSignal.timeout(this.config.plamoTimeoutMs)
        try {
          return await requestTranslation(plamo, prompt, AbortSignal.any([combined, timer]))
        } catch (error) {
          if (timer.aborted) throw new TranslationError('TRANSLATION_TIMEOUT', 'PLaMo translation timed out')
          throw error
        }
      })
      combined.throwIfAborted()
      if (log !== undefined && requestSeq !== undefined) await log.result(requestSeq, text)
      return text
    }
    const task = Promise.resolve().then(() => spec.sessionId === undefined
      ? attempt()
      : this.storage.run(spec.sessionId, identity, combined, log => attempt(log)))
    this.track(task)
    return await new Promise<string>((resolve, reject) => {
      const listener = addAbortListener(combined, () => {
        // Preserve the caller's arbitrary abort reason while accepted work remains owned until settlement.
        // oxlint-disable-next-line typescript/prefer-promise-reject-errors
        reject(combined.reason)
      })
      void task.then(resolve, reject).finally(() => { listener[Symbol.dispose]() })
    })
  }

  /** @returns the request-time settings, read from the live references the settings page edits. */
  private plamoConfig(): PlamoConfig {
    let plamoEndpoint: string
    try { plamoEndpoint = endpointUrl(this.config.plamoEndpoint.get()) } catch (_invalid) {
      throw new TranslationError('TRANSLATION_UNAVAILABLE', 'The configured PLaMo endpoint is not a valid HTTP(S) URL')
    }
    return {
      plamoEndpoint,
      plamoModel: this.config.plamoModel.get(),
      plamoTimeoutMs: this.config.plamoTimeoutMs,
      plamoMaxOutputTokens: this.config.plamoMaxOutputTokens,
      plamoAddSpecialTokens: this.config.plamoAddSpecialTokens.get(),
      maxResponseBytes: this.config.maxResponseBytes,
    }
  }

  private signal(caller?: AbortSignal): AbortSignal {
    this.lifetime.signal.throwIfAborted()
    const signal = caller === undefined ? this.lifetime.signal : AbortSignal.any([caller, this.lifetime.signal])
    signal.throwIfAborted()
    return signal
  }

  private track(work: Promise<unknown>): void {
    const settled = work.then(() => {}, () => {})
    this.pending.add(settled)
    void settled.then(() => { this.pending.delete(settled) })
  }

  private assertTextLimit(text: string): void {
    if (text.length > this.config.maxTextChars) {
      throw new TranslationError('TRANSLATION_TEXT_LIMIT', `Translation text exceeds ${this.config.maxTextChars} UTF-16 code units`)
    }
  }
}
