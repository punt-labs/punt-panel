import { expect, test } from 'claude-code/testing'

import { gutterOf, linesOf } from '../hooks/row'

test('a row keeps its right side whole and cuts the left', () => {
  const row = {
    left: { text: 'a-very-long-session-name' },
    right: { text: '2 unread' },
  } as const
  const [line, ...rest] = linesOf(row, 20)
  expect(line).toEqual({ left: 'a-very-lon…', gap: ' ', right: '2 unread' })
  expect(rest).toEqual([])
})

test('rows line up under a dot', () => {
  const plain = { left: { text: 'a' } }
  expect(gutterOf([plain])).toBe(0)
  expect(gutterOf([plain, { ...plain, dot: 'success' }])).toBe(2)
})

test('a nested row is drawn further in, and goes on to the next line', () => {
  const left = { text: 'Overview · Compact audio setup list' }
  expect(linesOf({ left, isNested: true }, 32)).toEqual([
    { left: '  Overview · Compact audio setup', gap: '', right: '' },
    { left: '   list', gap: ' '.repeat(25), right: '' },
  ])
  const right = { text: 'new' }
  expect(linesOf({ left: { text: 'abcdef' }, right, isNested: true }, 10)).toEqual([
    { left: '  abcd', gap: ' ', right: 'new' },
    { left: '  ef', gap: ' '.repeat(6), right: '' },
  ])
})

test('a wide character is never split between lines', () => {
  const lines = linesOf({ left: { text: '日本語' }, isNested: true }, 5)
  expect(lines.map(one => one.left)).toEqual(['  日', '  本', '  語'])
})
