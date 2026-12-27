import type { On } from 'claude-code'

import { expect, mock, test } from 'claude-code/testing'

import { Host, PANE, START, Store, ask, at, hold, typed } from './host'
import { tool } from './tool'

const NOT_SAVED = 'Panel choice applied but not saved yet. A restart may undo it. Retrying.'

/** Choices that an earlier load of the mod left unsaved in the session. */
function leaveUnsaved(on: On, choices: { sidebar?: boolean; folds: Record<string, boolean> }) {
  let value: unknown = { shape: 'unsaved-1', value: choices }
  let version = 1
  const key = { plugin: 'punt-panel', key: 'unsaved' } as const
  on('state.get', key, () => ({ value: { value, version } }))
  on('state.set', key, (_, e) => {
    if (e.ifVersion !== undefined && e.ifVersion !== version) {
      return { value: { isSet: false, version } }
    }
    value = e.value
    version += 1

    return { value: { isSet: true, version } }
  })
}

test('showing or hiding while the saved choice is being read wins', async ($, on) => {
  const clock = mock.clock(on)
  const store = new Store(on, { sidebar: true })
  const host = new Host(on)
  const release = hold(store, 'sidebar')
  const starting = $.session.start(START)
  await clock.advance(1)
  await $.command.run(ask('hide', 100))
  release()
  await starting
  const ui = await $.ui.mount(at(170))
  await clock.advance(1)
  expect(host.seen).toEqual([])
  expect(store.entries.get('sidebar')).toBe(false)
  await ui.unmount()
})

test('a fold made while the saved ones are being read wins', { plugins: [tool] }, async ($, on) => {
  const clock = mock.clock(on)
  const store = new Store(on, { folded: ['lux'] })
  new Host(on)
  await $.command.run(typed('fill', 170))
  const ui = await $.ui.mount(PANE)
  const release = hold(store, 'folded')
  const starting = $.session.start(START)
  await clock.advance(1)
  await ui.press({ key: 'fold:biff' })
  release()
  await starting
  await clock.advance(1)
  expect(store.entries.get('folded')).toEqual(['lux', 'biff'])
  expect(await ui.find({ type: 'Text', text: /▶ Biff/ })).toBeDefined()
  await ui.unmount()
})

test('a choice changed while it is being saved is saved again', async ($, on) => {
  const clock = mock.clock(on)
  const store = new Store(on, { sidebar: true })
  new Host(on)
  await $.session.start(START)
  await clock.advance(1)
  const release = hold(store, 'sidebar')
  await $.command.run(ask('hide', 100))
  await $.command.run(ask('show', 100))
  release()
  await clock.advance(1)
  expect(store.entries.get('sidebar')).toBe(true)
})

test('a choice made in the same instant as the load wins', async ($, on) => {
  const clock = mock.clock(on)
  const store = new Store(on, { sidebar: true })
  const host = new Host(on)
  const ui = await $.ui.mount(at(170))
  await Promise.all([$.command.run(ask('hide', 100)), $.session.start(START)])
  await clock.advance(60_000)
  expect(store.entries.get('sidebar')).toBe(false)
  expect(host.isOpen).toBe(false)
  await ui.unmount()
})

test('two quick presses on a heading fold and unfold it', { plugins: [tool] }, async ($, on) => {
  const clock = mock.clock(on)
  const store = new Store(on)
  new Host(on)
  await $.session.start(START)
  await $.command.run(typed('fill', 170))
  const ui = await $.ui.mount(PANE)
  await Promise.all([ui.press({ key: 'fold:biff' }), ui.press({ key: 'fold:biff' })])
  await clock.advance(1)
  expect(await ui.find({ type: 'Text', text: /▼ Biff/ })).toBeDefined()
  expect(store.entries.get('folded') ?? []).toEqual([])
  await ui.unmount()
})

test(
  'a fold changed while it is being saved is saved again',
  { plugins: [tool] },
  async ($, on) => {
    const clock = mock.clock(on)
    const store = new Store(on)
    new Host(on)
    await $.session.start(START)
    await $.command.run(typed('fill', 170))
    const ui = await $.ui.mount(PANE)
    const release = hold(store, 'folded')
    await ui.press({ key: 'fold:biff' })
    await ui.press({ key: 'fold:biff' })
    release()
    await clock.advance(1)
    expect(store.entries.get('folded')).toEqual([])
    await ui.unmount()
  },
)

test(
  'a fold another session saves in the middle of a save is kept',
  { plugins: [tool] },
  async ($, on) => {
    const clock = mock.clock(on)
    const store = new Store(on)
    new Host(on)
    await $.session.start(START)
    await $.command.run(typed('fill', 170))
    const ui = await $.ui.mount(PANE)
    store.afterRead = () => {
      store.write('folded', ['lux'])
    }
    await ui.press({ key: 'fold:biff' })
    await clock.advance(1)
    expect(store.entries.get('folded')).toEqual(['lux', 'biff'])
    await ui.unmount()
  },
)

test(
  'choices left unsaved by a reload are applied and saved',
  { plugins: [tool] },
  async ($, on) => {
    const clock = mock.clock(on)
    const store = new Store(on, { sidebar: true, folded: ['lux'] })
    const host = new Host(on)
    leaveUnsaved(on, { sidebar: false, folds: { biff: true } })
    await $.command.run(typed('fill', 170))
    await $.session.start(START)
    const band = await $.ui.mount(at(170))
    await clock.advance(1)
    expect(host.seen).toEqual([])
    expect(store.entries.get('sidebar')).toBe(false)
    expect(store.entries.get('folded')).toEqual(['lux', 'biff'])
    await band.unmount()
    const ui = await $.ui.mount(PANE)
    expect(await ui.find({ type: 'Text', text: /▶ Biff/ })).toBeDefined()
    await ui.unmount()
  },
)

test('choices made during slow failing saves are reported once', async ($, on) => {
  const clock = mock.clock(on)
  const store = new Store(on)
  const host = new Host(on)
  await $.session.start(START)
  store.isWritable = false
  await $.command.run(ask('hide', 100))
  for (let i = 0; i < 3; i += 1) {
    const release = hold(store, 'sidebar')
    await clock.advance(31_000)
    await $.command.run(ask(i % 2 === 0 ? 'show' : 'hide', 100))
    release()
    await clock.advance(1)
  }
  expect(host.toasts).toEqual([NOT_SAVED])
})

test('many choices do not make many retries', async ($, on) => {
  const clock = mock.clock(on)
  const store = new Store(on)
  new Host(on)
  await $.session.start(START)
  store.isWritable = false
  for (let i = 0; i < 10; i += 1) {
    await $.command.run(ask(i % 2 === 0 ? 'hide' : 'show', 100))
    await clock.advance(1)
  }
  await clock.advance(60_000)
  const before = store.writes
  await clock.advance(300_000)
  expect(store.writes - before).toBeLessThanOrEqual(11)
})

test('a fold that fails does not block the next one', { plugins: [tool] }, async ($, on) => {
  const clock = mock.clock(on)
  const store = new Store(on)
  new Host(on)
  let isBusy = false
  on('state.set', { plugin: 'punt-panel', key: 'unsaved' }, (_, e, next) => {
    // A hook that throws is skipped; only a refusal reaches the panel.
    return isBusy ? { deny: 'host busy' } : next(e)
  })
  await $.session.start(START)
  await $.command.run(typed('fill', 170))
  const ui = await $.ui.mount(PANE)
  isBusy = true
  await ui.press({ key: 'fold:biff' }).catch(() => undefined)
  isBusy = false
  await ui.press({ key: 'fold:biff' })
  await clock.advance(1)
  expect(store.entries.get('folded')).toEqual(['biff'])
  await ui.unmount()
})

test('repeating a saved choice while saving fails raises no alarm', async ($, on) => {
  const clock = mock.clock(on)
  const store = new Store(on, { sidebar: false })
  const host = new Host(on)
  await $.session.start(START)
  store.isWritable = false
  expect((await $.command.run(ask('hide', 100))).text).toBe('Sidebar is already hidden.')
  await clock.advance(60_000)
  expect(host.toasts).toEqual([])
  expect(store.writes).toBe(0)
})

test('repeating a choice saves it again after another session saved the opposite', async ($, on) => {
  const clock = mock.clock(on)
  const store = new Store(on, { sidebar: false })
  new Host(on)
  await $.session.start(START)
  store.write('sidebar', true)
  await $.command.run(ask('hide', 100))
  await clock.advance(1)
  expect(store.entries.get('sidebar')).toBe(false)
})

test('a choice is saved also when the saved one cannot be read', async ($, on) => {
  const clock = mock.clock(on)
  const store = new Store(on, { sidebar: true })
  new Host(on)
  await $.session.start(START)
  store.isReadable = false
  await $.command.run(ask('hide', 100))
  await clock.advance(1)
  expect(store.entries.get('sidebar')).toBe(false)
})
