import { expect, mock, test } from 'claude-code/testing'

import { FakeQuarry, documents } from './fake-quarry'
import { FakePanel, START } from './panel'
import { BAND, presser } from './presser'

const ON = ['Quarry on', 'claude', 'app', 'Indexed']

test('Quarry is polled for as long as the session lasts, through failures', async ($, on) => {
  const clock = mock.clock(on)
  const panel = new FakePanel(on)
  const quarry = new FakeQuarry(on)
  panel.refusals = 1
  await $.session.start(START)
  await clock.advance(1)
  expect(panel.shown).toBeUndefined()
  await clock.advance(60_000)
  expect(panel.lines).toEqual(ON)
  quarry.isOn = false
  panel.isFull = true
  await clock.advance(60_000)
  expect(panel.lines).toEqual(ON)
  panel.isFull = false
  await clock.advance(60_000)
  expect(panel.lines).toEqual(['Quarry off'])
  const { puts } = panel
  await clock.advance(180_000)
  expect(panel.puts).toBe(puts)
  quarry.exitCode = 1
  await clock.advance(300_000)
  expect(panel.shown).toBe('unavailable')
  quarry.exitCode = 0
  quarry.isOn = true
  await clock.advance(31_000)
  expect(panel.lines).toEqual(ON)
  expect([...quarry.folders]).toEqual(['/home/me/app'])
})

test('a folder that Quarry does not know has no documents to show', async ($, on) => {
  const clock = mock.clock(on)
  const panel = new FakePanel(on)
  const quarry = new FakeQuarry(on)
  quarry.registrations = '[]'
  await $.session.start(START)
  await clock.advance(1)
  expect(panel.lines).toEqual(['Quarry on', 'claude', 'Nothing indexed yet'])
})

test('without Ethos there is no agent to show', async ($, on) => {
  const clock = mock.clock(on)
  const panel = new FakePanel(on)
  const quarry = new FakeQuarry(on)
  quarry.hasEthos = false
  await $.session.start(START)
  await clock.advance(1)
  expect(panel.lines).toEqual(['Quarry on', 'app', 'Indexed'])
})

test('a press turns Quarry off and on again', { plugins: [presser] }, async ($, on) => {
  const clock = mock.clock(on)
  const panel = new FakePanel(on)
  const quarry = new FakeQuarry(on)
  await $.session.start(START)
  await clock.advance(1)
  const ui = await $.ui.mount(BAND)
  for (const lines of [['Quarry off'], ON]) {
    await ui.press({ key: 'quarry power' })
    await clock.advance(1)
    expect(panel.lines).toEqual(lines)
  }
  expect(quarry.changes).toEqual(['disable', 'enable'])
  await ui.unmount()
})

test('the row changes before Quarry has, and once', { plugins: [presser] }, async ($, on) => {
  const clock = mock.clock(on)
  const panel = new FakePanel(on)
  const quarry = new FakeQuarry(on)
  await $.session.start(START)
  await clock.advance(1)
  const ui = await $.ui.mount(BAND)
  const slow = Promise.withResolvers<undefined>()
  quarry.slow = slow.promise
  const first = ui.press({ key: 'quarry power' })
  await clock.advance(1)
  expect(panel.lines).toEqual(['Quarry off'])
  // Neither a second press nor a poll in the meantime undoes it.
  await ui.press({ key: 'quarry power' })
  await clock.advance(60_000)
  expect(panel.lines).toEqual(['Quarry off'])
  slow.resolve(undefined)
  await first
  await clock.advance(1)
  expect(panel.lines).toEqual(['Quarry off'])
  expect(quarry.changes).toEqual(['disable'])
  await ui.unmount()
})

test('a refused change is undone and reported', { plugins: [presser] }, async ($, on) => {
  const clock = mock.clock(on)
  const panel = new FakePanel(on)
  const quarry = new FakeQuarry(on)
  const toasts: unknown[] = []
  on('ui.toast', (_, e) => {
    toasts.push(e.text)

    return { value: undefined }
  })
  await $.session.start(START)
  await clock.advance(1)
  const ui = await $.ui.mount(BAND)
  const slow = Promise.withResolvers<undefined>()
  quarry.slow = slow.promise
  quarry.exitCode = 1
  const press = ui.press({ key: 'quarry power' })
  await clock.advance(1)
  expect(panel.lines).toEqual(['Quarry off'])
  slow.resolve(undefined)
  await press
  quarry.exitCode = 0
  await clock.advance(60_000)
  expect(panel.lines).toEqual(ON)
  await ui.press({ key: 'quarry other' })
  await clock.advance(1)
  expect(toasts).toEqual(['Quarry did not make the change. Try again.', 'other not handled'])
  await ui.unmount()
})

const CALLS = [
  [{ tool: 'mcp__plugin_quarry_quarry__remember' }, 2],
  [{ tool: 'Bash', command: 'quarry disable' }, 2],
  [{ tool: 'Bash', command: 'ls' }, 1],
  [{ tool: 'Read', file_path: '/quarry' }, 1],
] as const

for (const [call, reads] of CALLS) {
  test(`after ${JSON.stringify(call)} Quarry has been read ${reads} times`, async ($, on) => {
    const clock = mock.clock(on)
    const panel = new FakePanel(on)
    const quarry = new FakeQuarry(on)
    on('tool.call', () => ({ result: {} }))
    await $.session.start(START)
    await clock.advance(1)
    quarry.holds['app'] = documents()
    await $.tool.call(call)
    await clock.advance(1)
    expect(quarry.reads).toBe(reads)
    expect(panel.lines).toContain(reads === 2 ? 'Nothing indexed yet' : 'Indexed')
  })
}
