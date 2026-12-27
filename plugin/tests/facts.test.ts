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
  expect(nameOf({ title: 'Fix login', folder: '~/work', branch: 'main' })).toBe('Fix login')
  expect(nameOf({ title: '', folder: '~/work', branch: 'feat/sidebar' })).toBe('work')
  expect(nameOf({ title: '', folder: '~/a:b', branch: '' })).toBe('a:b')
  expect(nameOf({ title: '', folder: '', branch: '' })).toBe('Claude Code')
})

test('a branch with a slash shows at the foot, not in the heading', async ($, on) => {
  mock.clock(on)
  new Store(on)
  const host = new Host(on)
  host.branch = 'feat/sidebar'
  await $.session.start(START)
  const ui = await $.ui.mount(PANE)
  expect(await ui.find({ type: 'Text', text: /^work$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: '~/work:feat/sidebar' })).toBeDefined()
  await ui.unmount()
})

test('a folder that cannot be read keeps the last one, and is logged once', async ($, on) => {
  const clock = mock.clock(on)
  new Store(on)
  const host = new Host(on)
  await $.session.start(START)
  host.isPlaceKnown = false
  await clock.advance(20_000)
  expect(host.logs.length).toBe(1)
  const ui = await $.ui.mount(PANE)
  expect(await ui.find({ type: 'Text', text: '~/work:main' })).toBeDefined()
  host.isPlaceKnown = true
  host.cwd = '/home/me/other'
  await clock.advance(5000)
  expect(await ui.find({ type: 'Text', text: '~/other:main' })).toBeDefined()
  await ui.unmount()
})

test('the title follows the session, and is kept while its record is out of reach', async ($, on) => {
  const clock = mock.clock(on)
  new Store(on)
  const host = new Host(on)
  const name = (customTitle: string) => {
    host.transcripts.set('/first.jsonl', JSON.stringify({ type: 'custom-title', customTitle }))
  }
  name('First')
  await $.session.start(START)
  const ui = await $.ui.mount(PANE)
  const shows = async (text: string) => {
    await clock.advance(5000)
    expect(await ui.find({ type: 'Text', text })).toBeDefined()
  }
  await shows('First')
  name('Renamed')
  await shows('Renamed')
  host.transcripts.clear()
  await shows('Renamed')
  host.transcriptPath = '/second.jsonl'
  await shows('work')
  await ui.unmount()
})

test('a slow read of the last session does not replace the title of this one', async ($, on) => {
  const clock = mock.clock(on)
  new Store(on)
  const host = new Host(on)
  await $.session.start(START)
  host.transcripts.set('/first.jsonl', '{"type":"ai-title","aiTitle":"Old"}')
  host.transcripts.set('/second.jsonl', '{"type":"ai-title","aiTitle":"New"}')
  const opened: PromiseWithResolvers<void> = Promise.withResolvers()
  host.slow = { path: '/first.jsonl', until: opened.promise }
  await clock.advance(5000)
  host.transcriptPath = '/second.jsonl'
  await clock.advance(5000)
  opened.resolve()
  await clock.advance(1)
  const ui = await $.ui.mount(PANE)
  expect(await ui.find({ type: 'Text', text: 'New' })).toBeDefined()
  await ui.unmount()
})

test('a title that cannot be read leaves the last one', async ($, on) => {
  const clock = mock.clock(on)
  new Store(on)
  const host = new Host(on)
  host.transcripts.set('/first.jsonl', '{"type":"ai-title","aiTitle":"Fix login"}')
  await $.session.start(START)
  host.transcripts.set('/first.jsonl', '{"type":"ai-title",')
  await clock.advance(5000)
  const ui = await $.ui.mount(PANE)
  expect(await ui.find({ type: 'Text', text: 'Fix login' })).toBeDefined()
  expect(host.logs.length).toBe(1)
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
