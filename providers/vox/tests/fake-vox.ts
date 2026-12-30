import type { On } from 'claude-code'

import { PLAYING, music, settings } from './answer'
import { printed } from './panel'

/** The `vox` command. */
export class FakeVox {
  notify = 'n'
  speak = 'y'
  isPaused = false
  mode = 'playing'
  reads = 0
  readonly changes: unknown[] = []
  /** Where the session is now, and every folder Vox was run in. */
  folder: string | undefined = '/work'
  readonly folders = new Set<unknown>()
  /** The folders where Vox is not enabled. */
  readonly offIn = new Set<unknown>()
  /** While set, only the settings wait for it. The music is answered at once. */
  slowSettings: Promise<void> | undefined
  /** What it ends with. While undefined, it cannot be run. */
  exitCode: number | undefined = 0
  /** While false, only the question about the music fails. */
  hasMusic = true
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
      const { value } = printed(this.#run(argv.slice(1).join(' '), init?.cwd))
      const { slow } = this
      this.slow = undefined
      await slow
      if (argv[1] === 'status') await this.slowSettings

      const isRefused = argv[1] === 'music' && argv[2] === 'status' && !this.hasMusic

      return { value: { ...value, exitCode: isRefused ? 1 : this.exitCode } }
    })
  }

  #run(command: string, folder: unknown): string {
    if (command === 'status --json') {
      this.reads += 1

      return settings({ enabled: !this.offIn.has(folder), notify: this.notify, speak: this.speak })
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
