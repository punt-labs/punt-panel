import type { ExtensionAPI } from '@earendil-works/pi-coding-agent'

import type { PanelSection } from '../plugin/types'
import type { Screen, Widget } from './dock'

import { Dock, mounted } from './dock'
import { change } from './messages'

const key = 'punt-panel'
type View = {
  mode: string
  sessionManager: { getSessionId(): string }
  ui: {
    setWidget(key: string, factory: ((screen: Screen) => Widget) | undefined): void
    notify(text: string, level: 'warning'): void
  }
}

/** The session lifecycle and event bus are the only Pi services the panel uses. */
export type Host = Pick<ExtensionAPI, 'events'> & {
  on(
    event: 'session_start' | 'session_shutdown',
    callback: (event: unknown, ctx: View) => void,
  ): void
}

function start(pi: Host, ctx: View, read: typeof mounted): () => void {
  const session = ctx.sessionManager.getSessionId()
  let sections: PanelSection[] = []
  let warned = false
  const warn = (): void => {
    if (warned) return
    warned = true
    ctx.ui.notify(
      'Pi could not dock the sidebar with this layout. Using the one-line bar.',
      'warning',
    )
  }
  const receive = (input: unknown): void => {
    const next = change(sections, session, input)
    if (!next) return
    sections = next
    ctx.ui.setWidget(
      key,
      next.length === 0 ? undefined : screen => new Dock(screen, next, warn, read),
    )
  }
  const stop = pi.events.on('punt-panel:section', receive)
  pi.events.emit('punt-panel:ready', { session })
  return () => {
    stop()
    ctx.ui.setWidget(key, undefined)
  }
}

/** Attach only to an interactive conversation. Providers send snapshots, never terminal output. */
export default function panel(pi: Host, read = mounted): void {
  let stop: (() => void) | undefined
  pi.on('session_start', (_event, ctx) => {
    stop?.()
    stop = ctx.mode === 'tui' ? start(pi, ctx, read) : undefined
  })
  pi.on('session_shutdown', () => {
    stop?.()
    stop = undefined
  })
}

panel satisfies (pi: ExtensionAPI) => void
