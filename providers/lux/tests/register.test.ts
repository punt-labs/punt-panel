import { expect, mock, test } from 'claude-code/testing'

import type { Listed } from './scene-list'

import { FakePanel, START, printed } from './panel'
import { listing } from './scene-list'

const MINE: Listed = { id: 'plan', owner: 'me', title: 'Build plan' }
const THEIRS: Listed = { id: 'shell', owner: 'other', title: 'Terminal' }

test('Lux is polled for as long as the session lasts, through failures', async ($, on) => {
  const clock = mock.clock(on)
  const panel = new FakePanel(on)
  let output: string | undefined = listing(MINE)
  on('process.run', () => {
    if (output === undefined) throw new Error('lux is not installed')

    return printed(output)
  })
  on('mcp.call', () => ({ value: { content: [{ type: 'text', text: '{}' }], isError: false } }))
  panel.refusals = 1
  await $.session.start(START)
  await clock.advance(1)
  expect(panel.shown).toBeUndefined()
  await clock.advance(15_000)
  expect(panel.lines).toEqual(['Connected', '1 scene', 'Build plan'])
  await clock.advance(60_000)
  expect(panel.puts).toBe(2)
  output = listing()
  panel.isFull = true
  await clock.advance(15_000)
  expect(panel.lines).toEqual(['Connected', '1 scene', 'Build plan'])
  panel.isFull = false
  await clock.advance(15_000)
  expect(panel.lines).toEqual(['Connected', 'No scenes'])
  output = undefined
  await clock.advance(300_000)
  expect(panel.shown).toBe('unavailable')
  output = listing()
  await clock.advance(31_000)
  expect(panel.lines).toEqual(['Connected', 'No scenes'])
})

test('only scenes that Lux finds for this session are shown', async ($, on) => {
  const clock = mock.clock(on)
  const panel = new FakePanel(on)
  const asked: unknown[] = []
  on('process.run', () => printed(listing(THEIRS, MINE)))
  on('mcp.call', (_, e) => {
    asked.push([e.server, e.tool, e.args])
    const isMine = e.args['scene_id'] === 'plan'
    const text = isMine ? '{"kind": "ok"}' : '{"kind": "error", "code": "not_found"}'

    return { value: { content: [{ type: 'text', text }, { type: 'image' }], isError: false } }
  })
  await $.session.start(START)
  await clock.advance(1)
  expect(panel.lines).toEqual(['Connected', '1 scene', 'Build plan'])
  await clock.advance(60_000)
  expect(asked).toEqual([
    ['plugin:lux:lux', 'scene_inspect', { scene_id: 'shell' }],
    ['plugin:lux:lux', 'scene_inspect', { scene_id: 'plan' }],
  ])
})
