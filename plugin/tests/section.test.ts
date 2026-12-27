import { expect, test } from 'claude-code/testing'

import { MAX_ROWS, admit, inOrder, isId } from '../hooks/section'
import { section } from './make'

test('a tool cannot flood the panel or break its lines', () => {
  const rows = Array.from({ length: 20 }, (_, i) => ({ left: { text: `row\n${i}` } }))
  const admitted = admit({ ...section('x', 'a\nb'), rows })
  expect(admitted.rows.length).toBe(MAX_ROWS)
  expect(admitted.rows[0]?.left.text).toBe('row 0')
  expect(admitted.rows.at(-1)?.left.text).toBe('13 more')
  expect(admitted.summary.text).toBe('a b')
})

/** Escape, bell, a direction mark and a line separator. */
const CONTROLS = '\u{1B}\u{7}\u{200E}\u{2028}'

test('control characters are removed from everything a tool sends', () => {
  const dirty = `a${CONTROLS}b`
  const rows = [{ left: { text: dirty }, right: { text: dirty } }]
  const admitted = admit({ id: 'x', title: dirty, summary: { text: dirty }, rows })
  const [row] = admitted.rows
  expect([admitted.title, admitted.summary.text, row?.left.text, row?.right?.text]).toEqual([
    'a b',
    'a b',
    'a b',
    'a b',
  ])
})

test('the panel sets the order, whatever order tools arrive in', () => {
  const ids = inOrder([
    section('zed', ''),
    section('abc', ''),
    section('lux', ''),
    section('biff', ''),
    section('mcp', ''),
  ])
  expect(ids.map(one => one.id)).toEqual(['mcp', 'biff', 'lux', 'abc', 'zed'])
})

test('only plain ids are taken', () => {
  expect(isId('biff')).toBe(true)
  expect(isId('Biff!')).toBe(false)
  expect(isId('')).toBe(false)
})
