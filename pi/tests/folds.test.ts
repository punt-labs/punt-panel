import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { setImmediate } from 'node:timers/promises'

import { choiceDirectory, Folds } from '../folds'

void test('the agent directory override replaces the default location', () => {
  assert.equal(choiceDirectory(undefined), join(homedir(), '.pi', 'agent', 'punt-panel', 'folds'))
  assert.equal(choiceDirectory('/tmp/test-agent'), '/tmp/test-agent/punt-panel/folds')
})

function factory(store: string, notes: string[]): () => Folds {
  return () =>
    new Folds(
      store,
      () => undefined,
      text => {
        notes.push(text)
      },
    )
}

void test('folds survive restart, preserve other sessions and retry an unavailable store', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const home = mkdtempSync(join(tmpdir(), 'pi-folds-'))
  t.after(() => {
    rmSync(home, { recursive: true, force: true })
  })
  const store = join(home, 'choices')
  const notes: string[] = []
  const create = factory(store, notes)
  const first = create()
  const second = create()
  await first.toggle('lux')
  await second.toggle('biff')
  await setImmediate()
  const restored = create()
  await setImmediate()
  assert.ok(restored.has('lux') && restored.has('biff'))
  await restored.toggle('lux')
  await setImmediate()
  const next = create()
  await setImmediate()
  assert.equal(next.has('lux'), false)
  rmSync(store, { recursive: true })
  writeFileSync(store, 'unavailable')
  await restored.toggle('biff')
  await setImmediate()
  assert.equal(restored.has('biff'), false)
  assert.match(notes.join(' '), /restart/iu)
  rmSync(store)
  mkdirSync(join(store, 'biff'), { recursive: true })
  t.mock.timers.tick(500)
  await setImmediate()
  const saved = create()
  await setImmediate()
  assert.equal(saved.has('biff'), false)
  await saved.choose(true)
  await setImmediate()
  assert.equal(notes.length, 1, 'already visible is an idempotent save')
  restored.stop()
})

void test('a nonempty marker cannot be deleted by a failed unfold', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const home = mkdtempSync(join(tmpdir(), 'pi-preserve-'))
  t.after(() => {
    rmSync(home, { recursive: true, force: true })
  })
  const notes: string[] = []
  mkdirSync(join(home, 'lux'))
  writeFileSync(join(home, 'lux', 'keep'), 'not ours')
  const choice = new Folds(
    home,
    () => undefined,
    text => {
      notes.push(text)
    },
  )
  await setImmediate()
  assert.equal(choice.has('lux'), true)
  await choice.toggle('lux')
  await setImmediate()
  assert.equal(choice.has('lux'), false)
  assert.match(notes.join(' '), /not saved/iu)
  await choice.toggle('biff')
  await setImmediate()
  const other = new Folds(
    home,
    () => undefined,
    () => undefined,
  )
  await setImmediate()
  assert.ok(other.has('biff'))
  choice.stop()
})

void test('sidebar choice and folds recover independently after failed writes', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const home = mkdtempSync(join(tmpdir(), 'pi-store-'))
  t.after(() => {
    rmSync(home, { recursive: true, force: true })
  })
  const store = join(home, 'blocked')
  writeFileSync(store, 'blocked')
  const notes: string[] = []
  const create = factory(store, notes)
  const choice = create()
  await setImmediate()
  assert.match(notes.join(' '), /load/iu)
  await choice.choose(false)
  await choice.toggle('lux')
  await choice.toggle('../outside')
  await setImmediate()
  assert.equal(choice.wanted, false)
  assert.equal(choice.has('../outside'), false)
  rmSync(store)
  t.mock.timers.tick(500)
  await setImmediate()
  const again = create()
  await setImmediate()
  assert.equal(again.wanted, false)
  assert.equal(again.has('lux'), true)
  await again.choose(true)
  await setImmediate()
  const final = create()
  await setImmediate()
  assert.equal(final.wanted, true)
  final.stop()
  await final.toggle('biff')
  assert.equal(final.has('biff'), false)
})
