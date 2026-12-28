import { expect, mock, test } from 'claude-code/testing'

import { inBar } from '../hooks/bar'
import { Host, START, Store, at, typed } from './host'
import { section } from './make'
import { tool } from './tool'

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

for (const { rows, space } of [
  { rows: 10, space: 1 },
  { rows: 2, space: 1 },
  { rows: 1, space: 0 },
]) {
  test(
    `with room for ${rows} rows, ${space} is left blank above`,
    { plugins: [tool] },
    async ($, on) => {
      mock.clock(on)
      new Store(on)
      new Host(on)
      await $.session.start(START)
      await $.command.run(typed('fill', 100))
      const band = at(100)
      const ui = await $.ui.mount({ ...band, props: { ...band.props, maxRows: rows } })
      const drawing = JSON.stringify(await ui.drawn())
      expect(drawing).toContain('Biff')
      expect(Number(/"paddingTop":(\d+)/.exec(drawing)?.[1] ?? 0)).toBe(space)
      await ui.unmount()
    },
  )
}
