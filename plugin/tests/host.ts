import type { On } from 'claude-code'

import { mock } from 'claude-code/testing'

/** A session as Claude Code starts one in a terminal. */
export const START = { cwd: '/home/me/work', surface: 'terminal', isInteractive: true } as const

/** The sidebar, as Claude Code asks for its drawing. */
export const PANE = {
  plugin: 'punt-panel',
  surface: 'terminal',
  component: 'Pane',
  requestId: 'punt-panel',
  props: {
    title: 'Punt Labs',
    isFocused: false,
    bodyColumns: 41,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 40 },
    view: {},
  },
} as const

/** The band above the prompt, in a terminal of this width. */
export const at = (columns: number, isFullscreen = true) =>
  ({
    plugin: 'punt-panel',
    surface: 'terminal',
    component: 'AbovePrompt',
    viewport: { columns, rows: 45, isFullscreen },
    props: {
      hasSurvey: false,
      isCollapsed: false,
      isWorking: false,
      maxRows: 10,
      bodyColumns: 95,
      scroll: { offset: 0, bodyRows: 10 },
      view: {},
    },
  }) as const

/** A command typed by the person. */
export const typed = (command: string, columns: number, isFullscreen = true) =>
  ({
    command,
    args: '',
    origin: { kind: 'composer' },
    presentation: { isFullscreen, columns },
  }) as const

/** `/punt-panel` typed by the person, with this after it. */
export const ask = (args: string, columns: number, isFullscreen = true) =>
  ({
    ...typed('punt-panel', columns, isFullscreen),
    args,
  }) as const

/** A saved-choice store that can fail, and that another session can write to. */
export class Store {
  readonly entries = new Map<string, unknown>()
  readonly versions = new Map<string, number>()
  isReadable = true
  isWritable = true
  /** While set, reads and writes of this key wait. */
  held: { key: string; until: Promise<void> } | undefined
  /** Runs once, after the next versioned read. */
  afterRead: (() => void) | undefined
  /** How many writes were tried. */
  writes = 0

  constructor(on: On, start: Record<string, unknown> = {}) {
    for (const [key, value] of Object.entries(start)) this.write(key, value)
    on('store.get', async (_, e) => {
      if (this.held?.key === e.key) await this.held.until
      if (!this.isReadable) throw new Error('store busy')
      const value = this.entries.get(e.key)

      const version = this.versions.get(e.key) ?? 0
      if (!e.isVersioned) return { value }
      this.afterRead?.()
      this.afterRead = undefined

      return { value, version }
    })
    on('store.set', async (_, e) => {
      this.writes += 1
      if (this.held?.key === e.key) await this.held.until
      if (!this.isWritable) throw new Error('disk full')
      const version = this.versions.get(e.key) ?? 0
      if (e.ifVersion !== undefined && e.ifVersion !== version) {
        return { value: { isSet: false, version } }
      }
      this.write(e.key, e.value)

      return {
        value: e.ifVersion === undefined ? undefined : { isSet: true, version: version + 1 },
      }
    })
  }

  write(key: string, value: unknown): void {
    this.entries.set(key, value)
    this.versions.set(key, (this.versions.get(key) ?? 0) + 1)
  }
}

/** Holds up this key's reads and writes until the function returned is called. */
export function hold(store: Store, key: string): () => void {
  const opened: PromiseWithResolvers<void> = Promise.withResolvers()
  store.held = { key, until: opened.promise }

  return () => {
    store.held = undefined
    opened.resolve()
  }
}

/** What a finished command reports. */
const finished = (stdout: string, exitCode = 0) =>
  ({
    value: { exitCode, stdout, stderr: '', isStdoutTruncated: false, isStderrTruncated: false },
  }) as const

/** Claude Code with room for one pane. `isAsked` says whether an open is placed. */
export class Host {
  isOpen = false
  isPlaced = false
  isAsked = true
  failures = 0
  branch: string | undefined = 'main'
  gitExit = 0
  isPlaceKnown = true
  /** While set, opening the sidebar waits for it. */
  opening: Promise<void> | undefined
  /** How many times adding `/punt-panel` fails. */
  commandFailures = 0
  readonly logs: string[] = []
  cwd = '/home/me/work'
  /** The `/config` theme. While undefined, the settings cannot be read. */
  theme: string | undefined = 'dark'
  /** A theme just set. As in Claude Code, the settings list the old one a moment longer. */
  #newTheme: string | undefined
  /** Whether the settings refuse a new theme. */
  isThemeLocked = false
  /** The background of each opened sidebar. */
  readonly backgrounds: (string | undefined)[] = []
  /** The title records in each transcript, by its path. */
  readonly transcripts = new Map<string, string>()
  transcriptPath = '/first.jsonl'
  /** While set, reading this transcript waits. */
  slow: { path: string; until: Promise<void> } | undefined
  readonly seen: string[] = []
  readonly toasts: string[] = []

  constructor(on: On) {
    mock.env(on, { HOME: '/home/me' })
    this.#answerSession(on)
    this.#answerPanes(on)
    this.#answerSettings(on)
  }

  #answerSettings(on: On): void {
    on('config.list', () => {
      if (this.theme === undefined) throw new Error('host busy')
      const provider = { plugin: 'engine', tier: 'core' } as const
      const row = { label: 'Theme', kind: 'choice', provider, isLocked: false } as const
      const value = [{ ...row, key: 'theme', value: this.theme }]
      this.theme = this.#newTheme ?? this.theme
      this.#newTheme = undefined

      return { value }
    })
    on('config.set', (_, e) => {
      if (this.isThemeLocked) return { deny: 'the theme stays' }
      this.#newTheme = String(e.value)

      return { value: e.value }
    })
  }

  #answerSession(on: On): void {
    on('ui.toast', (_, e) => {
      this.toasts.push(e.text)

      return { value: undefined }
    })
    on('ui.log', (_, e) => {
      this.logs.push(e.text)

      return { value: undefined }
    })
    on('command.register', () => {
      if (this.commandFailures > 0) {
        this.commandFailures -= 1
        throw new Error('name taken')
      }

      return { value: { command: 'punt-panel' } }
    })
    on('session.start', (_, e) => ({ cwd: e.cwd }))
    on('session.measure', (_, e) => ({ changed: e.changed }))
    on('session.info', () => ({ value: { transcriptPath: this.transcriptPath } }))
    on('session.cwd', () => {
      if (!this.isPlaceKnown) throw new Error('host busy')

      return { value: this.cwd }
    })
    on('session.usage', () => ({ value: { startedAt: 0, context: { window: 1 }, rateLimits: [] } }))
    on('process.run', async (_, e) => {
      if (e.argv[0] === 'sh') {
        const path = e.argv.at(-2) ?? ''
        const records = this.transcripts.get(path) ?? ''
        if (this.slow?.path === path) await this.slow.until

        return finished(records)
      }
      if (this.branch === undefined) throw new Error('git is not installed')

      return finished(this.branch, this.gitExit)
    })
  }

  #answerPanes(on: On): void {
    on('ui.panes', () => {
      if (this.failures > 0) {
        this.failures -= 1
        throw new Error('host busy')
      }
      const { isPlaced } = this
      const pane = { id: 'punt-panel', title: '', isShown: isPlaced, isFocused: false, isPlaced }

      return { value: this.isOpen ? [pane] : [] }
    })
    on('ui.open', async (_, e) => {
      await this.opening
      this.isOpen = true
      this.isPlaced = this.isAsked
      this.seen.push('open')
      this.backgrounds.push(e.backgroundColor)

      return {
        value: this.isAsked ? { isPlaced: true } : { isPlaced: false, reason: 'too narrow' },
      }
    })
    on('ui.close', () => {
      this.isOpen = false
      this.isPlaced = false
      this.seen.push('close')

      return { value: undefined }
    })
  }
}
