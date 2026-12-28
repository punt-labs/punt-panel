import type { On } from 'claude-code'

import { expect, mock, test } from 'claude-code/testing'

import { FakePanel, START, printed } from './panel'
import { BAND, presser } from './presser'

/** Biff's status file, its command and its server. */
class FakeBiff {
  isFileThere = true
  isListed = true
  isTaking = true
  lists = 0
  count = 1
  readonly calls: unknown[] = []
  readonly folders: unknown[] = []
  answer: 'ok' | 'error' | 'down' = 'ok'

  constructor(on: On) {
    on('session.id', () => ({ value: 'abc' }))
    on('session.root', () => ({ value: '/work' }))
    on('fs.read', () => {
      if (!this.isFileThere) throw new Error('ENOENT')

      return { value: JSON.stringify({ user: 'me', tty_name: 't', repo: 'r', count: this.count }) }
    })
    on('process.run', (_, e) => {
      this.lists += 1
      this.folders.push(e.init?.cwd)
      if (!this.isListed) throw new Error('biff is not installed')
      const me = { user: 'me', tty_name: 't', repo: 'r', biff_enabled: this.isTaking }

      return printed(JSON.stringify([me]))
    })
    on('mcp.call', (_, e) => {
      this.calls.push(e.args)
      if (this.answer === 'down') throw new Error('not connected')

      return { value: { content: [], isError: this.answer === 'error' } }
    })
  }
}

test('the online count keeps updating after the panel refuses a section', async ($, on) => {
  const clock = mock.clock(on)
  const panel = new FakePanel(on)
  const biff = new FakeBiff(on)
  panel.refusals = 2
  await $.session.start(START)
  await clock.advance(200_000)
  expect(biff.lists).toBeGreaterThan(2)
  expect(panel.lines).toEqual(['me:t', 'Wake on', '1 session online'])
})

test('sessions are counted where Claude Code started, wherever its shell went', async ($, on) => {
  const clock = mock.clock(on)
  new FakePanel(on)
  const biff = new FakeBiff(on)
  await $.session.start(START)
  await clock.advance(1)
  expect(biff.folders).toEqual(['/work'])
})

test('an unchanged section is sent only once', async ($, on) => {
  const clock = mock.clock(on)
  const panel = new FakePanel(on)
  new FakeBiff(on)
  await $.session.start(START)
  await clock.advance(1)
  const { puts } = panel
  await clock.advance(20_000)
  expect(panel.puts).toBe(puts)
})

test('a section the panel had no room for is sent again', async ($, on) => {
  const clock = mock.clock(on)
  const panel = new FakePanel(on)
  new FakeBiff(on)
  panel.isFull = true
  await $.session.start(START)
  await clock.advance(1)
  expect(panel.shown).toBeUndefined()
  panel.isFull = false
  await clock.advance(2000)
  expect(panel.lines[0]).toBe('me:t')
})

test('without a home folder Biff is unavailable', async ($, on) => {
  const clock = mock.clock(on)
  const panel = new FakePanel(on, false)
  const paths: string[] = []
  on('session.id', () => ({ value: 'abc' }))
  on('process.run', () => printed('[]'))
  on('fs.read', (_, e) => {
    paths.push(e.path)
    throw new Error('ENOENT')
  })
  await $.session.start(START)
  await clock.advance(1)
  expect(paths[0]).toBe('/.punt-labs/biff/unread/abc.json')
  expect(panel.shown).toBe('unavailable')
})

test('a missing mailbox is unavailable, and comes back after any wait', async ($, on) => {
  const clock = mock.clock(on)
  const panel = new FakePanel(on)
  const biff = new FakeBiff(on)
  biff.isFileThere = false
  await $.session.start(START)
  await clock.advance(300_000)
  expect(panel.shown).toBe('unavailable')
  biff.isFileThere = true
  await clock.advance(31_000)
  expect(panel.lines[0]).toBe('me:t')
})

test('the live setting wins when the session list arrives first', async ($, on) => {
  const clock = mock.clock(on)
  const panel = new FakePanel(on)
  const biff = new FakeBiff(on)
  biff.isFileThere = false
  biff.isTaking = false
  await $.session.start(START)
  await clock.advance(1)
  biff.isFileThere = true
  await clock.advance(5000)
  expect(panel.lines).toContain('Wake off')
})

test('a failed session list is asked for again after half a second', async ($, on) => {
  const clock = mock.clock(on)
  const panel = new FakePanel(on)
  const biff = new FakeBiff(on)
  biff.isListed = false
  await $.session.start(START)
  await clock.advance(1)
  biff.isListed = true
  await clock.advance(500)
  expect(panel.lines).toContain('1 session online')
})

test('without the biff command the count is left out', async ($, on) => {
  const clock = mock.clock(on)
  const panel = new FakePanel(on)
  const biff = new FakeBiff(on)
  biff.isListed = false
  await $.session.start(START)
  await clock.advance(1)
  expect(panel.lines).toEqual(['me:t', 'Wake on'])
})

test(
  'a press turns waking off and on, and a refusal changes nothing',
  { plugins: [presser] },
  async ($, on) => {
    const clock = mock.clock(on)
    const panel = new FakePanel(on)
    const biff = new FakeBiff(on)
    const toasts: unknown[] = []
    on('ui.toast', (_, e) => {
      toasts.push(e.text)

      return { value: undefined }
    })
    await $.session.start(START)
    await clock.advance(1)
    const ui = await $.ui.mount(BAND)
    const pressWake = async () => {
      await ui.press({ key: 'biff wake' })
      await clock.advance(1)
    }
    await pressWake()
    expect(panel.lines).toContain('Wake off')
    await pressWake()
    expect(panel.lines).toContain('Wake on')
    for (const answer of ['error', 'down'] as const) {
      biff.answer = answer
      await pressWake()
      expect(panel.lines).toContain('Wake on')
    }
    expect(biff.calls).toEqual([false, true, false, false].map(enabled => ({ enabled })))
    expect(toasts.length).toBe(2)
    await ui.unmount()
  },
)

test('a slow panel ends with the newest section', { plugins: [presser] }, async ($, on) => {
  const clock = mock.clock(on)
  const panel = new FakePanel(on)
  const biff = new FakeBiff(on)
  await $.session.start(START)
  await clock.advance(1)
  const ui = await $.ui.mount(BAND)
  const slow = Promise.withResolvers<undefined>()
  panel.slow = slow.promise
  biff.count = 2
  await clock.advance(2000)
  const press = ui.press({ key: 'biff wake' })
  await clock.advance(1)
  slow.resolve(undefined)
  await press
  await clock.advance(1)
  expect(panel.lines).toContain('Wake off')
  await ui.unmount()
})

test('a press on the unread row opens the inbox', { plugins: [presser] }, async ($, on) => {
  const clock = mock.clock(on)
  new FakePanel(on)
  const ran: string[] = []
  const toasts: unknown[] = []
  on('ui.toast', (_, e) => {
    toasts.push(e.text)

    return { value: undefined }
  })
  on('command.run', (_, e) => {
    ran.push(e.command)
    if (ran.length > 1) throw new Error('no such command')

    return { text: '' }
  })
  const ui = await $.ui.mount(BAND)
  await ui.press({ key: 'biff read' })
  await clock.advance(1)
  expect({ ran, toasts }).toEqual({ ran: ['biff:read'], toasts: [] })
  await ui.press({ key: 'biff read' })
  await clock.advance(1)
  expect(toasts).toEqual(['Could not open Biff mail. Run /biff:read.'])
  await ui.press({ key: 'biff other' })
  await clock.advance(1)
  expect(toasts.at(-1)).toBe('other not handled')
  await ui.unmount()
})
