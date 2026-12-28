import type { On } from 'claude-code'

import { expect, mock, test } from 'claude-code/testing'

import { PLAYING, music, settings } from './answer'
import { FakePanel, START, printed } from './panel'
import { BAND, presser } from './presser'

/** The `vox` command. */
class FakeVox {
  speak = 'y'
  isPaused = false
  isPlaying = true
  reads = 0
  readonly changes: unknown[] = []
  readonly folders = new Set<unknown>()
  /** What it ends with. While undefined, it cannot be run. */
  exitCode: number | undefined = 0
  /** While set, the next settings are what they are now, but only once this is done. */
  slow: Promise<void> | undefined

  constructor(on: On) {
    on('session.root', () => ({ value: '/work' }))
    on('process.run', async (_, { argv, init }) => {
      this.folders.add(init?.cwd)
      if (this.exitCode === undefined) throw new Error('vox is not installed')
      const { value } = printed(this.#run(argv.slice(1).join(' ')))
      const { slow } = this
      this.slow = undefined
      await slow

      return { value: { ...value, exitCode: this.exitCode } }
    })
  }

  #run(command: string): string {
    if (command === 'status --json') {
      this.reads += 1

      return settings({ speak: this.speak })
    }
    if (command === 'music status --json') {
      return music(this.isPlaying ? { ...PLAYING, paused: this.isPaused } : {})
    }
    this.changes.push(command)
    if (this.exitCode === 0) this.#obey(command)

    return ''
  }

  #obey(command: string): void {
    if (command.startsWith('speak')) this.speak = command.slice(-1)
    else this.isPaused = command === 'music pause'
  }
}

test('Vox is asked for as long as the session lasts, through failures', async ($, on) => {
  const clock = mock.clock(on)
  const panel = new FakePanel(on)
  const vox = new FakeVox(on)
  panel.refusals = 1
  await $.session.start(START)
  await clock.advance(1)
  expect(panel.shown).toBeUndefined()
  await clock.advance(30_000)
  expect(panel.lines).toEqual(['adam', 'Speech on', 'Music playing', 'slow-rain'])
  await clock.advance(60_000)
  expect(panel.puts).toBe(2)
  expect([...vox.folders]).toEqual(['/work'])
  for (const exitCode of [undefined, 1]) {
    vox.exitCode = exitCode
    await clock.advance(120_000)
    expect(panel.shown).toBe('unavailable')
    vox.exitCode = 0
    await clock.advance(31_000)
    expect(panel.lines).toContain('Speech on')
  }
})

test('a section the panel had no room for is sent again', async ($, on) => {
  const clock = mock.clock(on)
  const panel = new FakePanel(on)
  new FakeVox(on)
  panel.isFull = true
  await $.session.start(START)
  await clock.advance(1)
  panel.isFull = false
  await clock.advance(30_000)
  expect(panel.lines).toContain('Speech on')
})

const PRESSES = [
  ['speech', 'Chimes only'],
  ['speech', 'Speech on'],
  ['music', 'Music paused'],
  ['music', 'Music playing'],
] as const

test('a press changes speech or music, both ways', { plugins: [presser] }, async ($, on) => {
  const clock = mock.clock(on)
  const panel = new FakePanel(on)
  const vox = new FakeVox(on)
  await $.session.start(START)
  await clock.advance(1)
  const ui = await $.ui.mount(BAND)
  for (const [key, words] of PRESSES) {
    await ui.press({ key: `vox ${key}` })
    await clock.advance(1)
    expect(panel.lines).toContain(words)
  }
  expect(vox.changes).toEqual(['speak n', 'speak y', 'music pause', 'music resume'])
  // Each was shown without asking Vox again.
  expect(vox.reads).toBe(1)
  await ui.unmount()
})

test('a press that Vox refuses is reported', { plugins: [presser] }, async ($, on) => {
  const clock = mock.clock(on)
  const panel = new FakePanel(on)
  const vox = new FakeVox(on)
  const toasts: unknown[] = []
  on('ui.toast', (_, e) => {
    toasts.push(e.text)

    return { value: undefined }
  })
  await $.session.start(START)
  const ui = await $.ui.mount(BAND)
  await clock.advance(1)
  for (const exitCode of [1, undefined]) {
    vox.exitCode = exitCode
    await ui.press({ key: 'vox speech' })
    await clock.advance(1)
    expect(panel.lines).toContain('Speech on')
  }
  await ui.press({ key: 'vox other' })
  await clock.advance(1)
  const refusal = 'Vox did not make the change. Try again.'
  expect(toasts).toEqual([refusal, refusal, 'other not handled'])
  await ui.unmount()
})

test('a slow answer from before a press is dropped', { plugins: [presser] }, async ($, on) => {
  const clock = mock.clock(on)
  const panel = new FakePanel(on)
  const vox = new FakeVox(on)
  await $.session.start(START)
  await clock.advance(1)
  const ui = await $.ui.mount(BAND)
  const slow = Promise.withResolvers<undefined>()
  vox.slow = slow.promise
  await clock.advance(30_000)
  await ui.press({ key: 'vox speech' })
  await clock.advance(1)
  slow.resolve(undefined)
  await clock.advance(1)
  expect(panel.lines).toContain('Chimes only')
  vox.speak = 'y'
  await clock.advance(30_000)
  expect(panel.lines).toContain('Speech on')
  await ui.unmount()
})

test(
  'a press on something no longer there changes nothing',
  { plugins: [presser] },
  async ($, on) => {
    const clock = mock.clock(on)
    new FakePanel(on)
    const vox = new FakeVox(on)
    vox.isPlaying = false
    await $.session.start(START)
    await clock.advance(1)
    const ui = await $.ui.mount(BAND)
    await ui.press({ key: 'vox music' })
    await clock.advance(1)
    expect(vox.changes).toEqual([])
    await ui.unmount()
  },
)

test('two presses at once both show', { plugins: [presser] }, async ($, on) => {
  const clock = mock.clock(on)
  const panel = new FakePanel(on)
  const vox = new FakeVox(on)
  await $.session.start(START)
  await clock.advance(1)
  const ui = await $.ui.mount(BAND)
  const slow = Promise.withResolvers<undefined>()
  vox.slow = slow.promise
  const first = ui.press({ key: 'vox speech' })
  await clock.advance(1)
  await ui.press({ key: 'vox music' })
  await clock.advance(1)
  slow.resolve(undefined)
  await first
  await clock.advance(1)
  expect(panel.lines.slice(1, 3)).toEqual(['Chimes only', 'Music paused'])
  await ui.unmount()
})

test('a slow panel ends with the newest section', { plugins: [presser] }, async ($, on) => {
  const clock = mock.clock(on)
  const panel = new FakePanel(on)
  const vox = new FakeVox(on)
  await $.session.start(START)
  await clock.advance(1)
  const ui = await $.ui.mount(BAND)
  const slow = Promise.withResolvers<undefined>()
  panel.slow = slow.promise
  vox.isPaused = true
  await clock.advance(30_000)
  const press = ui.press({ key: 'vox speech' })
  await clock.advance(1)
  slow.resolve(undefined)
  await press
  await clock.advance(1)
  expect(panel.lines).toContain('Chimes only')
  await ui.unmount()
})
