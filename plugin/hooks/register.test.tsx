import { expect, mock, test } from 'claude-code/testing'
import type { Plugin } from 'claude-code/testing'

import { TAKEN_COLUMNS } from './layout'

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

const BAR = {
  plugin: 'punt-panel',
  surface: 'terminal',
  component: 'AbovePrompt',
  viewport: { columns: 100, rows: 40, isFullscreen: false },
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 10,
    bodyColumns: 95,
    scroll: { offset: 0, bodyRows: 10 },
    view: {},
  },
} as const

const FILL = {
  command: 'fill',
  args: '',
  origin: { kind: 'composer' },
  presentation: { isFullscreen: false, columns: 100 },
} as const

/** A separate mod, as Biff is: it knows only `$.panel` and `panel.press`. */
const tool: Plugin = {
  name: 'some-tool',
  register(on) {
    on('command.run', { command: 'fill' }, async $ => {
      const { isShown } = await $.panel.put({
        id: 'biff',
        title: 'Biff',
        action: 'read',
        summary: { text: '2 unread', tone: 'warning' },
        rows: [{ left: { text: 'claude:tty31' }, right: { text: '2 unread' }, action: 'read' }],
      })
      const bad = await $.panel.put({
        id: 'Not Good',
        title: 'x',
        summary: { text: '' },
        rows: [],
      })

      return { text: `${isShown} ${bad.isShown}` }
    })
    on('panel.press', { section: 'biff' }, async ($, e) => {
      $.ui.toast(`heard ${e.action}`)
      await $.panel.put({
        id: 'biff',
        title: 'Biff',
        summary: { text: '0 unread', tone: 'muted' },
        rows: [{ left: { text: 'all read' } }],
      })

      return { value: { isHandled: true } }
    })
  },
}

test('one mod fills the sidebar and hears the press', { plugins: [tool] }, async ($, on) => {
  const clock = mock.clock(on)
  const toasts: unknown[] = []
  on('ui.toast', (_, e) => {
    toasts.push(e.text)
    return { value: undefined }
  })
  expect((await $.command.run(FILL)).text).toBe('true false')

  const ui = await $.ui.mount(PANE)
  expect((await ui.find({ type: 'Text', text: /claude:tty31/ }))?.text).toBe(
    'claude:tty31' + ' '.repeat(17) + '2 unread',
  )
  await ui.press({ key: 'biff:0' })
  await clock.advance(1)
  expect(toasts).toEqual(['heard read'])
  expect(await ui.find({ type: 'Text', text: /all read/ })).toBeDefined()
  await ui.unmount()
})

test('the same action works from the bar', { plugins: [tool] }, async ($, on) => {
  const clock = mock.clock(on)
  const toasts: unknown[] = []
  on('ui.toast', (_, e) => {
    toasts.push(e.text)
    return { value: undefined }
  })
  on('ui.panes', () => ({ value: [] }))
  await $.command.run(FILL)

  const ui = await $.ui.mount(BAR)
  expect((await ui.find({ type: 'Text', text: /Biff/ }))?.text).toBe('Biff 2 unread')
  await ui.press({ key: 'bar:biff' })
  await clock.advance(1)
  expect(toasts).toEqual(['heard read'])
  await ui.unmount()
})

test(
  'folding hides the rows, shows the summary and is saved',
  { plugins: [tool] },
  async ($, on) => {
    const saved: unknown[] = []
    on('store.get', (_, e) =>
      e.isVersioned ? { value: saved.at(-1), version: saved.length } : { value: saved.at(-1) },
    )
    on('store.set', (_, e) => {
      saved.push(e.value)
      return { value: { isSet: true, version: saved.length } }
    })
    await $.command.run(FILL)

    const ui = await $.ui.mount(PANE)
    await ui.press({ key: 'fold:biff' })
    expect(await ui.find({ type: 'Text', text: /claude:tty31/ })).toBeUndefined()
    expect((await ui.find({ type: 'Text', text: /▶ Biff/ }))?.text).toBe('▶ Biff (2 unread)')
    await ui.press({ key: 'fold:biff' })
    expect(saved).toEqual([['biff'], []])
    await ui.unmount()
  },
)

for (const isOn of [true, false]) {
  test(`a sidebar left ${isOn ? 'on' : 'off'} is ${isOn ? 'on' : 'off'} after a restart`, async ($, on) => {
    const clock = mock.clock(on)
    mock.store(on, { sidebar: isOn })
    mock.env(on, { HOME: '/home/me' })
    const opened: string[] = []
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
    on('ui.panes', () => ({ value: [] }))
    on('ui.open', (_, e) => {
      opened.push(e.id)
      return { value: { isPlaced: true } }
    })

    // The band is drawn before the session starts, as in a real launch.
    const ui = await $.ui.mount({
      ...BAR,
      viewport: { columns: 170, rows: 45, isFullscreen: true },
    })
    await clock.advance(1)
    expect(opened).toEqual([])
    await $.session.start({ cwd: '/home/me/work', surface: 'terminal', isInteractive: true })
    await clock.advance(1)
    expect(opened).toEqual(isOn ? ['punt-panel'] : [])
    await ui.unmount()
  })
}

test('the sidebar stays when docking it narrows the conversation, and yields when the terminal shrinks', async ($, on) => {
  const clock = mock.clock(on)
  mock.store(on)
  mock.env(on, { HOME: '/home/me' })
  let isOpen = false
  const seen: string[] = []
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
  on('ui.panes', () => ({
    value: isOpen
      ? [{ id: 'punt-panel', title: '', isShown: true, isFocused: false, isPlaced: true }]
      : [],
  }))
  on('ui.open', () => {
    isOpen = true
    seen.push('open')
    return { value: { isPlaced: true } }
  })
  on('ui.close', () => {
    isOpen = false
    seen.push('close')
    return { value: undefined }
  })
  const drawAt = async (columns: number) => {
    const ui = await $.ui.mount({ ...BAR, viewport: { columns, rows: 45, isFullscreen: true } })
    await clock.advance(1)
    await ui.unmount()
  }

  await $.session.start({ cwd: '/home/me/work', surface: 'terminal', isInteractive: true })
  await drawAt(130)
  expect(seen).toEqual(['open'])
  await drawAt(130 - TAKEN_COLUMNS)
  expect(seen).toEqual(['open'])
  await drawAt(120 - TAKEN_COLUMNS)
  expect(seen).toEqual(['open', 'close'])
})
