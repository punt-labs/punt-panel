import { expect, mock, test } from 'claude-code/testing'

import { answers } from './answers'
import { FakePanel, START, printed } from './panel'

const FAILED = { ...printed('').value, exitCode: 1 }

test('Quarry is polled for as long as the session lasts, through failures', async ($, on) => {
  const clock = mock.clock(on)
  const panel = new FakePanel(on)
  let now: ReturnType<typeof answers> | undefined = answers({ home: 4 })
  const folders = new Set<string | undefined>()
  on('session.root', () => ({ value: '/home/me' }))
  on('process.run', (_, e) => {
    folders.add(e.init?.cwd)
    if (!now) return { value: FAILED }
    const asked = e.argv.slice(2).join(' ')
    if (asked === 'status') return printed(now.status)

    return printed(asked === 'list collections' ? now.collections : now.registrations)
  })
  panel.refusals = 1
  await $.session.start(START)
  await clock.advance(1)
  expect(panel.shown).toBeUndefined()
  await clock.advance(60_000)
  expect(panel.lines).toEqual(['home'])
  await clock.advance(180_000)
  expect(panel.puts).toBe(2)
  now = answers({ home: 4, 'home-captures': 1 })
  panel.isFull = true
  await clock.advance(60_000)
  expect(panel.lines).toEqual(['home'])
  panel.isFull = false
  await clock.advance(60_000)
  expect(panel.lines).toEqual(['home', '1 transcript'])
  now = undefined
  await clock.advance(300_000)
  expect(panel.shown).toBe('unavailable')
  now = answers({}, false)
  await clock.advance(31_000)
  expect(panel.lines).toEqual(['Off here'])
  expect([...folders]).toEqual(['/home/me'])
})
