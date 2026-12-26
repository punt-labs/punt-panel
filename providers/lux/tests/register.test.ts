import { expect, mock, test } from 'claude-code/testing'

import { FakePanel, START, printed } from './panel'

test('Lux is polled for as long as the session lasts, through failures', async ($, on) => {
  const clock = mock.clock(on)
  const panel = new FakePanel(on)
  let output: string | undefined = '{"kind":"ok","scenes":[{}]}'
  on('process.run', () => {
    if (output === undefined) throw new Error('lux is not installed')

    return printed(output)
  })
  panel.refusals = 1
  await $.session.start(START)
  await clock.advance(1)
  expect(panel.shown).toBeUndefined()
  await clock.advance(15_000)
  expect(panel.lines).toEqual(['Connected', '1 scene on display'])
  await clock.advance(60_000)
  expect(panel.puts).toBe(2)
  output = '{"kind":"ok","scenes":[]}'
  panel.isFull = true
  await clock.advance(15_000)
  expect(panel.lines).toEqual(['Connected', '1 scene on display'])
  panel.isFull = false
  await clock.advance(15_000)
  expect(panel.lines).toEqual(['Connected', 'No scenes'])
  output = undefined
  await clock.advance(300_000)
  expect(panel.shown).toBe('unavailable')
  output = '{"kind":"ok","scenes":[]}'
  await clock.advance(31_000)
  expect(panel.lines).toEqual(['Connected', 'No scenes'])
})
