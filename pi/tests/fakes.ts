import type { Component } from '@earendil-works/pi-tui'

import { Container } from '@earendil-works/pi-tui'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before } from 'node:test'

import type { PanelSection } from '../../plugin/types'
import type { Widget } from '../dock'
import type { Host } from '../index'

// Pi's saved choices belong to the person, never to a test process.
const escape = '\u{1B}'
const environment = process.env
const agent = mkdtempSync(join(tmpdir(), 'panel-agent-'))
before(() => {
  process.env = { ...environment, PI_CODING_AGENT_DIR: agent }
})
after(() => {
  process.env = environment
  rmSync(agent, { force: true, recursive: true })
})

/** Deliberately reversed: the panel, not the sender, controls order. */
export const samples: PanelSection[] = [
  {
    id: 'lux',
    title: 'Lux',
    summary: { text: '2 scenes', tone: 'success' },
    rows: [
      { left: { text: 'Connected', bold: true }, dot: 'success' },
      { left: { text: 'Wake off', tone: 'muted' }, right: { text: '/lux:wake', tone: 'muted' } },
      { left: { text: '2 scenes', tone: 'muted' } },
      { left: { text: 'Three in a Row' } },
      { left: { text: 'Build results' } },
    ],
  },
  {
    id: 'biff',
    title: 'Biff',
    summary: { text: '2 unread', tone: 'warning' },
    rows: [{ left: { text: 'pi:demo' }, right: { text: '2 unread', tone: 'warning' } }],
  },
]

/** Only the layout operations used by the panel. */
export class Screen {
  mode: 'regular' | 'fullscreen' = 'fullscreen'
  terminal = { columns: 144, rows: 28 }
  readonly chat = new Container()
  root: Component = this.chat
  getMountedRoots(): readonly Component[] {
    return [this.root]
  }
  setLayoutRoot(next: Component): void {
    this.root = next
  }
}

/** A private event bus and the one widget above this editor. */
export class Session implements Host {
  readonly screen = new Screen()
  readonly notices: string[] = []
  readonly callbacks = new Map<string, Parameters<Host['on']>[1]>()
  readonly listeners = new Map<string, (message: unknown) => void>()
  readonly events = {
    on: (name: string, callback: (message: unknown) => void): (() => void) => {
      this.listeners.set(name, callback)
      return () => this.listeners.delete(name)
    },
    emit: (name: string, message: unknown): void => {
      this.listeners.get(name)?.(message)
    },
  }
  info: object = {}
  theme = {
    name: 'dark',
    getFgAnsi: (role: string): string => (role === 'text' ? `${escape}[30m` : `${escape}[32m`),
    getBgAnsi: (): string => `${escape}[47m`,
  }
  widget: Widget | undefined
  on(name: string, callback: Parameters<Host['on']>[1]): void {
    this.callbacks.set(name, callback)
  }
  run(event = 'session_start', mode = 'tui'): void {
    const currentTheme = (): Session['theme'] => this.theme
    this.callbacks.get(event)?.(
      {},
      {
        mode,
        sessionManager: { getSessionId: () => 'local' },
        ...this.info,
        ui: {
          get theme() {
            return currentTheme()
          },
          notify: (text: string): void => {
            this.notices.push(text)
          },
          setWidget: (_key, factory): void => {
            this.widget?.dispose()
            this.widget = factory?.(this.screen)
          },
        },
      },
    )
  }
  publish(): void {
    for (const section of samples) {
      this.events.emit('punt-panel:section', { session: 'local', section })
    }
  }
}
