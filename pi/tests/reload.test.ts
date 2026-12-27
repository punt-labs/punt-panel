import type { TestContext } from 'node:test'

import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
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
  const commands = new Map<string, (input: string) => Promise<void>>()
  const registerCommand = (
    name: string,
    spec: { handler: (input: string) => Promise<void> },
  ): void => {
    commands.set(name, spec.handler)
  }
  panel(Object.assign(host, { registerCommand }))
  assert.equal(commands.size, 1)
  assert.equal(commands.has('panel'), false)
  const run = commands.get('punt-panel')
  assert.ok(run)
  t.after(() => {
    host.run('session_shutdown')
    process.env = env
    rmSync(home, { recursive: true, force: true })
  })
  return { host, run, store: join(home, 'punt-panel') }
}

void test('unsaved hide survives a new conversation and retries on recovery', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { host, run, store } = setup(t)
  writeFileSync(store, 'blocked')
  host.run()
  host.publish()
  await setImmediate()
  await run('hide')
  await run('hide')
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

void test('without sections /punt-panel does not diagnose a missing fullscreen layout', async t => {
  const { host, run } = setup(t)
  host.run()
  await setImmediate()
  await run('hide')
  assert.match(host.notices.at(-1) ?? '', /Sidebar off.*no sections/iu)
  await run('show')
  assert.match(host.notices.at(-1) ?? '', /Sidebar on.*no sections/iu)
  host.publish()
  for (const id of ['biff', 'lux']) host.events.emit('punt-panel:section', { session: 'local', id })
  await run('hide')
  assert.match(host.notices.at(-1) ?? '', /Sidebar off.*no sections/iu)
})

void test('status does not guess when saved choices cannot be read', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { host, run, store } = setup(t)
  writeFileSync(store, 'blocked')
  host.run()
  await setImmediate()
  await run('')
  assert.match(host.notices.at(-1) ?? '', /unavailable.*Use \/punt-panel show/u)
  rmSync(store)
  mkdirSync(join(store, 'folds', '.hidden'), { recursive: true })
  t.mock.timers.tick(500)
  await setImmediate()
  await run('')
  assert.match(host.notices.at(-1) ?? '', /Sidebar is off/u)
})

void test('repeated show explains why the sidebar cannot appear', async t => {
  const { host, run } = setup(t)
  host.run()
  await setImmediate()
  await run('show')
  assert.match(host.notices.at(-1) ?? '', /already on.*no sections/iu)
  host.publish()
  host.screen.terminal.columns = 80
  await run('show')
  assert.match(host.notices.at(-1) ?? '', /already on.*wider than 120/iu)
  host.screen.mode = 'regular'
  await run('show')
  assert.match(host.notices.at(-1) ?? '', /already on.*fullscreen/iu)
})

void test('narrow and regular terminals explain the saved /punt-panel choice', async t => {
  const { host, run } = setup(t)
  host.screen.terminal.columns = 80
  host.run()
  host.publish()
  await setImmediate()
  await run('hide')
  assert.match(host.notices.at(-1) ?? '', /Sidebar off/u)
  await run('show')
  assert.match(host.notices.at(-1) ?? '', /wider than 120/u)
  host.screen.mode = 'regular'
  await run('hide')
  await run('show')
  assert.match(host.notices.at(-1) ?? '', /fullscreen/u)
})

void test('show and hide are idempotent, status and invalid arguments never change intent', async t => {
  const { host, run } = setup(t)
  host.run()
  host.publish()
  await setImmediate()
  for (const [word, expected] of [
    ['hide', 'off'],
    ['show', 'on'],
  ] as const) {
    await run(word)
    await run(word)
    assert.match(host.notices.at(-1) ?? '', /already/u)
    for (const input of ['', 'toggle', 'show hide']) {
      await run(input)
      assert.equal(
        host.notices.at(-1),
        `Sidebar is ${expected}. Use /punt-panel show or /punt-panel hide.`,
      )
      assert.equal(host.widget?.render(144).length, expected === 'on' ? 0 : 1)
    }
  }
})
