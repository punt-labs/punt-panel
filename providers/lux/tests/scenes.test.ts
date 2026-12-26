import { expect, test } from 'claude-code/testing'

import { countScenes, luxSection } from '../hooks/scenes'

test('scenes are counted, and worded for none, one and more', () => {
  expect(countScenes('{"kind":"ok","scenes":[{},{}]}')).toBe(2)
  expect([0, 1, 2].map(n => luxSection(n).rows[1]?.left.text)).toEqual([
    'No scenes',
    '1 scene on display',
    '2 scenes on display',
  ])
})

test('anything but a scene list is refused', () => {
  for (const text of ['{"kind":"error"}', '{"kind":"ok"}', 'null', '7', '']) {
    expect(() => countScenes(text)).toThrow()
  }
})
