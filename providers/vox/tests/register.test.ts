import type { On } from 'claude-code'

import { expect, mock, test } from 'claude-code/testing'

import { PLAYING, music, settings } from './answer'
import { FakePanel, START, printed } from './panel'
import { BAND, presser } from './presser'

/** The `vox` command. */
class FakeVox {
  notify = 'n'
  speak = 'y'
  isPaused = false
  mode = 'playing'
  reads = 0
  readonly changes: unknown[] = []
  /** Where the session is now, and every folder Vox was run in. */
  folder: string | undefined = '/work'
  readonly folders = new Set<unknown>()
  /** What it ends with. While undefined, it cannot be run. */
  exitCode: number | undefined = 0
  /** While set, the next settings are what they are now, but only once this is done. */
  slow: Promise<void> | undefined

  constructor(on: On) {
    on('session.root', () => ({ value: '/start' }))
    on('session.cwd', () => {
      if (this.folder === undefined) throw new Error('no folder')

      return { value: this.folder }
    })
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

      return settings({ notify: this.notify, speak: this.speak })
    }
    if (command === 'music status --json') {
      return music({ ...PLAYING, mode: this.mode, paused: this.isPaused })
    }
    this.changes.push(command)
    if (this.exitCode === 0) this.#obey(command)

    return ''
  }

  #obey(command: string): void {
    if (command.startsWith('speak')) this.speak = command.slice(-1)
    else if (command.startsWith('notify')) this.notify = command === 'notify normal' ? 'y' : 'c'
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
  expect(panel.lines).toEqual(['adam', 'Notify off', 'Voice on', 'Music on'])
  await clock.advance(60_000)
  expect(panel.puts).toBe(2)
  expect([...vox.folders]).toEqual(['/work'])
  for (const exitCode of [undefined, 1]) {
    vox.exitCode = exitCode
    await clock.advance(120_000)
    expect(panel.shown).toBe('unavailable')
    vox.exitCode = 0
    await clock.advance(31_000)
    expect(panel.lines).toContain('Voice on')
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
  expect(panel.lines).toContain('Voice on')
})

const PRESSES = [
  ['notify', 'Notify on'],
  ['notify', 'Notify cont.'],
  ['notify', 'Notify on'],
  ['voice', 'Voice off'],
  ['voice', 'Voice on'],
  ['music', 'Music off'],
  ['music', 'Music on'],
] as const

test('a press changes each switch', { plugins: [presser] }, async ($, on) => {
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
  expect(vox.changes).toEqual([
    'notify normal',
    'notify continuous',
    'notify normal',
    'speak n',
    'speak y',
    'music pause',
    'music resume',
  ])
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
    await ui.press({ key: 'vox voice' })
    await clock.advance(1)
    expect(panel.lines).toContain('Voice on')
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
  await ui.press({ key: 'vox voice' })
  await clock.advance(1)
  slow.resolve(undefined)
  await clock.advance(1)
  expect(panel.lines).toContain('Voice off')
  vox.speak = 'y'
  await clock.advance(30_000)
  expect(panel.lines).toContain('Voice on')
  await ui.unmount()
})

test('a press plays the last album when none is loaded', { plugins: [presser] }, async ($, on) => {
  const clock = mock.clock(on)
  const panel = new FakePanel(on)
  const vox = new FakeVox(on)
  vox.mode = 'off'
  await $.session.start(START)
  await clock.advance(1)
  expect(panel.lines).toContain('Music off')
  const ui = await $.ui.mount(BAND)
  await ui.press({ key: 'vox music' })
  await clock.advance(1)
  expect(vox.changes).toEqual(['music play'])
  expect(panel.lines).toContain('Music on')
  await ui.unmount()
})

test(
  'the settings are those of the folder the session is in',
  { plugins: [presser] },
  async ($, on) => {
    const clock = mock.clock(on)
    new FakePanel(on)
    const vox = new FakeVox(on)
    await $.session.start(START)
    await clock.advance(1)
    expect([...vox.folders]).toEqual(['/work'])
    vox.folders.clear()
    vox.folder = '/other'
    const ui = await $.ui.mount(BAND)
    // The panel still shows the first folder, so a press changes that one.
    await ui.press({ key: 'vox voice' })
    await clock.advance(1)
    expect([...vox.folders]).toEqual(['/work'])
    vox.folders.clear()
    await clock.advance(30_000)
    expect([...vox.folders]).toEqual(['/other'])
    await ui.unmount()
  },
)

test('without a folder, Vox is asked again later', async ($, on) => {
  const clock = mock.clock(on)
  const panel = new FakePanel(on)
  const vox = new FakeVox(on)
  vox.folder = undefined
  await $.session.start(START)
  await clock.advance(1)
  expect(panel.shown).toBe('unavailable')
  vox.folder = '/work'
  await clock.advance(31_000)
  expect(panel.lines).toContain('Voice on')
})

test('a change of folder is shown within a second, and only once', async ($, on) => {
  const clock = mock.clock(on)
  new FakePanel(on)
  const vox = new FakeVox(on)
  await $.session.start(START)
  await clock.advance(1)
  vox.folders.clear()
  vox.folder = '/other'
  await clock.advance(1000)
  expect([...vox.folders]).toEqual(['/other'])
  await clock.advance(5000)
  expect(vox.reads).toBe(2)
  vox.folder = undefined
  await clock.advance(5000)
  expect(vox.reads).toBe(2)
})

test(
  'a press during a change of folder does not hide the new one',
  { plugins: [presser] },
  async ($, on) => {
    const clock = mock.clock(on)
    new FakePanel(on)
    const vox = new FakeVox(on)
    await $.session.start(START)
    await clock.advance(1)
    const ui = await $.ui.mount(BAND)
    const slow = Promise.withResolvers<undefined>()
    vox.slow = slow.promise
    vox.folder = '/other'
    await clock.advance(1000)
    await ui.press({ key: 'vox voice' })
    await clock.advance(1)
    slow.resolve(undefined)
    await clock.advance(1)
    vox.folders.clear()
    await clock.advance(1000)
    expect([...vox.folders]).toEqual(['/other'])
    await ui.unmount()
  },
)
