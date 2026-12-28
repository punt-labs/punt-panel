/** What Vox prints for a field that has no value. */
export const NOTHING: unknown = JSON.parse('null')

/** What `vox status --json` prints, with these fields changed. */
export function settings(changes: Record<string, unknown> = {}): string {
  return JSON.stringify({
    enabled: true,
    daemon: 'running',
    provider: 'elevenlabs',
    model: 'eleven_v3',
    voice: 'adam',
    notify: 'y',
    speak: 'y',
    ...changes,
  })
}

/** What `vox music status --json` prints, with these fields of the program changed. */
export function music(changes: Record<string, unknown> = {}): string {
  const program = { mode: 'off', playback_error: NOTHING }

  return JSON.stringify({ program: { ...program, ...changes } })
}

/** The fields of the program while an album plays. */
export const PLAYING = { mode: 'playing', paused: false }
