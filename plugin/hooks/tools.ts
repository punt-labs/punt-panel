import type { EngineInterface } from 'claude-code'

import { atom, read } from 'claude-code'

import type { Panel, PanelAnswer, PanelSection } from '../types'

import { mcpSection } from './mcp'
import { MAX_SECTIONS, admit, inOrder, isId, unavailable, without, withSection } from './section'

/** Changes when the stored sections do, so that a reload drops the old ones. */
export const SHAPE = 'sections-1'

const sections = atom({ plugin: 'punt-panel', key: 'sections' } as const, [], {
  shape: SHAPE,
})

/**
 * Changes the stored sections, or answers nothing to leave them as they are.
 * May run again when another change got in first.
 */
export type Edit = (list: PanelSection[]) => PanelSection[] | undefined

/**
 * The calls this mod adds. `put` and `remove` do their work here and not in a
 * hook: a tool may call them while it answers a press, and the engine skips a
 * mod's hooks on a call that mod itself set off.
 */
export function panelOf(change: (edit: Edit) => Promise<boolean>): Panel {
  async function put(section: PanelSection): Promise<PanelAnswer> {
    if (!isId(section.id)) {
      return { isShown: false, reason: 'id must be 1 to 32 of a-z, 0-9 and -' }
    }
    const isShown = await change(list => withSection(list, admit(section)))

    return isShown ? { isShown } : { isShown, reason: `the panel holds ${MAX_SECTIONS} sections` }
  }

  return {
    put,
    unavailable: tool => put(unavailable(tool)),
    remove: async ({ id }) => {
      await change(list => without(list, id))
    },
    press: () => Promise.resolve({ isHandled: false }),
  }
}

/** Every section on show, Claude Code's own MCP servers first. */
export async function everySection($: EngineInterface): Promise<PanelSection[]> {
  const { value = [] } = await $.state.get({ plugin: 'engine', key: 'servers' })
  const mcp = mcpSection(value)
  const tools = await read($, sections)

  return inOrder(mcp ? [mcp, ...tools] : tools)
}

/** Passes a press to the tool it belongs to, and says so if none answers. */
export async function press($: EngineInterface, section: string, action: string): Promise<void> {
  const { isHandled } = await $.panel.press({ section, action })
  if (!isHandled) $.ui.toast(`${section} did not answer. Try again in a moment.`)
}
