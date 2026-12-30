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
  music: 'on' | 'paused' | 'off' | 'unavailable'
  /** Why the music stopped, when Vox says. */
  fault: string
}

/** What Vox says about the music alone. */
export type Music = Pick<VoxStatus, 'music' | 'fault'>

/** For when only the question about the music fails. The settings are still known. */
export const NO_MUSIC: Music = { music: 'unavailable', fault: '' }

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

/** Reads what `vox music status --json` prints. Throws when it is something else. */
export function parseMusic(text: string): Music {
  const { program } = parse(text)
  if (!isFields(program)) throw new TypeError('not a Vox music status')

  return {
    music: musicIn(program),
    fault: textIn(fieldsIn(program, 'playback_error'), 'reason'),
  }
}

/**
 * Reads what `vox status --json` prints, and adds the music. Throws when it is
 * something else, and when Vox's own service is not running.
 */
export function parseStatus(settings: string, music: Music): VoxStatus {
  const own = parse(settings)
  if (own['daemon'] !== 'running') throw new TypeError('Vox is not running')

  return {
    ...music,
    isOn: own['enabled'] !== false,
    voice: textIn(own, 'voice') || 'Default voice',
    engine: engineIn(own),
    trouble: textIn(own, 'selection_error'),
    notify: notifyIn(own),
    // As in Vox, no setting means speech.
    isSpeaking: own['speak'] !== 'n',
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

function musicRows({ music, fault }: VoxStatus): PanelRow[] {
  if (music === 'unavailable') {
    return [{ left: { text: 'Music unavailable', tone: 'warning' } }]
  }
  const row: PanelRow = {
    left: { text: music === 'on' ? 'Music on' : 'Music off' },
    right: { text: '/vox:music', tone: 'muted' },
    action: 'music',
  }

  return fault ? [row, { left: { text: fault, tone: 'error' }, isNested: true }] : [row]
}

function noticeRows({ isOn, notify, isSpeaking }: VoxStatus): PanelRow[] {
  if (!isOn) {
    return [{ left: { text: 'Notify off' }, right: { text: '/vox:vox enable', tone: 'muted' } }]
  }

  return [
    { left: { text: `Notify ${notify}` }, action: 'notify' },
    {
      left: { text: isSpeaking ? 'Voice on' : 'Voice off' },
      right: { text: isSpeaking ? '/vox:mute' : '/vox:unmute', tone: 'muted' },
      action: 'voice',
    },
  ]
}

function summaryOf(status: VoxStatus): PanelSection['summary'] {
  const { isOn, trouble, notify, isSpeaking, music } = status
  if (isOn && trouble) return { text: 'cannot speak', tone: 'error' }
  const switches = {
    notify: isOn && notify !== 'off',
    voice: isOn && isSpeaking,
    music: music === 'on',
  }
  const on = Object.entries(switches).filter(([, isSet]) => isSet)
  const names = on.map(([name]) => name).join(', ')

  return { text: names ? `${names} on` : 'off', tone: 'muted' }
}

/** Vox's rows, for a service that answered. */
export function voxSection(status: VoxStatus): PanelSection {
  return {
    id: 'vox',
    title: 'Vox',
    summary: summaryOf(status),
    // The music belongs to the whole computer, so it shows even where Vox is off.
    rows: [...voiceRows(status), ...noticeRows(status), ...musicRows(status)],
  }
}
