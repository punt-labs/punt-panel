import { expect, test } from 'claude-code/testing'

import { Backoff } from '../hooks/backoff'

test('retries slow to 30 seconds, never stop, and start over after a success', () => {
  const backoff = new Backoff()
  expect(backoff.isFresh).toBe(true)
  const waits = Array.from({ length: 2000 }, () => backoff.next())
  expect(waits.slice(0, 7)).toEqual([500, 1000, 2000, 4000, 8000, 16_000, 30_000])
  expect(waits.at(-1)).toBe(30_000)
  expect(backoff.isFresh).toBe(false)
  backoff.reset()
  expect(backoff.next()).toBe(500)
})
