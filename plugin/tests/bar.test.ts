import { expect, test } from 'claude-code/testing'

import { inBar } from '../hooks/bar'
import { section } from './make'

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

test('a row dot counts toward urgency, and a summary with no tone is ordinary', () => {
  const failing = {
    ...section('zed', 'one down'),
    rows: [{ left: { text: 'a' } }, { dot: 'error' as const, left: { text: 'b' } }],
  }
  const plain = { ...section('lux', 'on air'), summary: { text: 'on air' } }
  expect(inBar([plain, failing], 15).map(one => one.id)).toEqual(['zed'])
  expect(inBar([plain, section('biff', 'idle')], 15).map(one => one.id)).toEqual(['lux'])
})

test('the last section left is cut to fit', () => {
  expect(inBar([section('biff', '2 unread messages')], 12)[0]?.summary.text).toBe('2 unre…')
})
