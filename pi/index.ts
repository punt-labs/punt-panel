import type { ExtensionAPI } from '@earendil-works/pi-coding-agent'

import type { PanelSection } from '../plugin/types'
import type { Tool } from './context'
import type { Screen, Widget } from './dock'
import type { HostTheme } from './view'

import { COMMAND, requestIn, USAGE } from '../plugin/hooks/request'
import { SIDEBAR_ABOVE } from '../plugin/hooks/theme'
import { details } from './context'
import { Dock, mounted } from './dock'
import { choiceDirectory, Folds } from './folds'
import { change } from './messages'
import { listen } from './providers'
import { visibility } from './visibility'

const key = COMMAND
type View = Parameters<typeof details>[0] & {
  mode: string
  sessionManager: { getSessionId(): string }
  ui: {
    readonly theme?: HostTheme
    setWidget(key: string, factory: ((screen: Screen) => Widget) | undefined): void
    notify(text: string, level: 'warning' | 'info'): void
  }
}

/** The session lifecycle and event bus are the only Pi services the panel uses. */
export type Host = Pick<ExtensionAPI, 'events'> & {
  getAllTools?(): readonly Tool[]
  exec?: ExtensionAPI['exec']
  registerCommand?(
    name: string,
    spec: { description: string; handler: (input: string) => Promise<void> },
  ): void
  on(
    event: 'session_start' | 'session_shutdown' | 'agent_settled',
    callback: (event: unknown, ctx: View) => void,
  ): void
}

class Place {
  readonly folds: Folds
  readonly #ui: View['ui']
  constructor(ctx: View) {
    this.#ui = ctx.ui
    this.folds = choices(ctx, this)
  }
  notice(text: string): void {
    this.#ui.notify(text, 'info')
  }
  async request(input: string): Promise<void> {
    const wanted = requestIn(input)
    const before = this.folds.known ? this.folds.wanted : undefined
    if (wanted === undefined) {
      const state = before === undefined ? 'unavailable' : this.#state(before)
      this.notice(`Sidebar is ${state}. ${USAGE}`)
      return
    }
    await this.folds.choose(wanted)
    this.#describeChoice(wanted, before === wanted)
  }
  #state(wanted: boolean): string {
    return wanted ? 'on' : 'off'
  }
  #describeChoice(wanted: boolean, repeated: boolean): void {
    const answer = `Sidebar ${repeated ? 'is already ' : ''}${this.#state(wanted)}`
    if (!this.screen) {
      this.notice(`${answer}. There are no sections to show yet.`)
    } else if (!wanted) {
      this.notice(
        `${answer}. Tools stay in the bar above the prompt. Run /${COMMAND} show to turn it on.`,
      )
    } else if (this.screen.mode !== 'fullscreen') {
      this.notice(`${answer}, but needs fullscreen. Choose fullscreen under /settings.`)
    } else if (this.screen.terminal.columns <= SIDEBAR_ABOVE) {
      this.notice(`${answer}. It appears once the terminal is wider than ${SIDEBAR_ABOVE} columns.`)
    } else {
      this.notice(`${answer}. It appears when there is room for all sections.`)
    }
  }
  branch = ''
  screen: Screen | undefined
  #pending: AbortController | undefined
  stop(): void {
    this.#pending?.abort()
  }
  async refresh(pi: Host, ctx: View): Promise<void> {
    if (!pi.exec || !ctx.cwd) return
    this.stop()
    const pending = new AbortController()
    this.#pending = pending
    let branch = ''
    try {
      const result = await pi.exec('git', ['branch', '--show-current'], {
        cwd: ctx.cwd,
        signal: pending.signal,
        timeout: 3000,
        maxBuffer: 4096,
      })
      if (result.code === 0) branch = result.stdout.trim()
    } catch {
      // Without Git the project path still stands on its own.
      branch = ''
    }
    if (pending.signal.aborted || branch === this.branch) return
    this.branch = branch
    this.screen?.requestRender?.()
  }
}

function start(pi: Host, ctx: View, read: typeof mounted, place: Place): () => void {
  const session = ctx.sessionManager.getSessionId()
  const metadata = details(ctx, () => pi.getAllTools?.() ?? [], place)
  void place.refresh(pi, ctx)
  let warned = false
  const warn = (): void => {
    if (warned) return
    warned = true
    ctx.ui.notify(
      'Pi could not dock the sidebar with this layout. Using the one-line bar.',
      'warning',
    )
  }
  const { folds } = place
  const storeWidget = (
    next: PanelSection[],
    update: ReturnType<typeof visibility>['update'],
  ): void => {
    if (next.length === 0) place.screen = undefined
    ctx.ui.setWidget(
      key,
      next.length === 0
        ? undefined
        : screen => {
            place.screen = screen
            return new Dock(screen, next, warn, {
              read,
              metadata,
              update,
              folds,
              theme: () => ctx.ui.theme,
            })
          },
    )
  }
  const stop = subscribe(pi, session, storeWidget)
  return () => {
    folds.stop()
    place.stop()
    stop()
    ctx.ui.setWidget(key, undefined)
  }
}

function choices(ctx: View, place: Place): Folds {
  return new Folds(
    choiceDirectory(process.env['PI_CODING_AGENT_DIR']),
    () => {
      place.screen?.requestRender?.()
    },
    text => {
      ctx.ui.notify(text, 'warning')
    },
  )
}

function subscribe(
  pi: Host,
  session: string,
  widget: (sections: PanelSection[], update: ReturnType<typeof visibility>['update']) => void,
): () => void {
  let sections: PanelSection[] = []
  const { facts, update } = visibility(pi.events)
  const receive = (input: unknown, data?: object): void => {
    const next = change(sections, session, input)
    if (!next) return
    const added = next.at(-1)
    if (data && added) facts.set(added, data)
    if (next.length === 0) update([])
    sections = next
    widget(next, update)
  }
  const stop = pi.events.on('punt-panel:section', input => {
    receive(input)
  })
  const stopProviders = listen(pi, session, (section, data) => {
    receive({ session, section }, data)
  })
  pi.events.emit('punt-panel:ready', { session })
  return () => {
    stopProviders()
    update([])
    stop()
  }
}

/** Attach only to an interactive conversation. Providers send snapshots, never terminal output. */
export default function panel(pi: Host, read = mounted): void {
  let stop: (() => void) | undefined
  let place: Place | undefined
  pi.registerCommand?.(COMMAND, {
    description: USAGE,
    handler: async input => {
      await place?.request(input)
    },
  })
  pi.on('session_start', (_event, ctx) => {
    stop?.()
    place = ctx.mode === 'tui' ? new Place(ctx) : undefined
    stop = place ? start(pi, ctx, read, place) : undefined
  })
  pi.on('agent_settled', (_event, ctx) => {
    void place?.refresh(pi, ctx)
  })
  pi.on('session_shutdown', () => {
    stop?.()
    stop = undefined
    place = undefined
  })
}

panel satisfies (pi: ExtensionAPI) => void
