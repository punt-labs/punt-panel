import type { PanelRow } from '../types'

import { fit, widthOf, wrap } from './text'

const INDENT = 2

/** One line on screen: its two halves and the gap between them. */
export type Line = { left: string; gap: string; right: string }

/** Columns kept for status dots; rows without one line up with rows that have it. */
export function gutterOf(rows: readonly PanelRow[]): number {
  return rows.some(row => row.dot) ? 2 : 0
}

/** The lines a row takes, each filling `width`. Only a nested row takes more than one. */
export function linesOf(row: PanelRow, width: number): Line[] {
  if (row.isNested !== true) return [halves(row, width)]
  const indent = ' '.repeat(INDENT)
  const room = Math.max(1, width - INDENT - (row.right ? widthOf(row.right.text) + 1 : 0))

  return wrap(row.left.text, room).map((text, at) => {
    const left = { text: indent + text }

    return halves(at === 0 ? { ...row, left } : { left }, width)
  })
}

function halves(row: PanelRow, width: number): Line {
  const right = row.right ? fit(row.right.text, width) : ''
  const left = fit(row.left.text, right ? width - widthOf(right) - 1 : width)

  return { left, gap: ' '.repeat(Math.max(0, width - widthOf(left) - widthOf(right))), right }
}
