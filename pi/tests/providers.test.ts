import assert from 'node:assert/strict'
import { test } from 'node:test'
import { stripVTControlCharacters as plain } from 'node:util'

import panel from '../index'
import { Session } from './fakes'

const lux = 'punt-panel:lux'
const biff = 'punt-panel:biff'
const live = { session: 'local', connected: true }
const mailbox = { user: 'alex', tty: 'dev', repo: 'demo', count: 3, isTaking: true }

void test('only a mounted Lux section claims its footer and releases it on unload', () => {
  const host = new Session()
  const shown: unknown[] = []
  const hidden: unknown[] = []
  host.events.on('punt-panel:lux:shown', event => {
    shown.push(event)
  })
  host.events.on('punt-panel:lux:hidden', event => {
    hidden.push(event)
  })
  panel(host)
  host.run()
  const facts = { ...live, wake: 'on', titles: ['Board', 'Results'] }
  host.events.emit(lux, { ...facts, session: 'stale' })
  assert.equal(shown.length, 0)
  host.events.emit(lux, facts)
  host.widget?.render(144)
  assert.equal(shown[0], facts)
  host.run('session_shutdown')
  assert.equal(hidden[0], facts)
  host.run()
  for (let n = 0; n < 12; n++) {
    const section = { id: `other-${n}`, title: 'Other', summary: { text: 'ok' }, rows: [] }
    host.events.emit('punt-panel:section', { session: 'local', section })
  }
  host.events.emit(lux, facts)
  assert.equal(shown.length, 1)
  host.run('session_shutdown')
})

void test('Biff footer follows actual visibility and returns on removal', () => {
  const host = new Session()
  const changes: string[] = []
  const facts = { ...live, mailbox }
  for (const state of ['shown', 'hidden']) {
    host.events.on(`punt-panel:biff:${state}`, event => {
      assert.equal(event, facts)
      changes.push(state)
    })
  }
  panel(host)
  host.run()
  host.events.emit(biff, facts)
  const render = (width: number): void => {
    host.screen.terminal.columns = width
    host.widget?.render(width)
  }
  render(144)
  render(144)
  assert.deepEqual(changes, ['shown'])
  render(7)
  render(144)
  assert.deepEqual(changes, ['shown', 'hidden', 'shown'])
  changes.splice(0, 2)
  host.events.emit('punt-panel:section', {
    session: 'local',
    section: { id: 'error', title: 'Error', summary: { tone: 'error', text: 'retry' }, rows: [] },
  })
  render(13)
  render(144)
  host.events.emit('punt-panel:section', { session: 'local', id: 'biff' })
  render(144)
  host.run('session_shutdown')
  assert.deepEqual(changes, ['shown', 'hidden', 'shown', 'hidden'])
})

void test('older extensions show wake state without advertising missing commands', t => {
  const host = Object.assign(new Session(), {
    getCommands: () => [
      { name: 'biff:wake', source: 'prompt' },
      { name: 'lux', source: 'extension' },
    ],
  })
  t.after(() => {
    host.run('session_shutdown')
  })
  panel(host)
  host.run()
  host.events.emit(lux, { ...live, wake: 'off', titles: [] })
  host.events.emit(biff, { ...live, mailbox, wake: 'on' })
  const screen = plain(host.screen.root.render(144).join('\n'))
  assert.match(screen, /Wake off/u)
  assert.match(screen, /Wake on/u)
  assert.doesNotMatch(screen, /\/(?:biff|lux)[: ]wake/u)
})

void test('installed tools without facts show unavailable, not invented counts', t => {
  const host = Object.assign(new Session(), {
    getCommands: () => [{ name: 'lux:wake', source: 'extension' }],
  })
  t.after(() => {
    host.run('session_shutdown')
  })
  panel(
    Object.assign(host, { getAllTools: () => [{ name: 'biff_who' }, { name: 'lux_scene_ls' }] }),
  )
  host.run()
  const screen = (): string => plain(host.screen.root.render(144).join('\n'))
  assert.match(screen(), /Biff.*Unavailable.*Lux.*Unavailable/su)
  assert.doesNotMatch(screen(), /unread|No scenes|Reconnecting/u)
  host.events.emit(lux, { ...live, wake: 'off', titles: ['Board', 'Results'] })
  host.events.emit(biff, { ...live, mailbox })
  assert.match(screen(), /alex:dev +3 unread/u)
  assert.match(screen(), /Wake off +\/lux:wake(?:\s|$)/u)
  assert.match(screen(), /2 scenes.*Board.*Results/su)
  const rows = screen().split('\n')
  const column = (label: string): number =>
    rows.find(row => row.includes(label))?.indexOf(label) ?? -1
  assert.equal(column('Board'), column('2 scenes') + 2)
  assert.doesNotMatch(screen(), /\/mesg/u)
  host.events.emit(lux, { ...live, wake: 'on' })
  assert.match(screen(), /Wake on/u)
  assert.ok(host.screen.root.render(144).join('').includes('38;2;245;167;66mWake on'))
  assert.doesNotMatch(screen(), /scenes/u)
  host.events.emit(lux, { ...live, wake: 'on', titles: [] })
  assert.match(screen(), /No scenes/u)
  host.events.emit(biff, { ...live, mailbox: { ...mailbox, isTaking: false } })
  assert.doesNotMatch(screen(), /mesg off|\/biff:wake/u)
  host.events.emit(lux, { session: 'local', connected: false })
  host.events.emit(biff, { session: 'local', connected: false })
  assert.doesNotMatch(screen(), /Connected|alex|No scenes/u)
  assert.match(screen(), /Disconnected/u)
  host.run('session_shutdown')
  assert.equal(host.listeners.size, 0)
})

void test('Biff updates the count without a clock and removes it when unknown', t => {
  const host = new Session()
  t.after(() => {
    host.run('session_shutdown')
  })
  panel(host)
  host.run()
  const rows = (): string => plain(host.screen.root.render(144).join('\n'))
  const at = new Date(2026, 11, 27, 9, 7).getTime()
  host.events.emit(biff, { ...live, mailbox, wake: 'on', online: { count: 25, at } })
  assert.match(rows(), /Wake on.*25 sessions online/su)
  assert.doesNotMatch(rows(), /09:07/u)
  host.events.emit(biff, { ...live, mailbox, online: { count: 1, at: at + 60_000 } })
  assert.match(rows(), /1 session online/u)
  assert.doesNotMatch(rows(), /25 sessions|09:08/u)
  host.events.emit(biff, { ...live, mailbox })
  assert.doesNotMatch(rows(), /online/u)
})

void test('Biff wake intent is independent of message notifications', t => {
  const host = Object.assign(new Session(), {
    getCommands: () => [{ name: 'biff:wake', source: 'extension' }],
  })
  t.after(() => {
    host.run('session_shutdown')
  })
  panel(host)
  host.run()
  const rows = (): string => plain(host.screen.root.render(144).join('\n'))
  host.events.emit(biff, { ...live, mailbox, wake: 'off' })
  assert.match(rows(), /Wake off +\/biff:wake(?:\s|$)/u)
  assert.doesNotMatch(rows(), /mesg on/u)
  host.screen.terminal.columns = 100
  assert.equal(plain(host.widget?.render(100).join('') ?? ''), ' Biff 3 unread')
  host.screen.terminal.columns = 144
  host.events.emit(biff, { ...live, mailbox: { ...mailbox, isTaking: false }, wake: 'on' })
  assert.match(rows(), /Wake on +\/biff:wake(?:\s|$)/u)
  assert.doesNotMatch(rows(), /mesg off/u)
  host.screen.terminal.columns = 100
  const bar = host.widget?.render(100).join('') ?? ''
  assert.equal(plain(bar), ' Biff 3 unread · wake')
  assert.ok(bar.includes('38;2;245;167;66m3 unread'))
  host.screen.terminal.columns = 144
  assert.ok(host.screen.root.render(144).join('').includes('38;2;245;167;66mWake on'))
  host.run('session_shutdown')
})

void test('lost or malformed responses expire the previous count and retry', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const host = new Session()
  let requests = 0
  host.events.on('punt-panel:biff:refresh', () => {
    requests++
  })
  panel(host)
  host.run()
  host.events.emit(biff, { ...live, mailbox })
  t.mock.timers.tick(15000)
  host.events.emit(biff, { ...live, mailbox: {} })
  t.mock.timers.tick(35000)
  assert.match(plain(host.screen.root.render(144).join('')), /Unavailable/u)
  t.mock.timers.tick(500)
  assert.equal(requests, 2)
  host.events.emit(biff, { ...live, mailbox })
  assert.match(plain(host.screen.root.render(144).join('')), /3 unread/u)
  host.run('session_shutdown')
})

void test('late Biff refreshes until disconnected, backs off on errors and stops on unload', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const host = new Session()
  let requests = 0
  host.events.on('punt-panel:biff:refresh', request => {
    assert.deepEqual(request, { session: 'local' })
    requests++
  })
  panel(host)
  host.run()
  host.events.emit('punt-panel:biff:available', { session: 'old' })
  assert.equal(requests, 0)
  host.events.emit('punt-panel:biff:available', { session: 'local' })
  assert.equal(requests, 1)
  host.events.emit(biff, { ...live, mailbox })
  t.mock.timers.tick(15000)
  assert.equal(requests, 2)
  host.events.emit(biff, { ...live, unavailable: true })
  assert.match(plain(host.screen.root.render(144).join('')), /Unavailable/u)
  t.mock.timers.tick(500)
  assert.equal(requests, 3)
  host.events.emit(biff, { ...live, unavailable: true })
  t.mock.timers.tick(999)
  assert.equal(requests, 3)
  t.mock.timers.tick(1)
  assert.equal(requests, 4)
  host.events.emit(biff, { ...live, mailbox })
  host.events.emit(biff, { session: 'local', connected: false })
  t.mock.timers.tick(60000)
  assert.equal(requests, 4)
  host.events.emit(biff, { ...live, mailbox })
  host.run('session_shutdown')
  t.mock.timers.tick(60000)
  assert.equal(requests, 4)
})

void test('facts are session scoped, validated and accepted during ready replay', () => {
  const host = new Session()
  host.screen.mode = 'regular'
  host.events.on('punt-panel:ready', () => {
    host.events.emit(lux, { ...live, wake: 'on', titles: ['Board'] })
  })
  panel(host)
  host.run()
  host.events.emit(biff, { ...live, mailbox: { ...mailbox, count: -1 } })
  host.events.emit(lux, { ...live, wake: 'on', titles: [-1] })
  host.events.emit(biff, { ...live, mailbox, session: 'old' })
  host.events.emit(lux, { ...live, session: 'old', connected: false })
  const bar = (): string => plain(host.widget?.render(144).join('') ?? '')
  assert.equal(bar(), ' Lux 1 scene')
  host.events.emit(biff, { ...live, mailbox })
  assert.equal(bar(), ' Biff 3 unread · Lux 1 scene')
  host.run('session_shutdown')
})
