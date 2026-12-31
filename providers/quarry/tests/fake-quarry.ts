import type { On } from 'claude-code'

import { printed } from './panel'

/** When the tests take place. */
export const NOW = Date.parse('2026-12-30T12:00:00Z')

type Document = { path: string; at?: string }

/** What `quarry --json list documents` prints, cut down. */
export function documents(...list: Document[]): string {
  return JSON.stringify(
    list.map(({ path, at = '2026-12-27 06:27:23.833828+00:00' }) => ({
      document_name: 'a',
      document_path: path,
      ingestion_timestamp: at,
    })),
  )
}

/** What `quarry --json list registrations` prints, with one folder inside another. */
export const REGISTRATIONS = JSON.stringify([
  { collection: 'home', directory: '/home/me', watch_state: 'watched' },
  { collection: 'app', directory: '/home/me/app', watch_state: 'scan-only' },
])

/** What `quarry --json status` prints, cut down. */
export function status(isOn: boolean): string {
  return JSON.stringify({
    enablement: isOn ? 'Quarry on: project enabled' : 'Quarry off: no marker',
  })
}

/** What `ethos session show --json` prints, cut down: a person, a subagent and the agent. */
export const ROSTER = JSON.stringify({
  participants: [
    { agent_id: 'me', persona: 'me' },
    { agent_id: 'a1', persona: 'rmh', parent: '7' },
    { agent_id: '7', persona: 'claude', parent: 'me' },
  ],
})

/** What `ethos ext get claude quarry --json` prints. */
export const MEMORY = '{"memory_collection":"memory-claude"}'

/** The `quarry` and `ethos` commands, in a session that started in `/home/me/app`. */
export class FakeQuarry {
  isOn = true
  hasEthos = true
  registrations = REGISTRATIONS
  /** What `quarry` ends with. */
  exitCode = 0
  /** How it takes a change. Quarry can turn off and still end with an error. */
  onChange: 'obey' | 'refuse' | 'change and fail' = 'obey'
  reads = 0
  readonly changes: string[] = []
  readonly folders = new Set<unknown>()
  /** While set, the next status or change is answered only once this is done. */
  slow: Promise<void> | undefined
  readonly holds: Record<string, string> = {
    app: documents({ path: '/a' }, { path: '/b' }, { path: '' }),
    'memory-claude': documents({ path: '' }, { path: '' }, { path: '' }),
  }

  constructor(on: On) {
    on('session.id', () => ({ value: 's1' }))
    on('session.root', () => ({ value: '/home/me/app' }))
    on('process.run', async (_, { argv, init }) => {
      this.folders.add(init?.cwd)
      if (argv[0] === 'ethos') {
        if (!this.hasEthos) throw new Error('ethos is not installed')

        const command = argv.slice(1).join(' ')
        if (command === 'session show s1 --json') return printed(ROSTER)
        if (command === 'ext get claude quarry --json') return printed(MEMORY)

        // As `ethos whoami` does here: a mod's commands have no session of their own.
        return { value: { ...printed('').value, exitCode: 1 } }
      }
      const { value } = printed(await this.#run(argv.slice(1).join(' ')))

      const isChange = argv[1] !== '--json'
      const isFailed = isChange && this.onChange !== 'obey'

      return { value: { ...value, exitCode: isFailed ? 1 : this.exitCode } }
    })
  }

  async #run(command: string): Promise<string> {
    if (command === '--json list registrations') return this.registrations
    const collection = /^--json list documents --collection (.+)$/.exec(command)?.[1]
    if (collection !== undefined) return this.holds[collection] ?? '[]'
    const wasOn = this.isOn
    const { slow } = this
    this.slow = undefined
    await slow
    if (command === '--json status') {
      this.reads += 1

      return status(wasOn)
    }
    this.changes.push(command)
    if (this.onChange !== 'refuse') this.isOn = command === 'enable'

    return ''
  }
}
