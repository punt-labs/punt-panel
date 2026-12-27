import { truncateToWidth, visibleWidth } from '@earendil-works/pi-tui'

import type { PanelRow, PanelSection, PanelText, PanelTone } from '../plugin/types'

import { inBar, SEPARATOR } from '../plugin/hooks/bar'
import { gutterOf, linesOf } from '../plugin/hooks/row'
import { inOrder } from '../plugin/hooks/section'
import { BACKGROUND, COLORS, TEXT_COLUMNS } from '../plugin/hooks/theme'

const escape = '\u{1B}'
const ESC = `${escape}[`
const RESET = `${ESC}0m`

function color(hex: string, layer: number): string {
  const rgb = [hex.slice(1, 3), hex.slice(3, 5), hex.slice(5, 7)]
  return `${ESC}${layer};2;${rgb.map(pair => Number.parseInt(pair, 16)).join(';')}m`
}

const background = color(BACKGROUND, 48)
const ink = (tone: PanelTone = 'normal'): string => color(COLORS[tone], 38)
const bold = (text: string): string => `${ESC}1m${text}${ESC}22m`

function paint(text: string, style: PanelText): string {
  return ink(style.tone) + (style.bold === true ? bold(text) : text)
}

/** The prompt never gains a second row, even at less than one title's width. */
export function bar(sections: readonly PanelSection[], width: number): string {
  const parts = inBar(sections, width - 1).map(
    ({ title, summary }) => `${ink()}${bold(title)} ${paint(summary.text, summary)}`,
  )
  return truncateToWidth(` ${parts.join(ink('muted') + SEPARATOR)}`, width, '') + RESET
}

function lines(row: PanelRow, gutter: number): string[] {
  return linesOf(row, TEXT_COLUMNS - gutter).map(({ left, gap, right }, at) => {
    const dot = at === 0 && row.dot ? `${ink(row.dot)}• ` : ' '.repeat(gutter)
    return dot + paint(left, row.left) + gap + (row.right ? paint(right, row.right) : '')
  })
}

function block(section: PanelSection): string[] {
  const gutter = gutterOf(section.rows)
  const rows = section.rows.flatMap(row => lines(row, gutter))
  return ['', ink() + bold(section.title), ...rows]
}

/** The lines that all sections need, each with its heading and the blank above it. */
export function heightOf(sections: readonly PanelSection[]): number {
  return sections.flatMap(section => block(section)).length
}

/** Draw the shared section order and colors in the space Pi reserved. */
export function sidebar(
  sections: readonly PanelSection[],
  width: number,
  height: number,
): string[] {
  const all = inOrder(sections).flatMap(section => block(section))
  return Array.from({ length: height }, (_, i) => {
    const text = truncateToWidth(`  ${all[i] ?? ''}`, width, '')
    return background + text + ' '.repeat(width - visibleWidth(text)) + RESET
  })
}
