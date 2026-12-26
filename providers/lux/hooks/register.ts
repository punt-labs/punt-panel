import type { EngineInterface, Register } from 'claude-code'

import { countScenes, luxSection, retryDelay } from './section'

const POLL_MS = 15_000

let failures = 0
let sent = ''

/** Asks Lux for as long as the session lasts, slowing while it fails. */
async function poll($: EngineInterface): Promise<void> {
  let scenes: number | undefined
  try {
    const listed = await $.process.run(['lux', 'scene', 'ls', '--json'])
    if (listed.exitCode !== 0) throw new Error('lux failed')
    scenes = countScenes(listed.stdout)
    failures = 0
  } catch {
    failures += 1
  }
  try {
    const section = luxSection(scenes)
    const text = JSON.stringify(section)
    if (text !== sent && (await $.panel.put(section)).isShown) sent = text
  } catch {
    // The panel may be reloading. `sent` is unchanged, so the next poll resends.
  } finally {
    $.clock.after(failures > 0 ? retryDelay(failures) : POLL_MS, () => poll($))
  }
}

export const register: Register = on => {
  on('session.start', ($, e, next) => {
    void poll($)

    return next(e)
  })
}
