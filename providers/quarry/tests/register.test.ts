import type { On } from 'claude-code'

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
  expect(quarry.changes).toEqual(['disable --keep-data', 'enable'])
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
  expect(quarry.changes).toEqual(['disable --keep-data'])
  await ui.unmount()
})

/** Collects what is said in toasts. */
function toastsOf(on: On): unknown[] {
  const toasts: unknown[] = []
  on('ui.toast', (_, e) => {
    toasts.push(e.text)

    return { value: undefined }
  })

  return toasts
}

test('a refused change is undone and reported', { plugins: [presser] }, async ($, on) => {
  const clock = mock.clock(on)
  const panel = new FakePanel(on)
  const quarry = new FakeQuarry(on)
  const toasts = toastsOf(on)
  await $.session.start(START)
  await clock.advance(1)
  const ui = await $.ui.mount(BAND)
  quarry.onChange = 'refuse'
  await ui.press({ key: 'quarry power' })
  await clock.advance(1)
  expect(panel.lines).toEqual(ON)
  quarry.isOn = false
  await clock.advance(60_000)
  await ui.press({ key: 'quarry power' })
  await clock.advance(1)
  expect(panel.lines).toEqual(['Quarry off'])
  quarry.exitCode = 1
  await ui.press({ key: 'quarry power' })
  await clock.advance(1)
  expect(panel.shown).toBe('unavailable')
  await ui.press({ key: 'quarry other' })
  await clock.advance(1)
  expect(toasts).toEqual([
    'Quarry is still on. Run /quarry:quarry disable to see why.',
    'Quarry is still off. Run /quarry:quarry enable to see why.',
    'Quarry reported an error. Run /quarry:quarry enable to see why.',
    'other not handled',
  ])
  await ui.unmount()
})

test(
  'a change made in spite of an error is not called refused',
  { plugins: [presser] },
  async ($, on) => {
    const clock = mock.clock(on)
    const panel = new FakePanel(on)
    const quarry = new FakeQuarry(on)
    const toasts = toastsOf(on)
    await $.session.start(START)
    await clock.advance(1)
    const ui = await $.ui.mount(BAND)
    quarry.onChange = 'change and fail'
    await ui.press({ key: 'quarry power' })
    await clock.advance(1)
    expect(panel.lines).toEqual(['Quarry off'])
    expect(toasts).toEqual([])
    await ui.unmount()
  },
)

test('a slow answer from before a press is dropped', { plugins: [presser] }, async ($, on) => {
  const clock = mock.clock(on)
  const panel = new FakePanel(on)
  const quarry = new FakeQuarry(on)
  await $.session.start(START)
  await clock.advance(1)
  const ui = await $.ui.mount(BAND)
  const slow = Promise.withResolvers<undefined>()
  quarry.slow = slow.promise
  await clock.advance(60_000)
  await ui.press({ key: 'quarry power' })
  await clock.advance(1)
  // Quarry was asked again after the change.
  expect(quarry.reads).toBe(2)
  slow.resolve(undefined)
  await clock.advance(1)
  expect(quarry.reads).toBe(3)
  expect(panel.lines).toEqual(['Quarry off'])
  await ui.unmount()
})

test('a failed answer between two polls is asked for again soon', async ($, on) => {
  const clock = mock.clock(on)
  const panel = new FakePanel(on)
  const quarry = new FakeQuarry(on)
  on('tool.call', () => ({ result: {} }))
  await $.session.start(START)
  await clock.advance(1)
  quarry.exitCode = 1
  await $.tool.call({ tool: 'Bash', command: 'quarry sync' })
  await clock.advance(1)
  expect(panel.shown).toBe('unavailable')
  quarry.exitCode = 0
  await clock.advance(31_000)
  expect(panel.lines).toEqual(ON)
})

test('a tool call during a change does not undo the row', { plugins: [presser] }, async ($, on) => {
  const clock = mock.clock(on)
  const panel = new FakePanel(on)
  const quarry = new FakeQuarry(on)
  on('tool.call', () => ({ result: {} }))
  await $.session.start(START)
  await clock.advance(1)
  const ui = await $.ui.mount(BAND)
  const slow = Promise.withResolvers<undefined>()
  quarry.slow = slow.promise
  const press = ui.press({ key: 'quarry power' })
  await clock.advance(1)
  await $.tool.call({ tool: 'Bash', command: 'quarry sync' })
  await clock.advance(1)
  expect(panel.lines).toEqual(['Quarry off'])
  slow.resolve(undefined)
  await press
  await ui.unmount()
})

test('an agent whose memory cannot be read does not hide the rest', async ($, on) => {
  const clock = mock.clock(on)
  const panel = new FakePanel(on)
  const quarry = new FakeQuarry(on)
  quarry.holds['memory-claude'] = 'broken'
  await $.session.start(START)
  await clock.advance(1)
  expect(panel.lines).toEqual(ON)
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
