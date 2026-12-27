import type { EngineInterface } from 'claude-code'

import { atom, read, update } from 'claude-code'

import { Backoff } from './backoff'
import { SingleFlight } from './single-flight'

const SIDEBAR = 'sidebar'
const FOLDED = 'folded'

const folded = atom({ plugin: 'punt-panel', key: 'folded' } as const, [], {
  shape: 'folded-1',
})
const isWanted = atom({ plugin: 'punt-panel', key: 'isWanted' } as const, true, {
  shape: 'isWanted-1',
})
/** Choices not in the store yet. Kept in the session, so a reload resumes them. */
const unsaved = atom(
  { plugin: 'punt-panel', key: 'unsaved' } as const,
  { folds: {} },
  { shape: 'unsaved-1' },
)

type Folds = Readonly<Record<string, boolean>>

const saving = new SingleFlight()
const backoff = new Backoff()
let isRetrying = false
let folding = Promise.resolve()
let isKnown = false
let sidebarChoices = 0
let foldChoices = 0

/** False until the saved choice is read or a person makes one. */
export function isChoiceKnown(): boolean {
  return isKnown
}

/** Whether the person wants the sidebar. */
export function readWanted($: EngineInterface): Promise<boolean> {
  return read($, isWanted)
}

/** The ids of the sections the person folded. */
export function readFolded($: EngineInterface): Promise<string[]> {
  return read($, folded)
}

/** Applies at once, even when saving fails; the save is retried. */
export async function chooseSidebar($: EngineInterface, value: boolean): Promise<void> {
  await update($, unsaved, now => ({ ...now, sidebar: value }))
  // Counted once it can be read: a load that starts now must find it.
  sidebarChoices += 1
  await update($, isWanted, () => value)
  isKnown = true
  void save($)
}

/** Folds or unfolds a section. One at a time, so that two quick presses are two. */
export function toggleFold($: EngineInterface, id: string): Promise<void> {
  const mine = folding.then(() => toggleOnce($, id))
  folding = mine.catch(() => undefined)

  return mine
}

async function toggleOnce($: EngineInterface, id: string): Promise<void> {
  const isFolded = !(await read($, folded)).includes(id)
  await update($, unsaved, now => ({ ...now, folds: { ...now.folds, [id]: isFolded } }))
  foldChoices += 1
  await update($, folded, ids => withFolds(ids, { [id]: isFolded }))
  void save($)
}

/** Takes the saved choices, except where a newer one is unsaved. Rejects if it cannot. */
export async function loadChoices($: EngineInterface): Promise<void> {
  await loadSidebar($)
  await loadFolds($)
  void save($)
}

async function loadSidebar($: EngineInterface): Promise<void> {
  const before = sidebarChoices
  const wanted = (await read($, unsaved)).sidebar ?? (await $.store.get(SIDEBAR))
  if (typeof wanted === 'boolean') {
    await update($, isWanted, now => (sidebarChoices === before ? wanted : now))
  }
  isKnown = true
}

async function loadFolds($: EngineInterface): Promise<void> {
  let before: number
  do {
    before = foldChoices
    const { folds } = await read($, unsaved)
    const ids = withFolds(idsIn(await $.store.get(FOLDED)), folds)
    await update($, folded, now => (foldChoices === before ? ids : now))
  } while (foldChoices !== before)
}

/** Saves what is unsaved, trying again until it lands. */
function save($: EngineInterface): Promise<void> {
  return saving.run(async () => {
    try {
      await saveOnce($)
      backoff.reset()
    } catch {
      retrySave($)
    }
  })
}

function retrySave($: EngineInterface): void {
  if (backoff.isFresh) {
    $.ui.toast('Panel choice applied but not saved yet. A restart may undo it. Retrying.')
  }
  // One retry waits at a time, or each new choice would add another chain.
  if (isRetrying) return
  isRetrying = true
  $.clock.after(backoff.next(), () => {
    isRetrying = false
    void save($)
  })
}

async function saveOnce($: EngineInterface): Promise<void> {
  const { sidebar, folds } = await read($, unsaved)
  if (sidebar !== undefined) {
    await $.store.set(SIDEBAR, sidebar)
    await update($, unsaved, now => (now.sidebar === sidebar ? { folds: now.folds } : now))
  }
  if (Object.keys(folds).length === 0) return
  await saveFolds($, folds)
  await update($, unsaved, now => ({ ...now, folds: withoutSaved(now.folds, folds) }))
}

/** Changes only these folds, keeping what other sessions saved. */
async function saveFolds($: EngineInterface, folds: Folds): Promise<void> {
  let isSaved: boolean
  do {
    const held = await $.store.get(FOLDED, { isVersioned: true })
    const ids = withFolds(idsIn(held.value), folds)
    const answer = await $.store.set(FOLDED, ids, { ifVersion: held.version })
    isSaved = answer.isSet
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
