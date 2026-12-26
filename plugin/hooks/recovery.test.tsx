import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { Plugin } from 'claude-code/testing'

const at = (columns: number) =>
  ({
    plugin: 'punt-panel',
    surface: 'terminal',
    component: 'AbovePrompt',
    viewport: { columns, rows: 45, isFullscreen: true },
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

const PANE = {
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

const run = (command: string, columns: number) =>
  ({
    command,
    args: '',
    origin: { kind: 'composer' },
    presentation: { isFullscreen: true, columns },
  }) as const

const START = { cwd: '/home/me/work', surface: 'terminal', isInteractive: true } as const

/** A saved-choice store that can fail, and that another session can write to. */
class Store {
  readonly entries = new Map<string, unknown>()
  readonly versions = new Map<string, number>()
  isReadable = true
  isWritable = true

  constructor(on: On, start: Record<string, unknown> = {}) {
    for (const [key, value] of Object.entries(start)) this.write(key, value)
    on('store.get', (_, e) => {
      if (!this.isReadable) throw new Error('store busy')
      const value = this.entries.get(e.key)

      return e.isVersioned ? { value, version: this.versions.get(e.key) ?? 0 } : { value }
    })
    on('store.set', (_, e) => {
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

/** Claude Code with room for one pane. `isAsked` says whether an open is placed. */
class Host {
  isOpen = false
  isPlaced = false
  isAsked = true
  failures = 0
  readonly seen: string[] = []

  constructor(on: On) {
    mock.env(on, { HOME: '/home/me' })
    on('ui.toast', () => ({ value: undefined }))
    on('command.register', () => ({ value: { command: 'panel' } }))
    on('session.start', (_, e) => ({ cwd: e.cwd }))
    on('session.cwd', () => ({ value: '/home/me/work' }))
    on('session.usage', () => ({ value: { startedAt: 0, context: { window: 1 }, rateLimits: [] } }))
    on('process.run', () => ({
      value: {
        exitCode: 0,
        stdout: 'main',
        stderr: '',
        isStdoutTruncated: false,
        isStderrTruncated: false,
      },
    }))
    on('ui.panes', () => {
      if (this.failures > 0) {
        this.failures -= 1
        throw new Error('host busy')
      }
      const { isPlaced } = this

      return {
        value: this.isOpen
          ? [{ id: 'punt-panel', title: '', isShown: isPlaced, isFocused: false, isPlaced }]
          : [],
      }
    })
    on('ui.open', () => {
      this.isOpen = true
      this.isPlaced = this.isAsked
      this.seen.push('open')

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

const filler: Plugin = {
  name: 'some-tool',
  register(on) {
    on('command.run', { command: 'fill' }, async $ => {
      await $.panel.put({ id: 'biff', title: 'Biff', summary: { text: 'x' }, rows: [] })

      return { text: '' }
    })
  },
}

test('/panel shows a sidebar that Claude Code would not place unasked', async ($, on) => {
  const clock = mock.clock(on)
  new Store(on)
  const host = new Host(on)
  host.isAsked = false
  await $.session.start(START)
  const ui = await $.ui.mount(at(130))
  await clock.advance(1)
  expect(host.isPlaced).toBe(false)
  host.isAsked = true
  expect((await $.command.run(run('panel', 130))).text).toBe('Sidebar shown.')
  await ui.unmount()
})

test('a failed read of the saved choice is retried and never undoes "off"', async ($, on) => {
  const clock = mock.clock(on)
  const store = new Store(on, { sidebar: false })
  const host = new Host(on)
  store.isReadable = false
  const ui = await $.ui.mount(at(170))
  await $.session.start(START)
  await clock.advance(60_000)
  expect(host.seen).toEqual([])
  store.write('sidebar', true)
  store.isReadable = true
  await clock.advance(31_000)
  expect(host.seen).toEqual(['open'])
  await ui.unmount()
})

test('/panel turns the sidebar off, and on again, where it cannot show', async ($, on) => {
  const clock = mock.clock(on)
  const store = new Store(on, { sidebar: true })
  new Host(on)
  const ui = await $.ui.mount(at(100))
  await $.session.start(START)
  await $.command.run(run('panel', 100))
  await clock.advance(1)
  expect(store.entries.get('sidebar')).toBe(false)
  await $.command.run(run('panel', 100))
  await clock.advance(1)
  expect(store.entries.get('sidebar')).toBe(true)
  await ui.unmount()
})

test('a reload while a save is failing keeps the choice, and saves it later', async ($, on) => {
  const clock = mock.clock(on)
  const store = new Store(on, { sidebar: true })
  const host = new Host(on)
  const ui = await $.ui.mount(at(170))
  await $.session.start(START)
  await clock.advance(1)
  store.isWritable = false
  await $.command.run(run('panel', 170))
  expect(host.isOpen).toBe(false)
  await $.session.start(START)
  await clock.advance(1)
  expect(host.isOpen).toBe(false)
  store.isWritable = true
  await clock.advance(31_000)
  expect(store.entries.get('sidebar')).toBe(false)
  await ui.unmount()
})

test('a reload leaves an open sidebar alone until the width is known', async ($, on) => {
  mock.clock(on)
  new Store(on)
  const host = new Host(on)
  host.isOpen = true
  host.isPlaced = true
  await $.session.start(START)
  expect(host.seen).toEqual([])
})

test('a failed call to Claude Code is tried again', async ($, on) => {
  const clock = mock.clock(on)
  new Store(on)
  const host = new Host(on)
  await $.session.start(START)
  host.failures = 3
  const ui = await $.ui.mount(at(170))
  await clock.advance(1)
  expect(host.seen).toEqual([])
  await clock.advance(10_000)
  expect(host.seen).toEqual(['open'])
  await ui.unmount()
})

test('a fold keeps the folds another session saved', { plugins: [filler] }, async ($, on) => {
  const clock = mock.clock(on)
  const store = new Store(on)
  new Host(on)
  await $.session.start(START)
  store.write('folded', ['lux'])
  await $.command.run(run('fill', 170))
  const ui = await $.ui.mount(PANE)
  await ui.press({ key: 'fold:biff' })
  await clock.advance(1)
  expect(store.entries.get('folded')).toEqual(['lux', 'biff'])
  await ui.unmount()
})
