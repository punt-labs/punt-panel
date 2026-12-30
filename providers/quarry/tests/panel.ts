import type { On } from 'claude-code'
import type { PanelSection } from 'punt-panel'

import { mock } from 'claude-code/testing'

/** A session as Claude Code starts one in a terminal. */
export const START = { cwd: '/home/me', surface: 'terminal', isInteractive: true } as const

/** What a finished command reports. */
export const printed = (stdout: string) =>
  ({
    value: { exitCode: 0, stdout, stderr: '', isStdoutTruncated: false, isStderrTruncated: false },
  }) as const

/** punt-panel, as a tool sees it: it takes sections, and can refuse them. */
export class FakePanel {
  shown: PanelSection | 'unavailable' | undefined
  puts = 0
  refusals = 0
  isFull = false
  /** While set, the next section is taken only once this is done. */
  slow: Promise<void> | undefined

  constructor(on: On, hasHome = true) {
    mock.env(on, hasHome ? { HOME: '/home/me' } : {})
    on('session.start', (_, e) => ({ cwd: e.cwd }))
    on('engine.create', async (_, e, next) => ({
      ...(await next(e)),
      panel: {
        put: section => this.#take(section),
        unavailable: () => this.#take('unavailable'),
        remove: () => Promise.resolve(),
        press: () => Promise.resolve({ isHandled: false }),
      },
    }))
  }

  /** The text on the left of each row. */
  get lines(): string[] {
    return this.shown === undefined || this.shown === 'unavailable'
      ? []
      : this.shown.rows.map(row => row.left.text)
  }

  async #take(shown: PanelSection | 'unavailable'): Promise<{ isShown: boolean }> {
    this.puts += 1
    const { slow } = this
    this.slow = undefined
    await slow
    if (this.refusals > 0) {
      this.refusals -= 1

      throw new Error('reloading')
    }
    if (this.isFull) return { isShown: false }
    this.shown = shown

    return { isShown: true }
  }
}
