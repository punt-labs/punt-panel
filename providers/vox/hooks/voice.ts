import type { PanelRow, PanelSection } from 'punt-panel'

type Music = {
  state: 'playing' | 'paused' | 'stopped'
  album: string
  /** Which track of how many. Empty when none is playing. */
  place: string
  /** Why it stopped, when Vox says. */
  fault: string
}

/** What Vox says about itself in the folder of this session. */
export type VoxStatus = {
  isOn: boolean
  voice: string
  provider: string
  /** Why Vox cannot speak. Empty when it can. */
  trouble: string
  /** Whether notifications are spoken. If not, they are chimes. */
  isSpeaking: boolean
  /** `y` on, `c` continuous, `n` off. */
  level: string
  music: Music | undefined
  /** The albums being made. */
  making: string[]
}

type Fields = Readonly<Record<string, unknown>>

const PROVIDERS = new Map([
  ['elevenlabs', 'ElevenLabs'],
  ['openai', 'OpenAI'],
  ['polly', 'Polly'],
  ['say', 'Say'],
  ['espeak', 'eSpeak'],
])
const MAKING = 'making: '

function isFields(value: unknown): value is Fields {
  return typeof value === 'object' && value !== null
}

function fieldsIn(fields: Fields, key: string): Fields {
  const value = fields[key]

  return isFields(value) ? value : {}
}

function textIn(fields: Fields, key: string): string {
  const value = fields[key]

  return typeof value === 'string' ? value : ''
}

function musicIn(program: Fields): Music | undefined {
  const album = textIn(program, 'name')
  if (album === '') return undefined
  const track = fieldsIn(program, 'now_playing')
  const place = [track['index'], track['of']].filter(part => typeof part === 'number').join(' of ')
  const fault = textIn(fieldsIn(program, 'playback_error'), 'reason')
  const state = program['paused'] === true ? 'paused' : 'playing'

  return { state: place === '' ? 'stopped' : state, album, place, fault }
}

function makingIn(program: Fields): string[] {
  const notes: unknown = program['creation']
  const lines = Array.isArray(notes) ? notes.filter(note => typeof note === 'string') : []

  return lines.filter(note => note.startsWith(MAKING)).map(note => note.slice(MAKING.length))
}

function parse(text: string): Fields {
  const raw: unknown = JSON.parse(text)

  return isFields(raw) ? raw : {}
}

/**
 * Reads what `vox status --json` and `vox music status --json` print. Throws
 * when either is something else, and when Vox's own service is not running.
 */
export function parseStatus(settings: string, music: string): VoxStatus {
  const own = parse(settings)
  if (own['daemon'] !== 'running') throw new TypeError('Vox is not running')
  const { program } = parse(music)
  if (!isFields(program)) throw new TypeError('not a Vox music status')
  const provider = textIn(own, 'provider')

  return {
    isOn: own['enabled'] !== false,
    voice: textIn(own, 'voice') || 'Default voice',
    provider: PROVIDERS.get(provider) ?? provider,
    trouble: textIn(own, 'selection_error'),
    // As in Vox, no setting means speech.
    isSpeaking: own['speak'] !== 'n',
    level: textIn(own, 'notify'),
    music: musicIn(program),
    making: makingIn(program),
  }
}

function voiceRows({ voice, provider, trouble }: VoxStatus): PanelRow[] {
  const row: PanelRow = {
    dot: trouble ? 'error' : 'success',
    left: { text: voice, bold: true },
    right: { text: provider, tone: 'muted' },
  }

  if (!trouble) return [row]

  return [
    row,
    { left: { text: 'Cannot speak', tone: 'error' } },
    { left: { text: trouble, tone: 'error' }, isNested: true },
  ]
}

function speechRow({ isSpeaking, level }: VoxStatus): PanelRow {
  if (level === 'n') {
    return {
      left: { text: 'Notifications off', tone: 'muted' },
      right: { text: 'vox notify normal', tone: 'muted' },
    }
  }
  const text = isSpeaking ? 'Speech on' : 'Chimes only'

  return {
    left: { text: level === 'c' ? `${text}, continuous` : text },
    right: { text: isSpeaking ? '/vox:mute' : '/vox:unmute', tone: 'muted' },
    action: 'speech',
  }
}

function musicRows(music: Music | undefined): PanelRow[] {
  if (!music) return [{ left: { text: 'No music', tone: 'muted' } }]
  const { state, album, place, fault } = music
  const name: PanelRow = { left: { text: album }, isNested: true }
  if (state === 'stopped') {
    const why: PanelRow = { left: { text: fault, tone: 'error' }, isNested: true }

    return [{ left: { text: 'Music stopped', tone: 'error' } }, name, ...(fault ? [why] : [])]
  }

  return [
    {
      left: { text: `Music ${state}` },
      right: { text: place, tone: 'muted' },
      action: 'music',
    },
    name,
  ]
}

function makingRows(albums: readonly string[]): PanelRow[] {
  if (albums.length === 0) return []

  return [
    { left: { text: 'Making music', tone: 'muted' } },
    ...albums.map(text => ({ left: { text }, isNested: true })),
  ]
}

function summaryOf(status: VoxStatus): PanelSection['summary'] {
  if (status.trouble) return { text: 'cannot speak', tone: 'error' }
  const spoken = status.isSpeaking ? 'speech on' : 'chimes only'
  const text = status.level === 'n' ? 'notifications off' : spoken

  return { text: status.music?.state === 'playing' ? `${text} · music` : text, tone: 'muted' }
}

/** Vox's rows, for a service that answered. */
export function voxSection(status: VoxStatus): PanelSection {
  const section = { id: 'vox', title: 'Vox' }
  if (!status.isOn) {
    const left = { text: 'Off here', tone: 'muted' } as const
    const right = { text: '/vox:vox enable', tone: 'muted' } as const

    return { ...section, summary: { text: 'off', tone: 'muted' }, rows: [{ left, right }] }
  }

  return {
    ...section,
    summary: summaryOf(status),
    rows: [
      ...voiceRows(status),
      speechRow(status),
      ...musicRows(status.music),
      ...makingRows(status.making),
    ],
  }
}
