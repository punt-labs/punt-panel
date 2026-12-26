import { expect, test } from 'claude-code/testing'

import { SingleFlight } from '../hooks/single-flight'

test('asked while it runs, it runs once more and never twice at once', async () => {
  const flight = new SingleFlight()
  let running = 0
  let most = 0
  let runs = 0
  const task = async () => {
    running += 1
    runs += 1
    most = Math.max(most, running)
    await Promise.resolve()
    running -= 1
  }
  await Promise.all([flight.run(task), flight.run(task), flight.run(task)])
  expect({ runs, most }).toEqual({ runs: 2, most: 1 })
})

test('a failure is passed on and does not block the next run', async () => {
  const flight = new SingleFlight()
  let hasFailed = false
  await flight.run(() => Promise.reject(new Error('disk full'))).catch(() => (hasFailed = true))
  expect(hasFailed).toBe(true)
  let hasRun = false
  await flight.run(() => {
    hasRun = true

    return Promise.resolve()
  })
  expect(hasRun).toBe(true)
})
