import assert from 'node:assert/strict'
import { test } from 'node:test'

import type { ChoiceHost } from '../../plugin/hooks/saved-choices'
import type { PanelUnsaved } from '../../plugin/types'

import { SavedChoices } from '../../plugin/hooks/saved-choices'

/** What every session shares, and a restart keeps. */
class Store {
  sidebar: unknown
  folds: string[] | undefined
  version = 0
  isFailing = false

  check(): void {
    if (this.isFailing) throw new Error('The store is away')
  }
}

/** One session in plain memory, with a clock that the test moves. */
class Session implements ChoiceHost {
  readonly said: string[] = []
  readonly waiting: { ms: number; task: () => void }[] = []
  folded: string[] = []
  isWanted = true
  #unsaved: PanelUnsaved = { folds: {} }
  readonly #store: Store

  constructor(store: Store) {
    this.#store = store
  }

  readFolded = () => Promise.resolve(this.folded)
  readUnsaved = () => Promise.resolve(this.#unsaved)

  changeFolded = async (change: (now: string[]) => string[]) => {
    this.folded = await Promise.resolve(change(this.folded))
  }

  changeWanted = async (change: (now: boolean) => boolean) => {
    this.isWanted = await Promise.resolve(change(this.isWanted))
  }

  changeUnsaved = async (change: (now: PanelUnsaved) => PanelUnsaved) => {
    this.#unsaved = await Promise.resolve(change(this.#unsaved))
  }

  loadSidebar = async () => {
    await settled()
    this.#store.check()

    return this.#store.sidebar
  }

  saveSidebar = async (value: boolean) => {
    await settled()
    this.#store.check()
    this.#store.sidebar = value
  }

  loadFolds = async () => {
    await settled()
    this.#store.check()

    return { value: this.#store.folds, version: this.#store.version }
  }

  saveFolds = async (ids: string[], version: number) => {
    await settled()
    this.#store.check()
    if (version !== this.#store.version) return false
    this.#store.folds = ids
    this.#store.version += 1

    return true
  }

  later = (ms: number, task: () => void) => {
    this.waiting.push({ ms, task })
  }

  say = (text: string) => {
    this.said.push(text)
  }
}

/** Lets everything that can run now run to its end. */
function settled(): Promise<void> {
  return new Promise(done => {
    setImmediate(done)
  })
}

async function quiet(): Promise<void> {
  for (let i = 0; i < 20; i += 1) await settled()
}

for (const isOn of [true, false]) {
  void test(`a sidebar turned ${isOn ? 'on' : 'off'} stays so after a restart`, async () => {
    const store = new Store()
    store.sidebar = !isOn
    await new SavedChoices().chooseSidebar(new Session(store), isOn)
    await quiet()

    const restarted = new Session(store)
    const choices = new SavedChoices()
    assert.equal(choices.isKnown, false)
    await choices.load(restarted)
    assert.equal(choices.isKnown, true)
    assert.equal(restarted.isWanted, isOn)
  })
}

void test('a choice applies while saving fails, says so once, and is saved later', async () => {
  const store = new Store()
  const session = new Session(store)
  const choices = new SavedChoices()
  store.isFailing = true
  await choices.chooseSidebar(session, false)
  await quiet()
  assert.equal(session.isWanted, false)
  assert.equal(session.waiting.length, 1)

  session.waiting.shift()?.task()
  await quiet()
  assert.equal(session.said.length, 1)
  assert.deepEqual(
    session.waiting.map(({ ms }) => ms),
    [1000],
  )

  store.isFailing = false
  session.waiting.shift()?.task()
  await quiet()
  assert.equal(store.sidebar, false)
  assert.equal(session.waiting.length, 0)
})

void test('two sessions folding at once keep each other’s folds', async () => {
  const store = new Store()
  const [one, two] = [new Session(store), new Session(store)]
  await Promise.all([
    new SavedChoices().toggleFold(one, 'biff'),
    new SavedChoices().toggleFold(two, 'lux'),
  ])
  await quiet()
  assert.deepEqual(new Set(store.folds), new Set(['biff', 'lux']))
})

void test('two quick presses fold and unfold', async () => {
  const store = new Store()
  const session = new Session(store)
  const choices = new SavedChoices()
  await Promise.all([choices.toggleFold(session, 'biff'), choices.toggleFold(session, 'biff')])
  await quiet()
  assert.deepEqual(session.folded, [])
  assert.deepEqual(store.folds, [])
})
