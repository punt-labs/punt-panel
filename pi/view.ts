import { truncateToWidth, visibleWidth } from '@earendil-works/pi-tui'

import type { PanelRow, PanelSection, PanelText, PanelTone } from '../plugin/types'
import type { Details } from './context'

import { inBar, SEPARATOR } from '../plugin/hooks/bar'
import { gutterOf, linesOf } from '../plugin/hooks/row'
import { inOrder } from '../plugin/hooks/section'
import { fit, widthOf } from '../plugin/hooks/text'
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

type Layout = {
  metadata: Details | undefined
  folds?: { has(id: string): boolean } | undefined
  headings?: Map<number, string> | undefined
}

function block(section: PanelSection, layout: Layout, at: number): string[] {
  const canFold = section.id !== 'context' && (section.id !== 'mcp' || section.rows.length > 2)
  if (canFold) layout.headings?.set(at + 1, section.id)
  const title = ink() + bold(section.title)
  if (canFold && layout.folds?.has(section.id) === true) {
    const summary = fit(section.summary.text, TEXT_COLUMNS - widthOf(section.title) - 5)
    return ['', `${ink()}▶ ${title}${ink(section.summary.tone ?? 'muted')} (${summary})`]
  }
  const gutter = gutterOf(section.rows)
  const rows = section.rows.flatMap(row => lines(row, gutter))
  return ['', (canFold ? `${ink()}▼ ` : '') + title, ...rows]
}

function content(
  sections: readonly PanelSection[],
  metadata: Details | undefined,
  layout: Layout,
): string[] {
  const heading = metadata?.title ? ['', ink() + bold(metadata.title)] : []
  const extra = metadata?.sections ?? []
  const ordered = inOrder(sections).filter(section => extra.every(one => one.id !== section.id))
  for (const section of [...extra, ...ordered]) {
    heading.push(...block(section, layout, heading.length))
  }
  return heading
}

/** Keep the bottom path separate from the last section. */
export function heightOf(sections: readonly PanelSection[], layout: Layout): number {
  return content(sections, layout.metadata, layout).length + (layout.metadata?.path ? 3 : 0)
}

/** Draw the shared section order and colors in the space Pi reserved. */
export function sidebar(
  sections: readonly PanelSection[],
  width: number,
  height: number,
  layout: Layout,
): string[] {
  const { metadata } = layout
  layout.headings?.clear()
  const all = content(sections, metadata, layout)
  if (metadata?.path) all[height - 2] = ink('muted') + metadata.path
  return Array.from({ length: height }, (_, i) => {
    const text = truncateToWidth(`  ${all[i] ?? ''}`, width, '')
    return background + text + ' '.repeat(width - visibleWidth(text)) + RESET
  })
}
