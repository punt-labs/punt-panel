import { expect, test } from 'claude-code/testing'

import type { PanelSection, PanelTone } from '../types'
import {
  MAX_ROWS,
  admit,
  fit,
  fitPath,
  gutterOf,
  halves,
  inBar,
  inOrder,
  isId,
  widthOf,
} from './layout'

const section = (id: string, text: string, tone: PanelTone = 'muted'): PanelSection => ({
  id,
  title: id,
  rows: [],
  summary: { text, tone },
})

test('text is cut to the width it is given, wide characters included', () => {
  expect(fit('abcdef', 6)).toBe('abcdef')
  expect(fit('abcdefg', 6)).toBe('abcde…')
  expect(fit('日本語', 5)).toBe('日本…')
  expect(widthOf('日本')).toBe(4)
  expect(fit('abc', 0)).toBe('')
})

test('a long path keeps its end', () => {
  expect(fitPath('~/Coding/punt-labs/lux:main', 12)).toBe('…bs/lux:main')
})

test('a row keeps its right side whole and cuts the left', () => {
  const row = {
    left: { text: 'a-very-long-session-name' },
    right: { text: '2 unread' },
  } as const
  const { left, right } = halves(row, 20)
  expect(right).toBe('2 unread')
  expect(widthOf(left) + 1 + widthOf(right)).toBe(20)
})

test('rows line up under a dot', () => {
  const plain = { left: { text: 'a' } }
  expect(gutterOf([plain])).toBe(0)
  expect(gutterOf([plain, { ...plain, dot: 'success' }])).toBe(2)
})

test('a tool cannot flood the panel or break its lines', () => {
  const rows = Array.from({ length: 20 }, (_, i) => ({ left: { text: `row\n${i}` } }))
  const admitted = admit({ ...section('x', 'a\nb'), rows })
  expect(admitted.rows.length).toBe(MAX_ROWS)
  expect(admitted.rows[0]?.left.text).toBe('row 0')
  expect(admitted.rows.at(-1)?.left.text).toBe('13 more')
  expect(admitted.summary.text).toBe('a b')
})

test('the panel sets the order, whatever order tools arrive in', () => {
  const ids = inOrder([
    section('zed', ''),
    section('lux', ''),
    section('biff', ''),
    section('mcp', ''),
  ])
  expect(ids.map(one => one.id)).toEqual(['mcp', 'biff', 'lux', 'zed'])
})

test('a bar too narrow for all drops the least urgent first', () => {
  const all = [
    section('mcp', '6 active'),
    section('biff', '2 unread', 'warning'),
    section('lux', 'on'),
  ]
  expect(inBar(all, 80).map(one => one.id)).toEqual(['mcp', 'biff', 'lux'])
  expect(inBar(all, 30).map(one => one.id)).toEqual(['mcp', 'biff'])
  expect(inBar(all, 15).map(one => one.id)).toEqual(['biff'])
})

test('only plain ids are taken', () => {
  expect(isId('biff')).toBe(true)
  expect(isId('Biff!')).toBe(false)
  expect(isId('')).toBe(false)
})
