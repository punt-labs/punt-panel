import type { TestContext } from 'node:test'

import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { setImmediate } from 'node:timers/promises'

import panel from '../index'
import { Session } from './fakes'

function setup(t: TestContext) {
  const home = mkdtempSync(join(tmpdir(), 'panel-reload-'))
  const env = process.env
  process.env = { ...env, PI_CODING_AGENT_DIR: home }
  const host = new Session()
  const commands = new Map<string, () => Promise<void>>()
  const registerCommand = (name: string, spec: { handler: () => Promise<void> }): void => {
    commands.set(name, spec.handler)
  }
  panel(Object.assign(host, { registerCommand }))
  const toggle = commands.get('panel')
  assert.ok(toggle)
  t.after(() => {
    host.run('session_shutdown')
    process.env = env
    rmSync(home, { recursive: true, force: true })
  })
  return { host, toggle, store: join(home, 'punt-panel') }
}

void test('unsaved hide survives a new conversation and retries on recovery', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { host, toggle, store } = setup(t)
  writeFileSync(store, 'blocked')
  host.run()
  host.publish()
  await setImmediate()
  await toggle()
  await setImmediate()
  host.run('session_shutdown')
  host.run()
  host.publish()
  await setImmediate()
  assert.equal(host.widget?.render(144).length, 1)
  rmSync(store)
  t.mock.timers.tick(500)
  await setImmediate()
  assert.ok(existsSync(join(store, 'folds', '.hidden')))
  host.run('session_shutdown')
  host.run()
  host.publish()
  await setImmediate()
  assert.equal(host.widget.render(144).length, 1)
})

void test('without sections /panel does not diagnose a missing fullscreen layout', async t => {
  const { host, toggle } = setup(t)
  host.run()
  await setImmediate()
  await toggle()
  assert.match(host.notices.at(-1) ?? '', /Sidebar off.*no sections/iu)
  await toggle()
  assert.match(host.notices.at(-1) ?? '', /Sidebar on.*no sections/iu)
  host.publish()
  for (const id of ['biff', 'lux']) host.events.emit('punt-panel:section', { session: 'local', id })
  await toggle()
  assert.match(host.notices.at(-1) ?? '', /Sidebar off.*no sections/iu)
})

void test('narrow and regular terminals explain the saved /panel choice', async t => {
  const { host, toggle } = setup(t)
  host.screen.terminal.columns = 80
  host.run()
  host.publish()
  await setImmediate()
  await toggle()
  assert.match(host.notices.at(-1) ?? '', /Sidebar off/u)
  await toggle()
  assert.match(host.notices.at(-1) ?? '', /wider than 120/u)
  host.screen.mode = 'regular'
  await toggle()
  await toggle()
  assert.match(host.notices.at(-1) ?? '', /fullscreen/u)
})
