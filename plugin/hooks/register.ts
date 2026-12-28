import type { EngineInterface, On, Register } from 'claude-code'

import type { Edit } from './tools'

import { addCommand } from './command'
import { drawBar, drawSidebar } from './drawing'
import { refreshPlace, refreshTitle, refreshUsage, setUsage } from './facts'
import { refreshTheme, setTheme } from './look'
import { COMMAND } from './request'
import { PANE, closeByHand, readDocked, restore, runCommand, seePane, seeTerminal } from './sidebar'
import { SHAPE, panelOf } from './tools'

const PLACE_MS = 5000

/**
 * Adds `$.panel` for every mod loaded after this one. The storing is done here
 * because the engine refuses `beneath`, or a part of it, as an argument.
 */
function addPanel(on: On): void {
  on('engine.create', async (_, e, next) => {
    const beneath: Omit<EngineInterface, 'panel'> = await next(e)

    /** Applies the edit. Returns false when it declined. */
    async function change(edit: Edit): Promise<boolean> {
      let isDone: boolean
      do {
        const held = await beneath.state.get({ plugin: 'punt-panel', key: 'sections' })
        const list = held.value?.shape === SHAPE ? held.value.value : []
        const value = edit(list)
        if (!value) return false
        const answer = await beneath.state.set(
          { plugin: 'punt-panel', key: 'sections' },
          { shape: SHAPE, value },
          { ifVersion: held.version },
        )
        isDone = answer.isSet
      } while (!isDone)

      return true
    }

    return { ...beneath, panel: panelOf(change) }
  })
}

/** Follows the session, and answers `/punt-panel`. */
function followSession(on: On): void {
  on('session.start', async ($, e, next) => {
    await addCommand($)
    // Each is read again later: place, title and theme every 5 seconds, usage every turn.
    $.clock.every(PLACE_MS, () => {
      void refreshPlace($)
      void refreshTitle($)
      void refreshTheme($)
    })
    await refreshTheme($)
    await restore($)
    await Promise.allSettled([refreshPlace($), refreshTitle($), refreshUsage($)])

    return next(e)
  })

  on('session.measure', async ($, e, next) => {
    await setUsage($, e)

    return next(e)
  })

  on('config.set', { key: 'theme' }, async ($, e, next) => {
    const result = await next(e)
    // The settings still list the old theme at this moment.
    if (result.deny === undefined) await setTheme($, result.value)

    return result
  })

  on('command.run', { command: COMMAND }, async ($, e) => ({
    text: await runCommand($, e.args, e.presentation),
  }))
}

/** Draws the sidebar and the bar. */
function draw(on: On): void {
  on('ui.close', { id: PANE }, async ($, e, next) => {
    // Recorded first: closing redraws the bar, which would reopen the sidebar.
    if (e.origin.kind === 'person') await closeByHand($)

    return next(e)
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    seePane($, e.props.placement)

    return drawSidebar($, $.ui.resolve(e), {
      columns: e.props.bodyColumns,
      rows: e.props.scroll.bodyRows,
    })
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    seeTerminal($, e.viewport)
    return e.props.hasSurvey || (await readDocked($))
      ? next(e)
      : ((await drawBar($, $.ui.resolve(e), e.props.bodyColumns)) ?? next(e))
  })
}

/** Where Claude Code enters the mod. */
export const register: Register = on => {
  addPanel(on)
  followSession(on)
  draw(on)
}
