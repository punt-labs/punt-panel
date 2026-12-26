import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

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
  {
    shape: 'unsaved-1',
  },
)

let isKnown = false
let sidebarChoices = 0
let foldChoices = 0
let isSaving = false
let mustSaveAgain = false
let retry = 0

/** False until the saved choice is read or a person makes one. */
export function isChoiceKnown(): boolean {
  return isKnown
}

/** Whether the person wants the sidebar. */
export function readWanted($: EngineInterface): Promise<boolean> {
  return read($, isWanted)
}

export function readFolded($: EngineInterface): Promise<string[]> {
  return read($, folded)
}

export async function chooseSidebar($: EngineInterface, value: boolean): Promise<void> {
  sidebarChoices += 1
  isKnown = true
  await update($, unsaved, now => ({ ...now, sidebar: value }))
  await update($, isWanted, () => value)
  void save($)
}

export async function toggleFold($: EngineInterface, id: string): Promise<void> {
  foldChoices += 1
  const isFolded = !(await read($, folded)).includes(id)
  await update($, unsaved, now => ({ ...now, folds: { ...now.folds, [id]: isFolded } }))
  await update($, folded, ids => withFolds(ids, { [id]: isFolded }))
  void save($)
}

/** Takes the saved choices, except where a newer one is unsaved. Rejects if it cannot. */
export async function loadChoices($: EngineInterface): Promise<void> {
  const sidebarBefore = sidebarChoices
  const wanted = (await read($, unsaved)).sidebar ?? (await $.store.get(SIDEBAR))
  if (typeof wanted === 'boolean') {
    await update($, isWanted, now => (sidebarChoices === sidebarBefore ? wanted : now))
  }
  isKnown = true

  let before: number
  do {
    before = foldChoices
    const { folds } = await read($, unsaved)
    const ids = withFolds(idsIn(await $.store.get(FOLDED)), folds)
    await update($, folded, now => (foldChoices === before ? ids : now))
  } while (foldChoices !== before)
  void save($)
}

/** Saves what is unsaved, trying again until it lands. */
async function save($: EngineInterface, delay = 500): Promise<void> {
  if (isSaving) {
    mustSaveAgain = true
    return
  }
  isSaving = true
  try {
    do {
      mustSaveAgain = false
      const { sidebar, folds } = await read($, unsaved)
      if (sidebar !== undefined) {
        await $.store.set(SIDEBAR, sidebar)
        await update($, unsaved, now => (now.sidebar === sidebar ? { folds: now.folds } : now))
      }
      if (Object.keys(folds).length > 0) {
        await saveFolds($, folds)
        await update($, unsaved, now => ({
          ...now,
          folds: Object.fromEntries(
            Object.entries(now.folds).filter(([id, isFolded]) => folds[id] !== isFolded),
          ),
        }))
      }
    } while (mustSaveAgain)
  } catch {
    if (delay === 500) {
      $.ui.toast('Panel choice applied but not saved yet. A restart may undo it. Retrying.')
    }
    retry += 1
    const mine = retry
    $.clock.after(delay, () => (mine === retry ? save($, Math.min(delay * 2, 30_000)) : undefined))
  } finally {
    isSaving = false
  }
}

/** Changes only these folds, keeping what other sessions saved. */
async function saveFolds($: EngineInterface, folds: Record<string, boolean>): Promise<void> {
  for (;;) {
    const held = await $.store.get(FOLDED, { isVersioned: true })
    const { isSet } = await $.store.set(FOLDED, withFolds(idsIn(held.value), folds), {
      ifVersion: held.version,
    })
    if (isSet) return
  }
}

function idsIn(value: unknown): string[] {
  return Array.isArray(value) ? value.filter(id => typeof id === 'string') : []
}

function withFolds(ids: readonly string[], folds: Readonly<Record<string, boolean>>): string[] {
  const kept = ids.filter(id => folds[id] !== false)
  const added = Object.keys(folds).filter(id => folds[id] === true && !ids.includes(id))

  return [...kept, ...added]
}
