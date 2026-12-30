import type { EngineInterface, Register } from 'claude-code'
import type { PanelSection } from 'punt-panel'

import { Backoff } from './backoff'
import { parseLibrary, quarrySection } from './library'

/** Each question starts three programs, and what Quarry holds changes slowly. */
const POLL_MS = 60_000

const backoff = new Backoff()
let sent = ''

/** Sends the section when it changed. Without one, Quarry is unavailable. */
async function show($: EngineInterface, section?: PanelSection): Promise<void> {
  const text = JSON.stringify(section ?? 'unavailable')
  if (text === sent) return
  try {
    const answer = section
      ? await $.panel.put(section)
      : await $.panel.unavailable({ id: 'quarry', title: 'Quarry' })
    if (answer.isShown) sent = text
  } catch {
    // The panel may be reloading. `sent` is unchanged, so the next poll resends.
  }
}

async function quarry(
  $: EngineInterface,
  cwd: string,
  ...args: readonly string[]
): Promise<string> {
  const { exitCode, stdout } = await $.process.run(['quarry', '--json', ...args], { cwd })
  if (exitCode !== 0) throw new Error(`quarry ended with ${exitCode}`)

  return stdout
}

async function ask($: EngineInterface): Promise<PanelSection> {
  // The session's shell may move. What is indexed goes with where it started.
  const root = await $.session.root()
  const [status, registrations, collections] = await Promise.all([
    quarry($, root, 'status'),
    quarry($, root, 'list', 'registrations'),
    quarry($, root, 'list', 'collections'),
  ])

  return quarrySection(parseLibrary(root, { status, registrations, collections }))
}

/** Asks Quarry for as long as the session lasts, slowing while it fails. */
async function poll($: EngineInterface): Promise<void> {
  let section: PanelSection | undefined
  let wait = POLL_MS
  try {
    section = await ask($)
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
