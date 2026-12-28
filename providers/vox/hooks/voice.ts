import type { PanelRow, PanelSection } from 'punt-panel'

/** What Vox says about itself in the folder of this session. */
export type VoxStatus = {
  isOn: boolean
  voice: string
  /** The provider and its model. */
  engine: string
  /** Why Vox cannot speak. Empty when it can. */
  trouble: string
  notify: 'on' | 'cont.' | 'off'
  /** Whether notifications are spoken. If not, they are chimes. */
  isSpeaking: boolean
  music: 'on' | 'paused' | 'off'
  /** Why the music stopped, when Vox says. */
  fault: string
}

type Fields = Readonly<Record<string, unknown>>

const PROVIDERS = new Map([
  ['elevenlabs', 'ElevenLabs'],
  ['openai', 'OpenAI'],
  ['polly', 'Polly'],
  ['say', 'Say'],
  ['espeak', 'eSpeak'],
])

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

function engineIn(own: Fields): string {
  const provider = textIn(own, 'provider')
  // The provider is named beside it, so `eleven_v3` is just `v3`.
  const model = textIn(own, 'model').replace('eleven_', '')

  return `${PROVIDERS.get(provider) ?? provider} ${model}`.trim()
}

function notifyIn(own: Fields): VoxStatus['notify'] {
  const level = textIn(own, 'notify')
  if (level === 'c') return 'cont.'

  return level === 'y' ? 'on' : 'off'
}

function musicIn(program: Fields): VoxStatus['music'] {
  if (program['mode'] !== 'playing') return 'off'

  return program['paused'] === true ? 'paused' : 'on'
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

  return {
    isOn: own['enabled'] !== false,
    voice: textIn(own, 'voice') || 'Default voice',
    engine: engineIn(own),
    trouble: textIn(own, 'selection_error'),
    notify: notifyIn(own),
    // As in Vox, no setting means speech.
    isSpeaking: own['speak'] !== 'n',
    music: musicIn(program),
    fault: textIn(fieldsIn(program, 'playback_error'), 'reason'),
  }
}

function voiceRows({ voice, engine, trouble }: VoxStatus): PanelRow[] {
  const row: PanelRow = {
    dot: trouble ? 'error' : 'success',
    left: { text: voice, bold: true },
    right: { text: engine, tone: 'muted' },
  }

  if (!trouble) return [row]

  return [
    row,
    { left: { text: 'Cannot speak', tone: 'error' } },
    { left: { text: trouble, tone: 'error' }, isNested: true },
  ]
}

function switchRows({ notify, isSpeaking, music, fault }: VoxStatus): PanelRow[] {
  const why: PanelRow = { left: { text: fault, tone: 'error' }, isNested: true }

  return [
    { left: { text: `Notify ${notify}` }, action: 'notify' },
    {
      left: { text: isSpeaking ? 'Voice on' : 'Voice off' },
      right: { text: isSpeaking ? '/vox:mute' : '/vox:unmute', tone: 'muted' },
      action: 'voice',
    },
    {
      left: { text: music === 'on' ? 'Music on' : 'Music off' },
      right: { text: '/vox:music', tone: 'muted' },
      action: 'music',
    },
    ...(fault ? [why] : []),
  ]
}

function summaryOf({ trouble, notify, isSpeaking, music }: VoxStatus): PanelSection['summary'] {
  if (trouble) return { text: 'cannot speak', tone: 'error' }
  const switches = { notify: notify !== 'off', voice: isSpeaking, music: music === 'on' }
  const on = Object.entries(switches).filter(([, isOn]) => isOn)
  const names = on.map(([name]) => name).join(', ')

  return { text: names ? `${names} on` : 'all off', tone: 'muted' }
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
    rows: [...voiceRows(status), ...switchRows(status)],
  }
}
