import { expect, test } from 'claude-code/testing'

import { countScenes, luxSection, retryDelay } from './section'

test('a reachable display is connected, with its scenes counted', () => {
  expect(luxSection(countScenes('{"kind":"ok","scenes":[{},{}]}')).rows[1]?.left.text).toBe(
    '2 scenes on display',
  )
  expect(luxSection(0).rows[1]?.left.text).toBe('No scenes')
})

test('an unreachable display says it is reconnecting', () => {
  expect(luxSection(undefined).rows[0]?.left.text).toContain('Reconnecting')
  expect(() => countScenes('{"kind":"error"}')).toThrow()
})

test('retries slow to 30 seconds and never beyond', () => {
  expect([1, 2, 7, 50].map(retryDelay)).toEqual([500, 1000, 30_000, 30_000])
})
