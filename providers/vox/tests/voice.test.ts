import { expect, test } from 'claude-code/testing'

import { parseMusic, parseStatus, voxSection } from '../hooks/voice'
import { NOTHING, PLAYING, music, settings } from './answer'

/** Each row as `left | right`, and the summary last. */
function words(settingsText: string, musicText = music()): string[] {
  const { rows, summary } = voxSection(parseStatus(settingsText, parseMusic(musicText)))

  return [
    ...rows.map(row => (row.right ? `${row.left.text} | ${row.right.text}` : row.left.text)),
    summary.text,
  ]
}

test('the voice and the three switches are shown', () => {
  expect(words(settings(), music(PLAYING))).toEqual([
    'adam | ElevenLabs v3',
    'Notify on',
    'Voice on | /vox:mute',
    'Music on | /vox:music',
    'notify, voice, music on',
  ])
  expect(words(settings({ notify: 'n', speak: 'n' }))).toEqual([
    'adam | ElevenLabs v3',
    'Notify off',
    'Voice off | /vox:unmute',
    'Music off | /vox:music',
    'off',
  ])
})

test('less usual settings are said as they are', () => {
  expect(words(settings({ notify: 'c' }))).toContain('Notify cont.')
  expect(words(settings({ notify: NOTHING }))).toContain('Notify off')
  expect(words(settings({ speak: NOTHING }))).toContain('Voice on | /vox:mute')
  expect(words(settings(), music({ ...PLAYING, paused: true }))).toContain('Music off | /vox:music')
  const other = settings({ voice: NOTHING, provider: 'new', model: NOTHING })
  expect(words(other)).toContain('Default voice | new')
})

test('trouble is said in words', () => {
  expect(words(settings({ selection_error: 'No key for ElevenLabs.' }))).toEqual([
    'adam | ElevenLabs v3',
    'Cannot speak',
    'No key for ElevenLabs.',
    'Notify on',
    'Voice on | /vox:mute',
    'Music off | /vox:music',
    'cannot speak',
  ])
  const fault = { part_index: 1, reason: 'mpv is not installed', kind: 'spawn' }
  const seen = words(settings(), music({ playback_error: fault }))
  expect(seen.slice(3, 5)).toEqual(['Music off | /vox:music', 'mpv is not installed'])
})

test('Vox turned off in the folder says how to turn it on', () => {
  const seen = words(settings({ enabled: false }), music(PLAYING))
  expect(seen).toEqual([
    'adam | ElevenLabs v3',
    'Notify off | /vox:vox enable',
    'Music on | /vox:music',
    'music on',
  ])
  expect(words(settings({ enabled: false })).slice(-2)).toEqual(['Music off | /vox:music', 'off'])
  expect(words(settings({ enabled: NOTHING }))).toContain('adam | ElevenLabs v3')
})

test('without its service, or with another answer, there is no status', () => {
  expect(() => parseStatus(settings({ daemon: 'not running' }), parseMusic(music()))).toThrow()
  for (const text of ['1', '[]', '{}', 'no']) {
    expect(() => parseStatus(text, parseMusic(music()))).toThrow()
    expect(() => parseMusic(text)).toThrow()
  }
})
