import type { EngineInterface, On, Register } from 'claude-code'

import type { Edit } from './tools'

import { Backoff } from './backoff'
import { inBar } from './bar'
import { BarView } from './bar-view'
import { readFolded, toggleFold } from './choices'
import { readFacts, refreshPlace, refreshUsage, setTitle, setUsage } from './facts'
import {
  PANE,
  closeByHand,
  readDocked,
  restore,
  seePane,
  seeTerminal,
  togglePanel,
} from './sidebar'
import { SidebarView } from './sidebar-view'
import { SHAPE, everySection, panelOf, press } from './tools'

const PLACE_MS = 5000
const commandBackoff = new Backoff()

/** Adds `$.panel` for every mod loaded after this one. */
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

/** Adds `/panel`, trying again until it can. The sidebar does not wait for it. */
async function addCommand($: EngineInterface): Promise<void> {
  try {
    await $.command.register({
      name: 'panel',
      description: 'Show or hide the Punt Labs sidebar',
      immediate: true,
    })
  } catch {
    if (commandBackoff.isFresh) $.ui.toast('Could not add /panel. Retrying.')
    $.clock.after(commandBackoff.next(), () => {
      void addCommand($)
    })
  }
}

/** Follows the session, and answers `/panel`. */
function followSession(on: On): void {
  on('session.start', async ($, e, next) => {
    await addCommand($)
    // Each is read again later: the place every 5 seconds, usage every turn.
    $.clock.every(PLACE_MS, () => {
      void refreshPlace($)
    })
    await restore($)
    await Promise.allSettled([refreshPlace($), refreshUsage($)])

    return next(e)
  })

  on('classic.SessionStart', async ($, e, next) => {
    await setTitle($, e.session_title)

    return next(e)
  })

  on('classic.UserPromptSubmit', async ($, e, next) => {
    await setTitle($, e.session_title)

    return next(e)
  })

  on('session.measure', async ($, e, next) => {
    await setUsage($, e)

    return next(e)
  })

  on('command.run', { command: 'panel' }, async ($, e) => ({
    text: await togglePanel($, e.presentation),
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
    const actions = {
      onPress: (section: string, action: string) => press($, section, action),
      onFold: (id: string) => toggleFold($, id),
    }

    return new SidebarView($.ui.resolve(e), actions, e.props.bodyColumns).draw({
      facts: await readFacts($),
      sections: await everySection($),
      folded: await readFolded($),
      height: e.props.scroll.bodyRows,
    })
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    seeTerminal($, e.viewport)
    if (e.props.hasSurvey || (await readDocked($))) return next(e)
    const shown = inBar(await everySection($), e.props.bodyColumns)
    return shown.length === 0
      ? next(e)
      : new BarView($.ui.resolve(e), (section, action) => press($, section, action)).draw(shown)
  })
}

/** Where Claude Code enters the mod. */
export const register: Register = on => {
  addPanel(on)
  followSession(on)
  draw(on)
}
