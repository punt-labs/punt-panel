import type { PanelSection, PanelTone } from '../types'

import { inOrder } from './section'
import { fit, widthOf } from './text'

const URGENCY: Record<PanelTone, number> = {
  error: 3,
  warning: 2,
  normal: 1,
  success: 0,
  muted: 0,
}

/** Between two sections in the bar. */
export const SEPARATOR = ' · '

function barWidth(sections: readonly PanelSection[]): number {
  return widthOf(sections.map(one => `${one.title} ${one.summary.text}`).join(SEPARATOR))
}

/** A section is as urgent as its summary or its most urgent dot. */
function urgency(section: PanelSection): number {
  const dots = section.rows.map(row => (row.dot ? URGENCY[row.dot] : 0))

  return Math.max(URGENCY[section.summary.tone ?? 'normal'], ...dots)
}

/** All but the least urgent section, or among equals the one furthest down. */
function withoutLeastUrgent(sections: readonly PanelSection[]): PanelSection[] {
  const least = Math.min(...sections.map(one => urgency(one)))

  return sections.toSpliced(
    sections.findLastIndex(one => urgency(one) === least),
    1,
  )
}

/** The sections that fit the one-line bar, the least urgent dropped first. */
export function inBar(sections: readonly PanelSection[], width: number): PanelSection[] {
  let kept = inOrder(sections)
  while (kept.length > 1 && barWidth(kept) > width) kept = withoutLeastUrgent(kept)

  return kept.map(one => {
    const room = Math.max(1, width - widthOf(one.title) - 1)

    return { ...one, summary: { ...one.summary, text: fit(one.summary.text, room) } }
  })
}
