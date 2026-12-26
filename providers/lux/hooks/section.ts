/** Counts the scenes in `lux scene ls --json`, or throws when it is not that. */
export function countScenes(text: string): number {
  const raw = JSON.parse(text) as { kind?: unknown; scenes?: unknown } | null
  if (raw?.kind !== 'ok' || !Array.isArray(raw.scenes)) throw new Error('not a Lux scene list')

  return raw.scenes.length
}

/** The delay before try number `failures + 1`; it stops growing at 30 seconds. */
export function retryDelay(failures: number): number {
  return Math.min(500 * 2 ** Math.max(0, failures - 1), 30_000)
}

/** Lux's rows. `scenes` is undefined while the display cannot be reached. */
export function luxSection(scenes: number | undefined) {
  if (scenes === undefined) {
    return {
      id: 'lux',
      title: 'Lux',
      summary: { text: 'unavailable', tone: 'warning' as const },
      rows: [
        {
          dot: 'warning' as const,
          left: { text: 'Unavailable. Reconnecting…', tone: 'warning' as const },
        },
      ],
    }
  }
  const count = scenes === 0 ? 'No scenes' : `${scenes} scene${scenes === 1 ? '' : 's'} on display`

  return {
    id: 'lux',
    title: 'Lux',
    summary: { text: 'connected', tone: 'muted' as const },
    rows: [
      { dot: 'success' as const, left: { text: 'Connected', bold: true } },
      { left: { text: count, tone: 'muted' as const } },
    ],
  }
}
