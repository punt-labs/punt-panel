import type { EngineInterface } from 'claude-code'

import { atom, read, update } from 'claude-code'

import type { ChoiceHost } from './saved-choices'

import { SavedChoices } from './saved-choices'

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

const choices = new SavedChoices()

/** Claude Code's session and store. The engine wants every call spelled out. */
function hostOf($: EngineInterface): ChoiceHost {
  return {
    readFolded: () => read($, folded),
    changeFolded: change => update($, folded, change),
    changeWanted: change => update($, isWanted, change),
    readUnsaved: () => read($, unsaved),
    changeUnsaved: change => update($, unsaved, change),
    loadSidebar: () => $.store.get(SIDEBAR),
    saveSidebar: value => $.store.set(SIDEBAR, value),
    loadFolds: () => $.store.get(FOLDED, { isVersioned: true }),
    saveFolds: async (ids, version) =>
      (await $.store.set(FOLDED, ids, { ifVersion: version })).isSet,
    later: (ms, task) => {
      $.clock.after(ms, task)
    },
    say: text => {
      $.ui.toast(text)
    },
  }
}

/** False until the saved choice is read or a person makes one. */
export function isChoiceKnown(): boolean {
  return choices.isKnown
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
export function chooseSidebar($: EngineInterface, value: boolean): Promise<void> {
  return choices.chooseSidebar(hostOf($), value)
}

/** Folds or unfolds a section. One at a time, so that two quick presses are two. */
export function toggleFold($: EngineInterface, id: string): Promise<void> {
  return choices.toggleFold(hostOf($), id)
}

/** Takes the saved choices, except where a newer one is unsaved. Rejects if it cannot. */
export function loadChoices($: EngineInterface): Promise<void> {
  return choices.load(hostOf($))
}
