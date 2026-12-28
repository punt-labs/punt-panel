import { expect, test } from 'claude-code/testing'

import { parseStatus, voxSection } from '../hooks/voice'
import { NOTHING, PLAYING, music, settings } from './answer'

/** Each row as `left | right`, and the summary last. */
function words(settingsText: string, musicText = music()): string[] {
  const { rows, summary } = voxSection(parseStatus(settingsText, musicText))

  return [
    ...rows.map(row => (row.right ? `${row.left.text} | ${row.right.text}` : row.left.text)),
    summary.text,
  ]
}

test('the voice, the notifications and the music are shown', () => {
  expect(words(settings())).toEqual([
    'adam | ElevenLabs',
    'Speech on | /vox:mute',
    'No music',
    'speech on',
  ])
  expect(words(settings({ speak: 'n' }), music(PLAYING))).toEqual([
    'adam | ElevenLabs',
    'Chimes only | /vox:unmute',
    'Music playing | 7 of 12',
    'slow-rain',
    'chimes only · music',
  ])
  expect(words(settings(), music({ ...PLAYING, paused: true }))).toContain('Music paused | 7 of 12')
})

test('less usual settings are said as they are', () => {
  expect(words(settings({ notify: 'c' }))).toContain('Speech on, continuous | /vox:mute')
  expect(words(settings({ notify: 'n' }))).toContain('Notifications off | vox notify normal')
  expect(words(settings({ voice: NOTHING, provider: 'new' }))).toContain('Default voice | new')
  expect(words(settings({ speak: NOTHING }))).toContain('Speech on | /vox:mute')
})

test('albums being made are listed, and other notes are not', () => {
  const creation = ['making: slow-rain', 'old: 2 track(s) failed (last: refused)']
  expect(words(settings(), music({ creation }))).toEqual([
    'adam | ElevenLabs',
    'Speech on | /vox:mute',
    'No music',
    'Making music',
    'slow-rain',
    'speech on',
  ])
  expect(words(settings(), music({ creation: NOTHING }))).toContain('No music')
})

test('trouble is said in words', () => {
  expect(words(settings({ selection_error: 'No key for ElevenLabs.' }))).toEqual([
    'adam | ElevenLabs',
    'Cannot speak',
    'No key for ElevenLabs.',
    'Speech on | /vox:mute',
    'No music',
    'cannot speak',
  ])
  const stopped = { ...PLAYING, now_playing: NOTHING }
  const fault = { part_index: 1, reason: 'mpv is not installed', kind: 'spawn' }
  const seen = words(settings(), music({ ...stopped, playback_error: fault }))
  expect(seen.slice(2, 5)).toEqual(['Music stopped', 'slow-rain', 'mpv is not installed'])
  expect(words(settings(), music(stopped)).slice(2, 4)).toEqual(['Music stopped', 'slow-rain'])
})

test('Vox turned off in the folder says how to turn it on', () => {
  const seen = words(settings({ enabled: false }), music(PLAYING))
  expect(seen).toEqual(['Off here | /vox:vox enable', 'off'])
  expect(words(settings({ enabled: NOTHING }))).toContain('adam | ElevenLabs')
})

test('without its service, or with another answer, there is no status', () => {
  expect(() => parseStatus(settings({ daemon: 'not running' }), music())).toThrow()
  for (const text of ['1', '[]', '{}', 'no']) {
    expect(() => parseStatus(text, music())).toThrow()
    expect(() => parseStatus(settings(), text)).toThrow()
  }
})
