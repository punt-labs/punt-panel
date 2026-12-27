import { HStack } from '@earendil-works/pi-tui'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { setImmediate } from 'node:timers/promises'
import { stripVTControlCharacters as plain } from 'node:util'

import panel from '../index'
import { Session } from './fakes'

const click = {
  type: 'click',
  button: 'left',
  x: 2,
  y: 1,
  screenX: 104,
  screenY: 1,
  width: 42,
  height: 28,
  shift: false,
  alt: false,
  ctrl: false,
} as const

void test('a heading toggles on left click only, and /punt-panel switches layouts', async t => {
  const home = mkdtempSync(join(tmpdir(), 'pi-click-'))
  const previous = process.env
  process.env = { ...previous, PI_CODING_AGENT_DIR: home }
  t.after(() => {
    process.env = previous
    rmSync(home, { recursive: true, force: true })
  })
  const host = new Session()
  const commands = new Map<string, (input: string) => Promise<void>>()
  const registerCommand = (
    name: string,
    spec: { handler: (input: string) => Promise<void> },
  ): void => {
    commands.set(name, spec.handler)
  }
  panel(Object.assign(host, { registerCommand }))
  host.run()
  host.publish()
  await setImmediate()
  const { root } = host.screen
  assert.ok(root instanceof HStack)
  const pane = root.children[1]
  assert.ok(pane && typeof pane.handleMouse === 'function')
  const text = (): string => plain(root.render(144).join('\n'))
  assert.match(text(), /▼ Biff/u)
  assert.equal(pane.handleMouse({ ...click, y: 0 }), undefined)
  assert.equal(pane.handleMouse({ ...click, button: 'right' }), undefined)
  assert.equal(pane.handleMouse({ ...click, type: 'press' })?.handled, true)
  assert.equal(pane.handleMouse(click)?.handled, true)
  await setImmediate()
  assert.match(text(), /▶ Biff \(2 unread\)/u)
  assert.doesNotMatch(text(), /pi:demo/u)
  const command = commands.get('punt-panel')
  assert.ok(command)
  await command('hide')
  assert.equal(host.widget?.render(144).length, 1)
  await command('show')
  assert.deepEqual(host.widget.render(144), [])
  assert.match(text(), /▶ Biff/u)
  host.run('session_shutdown')
  assert.equal(pane.handleMouse(click), undefined)
  await command('hide')
  await setImmediate()
})

void test('unreadable preferences warn once, then stop retrying after shutdown', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const home = mkdtempSync(join(tmpdir(), 'pi-retry-'))
  const previous = process.env
  process.env = { ...previous, PI_CODING_AGENT_DIR: home }
  t.after(() => {
    process.env = previous
    rmSync(home, { recursive: true, force: true })
  })
  writeFileSync(join(home, 'punt-panel'), 'blocked')
  const host = new Session()
  panel(host)
  host.run()
  await setImmediate()
  t.mock.timers.tick(500)
  await setImmediate()
  assert.deepEqual(host.notices, ['Cannot load panel choices. Retrying.'])
  host.run('session_shutdown')
  host.run()
  host.run('session_shutdown')
  await setImmediate()
  t.mock.timers.tick(60000)
  await setImmediate()
  assert.equal(host.widget, undefined)
})
