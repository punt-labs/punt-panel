import type { EngineInterface, Register } from 'claude-code'
import type { PanelSection } from 'punt-panel'

import { Backoff } from './backoff'
import { countScenes, luxSection } from './scenes'

const POLL_MS = 15_000

const backoff = new Backoff()
let sent = ''

/** Sends the section when it changed. Without one, Lux is unavailable. */
async function show($: EngineInterface, section?: PanelSection): Promise<void> {
  const text = JSON.stringify(section ?? 'unavailable')
  if (text === sent) return
  try {
    const answer = section
      ? await $.panel.put(section)
      : await $.panel.unavailable({ id: 'lux', title: 'Lux' })
    if (answer.isShown) sent = text
  } catch {
    // The panel may be reloading. `sent` is unchanged, so the next poll resends.
  }
}

/** Asks Lux for as long as the session lasts, slowing while it fails. */
async function poll($: EngineInterface): Promise<void> {
  let section: PanelSection | undefined
  let wait = POLL_MS
  try {
    const listed = await $.process.run(['lux', 'scene', 'ls', '--json'])
    section = luxSection(countScenes(listed.stdout))
    backoff.reset()
  } catch {
    wait = backoff.next()
  }
  await show($, section)
  $.clock.after(wait, () => {
    void poll($)
  })
}

/** Where Claude Code enters the mod. */
export const register: Register = on => {
  on('session.start', ($, e, next) => {
    void poll($)

    return next(e)
  })
}
