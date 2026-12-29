import { expect, test } from 'claude-code/testing'

import { BiffStatus } from '../hooks/status'

const BOX = { repo: 'r', user: 'claude', tty: 'tty31', count: 2, isTaking: true }
const ME = { repo: 'r', user: 'claude', tty: 'tty31', isTaking: true }
const NOON = new Date(2026, 0, 1, 12, 5)

test('unread mail is a warning in the row and the summary', () => {
  const status = new BiffStatus()
  status.hearMailbox(BOX)
  status.hearSessions([ME, { ...ME, tty: 'tty2' }], NOON, status.changes)
  const section = status.section()
  expect(section?.summary).toEqual({ text: '2 unread · wake', tone: 'warning' })
  expect(section?.rows.map(row => row.left.text)).toEqual([
    'claude:tty31',
    'Wake on',
    '2 sessions online',
  ])
  expect(section?.rows[1]?.right?.text).toBe('/biff:wake')
  expect(section?.rows[2]?.right?.text).toBe('12:05')
})

test('unread mail is still a warning while it does not wake the session', () => {
  const status = new BiffStatus()
  status.hearMailbox({ ...BOX, isTaking: false })
  expect(status.section()?.summary).toEqual({ text: '2 unread', tone: 'warning' })
})

test('a count without a time replaces both the old count and its clock', () => {
  const status = new BiffStatus()
  status.hearMailbox(BOX)
  status.hearCount(22, NOON)
  status.hearCount(23)
  expect(status.section()?.rows[2]).toEqual({ left: { text: '23 sessions online', tone: 'muted' } })
  status.hearSessions([ME], NOON, status.changes)
  expect(status.section()?.rows[2]?.right?.text).toBe('12:05')
})

test('an empty inbox is quiet', () => {
  const status = new BiffStatus()
  status.hearMailbox({ ...BOX, count: 0 })
  expect(status.section()?.summary).toEqual({ text: '0 unread · wake', tone: 'muted' })
})

test('the setting comes from this session in the list, not from another repo', () => {
  const status = new BiffStatus()
  status.hearMailbox(BOX)
  status.hearSessions(
    [
      { ...ME, repo: 'x' },
      { ...ME, isTaking: false },
    ],
    NOON,
    status.changes,
  )
  expect(status.isTaking).toBe(false)
})

test('a list asked for before a press does not undo the press', () => {
  const status = new BiffStatus()
  status.hearMailbox(BOX)
  const asOf = status.changes
  status.setTaking(false)
  status.hearSessions([ME], NOON, asOf)
  expect(status.isTaking).toBe(false)
  status.hearSessions([ME], NOON, status.changes)
  expect(status.isTaking).toBe(true)
})

test('without a mailbox there is nothing to show', () => {
  const status = new BiffStatus()
  expect(status.section()).toBeUndefined()
  expect(status.isTaking).toBe(true)
  status.hearMailbox({ ...BOX, tty: '' })
  status.hearSessions([ME], NOON, status.changes)
  expect(status.section()?.rows.map(row => row.left.text)).toEqual([
    'claude',
    'Wake on',
    '1 session online',
  ])
  status.loseSessions()
  expect(status.section()?.rows.length).toBe(2)
})
