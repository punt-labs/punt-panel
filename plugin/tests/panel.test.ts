import { expect, mock, test } from 'claude-code/testing'

import { TAKEN_COLUMNS } from '../hooks/theme'
import { Host, PANE, START, Store, ask, at, typed } from './host'
import { mute, tool } from './tool'

const FILL = typed('fill', 100, false)

test('one mod fills the sidebar and hears the press', { plugins: [tool] }, async ($, on) => {
  const clock = mock.clock(on)
  const host = new Host(on)
  expect((await $.command.run(FILL)).text).toBe('true false')

  const ui = await $.ui.mount(PANE)
  expect((await ui.find({ type: 'Text', text: /claude:tty31/ }))?.text).toBe(
    `• claude:tty31${' '.repeat(15)}2 unread`,
  )
  await ui.press({ key: 'biff:2:1' })
  await clock.advance(1)
  expect(host.toasts).toEqual(['heard read'])
  expect(await ui.find({ type: 'Text', text: /all read/ })).toBeDefined()
  await ui.unmount()
})

test('the same action works from the bar', { plugins: [tool] }, async ($, on) => {
  const clock = mock.clock(on)
  const host = new Host(on)
  await $.command.run(FILL)

  const ui = await $.ui.mount(at(100, false))
  expect((await ui.find({ type: 'Text', text: /Biff/ }))?.text).toBe('Biff 2 unread')
  await ui.press({ key: 'bar:biff' })
  await clock.advance(1)
  expect(host.toasts).toEqual(['heard read'])
  await ui.unmount()
})

test('a press that no tool answers is reported', { plugins: [mute] }, async ($, on) => {
  const clock = mock.clock(on)
  const host = new Host(on)
  await $.command.run(FILL)
  const ui = await $.ui.mount(at(100, false))
  await ui.press({ key: 'bar:mute' })
  await clock.advance(1)
  expect(host.toasts).toEqual(['mute did not answer. Try again in a moment.'])
  await ui.unmount()
})

test('folding hides the rows and is saved', { plugins: [tool] }, async ($, on) => {
  const clock = mock.clock(on)
  const store = new Store(on)
  await $.command.run(FILL)

  const ui = await $.ui.mount(PANE)
  await ui.press({ key: 'fold:biff' })
  await clock.advance(1)
  expect(await ui.find({ type: 'Text', text: /claude:tty31/ })).toBeUndefined()
  expect((await ui.find({ type: 'Text', text: /▶ Biff/ }))?.text).toBe('▶ Biff (2 unread)')
  expect(store.entries.get('folded')).toEqual(['biff'])
  await ui.press({ key: 'fold:biff' })
  await clock.advance(1)
  expect(store.entries.get('folded')).toEqual([])
  await ui.unmount()
})

test('a tool can say it is unavailable, and can leave', { plugins: [tool] }, async ($, on) => {
  mock.clock(on)
  const ui = await $.ui.mount(PANE)
  await $.command.run(typed('lose', 100))
  expect(await ui.find({ type: 'Text', text: /Unavailable. Reconnecting/ })).toBeDefined()
  await $.command.run(typed('clear', 100))
  expect(await ui.find({ type: 'Text', text: /Biff/ })).toBeUndefined()
  await ui.unmount()
})

test(
  'the bar separates tools, and a tool without an action cannot be pressed',
  { plugins: [tool] },
  async ($, on) => {
    mock.clock(on)
    await $.command.run(FILL)
    await $.command.run(typed('flood', 100))
    const ui = await $.ui.mount(at(100, false))
    expect((await ui.findAll({ type: 'Text', text: ' · ' })).length).toBeGreaterThan(0)
    expect(await ui.find({ key: 'bar:tool-0' })).toBeUndefined()
    await ui.unmount()
  },
)

test('a folded section with no tone keeps its summary', { plugins: [tool] }, async ($, on) => {
  mock.clock(on)
  new Store(on)
  await $.command.run(typed('flood', 100))
  const ui = await $.ui.mount(PANE)
  await ui.press({ key: 'fold:tool-0' })
  expect((await ui.find({ type: 'Text', text: /▶ tool-0/ }))?.text).toBe('▶ tool-0 (x)')
  await ui.unmount()
})

test('a full panel refuses another section and says why', { plugins: [tool] }, async $ => {
  expect((await $.command.run(typed('flood', 100))).text).toBe('the panel holds 12 sections')
})

test('the sidebar stays when docking narrows the conversation, and yields when the terminal shrinks', async ($, on) => {
  const clock = mock.clock(on)
  new Store(on)
  const host = new Host(on)
  const drawAt = async (columns: number) => {
    const ui = await $.ui.mount(at(columns))
    await clock.advance(1)
    await ui.unmount()
  }

  await $.session.start(START)
  await drawAt(130)
  expect(host.seen).toEqual(['open'])
  await drawAt(130 - TAKEN_COLUMNS)
  expect(host.seen).toEqual(['open'])
  await drawAt(120 - TAKEN_COLUMNS)
  expect(host.seen).toEqual(['open', 'close'])
})

test('a sidebar that Claude Code moves into the conversation gives way to the bar', async ($, on) => {
  const clock = mock.clock(on)
  new Store(on)
  const host = new Host(on)
  await $.session.start(START)
  const wide = await $.ui.mount(at(170))
  await clock.advance(1)
  await wide.unmount()
  const narrow = await $.ui.mount(at(100))
  const pane = await $.ui.mount({ ...PANE, props: { ...PANE.props, placement: 'inline' } })
  await clock.advance(1)
  expect(host.seen).toEqual(['open', 'close'])
  await pane.unmount()
  await narrow.unmount()
  // Docked again, it stays: what was seen of the last pane does not count.
  const again = await $.ui.mount(at(130))
  await clock.advance(1)
  await again.unmount()
  const docked = await $.ui.mount(at(130 - TAKEN_COLUMNS))
  await clock.advance(1)
  expect(host.seen).toEqual(['open', 'close', 'open'])
  await docked.unmount()
})

test('/punt-panel says what happened, and what is missing', async ($, on) => {
  const clock = mock.clock(on)
  const store = new Store(on, { sidebar: false })
  const host = new Host(on)
  await $.session.start(START)
  const say = async (word: string, columns: number, isFullscreen = true) =>
    (await $.command.run(ask(word, columns, isFullscreen))).text
  expect(await say('show', 100, false)).toContain('needs the fullscreen layout')
  expect(await say('show', 100)).toContain('wider than 120 columns')
  expect(await say('hide', 100)).toContain('/punt-panel show')
  expect(await say('hide', 100)).toBe('Sidebar is already hidden.')
  await clock.advance(1)
  expect(store.entries.get('sidebar')).toBe(false)
  const ui = await $.ui.mount(at(130))
  await clock.advance(1)
  host.isAsked = false
  expect(await say('show', 130)).toContain('as soon as Claude Code places it')
  await ui.unmount()
})

test('/punt-panel repeated changes nothing, and other words only explain it', async ($, on) => {
  const clock = mock.clock(on)
  const store = new Store(on)
  const host = new Host(on)
  await $.session.start(START)
  const ui = await $.ui.mount(at(170))
  await clock.advance(1)
  const say = async (word: string) => (await $.command.run(ask(word, 170))).text
  const usage = 'Use /punt-panel show or /punt-panel hide.'
  expect(await say(' Show ')).toBe('Sidebar is already shown.')
  expect(await say('')).toBe(`Sidebar is on. ${usage}`)
  expect(await say('toggle')).toBe(`Sidebar is on. ${usage}`)
  expect(host.seen).toEqual(['open'])
  expect(await say('hide')).toContain('Sidebar hidden.')
  expect(await say('hide')).toBe('Sidebar is already hidden.')
  expect(await say('')).toBe(`Sidebar is off. ${usage}`)
  await clock.advance(1)
  expect(host.seen).toEqual(['open', 'close'])
  expect(store.entries.get('sidebar')).toBe(false)
  await ui.unmount()
})

test('the foot shows the folder and branch, with or without git', async ($, on) => {
  const clock = mock.clock(on)
  new Store(on)
  const host = new Host(on)
  const ui = await $.ui.mount(PANE)
  await $.session.start(START)
  expect(await ui.find({ type: 'Text', text: '~/work:main' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: 'work' })).toBeDefined()
  host.branch = undefined
  host.cwd = '/srv/app'
  await clock.advance(5000)
  expect(await ui.find({ type: 'Text', text: '/srv/app' })).toBeDefined()
  await ui.unmount()
})
