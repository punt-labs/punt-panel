import type { Component } from '@earendil-works/pi-tui'

import { Container } from '@earendil-works/pi-tui'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { stripVTControlCharacters as plain } from 'node:util'

import { Dock } from '../dock'
import panel from '../index'
import { samples, Screen, Session } from './fakes'

const channel = 'punt-panel:section'

void test('no panel outside the TUI and no stale providers after a switch', () => {
  const host = new Session()
  panel(host)
  host.run('session_start', 'rpc')
  host.publish()
  assert.equal(host.listeners.size, 0)
  host.run()
  host.events.emit(channel, { session: 'old', section: samples[0] })
  host.events.emit(channel, { session: 'local', section: { ...samples[0], id: 'invalid key' } })
  host.events.emit(channel, { session: 'old', id: 'lux' })
  host.events.emit(channel, { session: 'local', section: { id: 'lux' } })
  assert.equal(host.widget, undefined)
  host.publish()
  host.events.emit(channel, { session: 'local', id: 'lux' })
  assert.doesNotMatch(host.screen.root.render(144).join(''), /Lux/)
  host.events.emit(channel, { session: 'local', id: 'biff' })
  assert.equal(host.widget, undefined)
  host.run()
  host.run('session_shutdown')
  host.run('session_shutdown')
  assert.equal(host.listeners.size, 0)
})

void test('a late panel requests snapshots after it subscribes', () => {
  const host = new Session()
  host.screen.mode = 'regular'
  host.events.on('punt-panel:ready', () => {
    host.publish()
  })
  panel(host)
  host.run()
  const bar = host.widget?.render(180)
  assert.ok(bar)
  assert.match(plain(bar.join('')), /Biff 2 unread · Lux 2 scenes/)
  assert.equal(host.screen.root, host.screen.chat)
  assert.deepEqual(host.notices, [])
})

void test('missing methods or an unknown root leave a working bar', () => {
  const screen = new Screen()
  const terminal = { columns: 140, rows: 22 }
  let writes = 0
  const base = {
    mode: screen.mode,
    terminal,
    setLayoutRoot: (): void => {
      writes++
    },
  }
  const unsupported = [
    { mode: screen.mode, terminal },
    base,
    { ...base, getMountedRoots: 42 },
    ...[
      false,
      [],
      [undefined],
      [42],
      [{}],
      [{ render: 1 }],
      [{ render: () => [] }],
      [{ render: () => [], invalidate: 1 }],
    ].map(roots => ({ ...base, getMountedRoots: () => roots })),
  ]
  for (const view of unsupported) {
    let warnings = 0
    const dock = new Dock(view, samples, () => {
      warnings++
    })
    assert.equal(dock.render(140).length, 1)
    dock.dispose()
    assert.equal(warnings, 1)
    assert.equal(writes, 0)
  }
})

void test('a getter that breaks after mounting cannot leave both layouts visible', () => {
  const host = new Session()
  panel(host)
  host.run()
  host.publish()
  const read = host.screen.getMountedRoots.bind(host.screen)
  host.screen.getMountedRoots = () => {
    throw new Error('no longer available')
  }
  assert.equal(host.widget?.render(144).length, 1)
  assert.doesNotMatch(host.screen.root.render(144).join(''), /Lux/)
  host.screen.getMountedRoots = read
  host.run('session_shutdown')
  assert.equal(host.screen.root, host.screen.chat)
  assert.equal(host.notices.length, 1)
})

void test('a failed verification restores chat even if the reader stays broken', () => {
  const screen = new Screen()
  let reads = 0
  let warnings = 0
  const dock = new Dock(
    screen,
    samples,
    () => {
      warnings++
    },
    {
      read: () => {
        if (++reads > 1) throw new Error('cannot verify the layout')
        return screen.chat
      },
    },
  )
  assert.equal(screen.root, screen.chat)
  assert.equal(dock.render(144).length, 1)
  dock.dispose()
  assert.equal(warnings, 1)
})

void test('a refused mount explains the fallback once', () => {
  const host = new Session()
  host.screen.setLayoutRoot = () => undefined
  panel(host)
  host.run()
  host.publish()
  assert.equal(host.notices.length, 1)
  assert.equal(host.widget?.render(144).length, 1)
})

void test('an invalid update is never a removal', () => {
  const host = new Session()
  panel(host)
  host.run()
  host.publish()
  host.events.emit(channel, { session: 'local', id: 'lux', section: { id: 'lux' } })
  assert.match(host.screen.root.render(144).join(''), /Lux/)
})

void test('a short terminal shows the summary instead of losing a section', () => {
  const host = new Session()
  panel(host)
  host.run()
  host.publish()
  host.screen.terminal.rows = 4
  assert.match(plain(host.widget?.render(144).join('') ?? ''), /Lux 2 scenes/)
  assert.doesNotMatch(host.screen.root.render(144).join(''), /Biff/)
  host.screen.terminal.rows = 28
  assert.deepEqual(host.widget?.render(144), [])
})

const failed = (): never => {
  throw new Error('unavailable')
}

void test('mode changes restore the current viewport, never the first session root', async () => {
  const screen = new Screen()
  const dock = new Dock(screen, samples, failed)
  screen.mode = 'regular'
  screen.root = new Container()
  assert.equal(dock.render(144).length, 1)
  const fresh = new Container()
  screen.mode = 'fullscreen'
  screen.root = fresh
  dock.render(144)
  await Promise.resolve()
  assert.deepEqual(dock.render(144), [])
  dock.dispose()
  assert.equal(screen.root, fresh)
})

void test('unload cancels a pending change of renderer', async () => {
  const screen = new Screen()
  screen.mode = 'regular'
  const dock = new Dock(screen, samples, failed)
  screen.mode = 'fullscreen'
  dock.render(144)
  dock.dispose()
  await Promise.resolve()
  assert.equal(screen.root, screen.chat)
})

void test('restoring a displaced layout cannot resurrect a disposed sidebar', () => {
  const screen = new Screen()
  const dock = new Dock(screen, samples, failed)
  const displaced = screen.root
  assert.match(displaced.render(144).join(''), /Lux/)
  screen.root = screen.chat
  dock.dispose()
  screen.root = displaced
  assert.doesNotMatch(screen.root.render(144).join(''), /Lux/)
  assert.deepEqual(dock.render(144), [])
})

void test('disposal never replaces a newer layout and handles a failing setter', () => {
  const screen = new Screen()
  let warnings = 0
  const warn = (): void => {
    warnings++
  }
  const first = new Dock(screen, samples, warn)
  screen.root.invalidate()
  const next: Component = new Container()
  screen.root = next
  first.dispose()
  assert.equal(screen.root, next)
  const second = new Dock(screen, samples, warn)
  screen.setLayoutRoot = failed
  second.dispose()
  assert.equal(warnings, 1)
  const fallback = new Dock(screen, samples, warn)
  assert.equal(fallback.render(144).length, 1)
  assert.equal(warnings, 2)
})
