import type { PanelSection } from 'punt-panel'

/** Counts the scenes in `lux scene ls --json`, or throws when it is not that. */
export function countScenes(text: string): number {
  const raw: unknown = JSON.parse(text)
  if (
    typeof raw !== 'object' ||
    raw === null ||
    !('kind' in raw && raw.kind === 'ok') ||
    !('scenes' in raw && Array.isArray(raw.scenes))
  ) {
    throw new TypeError('not a Lux scene list')
  }

  return raw.scenes.length
}

/** Lux's rows, for a display that answered. */
export function luxSection(scenes: number): PanelSection {
  const count = scenes === 0 ? 'No scenes' : `${scenes} scene${scenes === 1 ? '' : 's'} on display`

  return {
    id: 'lux',
    title: 'Lux',
    summary: { text: 'connected', tone: 'muted' },
    rows: [
      { dot: 'success', left: { text: 'Connected', bold: true } },
      { left: { text: count, tone: 'muted' } },
    ],
  }
}
