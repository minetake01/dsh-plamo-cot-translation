/** PFML3 prompt construction and one request against an OpenAI-compatible server. */
import type { TranslationSpec } from './types.ts'
import { normalizeLanguageTag } from './languages.ts'
import { TranslationError } from './error.ts'

/** Prompt revision; changing it invalidates saved translations. */
const PROMPT_REVISION = 'pfml3-v1'

/** Tokens the model emits once the translation is complete. */
const STOP = ['<|plamo:tag|>', '<|plamo:bos|>']

/** Settings one translation request needs from the Host configuration. */
export interface PlamoConfig {
  /** Base URL of the OpenAI-compatible server, without a trailing slash. */
  plamoEndpoint: string
  /** Served model name; must match the server's `--served-model-name`. */
  plamoModel: string
  /** Deadline for a single translation, in milliseconds. */
  plamoTimeoutMs: number
  /** Requested output-token cap per fragment. */
  plamoMaxOutputTokens: number
  /** BOS handling: true for vLLM, false for llama.cpp and other auto-BOS servers. */
  plamoAddSpecialTokens: boolean
  /** Maximum accepted response-body size in bytes. */
  maxResponseBytes: number
}

/**
 * Identify fixed translation semantics without inspecting the server.
 * @param config - endpoint, model, and request settings that affect output.
 * @returns model, prompt revision, and request setting identity.
 */
export function plamoRecipe(config: PlamoConfig): string {
  return JSON.stringify(['plamo', PROMPT_REVISION, config.plamoModel, config.plamoMaxOutputTokens,
    config.plamoAddSpecialTokens])
}

/**
 * Build the PFML3 prompt for one fragment.
 * @param spec - source text and the requested languages.
 * @returns a prompt ending with the empty output element.
 * Rejects with `TRANSLATION_UNSUPPORTED_LANGUAGE` when the model cannot produce the target.
 */
export function pfml3Prompt(spec: Pick<TranslationSpec, 'text' | 'targetLanguage' | 'sourceLanguage'>): string {
  const target = normalizeLanguageTag(spec.targetLanguage)
  if (target === undefined) {
    throw new TranslationError('TRANSLATION_UNSUPPORTED_LANGUAGE',
      `PLaMo 3 Translate does not support the target language "${spec.targetLanguage}"`)
  }
  const detected = spec.sourceLanguage === 'auto' ? undefined : normalizeLanguageTag(spec.sourceLanguage)
  if (spec.sourceLanguage !== 'auto' && detected === undefined) {
    throw new TranslationError('TRANSLATION_UNSUPPORTED_LANGUAGE',
      `PLaMo 3 Translate does not support the source language "${spec.sourceLanguage}"`)
  }
  return '<|plamo:tag|>dataset<|plamo:msg|>translation'
    + '<|plamo:tag|>input'
    + (detected === undefined ? '' : `<|plamo:key|>lang<|plamo:val|>${detected}`)
    + `<|plamo:msg|>${spec.text}`
    + `<|plamo:tag|>output<|plamo:key|>lang<|plamo:val|>${target}<|plamo:msg|>`
}

/**
 * Remove the terminator the model appends and any trailing whitespace.
 * Leading whitespace is preserved because the caller joins fragments verbatim.
 * @param text - raw completion text.
 * @returns the translation without control tokens.
 */
export function stripTerminator(text: string): string {
  let output = text
  for (;;) {
    const trimmed = output.replace(/\s+$/, '')
    const token = STOP.find(candidate => trimmed.endsWith(candidate))
    if (token === undefined) return trimmed
    output = trimmed.slice(0, -token.length)
  }
}

interface CompletionChoice { text?: unknown; finish_reason?: unknown }

/**
 * Report whether the configured server is serving the configured model.
 * @param config - endpoint and model name.
 * @param signal - caller cancellation combined with the probe deadline.
 * @returns true only when `/models` lists the exact model.
 */
export async function probePlamo(config: Pick<PlamoConfig, 'plamoEndpoint' | 'plamoModel'>, signal: AbortSignal): Promise<boolean> {
  try {
    const response = await fetch(`${config.plamoEndpoint}/models`, { signal })
    if (!response.ok) return false
    const body = await response.json() as { data?: Array<{ id?: unknown }> }
    return body.data?.some(model => model.id === config.plamoModel) === true
  } catch (_unreachable) {
    signal.throwIfAborted()
    return false
  }
}

/**
 * Send one PFML3 prompt and validate the completion.
 * @param config - endpoint, model, and request limits.
 * @param prompt - complete PFML3 prompt ending with the empty output element.
 * @param signal - caller cancellation combined with the request deadline.
 * @returns the translation without control tokens.
 * Rejects with a `TranslationError` classifying the failure; cancellation preserves the caller's reason.
 */
export async function requestTranslation(config: PlamoConfig, prompt: string, signal: AbortSignal): Promise<string> {
  const body = {
    model: config.plamoModel,
    prompt,
    temperature: 0,
    max_tokens: config.plamoMaxOutputTokens,
    stop: STOP,
    add_special_tokens: config.plamoAddSpecialTokens,
  }
  let response: Response
  try {
    response = await fetch(`${config.plamoEndpoint}/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    })
  } catch (error) {
    signal.throwIfAborted()
    throw new TranslationError('TRANSLATION_UNAVAILABLE', `PLaMo server is unreachable at ${config.plamoEndpoint}`)
  }
  if (!response.ok) {
    throw new TranslationError('TRANSLATION_HTTP_ERROR', `PLaMo server returned HTTP ${response.status}`)
  }
  let raw: string
  try {
    raw = await response.text()
  } catch (error) {
    signal.throwIfAborted()
    throw new TranslationError('TRANSLATION_REQUEST_FAILED', 'PLaMo response body could not be read')
  }
  if (Buffer.byteLength(raw, 'utf8') > config.maxResponseBytes) {
    throw new TranslationError('TRANSLATION_RESPONSE_LIMIT', 'PLaMo response exceeds the configured response limit')
  }
  let parsed: { choices?: CompletionChoice[] }
  try {
    parsed = JSON.parse(raw) as { choices?: CompletionChoice[] }
  } catch (_invalid) {
    throw new TranslationError('TRANSLATION_INVALID_RESPONSE', 'PLaMo returned malformed JSON')
  }
  const choice = parsed.choices?.[0]
  if (choice === undefined || typeof choice.text !== 'string') {
    throw new TranslationError('TRANSLATION_INVALID_RESPONSE', 'PLaMo returned no completion text')
  }
  if (choice.finish_reason === 'length') {
    throw new TranslationError('TRANSLATION_RESPONSE_LIMIT', 'PLaMo translation hit the output-token limit')
  }
  const text = stripTerminator(choice.text)
  if (text.trim() === '') {
    throw new TranslationError('TRANSLATION_INVALID_RESPONSE', 'PLaMo returned an empty translation')
  }
  return text
}
