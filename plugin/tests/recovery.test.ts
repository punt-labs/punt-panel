import { expect, mock, test } from 'claude-code/testing'

import { Host, PANE, START, Store, at, typed } from './host'
import { tool } from './tool'

test('/panel shows a sidebar that Claude Code would not place unasked', async ($, on) => {
  const clock = mock.clock(on)
  new Store(on)
  const host = new Host(on)
  host.isAsked = false
  await $.session.start(START)
  const ui = await $.ui.mount(at(130))
  await clock.advance(1)
  expect(host.isPlaced).toBe(false)
  host.isAsked = true
  expect((await $.command.run(typed('panel', 130))).text).toBe('Sidebar shown.')
  await ui.unmount()
})

test('a failed read of the saved choice is retried and never undoes "off"', async ($, on) => {
  const clock = mock.clock(on)
  const store = new Store(on, { sidebar: false })
  const host = new Host(on)
  store.isReadable = false
  const ui = await $.ui.mount(at(170))
  await $.session.start(START)
  await clock.advance(60_000)
  expect(host.seen).toEqual([])
  store.write('sidebar', true)
  store.isReadable = true
  await clock.advance(31_000)
  expect(host.seen).toEqual(['open'])
  await ui.unmount()
})

test('/panel turns the sidebar off, and on again, where it cannot show', async ($, on) => {
  const clock = mock.clock(on)
  const store = new Store(on, { sidebar: true })
  new Host(on)
  const ui = await $.ui.mount(at(100))
  await $.session.start(START)
  await $.command.run(typed('panel', 100))
  await clock.advance(1)
  expect(store.entries.get('sidebar')).toBe(false)
  await $.command.run(typed('panel', 100))
  await clock.advance(1)
  expect(store.entries.get('sidebar')).toBe(true)
  await ui.unmount()
})

test('a reload while a save is failing keeps the choice, and saves it later', async ($, on) => {
  const clock = mock.clock(on)
  const store = new Store(on, { sidebar: true })
  const host = new Host(on)
  const ui = await $.ui.mount(at(170))
  await $.session.start(START)
  await clock.advance(1)
  store.isWritable = false
  await $.command.run(typed('panel', 170))
  expect(host.isOpen).toBe(false)
  await $.session.start(START)
  await clock.advance(1)
  expect(host.isOpen).toBe(false)
  store.isWritable = true
  await clock.advance(31_000)
  expect(store.entries.get('sidebar')).toBe(false)
  await ui.unmount()
})

test('a reload leaves an open sidebar alone until the width is known', async ($, on) => {
  mock.clock(on)
  new Store(on)
  const host = new Host(on)
  host.isOpen = true
  host.isPlaced = true
  await $.session.start(START)
  expect(host.seen).toEqual([])
})

test('a failed call to Claude Code is tried again', async ($, on) => {
  const clock = mock.clock(on)
  new Store(on)
  const host = new Host(on)
  await $.session.start(START)
  host.failures = 3
  const ui = await $.ui.mount(at(170))
  await clock.advance(1)
  expect(host.seen).toEqual([])
  await clock.advance(10_000)
  expect(host.seen).toEqual(['open'])
  await ui.unmount()
})

test('a fold keeps the folds another session saved', { plugins: [tool] }, async ($, on) => {
  const clock = mock.clock(on)
  const store = new Store(on)
  new Host(on)
  await $.session.start(START)
  store.write('folded', ['lux'])
  await $.command.run(typed('fill', 170))
  const ui = await $.ui.mount(PANE)
  await ui.press({ key: 'fold:biff' })
  await clock.advance(1)
  expect(store.entries.get('folded')).toEqual(['lux', 'biff'])
  await ui.unmount()
})

test('a choice made while saves fail says so once, and only the newest is saved', async ($, on) => {
  const clock = mock.clock(on)
  const store = new Store(on, { sidebar: true })
  const host = new Host(on)
  await $.session.start(START)
  store.isWritable = false
  for (let i = 0; i < 3; i += 1) await $.command.run(typed('panel', 100))
  await clock.advance(120_000)
  expect(host.toasts).toEqual([
    'Panel choice applied but not saved yet. A restart may undo it. Retrying.',
  ])
  store.isWritable = true
  await clock.advance(31_000)
  expect(store.entries.get('sidebar')).toBe(false)
})

test('an unreadable store is reported once, not at every retry', async ($, on) => {
  const clock = mock.clock(on)
  const store = new Store(on)
  const host = new Host(on)
  store.isReadable = false
  await $.session.start(START)
  await clock.advance(120_000)
  expect(host.toasts).toEqual(['Could not read your saved panel choices. Retrying.'])
})

test('saved values of the wrong kind are ignored', async ($, on) => {
  const clock = mock.clock(on)
  new Store(on, { sidebar: 'yes', folded: 'biff' })
  const host = new Host(on)
  await $.session.start(START)
  const ui = await $.ui.mount(at(170))
  await clock.advance(1)
  expect(host.seen).toEqual(['open'])
  await ui.unmount()
})

for (const isOn of [true, false]) {
  const state = isOn ? 'on' : 'off'

  test(`a sidebar left ${state} is ${state} after a restart`, async ($, on) => {
    const clock = mock.clock(on)
    new Store(on, { sidebar: isOn })
    const host = new Host(on)
    // The band is drawn before the session starts, as in a real launch.
    const ui = await $.ui.mount(at(170))
    await clock.advance(1)
    expect(host.seen).toEqual([])
    await $.session.start(START)
    await clock.advance(1)
    expect(host.seen).toEqual(isOn ? ['open'] : [])
    await ui.unmount()
  })
}

/** Holds up this key's reads and writes until the function returned is called. */
function hold(store: Store, key: string): () => void {
  let release = (): void => undefined
  const until = new Promise<void>(done => {
    release = done
  })
  store.held = { key, until }

  return () => {
    store.held = undefined
    release()
  }
}

test('showing or hiding while the saved choice is being read wins', async ($, on) => {
  const clock = mock.clock(on)
  const store = new Store(on, { sidebar: true })
  const host = new Host(on)
  const release = hold(store, 'sidebar')
  const starting = $.session.start(START)
  await clock.advance(1)
  await $.command.run(typed('panel', 100))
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
  await $.command.run(typed('panel', 100))
  await $.command.run(typed('panel', 100))
  release()
  await clock.advance(1)
  expect(store.entries.get('sidebar')).toBe(true)
})
