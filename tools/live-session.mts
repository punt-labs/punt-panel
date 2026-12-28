import { spawnSync } from 'node:child_process'
import { globSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

import type { PanelSection } from '../plugin/types/index.d.ts'

import { BUILD, CLAUDE, ROOT, TMUX, mustPass, run } from './project.mts'

/** Never sent anywhere useful: it only gets a session past the sign-in screen. */
const KEY = 'no-such-key'
/** Starts every terminal control sequence. */
const ESCAPE = '\u{1B}'
const WAIT_MS = 45_000

/** A person's home folder that has nothing in it but the answers to first-run questions. */
export class DisposableHome {
  readonly path: string

  constructor() {
    mkdirSync(BUILD, { recursive: true })
    this.path = mkdtempSync(join(BUILD, 'home-'))
  }

  /** Answers the first-run questions. The folder a session trusts is its Git repository. */
  async prepare(): Promise<void> {
    const common = await run('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'])
    const repo = dirname(mustPass('git rev-parse', common).trim())
    const project = {
      hasTrustDialogAccepted: true,
      hasClaudeMdExternalIncludesApproved: false,
      hasClaudeMdExternalIncludesWarningShown: true,
    }
    const answers = {
      hasCompletedOnboarding: true,
      theme: 'dark',
      customApiKeyResponses: { approved: [KEY], rejected: [] },
      projects: { [ROOT]: project, [repo]: project },
    }
    writeFileSync(join(this.path, '.claude.json'), JSON.stringify(answers))
  }

  /** Writes a mod that shows this section, and returns its folder. */
  addTool(section: PanelSection): string {
    const folder = join(this.path, 'tool')
    const hook = `export const register = on => {
      on('session.start', async ($, e, next) => {
        await $.panel.put(${JSON.stringify(section)})
        return next(e)
      })
    }`
    const files = {
      '.claude-plugin/plugin.json': JSON.stringify({
        name: 'some-tool',
        version: '0.1.0',
        description: 'Shows one section',
        dependencies: ['punt-panel@punt-panel'],
      }),
      'hooks/hooks.json': JSON.stringify({ modules: ['./register.js'] }),
      'hooks/register.js': hook,
    }
    for (const [name, text] of Object.entries(files)) {
      mkdirSync(dirname(join(folder, name)), { recursive: true })
      writeFileSync(join(folder, name), text)
    }

    return folder
  }

  /** Configure a local Pi session without a provider or network discovery. */
  preparePi(mode: 'fullscreen' | 'regular'): void {
    const directory = join(this.path, '.pi', 'agent')
    mkdirSync(directory, { recursive: true })
    writeFileSync(
      join(directory, 'settings.json'),
      JSON.stringify({ tuiMode: mode, quietStartup: true }),
    )
  }

  /** What the mods have written to Claude Code's store so far. */
  saved(): string {
    const files = globSync(join(this.path, '.claude/plugins/store/*.json'))

    return files.map(file => readFileSync(file, 'utf8')).join('\n')
  }

  /** The whole environment of a program run in this home. */
  get environment(): NodeJS.ProcessEnv {
    return {
      HOME: this.path,
      PATH: process.env['PATH'],
      TERM: 'xterm-256color',
      LANG: 'C.UTF-8',
      ANTHROPIC_API_KEY: KEY,
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
      CLAUDE_CODE_NO_FLICKER: '1',
      PI_OFFLINE: '1',
      PI_SKIP_VERSION_CHECK: '1',
      PI_CODING_AGENT_DIR: join(this.path, '.pi', 'agent'),
    }
  }

  remove(): void {
    rmSync(this.path, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  }
}

/** A real host session on a terminal of its own. */
export class LiveSession {
  /** A new one for each start: the last server may still be closing its own. */
  #socket = ''
  #starts = 0
  readonly #home: DisposableHome
  #isRunning = false

  constructor(home: DisposableHome) {
    this.#home = home
  }

  start(columns: number, args: readonly string[] = [], program = CLAUDE): void {
    this.#starts += 1
    this.#socket = `punt-panel-${process.pid}-${this.#starts}`
    const size = ['-x', String(columns), '-y', '45']
    // A session that ends early stays on screen, so a failure can show why.
    const keep = ['set-option', '-g', 'remain-on-exit', 'on', ';']
    const open = ['new-session', '-d', ...size, '-c', ROOT, program, ...args]
    this.#tmux('-f', '/dev/null', 'start-server', ';', ...keep, ...open)
    this.#isRunning = true
  }

  screen(): string {
    return this.#tmux('capture-pane', '-p')
  }

  /** The screen with its color codes. */
  painted(): string {
    return this.#tmux('capture-pane', '-p', '-e')
  }

  /** Leave a draft in the input without sending a model request. */
  typeDraft(text: string): void {
    this.#tmux('send-keys', '-l', text)
  }

  /** Runs a slash command. */
  async command(text: string): Promise<void> {
    this.#tmux('send-keys', '-l', `${text} `)
    await sleep(1000)
    this.#tmux('send-keys', 'Enter')
  }

  /** Clicks the first place on the screen that shows this text. */
  click(text: string): void {
    const at = this.#placeOf(text)
    this.#tmux('send-keys', '-l', `${ESCAPE}[<0;${at}M${ESCAPE}[<0;${at}m`)
  }

  /** Moves the pointer onto it without a click. */
  pointAt(text: string): void {
    this.#tmux('send-keys', '-l', `${ESCAPE}[<35;${this.#placeOf(text)}M`)
  }

  #placeOf(text: string): string {
    const lines = this.screen().split('\n')
    const row = lines.findIndex(line => line.includes(text))
    if (row === -1) throw new Error(`Not on screen: ${text}\n${lines.join('\n')}`)

    return `${(lines[row] ?? '').indexOf(text) + 1};${row + 1}`
  }

  resize(columns: number): void {
    this.#tmux('resize-window', '-x', String(columns), '-y', '45')
  }

  /** Waits until this holds. On failure, shows the screen. */
  async until(what: string, isTrue: () => boolean): Promise<void> {
    const end = Date.now() + WAIT_MS
    while (!isTrue()) {
      if (Date.now() > end) throw new Error(`Timed out: ${what}\n${this.#everything()}`)
      await sleep(250)
    }
  }

  /** The screen and what has scrolled off it, such as a program's last words. */
  #everything(): string {
    return this.#tmux('capture-pane', '-p', '-S', '-')
  }

  stop(): void {
    if (this.#isRunning) this.#tmux('kill-server')
    this.#isRunning = false
  }

  #tmux(...args: string[]): string {
    const done = spawnSync(TMUX, ['-L', this.#socket, ...args], {
      env: this.#home.environment,
      encoding: 'utf8',
    })
    if (done.error) throw done.error
    if (done.status !== 0) throw new Error(`tmux ${args.join(' ')}: ${done.stderr}`)

    return done.stdout
  }
}
