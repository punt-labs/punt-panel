import type { EngineInterface } from 'claude-code'

import { Backoff } from './backoff'
import { COMMAND } from './request'

const backoff = new Backoff()

/** Adds `/punt-panel`, trying again until it can. The sidebar does not wait for it. */
export async function addCommand($: EngineInterface): Promise<void> {
  try {
    await $.command.register({
      name: COMMAND,
      description: 'Show or hide the Punt Labs sidebar',
      argumentHint: 'show | hide',
      immediate: true,
    })
  } catch {
    if (backoff.isFresh) $.ui.toast(`Could not add /${COMMAND}. Retrying.`)
    $.clock.after(backoff.next(), () => {
      void addCommand($)
    })
  }
}
