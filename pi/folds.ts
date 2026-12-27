import { mkdirSync, readdirSync, rmdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

import type { ChoiceHost } from '../plugin/hooks/saved-choices'
import type { PanelUnsaved } from '../plugin/types'

import { Backoff } from '../plugin/hooks/backoff'
import { SavedChoices } from '../plugin/hooks/saved-choices'
import { isId } from '../plugin/hooks/section'

const hidden = '.hidden'

// Pi reloads extension modules in the same process. Keep only pending choices,
// never a session, widget, callback or timer, across that boundary.
const key = Symbol.for('punt-panel.pending-choices.v1')
const shared: typeof globalThis & { [key]?: Map<string, PanelUnsaved> } = globalThis
const pending = shared[key] ?? new Map<string, PanelUnsaved>()
shared[key] = pending

/** Locate preferences without accessing them. */
export function choiceDirectory(agent: string | undefined): string {
  return join(agent ?? join(homedir(), '.pi', 'agent'), 'punt-panel', 'folds')
}

/** One marker per choice. Concurrent sessions never replace one another's unrelated folds. */
export class Folds {
  readonly #choices = new SavedChoices()
  readonly #host: ChoiceHost
  readonly #store: string
  readonly #timers = new Set<NodeJS.Timeout>()
  #unsaved: PanelUnsaved = { folds: {} }
  #ids: string[] = []
  #stopped = false
  #wanted = true

  constructor(store: string, draw: () => void, say: (text: string) => void) {
    this.#store = store
    this.#unsaved = pending.get(store) ?? { folds: {} }
    this.#wanted = this.#unsaved.sidebar ?? true
    this.#ids = Object.keys(this.#unsaved.folds).filter(id => this.#unsaved.folds[id] === true)
    this.#host = {
      readFolded: () => Promise.resolve(this.#ids),
      changeFolded: change => {
        this.#ids = change(this.#ids)
        draw()
        return Promise.resolve()
      },
      readUnsaved: () => Promise.resolve(this.#unsaved),
      changeUnsaved: change => {
        this.#remember(change(this.#unsaved))
        return Promise.resolve()
      },
      loadFolds: () => Promise.resolve({ value: this.#read().filter(isId), version: 0 }),
      saveFolds: () => {
        const failures: unknown[] = []
        for (const [id, on] of Object.entries(this.#unsaved.folds)) {
          try {
            this.#mark(id, on)
          } catch (error) {
            failures.push(error)
          }
        }
        if (failures.length > 0) throw new AggregateError(failures, 'Panel folds not saved')
        return Promise.resolve(true)
      },
      loadSidebar: () => Promise.resolve(!this.#read().includes(hidden)),
      saveSidebar: value => {
        this.#mark(hidden, !value)
        return Promise.resolve()
      },
      changeWanted: change => {
        this.#wanted = change(this.#wanted)
        draw()
        return Promise.resolve()
      },
      later: (ms, task) => {
        this.#later(ms, task)
      },
      say,
    }
    this.#restore(new Backoff())
  }

  #remember(value: PanelUnsaved): void {
    this.#unsaved = value
    if (value.sidebar === undefined && Object.keys(value.folds).length === 0) {
      pending.delete(this.#store)
    } else {
      pending.set(this.#store, value)
    }
  }

  get known(): boolean {
    return this.#choices.isKnown
  }

  get wanted(): boolean {
    return this.#wanted
  }

  choose(value: boolean): Promise<void> {
    return this.#choices.chooseSidebar(this.#host, value)
  }

  #read(): string[] {
    try {
      return readdirSync(this.#store)
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return []
      throw error
    }
  }

  #restore(retry: Backoff): void {
    void this.#choices.load(this.#host).catch(() => {
      if (retry.isFresh) this.#host.say('Cannot load panel choices. Retrying.')
      this.#later(retry.next(), () => {
        this.#restore(retry)
      })
    })
  }

  #mark(id: string, on: boolean): void {
    const path = join(this.#store, id)
    if (on) mkdirSync(path, { recursive: true, mode: 0o700 })
    else {
      try {
        rmdirSync(path)
      } catch (error) {
        if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return
        throw error
      }
    }
  }

  #later(ms: number, task: () => void): void {
    if (this.#stopped) return
    const timer = setTimeout(() => {
      this.#timers.delete(timer)
      task()
    }, ms)
    this.#timers.add(timer)
  }

  has(id: string): boolean {
    return this.#ids.includes(id)
  }
  toggle(id: string): Promise<void> {
    return !isId(id) || this.#stopped ? Promise.resolve() : this.#choices.toggleFold(this.#host, id)
  }
  stop(): void {
    this.#stopped = true
    for (const timer of this.#timers) clearTimeout(timer)
  }
}
