import type { PanelRow } from '../types'

import { fit, widthOf } from './text'

/** Columns kept for status dots; rows without one line up with rows that have it. */
export function gutterOf(rows: readonly PanelRow[]): number {
  return rows.some(row => row.dot) ? 2 : 0
}

/** A row's two halves and the gap between them. Together they fill `width`. */
export function halves(row: PanelRow, width: number): { left: string; gap: string; right: string } {
  const right = row.right ? fit(row.right.text, width) : ''
  const left = fit(row.left.text, right ? width - widthOf(right) - 1 : width)

  return { left, gap: ' '.repeat(Math.max(0, width - widthOf(left) - widthOf(right))), right }
}
