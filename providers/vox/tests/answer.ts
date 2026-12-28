/** What Vox prints for a field that has no value. */
export const NOTHING: unknown = JSON.parse('null')

/** What `vox status --json` prints, with these fields changed. */
export function settings(changes: Record<string, unknown> = {}): string {
  return JSON.stringify({
    enabled: true,
    daemon: 'running',
    provider: 'elevenlabs',
    voice: 'adam',
    notify: 'y',
    speak: 'y',
    ...changes,
  })
}

/** What `vox music status --json` prints, with these fields of the program changed. */
export function music(changes: Record<string, unknown> = {}): string {
  const program = { mode: 'off', now_playing: NOTHING, playback_error: NOTHING, creation: [] }

  return JSON.stringify({ program: { ...program, ...changes } })
}

/** An album on its seventh track. */
export const PLAYING = { mode: 'playing', name: 'slow-rain', now_playing: { index: 7, of: 12 } }
