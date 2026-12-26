import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

import { nameOf } from '../hooks/facts'
import { Host, PANE, START, Store } from './host'

/** The MCP servers Claude Code reports. */
function connect(on: On, names: readonly string[]): void {
  on('state.get', { plugin: 'engine', key: 'servers' }, () => ({
    value: { value: names.map(name => ({ name, state: 'connected' as const })), version: 1 },
  }))
}

test('the heading is the title, or the folder, or the program', () => {
  expect(nameOf({ title: 'Fix login', place: '~/work:main' })).toBe('Fix login')
  expect(nameOf({ title: '', place: '~/work:main' })).toBe('work')
  expect(nameOf({ title: '', place: '' })).toBe('Claude Code')
})

test('the title follows the session', async ($, on) => {
  mock.clock(on)
  new Store(on)
  new Host(on)
  const ui = await $.ui.mount(PANE)
  await $.classic.SessionStart({ source: 'startup', session_title: 'First' })
  expect(await ui.find({ type: 'Text', text: 'First' })).toBeDefined()
  await $.classic.UserPromptSubmit({ prompt: 'hi', session_title: 'Second' })
  expect(await ui.find({ type: 'Text', text: 'Second' })).toBeDefined()
  await $.classic.UserPromptSubmit({ prompt: 'hi' })
  expect(await ui.find({ type: 'Text', text: 'Second' })).toBeDefined()
  await ui.unmount()
})

test('tokens, share and cost follow the turn', async ($, on) => {
  mock.clock(on)
  new Host(on)
  const ui = await $.ui.mount(PANE)
  expect(await ui.find({ type: 'Text', text: '0 tokens' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /spent/ })).toBeUndefined()
  await $.session.measure({
    context: { window: 200_000, tokens: 12_345, percent: 6 },
    cost: { usd: 1.5 },
    rateLimits: [],
    changed: ['context', 'cost'],
  })
  expect(await ui.find({ type: 'Text', text: '12,345 tokens' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: '6% used' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: '$1.50 spent' })).toBeDefined()
  await ui.unmount()
})

test('a folder outside Git shows no branch', async ($, on) => {
  mock.clock(on)
  new Store(on)
  const host = new Host(on)
  host.gitExit = 128
  const ui = await $.ui.mount(PANE)
  await $.session.start(START)
  expect((await ui.find({ type: 'Text', text: /~/ }))?.text).toBe('~/work')
  await ui.unmount()
})

test('up to two MCP servers do not fold; more do', async ($, on) => {
  mock.clock(on)
  connect(on, ['a', 'b'])
  const ui = await $.ui.mount(PANE)
  expect(await ui.find({ type: 'Text', text: /MCP/ })).toBeDefined()
  expect(await ui.find({ key: 'fold:mcp' })).toBeUndefined()
  await ui.unmount()
})

test('three MCP servers fold', async ($, on) => {
  mock.clock(on)
  connect(on, ['a', 'b', 'c'])
  const ui = await $.ui.mount(PANE)
  expect(await ui.find({ key: 'fold:mcp' })).toBeDefined()
  await ui.unmount()
})
