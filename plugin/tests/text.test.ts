import { expect, test } from 'claude-code/testing'

import { fit, fitPath, widthOf } from '../hooks/text'

test('text is cut to the width it is given, wide characters included', () => {
  expect(fit('abcdef', 6)).toBe('abcdef')
  expect(fit('abcdefg', 6)).toBe('abcde…')
  expect(fit('日本語', 5)).toBe('日本…')
  expect(widthOf('日本')).toBe(4)
  expect(widthOf('🚀 ok')).toBe(5)
  expect(fit('abc', 0)).toBe('')
})

test('a long path keeps its end, from a whole folder name if one fits', () => {
  expect(fitPath('~/Coding/punt-labs/lux:main', 12)).toBe('…/lux:main')
  expect(fitPath('~/Coding/punt-labs/lux', 14)).toBe('…/lux')
  expect(fitPath('~/lux:fix/rows', 11)).toBe('…x:fix/rows')
  expect(fitPath('~/lux:fix/rows', 8)).toBe('…ix/rows')
})
