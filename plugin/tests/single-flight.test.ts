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
  await flight.run(task)
  expect({ runs, most }).toEqual({ runs: 3, most: 1 })
})

test('each caller learns how the run made for it ended', async () => {
  const flight = new SingleFlight()
  let runs = 0
  const task = () => {
    runs += 1

    return runs === 1 ? Promise.reject(new Error('disk full')) : Promise.resolve()
  }
  const ends = await Promise.allSettled([flight.run(task), flight.run(task)])
  expect(ends.map(end => end.status)).toEqual(['rejected', 'fulfilled'])
  expect(runs).toBe(2)
})
