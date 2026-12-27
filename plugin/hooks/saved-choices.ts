import type { PanelUnsaved } from '../types'

import { Backoff } from './backoff'
import { SingleFlight } from './single-flight'

type Change<Value> = (now: Value) => Value

/** Folded sections as the store holds them, with what it needs to refuse a stale write. */
type SavedFolds = { value: unknown; version: number }

/**
 * Where a program keeps the choices. `read` and `change` work on the session,
 * which a reload keeps; `load` and `save` on the store, which a restart keeps.
 */
export type ChoiceHost = {
  readFolded: () => Promise<string[]>
  changeFolded: (change: Change<string[]>) => Promise<unknown>
  changeWanted: (change: Change<boolean>) => Promise<unknown>
  /** Choices that are not in the store yet. */
  readUnsaved: () => Promise<PanelUnsaved>
  changeUnsaved: (change: Change<PanelUnsaved>) => Promise<unknown>
  loadSidebar: () => Promise<unknown>
  saveSidebar: (value: boolean) => Promise<unknown>
  loadFolds: () => Promise<SavedFolds>
  /** Returns false when the store changed since `version`. */
  saveFolds: (ids: string[], version: number) => Promise<boolean>
  later: (ms: number, task: () => void) => void
  say: (text: string) => void
}

/** What a person chose: the sidebar on or off, and which sections are folded. */
export class SavedChoices {
  readonly #saving = new SingleFlight()
  readonly #backoff = new Backoff()
  #isRetrying = false
  #folding = Promise.resolve()
  #isKnown = false
  #sidebarChoices = 0
  #foldChoices = 0

  /** False until the saved choice is read or a person makes one. */
  get isKnown(): boolean {
    return this.#isKnown
  }

  /** Applies at once, even when saving fails; the save is retried. */
  async chooseSidebar(host: ChoiceHost, value: boolean): Promise<void> {
    await host.changeUnsaved(now => ({ ...now, sidebar: value }))
    // Counted once it can be read: a load that starts now must find it.
    this.#sidebarChoices += 1
    await host.changeWanted(() => value)
    this.#isKnown = true
    void this.#save(host)
  }

  /** Folds or unfolds a section. One at a time, so that two quick presses are two. */
  toggleFold(host: ChoiceHost, id: string): Promise<void> {
    const mine = this.#folding.then(() => this.#toggleOnce(host, id))
    this.#folding = mine.catch(() => undefined)

    return mine
  }

  async #toggleOnce(host: ChoiceHost, id: string): Promise<void> {
    const isFolded = !(await host.readFolded()).includes(id)
    await host.changeUnsaved(now => ({ ...now, folds: { ...now.folds, [id]: isFolded } }))
    this.#foldChoices += 1
    await host.changeFolded(ids => withFolds(ids, { [id]: isFolded }))
    void this.#save(host)
  }

  /** Takes the saved choices, except where a newer one is unsaved. Rejects if it cannot. */
  async load(host: ChoiceHost): Promise<void> {
    await this.#loadSidebar(host)
    await this.#loadFolds(host)
    void this.#save(host)
  }

  async #loadSidebar(host: ChoiceHost): Promise<void> {
    const before = this.#sidebarChoices
    const wanted = (await host.readUnsaved()).sidebar ?? (await host.loadSidebar())
    if (typeof wanted === 'boolean') {
      await host.changeWanted(now => (this.#sidebarChoices === before ? wanted : now))
    }
    this.#isKnown = true
  }

  async #loadFolds(host: ChoiceHost): Promise<void> {
    let before: number
    do {
      before = this.#foldChoices
      const { folds } = await host.readUnsaved()
      const ids = withFolds(idsIn((await host.loadFolds()).value), folds)
      await host.changeFolded(now => (this.#foldChoices === before ? ids : now))
    } while (this.#foldChoices !== before)
  }

  /** Saves what is unsaved, trying again until it lands. */
  #save(host: ChoiceHost): Promise<void> {
    return this.#saving.run(async () => {
      try {
        if (await saveOnce(host)) this.#backoff.reset()
      } catch {
        this.#retry(host)
      }
    })
  }

  #retry(host: ChoiceHost): void {
    if (this.#backoff.isFresh) {
      host.say('Panel choice applied but not saved yet. A restart may undo it. Retrying.')
    }
    // One retry waits at a time, or each new choice would add another chain.
    if (this.#isRetrying) return
    this.#isRetrying = true
    host.later(this.#backoff.next(), () => {
      this.#isRetrying = false
      void this.#save(host)
    })
  }
}

type Folds = Readonly<Record<string, boolean>>

/** Returns whether the store took a write: only that shows that saving works. */
async function saveOnce(host: ChoiceHost): Promise<boolean> {
  const { sidebar, folds } = await host.readUnsaved()
  const isWritten = sidebar !== undefined && (await saveSidebar(host, sidebar))
  if (Object.keys(folds).length === 0) return isWritten
  await saveFolds(host, folds)
  await host.changeUnsaved(now => ({ ...now, folds: withoutSaved(now.folds, folds) }))

  return true
}

/** Writes only a choice that differs, so that repeating one cannot fail. */
async function saveSidebar(host: ChoiceHost, value: boolean): Promise<boolean> {
  const saved = await host.loadSidebar().catch(() => undefined)
  if (saved !== value) await host.saveSidebar(value)
  await host.changeUnsaved(now => (now.sidebar === value ? { folds: now.folds } : now))

  return saved !== value
}

/** Changes only these folds, keeping what other sessions saved. */
async function saveFolds(host: ChoiceHost, folds: Folds): Promise<void> {
  let isSaved: boolean
  do {
    const held = await host.loadFolds()
    isSaved = await host.saveFolds(withFolds(idsIn(held.value), folds), held.version)
  } while (!isSaved)
}

function idsIn(value: unknown): string[] {
  return Array.isArray(value) ? value.filter(id => typeof id === 'string') : []
}

function withFolds(ids: readonly string[], folds: Folds): string[] {
  const kept = ids.filter(id => folds[id] !== false)
  const added = Object.keys(folds).filter(id => folds[id] === true && !ids.includes(id))

  return [...kept, ...added]
}

/** The folds chosen since `saved` was read. */
function withoutSaved(folds: Folds, saved: Folds): Record<string, boolean> {
  return Object.fromEntries(Object.entries(folds).filter(([id, is]) => saved[id] !== is))
}
