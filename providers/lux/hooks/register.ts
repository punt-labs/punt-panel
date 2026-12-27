import type { EngineInterface, Register } from 'claude-code'
import type { PanelSection } from 'punt-panel'

import { Backoff } from './backoff'
import { OwnScenes, luxSection, parseScenes, wasFound } from './scenes'

const SERVER = 'plugin:lux:lux'
const POLL_MS = 15_000

const backoff = new Backoff()
const own = new OwnScenes()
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

/** Asks over this session's own connection, for which Lux finds only its scenes. */
async function isFound($: EngineInterface, id: string): Promise<boolean> {
  const { isError, content } = await $.mcp.call(SERVER, 'scene_inspect', { scene_id: id })

  return wasFound({ isError, text: content.map(block => block.text ?? '').join('') })
}

/** Asks Lux for as long as the session lasts, slowing while it fails. */
async function poll($: EngineInterface): Promise<void> {
  let section: PanelSection | undefined
  let wait = POLL_MS
  try {
    const listed = await $.process.run(['lux', 'scene', 'ls', '--json'])
    const scenes = await own.among(parseScenes(listed.stdout), id => isFound($, id))
    section = luxSection(scenes.map(one => one.title))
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
