import type { EngineInterface } from 'claude-code'

import { Backoff } from './backoff'

const backoff = new Backoff()

/** Adds `/panel`, trying again until it can. The sidebar does not wait for it. */
export async function addCommand($: EngineInterface): Promise<void> {
  try {
    await $.command.register({
      name: 'panel',
      description: 'Show or hide the Punt Labs sidebar',
      immediate: true,
    })
  } catch {
    if (backoff.isFresh) $.ui.toast('Could not add /panel. Retrying.')
    $.clock.after(backoff.next(), () => {
      void addCommand($)
    })
  }
}
