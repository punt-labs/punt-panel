import { expect, test } from 'claude-code/testing'

import { biffSection, parseMailbox, retryDelay, takesMessages } from './section'

const box = { repo: 'r', user: 'claude', tty_name: 'tty31', count: 2, biff_enabled: true }

test('unread mail is a warning in the row and the summary', () => {
  const section = biffSection(box, { online: 22, at: '11:50' })
  expect(section.summary).toEqual({ text: '2 unread', tone: 'warning' })
  expect(section.rows[0]?.left.text).toBe('claude:tty31')
  expect(section.rows[2]?.left.text).toBe('22 sessions online')
})

test('unread mail is quiet while messages are off, and says so', () => {
  const section = biffSection({ ...box, biff_enabled: false }, undefined)
  expect(section.summary).toEqual({ text: '2 unread · mesg off', tone: 'muted' })
})

test('the message setting comes from this session in the list', () => {
  const mine = { user: 'claude', tty_name: 'tty31', repo: 'r', biff_enabled: false }
  expect(takesMessages([{ ...mine, repo: 'other', biff_enabled: true }, mine], box)).toBe(false)
  expect(takesMessages([], box)).toBeUndefined()
})

test('an unreachable Biff says it is reconnecting', () => {
  expect(biffSection(undefined, undefined).rows[0]?.left.text).toContain('Reconnecting')
})

test('retries slow to 30 seconds and never beyond', () => {
  expect([1, 2, 3, 7, 50].map(retryDelay)).toEqual([500, 1000, 2000, 30_000, 30_000])
})

test('a file that is not a mailbox is refused', () => {
  expect(() => parseMailbox('{}')).toThrow()
  expect(() => parseMailbox('null')).toThrow()
})
