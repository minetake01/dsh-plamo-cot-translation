/** Staged edits for the bundle's two Host configuration namespaces. */
import type { ConfigForm } from '@deepseek-ai/dsh-client-ui-settings/client'
import { createSnapshotStore, type ObservableSnapshot, type SnapshotStore } from '@deepseek-ai/dsh-client-store'
import { endpointUrl } from '../translator/endpoint.ts'
import {
  LANGUAGE_PREFERENCE_PATTERN, MAX_TRANSLATION_CONCURRENCY, MIN_TRANSLATION_CONCURRENCY, TRANSLATION_CONCURRENCY_DEFAULT,
} from '../preferences.ts'

/** Profile entry ids whose volatile fields the bundle's page edits. */
export const CONNECTION_ENTRY = 'plamo-translator'
export const PREFERENCES_ENTRY = 'plamo-cot-translation'

/** Package name that keys this bundle's configuration page on the Plugins page. */
export const BUNDLE_NAME = 'dsh-plamo-cot-translation'

/** Which pages consume one namespace. */
export type SectionName = 'connection' | 'language'

/** One staged control and the value the Host last accepted for it. */
export interface FieldState {
  readonly kind: 'text' | 'toggle' | 'number'
  /** Value the control shows: the staged draft while dirty, otherwise the accepted value. */
  readonly draft: string | boolean
  /** Value the Host currently resolves for this field. */
  readonly accepted: string | boolean
  /** Whether the profile override carries this field, so clearing it restores inheritance. */
  readonly overridden: boolean
  /** Whether the Host schema would refuse the current draft. */
  readonly invalid: boolean
}

/** One namespace's staged fields and write status. */
export interface SectionState {
  /** `loading` until the Host serves this namespace, then `ready` or `unavailable`. */
  readonly status: 'loading' | 'ready' | 'unavailable'
  /** Whether the Host settings document accepts writes. */
  readonly writable: boolean
  /** Whether a save or reset is crossing the wire. */
  readonly saving: boolean
  /** Whether the last save or reset was refused. */
  readonly failed: boolean
  /** Whether any draft differs from the accepted value. */
  readonly dirty: boolean
  /** Whether any draft would be refused by the Host schema. */
  readonly invalid: boolean
  readonly fields: Readonly<Record<string, FieldState>>
}

/** One field's mapping between its control and the Host value. */
interface FieldSpec {
  readonly key: string
  readonly kind: FieldState['kind']
  /** @returns the Host value, or undefined when the draft is not acceptable. */
  readonly parse: (draft: string | boolean) => unknown
  /** @returns the control value for an accepted Host value. */
  readonly format: (value: unknown) => string | boolean
}

/** Parse one endpoint draft with the same validation the Host schema applies. */
function parseEndpoint(draft: string | boolean): string | undefined {
  if (typeof draft !== 'string') return undefined
  try { return endpointUrl(draft.trim()) } catch (_invalid) { return undefined }
}

/** Connection fields of the `plamo-translator` entry. */
const CONNECTION_FIELDS: readonly FieldSpec[] = [{
  key: 'plamoEndpoint', kind: 'text',
  parse: parseEndpoint,
  format: value => typeof value === 'string' ? value : '',
}, {
  key: 'plamoModel', kind: 'text',
  parse: draft => typeof draft === 'string' && draft.trim() !== '' ? draft.trim() : undefined,
  format: value => typeof value === 'string' ? value : '',
}, {
  key: 'plamoAddSpecialTokens', kind: 'toggle',
  parse: draft => typeof draft === 'boolean' ? draft : undefined,
  format: value => value === true,
}, {
  key: 'translationConcurrency', kind: 'number',
  parse: draft => {
    if (typeof draft !== 'string') return undefined
    const value = Number(draft.trim())
    return Number.isInteger(value) && value >= MIN_TRANSLATION_CONCURRENCY && value <= MAX_TRANSLATION_CONCURRENCY
      ? value : undefined
  },
  format: value => typeof value === 'number' && Number.isInteger(value)
    ? String(value) : String(TRANSLATION_CONCURRENCY_DEFAULT),
}]

/** Language fields of the `cot-translation` entry; the single provider is not a choice. */
const LANGUAGE_FIELDS: readonly FieldSpec[] = [{
  key: 'targetLanguage', kind: 'text',
  parse: draft => typeof draft === 'string' && LANGUAGE_PREFERENCE_PATTERN.test(draft.trim()) ? draft.trim() : undefined,
  format: value => typeof value === 'string' ? value : 'auto',
}]

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * One namespace's drafts over a shared Host configuration form.
 * Accepted values, revision fencing, and write ordering belong to the Host-backed
 * form; this class only stages what the reader has typed but not saved.
 */
export class SettingsSection {
  private readonly drafts = new Map<string, string | boolean>()
  private readonly store: SnapshotStore<SectionState>
  private readonly unsubscribe: () => void
  private saving = false
  private failed = false

  /**
   * @param scope - shared Host form for this profile entry.
   * @param fields - controls this page shows for the namespace.
   */
  constructor(
    private readonly scope: ConfigForm<Record<string, unknown>>,
    private readonly fields: readonly FieldSpec[],
  ) {
    this.store = createSnapshotStore(this.derive())
    this.unsubscribe = scope.subscribe(() => { this.publish() })
  }

  /** @returns the staged state the page binds through its injected hook. */
  get observable(): ObservableSnapshot<SectionState> { return this.store }

  /**
   * Stage one control value; nothing reaches the Host before `save`.
   * @param key - field name inside the namespace section.
   * @param draft - text or toggle value the control now shows.
   */
  edit(key: string, draft: string | boolean): void {
    this.field(key)
    this.drafts.set(key, draft)
    this.publish()
  }

  /**
   * Clear one override and restore the value the profile inherits.
   * @param key - field name inside the namespace section.
   */
  async reset(key: string): Promise<void> {
    this.field(key)
    this.drafts.delete(key)
    this.failed = false
    this.saving = true
    this.publish()
    try {
      if (!await this.scope.unset(key)) this.failed = true
    } catch (_refused) {
      this.failed = true
    } finally {
      this.saving = false
      this.publish()
    }
  }

  /** Write every staged field as one atomic namespace mutation; a failure keeps the drafts. */
  async save(): Promise<void> {
    if (this.saving || this.drafts.size === 0) return
    const staged = new Map(this.drafts)
    const ops: { op: 'set'; path: string[]; value: unknown }[] = []
    for (const [key, draft] of staged) {
      const field = this.field(key)
      const value = field.parse(draft)
      if (value === undefined) return
      // A draft that parses back to the accepted value would only add an override row.
      if (Object.is(value, this.accepted(key))) continue
      ops.push({ op: 'set', path: [key], value })
    }
    if (ops.length === 0) {
      this.clear(staged)
      this.publish()
      return
    }
    this.saving = true
    this.failed = false
    this.publish()
    try {
      if (await this.scope.mutate(ops)) this.clear(staged)
      else this.failed = true
    } catch (_refused) {
      this.failed = true
    } finally {
      this.saving = false
      this.publish()
    }
  }

  /** Release the Host-form subscription. */
  dispose(): void { this.unsubscribe() }

  /** @returns the control value the Host currently accepts for one field. */
  private accepted(key: string): string | boolean {
    const value = this.scope.getSnapshot().value
    return this.field(key).format(isObject(value) ? value[key] : undefined)
  }

  /** Drop the drafts this save owned, keeping anything typed while it crossed the wire. */
  private clear(owned: ReadonlyMap<string, string | boolean>): void {
    for (const [key, draft] of owned) {
      if (this.drafts.get(key) === draft) this.drafts.delete(key)
    }
  }

  private field(key: string): FieldSpec {
    const field = this.fields.find(candidate => candidate.key === key)
    if (field === undefined) throw new Error(`Unknown settings field: ${key}`)
    return field
  }

  private publish(): void { this.store.set(this.derive()) }

  private derive(): SectionState {
    const snapshot = this.scope.getSnapshot()
    const value = isObject(snapshot.value) ? snapshot.value : {}
    const user = isObject(snapshot.user) ? snapshot.user : {}
    const fields: Record<string, FieldState> = {}
    let invalid = false
    for (const field of this.fields) {
      const accepted = field.format(value[field.key])
      const draft = this.drafts.get(field.key) ?? accepted
      const fieldInvalid = field.parse(draft) === undefined
      invalid ||= fieldInvalid
      fields[field.key] = {
        kind: field.kind,
        draft,
        accepted,
        overridden: Object.hasOwn(user, field.key),
        invalid: fieldInvalid,
      }
    }
    return {
      status: snapshot.status,
      writable: snapshot.writable,
      saving: this.saving,
      failed: this.failed,
      dirty: this.drafts.size > 0,
      invalid,
      fields,
    }
  }
}

/** Both configuration namespaces the bundle's page edits. */
export class TranslationSettingsModel {
  readonly connection: SettingsSection
  readonly language: SettingsSection

  /**
   * @param translator - shared Host form for the `plamo-translator` entry.
   * @param preferences - shared Host form for the `plamo-cot-translation` entry.
   */
  constructor(
    translator: ConfigForm<Record<string, unknown>>,
    preferences: ConfigForm<Record<string, unknown>>,
  ) {
    this.connection = new SettingsSection(translator, CONNECTION_FIELDS)
    this.language = new SettingsSection(preferences, LANGUAGE_FIELDS)
  }

  /**
   * Pick the section a page action addresses.
   * @param name - section the control belongs to.
   * @returns that section's staged state and writes.
   */
  section(name: SectionName): SettingsSection {
    return name === 'connection' ? this.connection : this.language
  }

  /** Write staged edits in both namespaces; sections without drafts stay untouched. */
  async save(): Promise<void> { await Promise.all([this.connection.save(), this.language.save()]) }

  /** Release both Host-form subscriptions. */
  dispose(): void { this.connection.dispose(); this.language.dispose() }
}
