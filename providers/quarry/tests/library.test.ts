import { expect, test } from 'claude-code/testing'

import type { Library } from '../hooks/library'

import {
  covering,
  parseAgent,
  parseCollection,
  parseIsOn,
  parseMemory,
  parseRepo,
  quarrySection,
} from '../hooks/library'
import { MEMORY, NOW, REGISTRATIONS, ROSTER, documents, status } from './fake-quarry'

const FULL: Library = {
  isOn: true,
  agent: { name: 'claude', count: 3 },
  repo: { name: 'app', count: 1204 },
  indexedAt: NOW - 120_000,
}

const linesOf = (library: Library) =>
  quarrySection(library, NOW).rows.map(({ left, right }) => [left.text, right?.text ?? ''])
const summaryOf = (library: Library) => quarrySection(library, NOW).summary.text

test('the switch comes first, then the agent, the repository and the last indexing', () => {
  expect(linesOf(FULL)).toEqual([
    ['Quarry on', '/quarry:quarry disable'],
    ['claude', '3 memories'],
    ['app', '1,204 documents'],
    ['Indexed', '2 min ago'],
  ])
  expect(summaryOf(FULL)).toBe('3 memories · 1,204 documents')
})

test('where Quarry is off, only the switch is left', () => {
  const off = { ...FULL, isOn: false }
  expect(linesOf(off)).toEqual([['Quarry off', '/quarry:quarry enable']])
  expect(summaryOf(off)).toBe('off')
})

test('what is not there is left out', () => {
  const bare = { isOn: true, agent: undefined, repo: undefined, indexedAt: undefined }
  expect(linesOf(bare)).toEqual([
    ['Quarry on', '/quarry:quarry disable'],
    ['Nothing indexed yet', ''],
  ])
  expect(summaryOf(bare)).toBe('on')
  expect(summaryOf({ ...bare, agent: { name: 'claude', count: 1 } })).toBe('1 memory')
  const unread = { ...FULL, agent: { name: 'claude', count: undefined } }
  expect(linesOf(unread)[1]).toEqual(['claude', 'Unavailable'])
  expect(summaryOf(unread)).toBe('1,204 documents')
  expect(summaryOf({ ...bare, repo: { name: 'app', count: 1 } })).toBe('1 document')
})

const MINUTE = 60_000
const AGES = [
  [-5, 'just now'],
  [59_999, 'just now'],
  [MINUTE, '1 min ago'],
  [59 * MINUTE, '59 min ago'],
  [60 * MINUTE, '1 hour ago'],
  [23 * 60 * MINUTE, '23 hours ago'],
  [24 * 60 * MINUTE, '1 day ago'],
  [90 * 24 * 60 * MINUTE, '90 days ago'],
] as const

test('the last indexing is told as an age', () => {
  for (const [ms, words] of AGES) {
    expect(linesOf({ ...FULL, indexedAt: NOW - ms }).at(-1)).toEqual(['Indexed', words])
  }
})

test('a folder goes with the nearest one at or above it that Quarry knows', () => {
  expect(covering('/home/me/app/src', REGISTRATIONS)).toBe('app')
  expect(covering('/home/me/app', REGISTRATIONS)).toBe('app')
  expect(covering('/home/me/application', REGISTRATIONS)).toBe('home')
  expect(covering('/srv', REGISTRATIONS)).toBeUndefined()
  expect(covering('/srv', '[{"collection":"disk","directory":"/"}]')).toBe('disk')
})

test('notes saved in a repository are not its documents', () => {
  const list = documents(
    { path: '/a', at: '2026-12-20 01:00:00+00:00' },
    { path: '/b', at: '2026-12-27 06:27:23.833828+00:00' },
    { path: '', at: '2026-12-29 01:00:00+00:00' },
  )
  expect(parseRepo('app', list)).toEqual({
    repo: { name: 'app', count: 2 },
    indexedAt: Date.parse('2026-12-27T06:27:23.833Z'),
  })
  expect(parseRepo('app', '[]')).toEqual({ repo: { name: 'app', count: 0 }, indexedAt: undefined })
})

test('everything in the agent’s own collection is a memory', () => {
  expect(parseAgent(ROSTER)).toBe('claude')
  expect(parseCollection(MEMORY)).toBe('memory-claude')
  expect(parseMemory('claude', documents({ path: '' }, { path: '/a' }))).toEqual({
    name: 'claude',
    count: 2,
  })
})

test('whether Quarry is on is read from its status', () => {
  expect([true, false].map(isOn => parseIsOn(status(isOn)))).toEqual([true, false])
})

test('anything but an answer is refused', () => {
  for (const text of ['null', '{}', '']) {
    expect(() => parseIsOn(text)).toThrow()
    expect(() => parseAgent(text)).toThrow()
    expect(() => parseCollection(text)).toThrow()
  }
  for (const people of ['[]', '[{"agent_id":"me","persona":"me"}]']) {
    expect(() => parseAgent(`{"participants":${people}}`)).toThrow()
  }
  for (const text of ['{}', '[null]', '[{}]', '']) {
    expect(() => covering('/a', text)).toThrow()
    expect(() => parseRepo('app', text)).toThrow()
  }
  expect(() => parseRepo('app', documents({ path: '/a', at: 'today' }))).toThrow()
})
