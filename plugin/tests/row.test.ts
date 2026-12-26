import { expect, test } from 'claude-code/testing'

import { gutterOf, halves } from '../hooks/row'
import { widthOf } from '../hooks/text'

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
