import type { PanelRow, PanelSection, PanelText } from '../types'

import { fit } from './text'

/** More rows than this end in a count of the rest. */
export const MAX_ROWS = 8
/** A tool that asks for one more is refused, and told why. */
export const MAX_SECTIONS = 12
const MAX_TEXT = 200
const MAX_TITLE = 16
const ORDER = ['mcp', 'biff', 'lux', 'vox', 'quarry']

function clean(text: string): string {
  return text
    .replaceAll(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+/gu, ' ')
    .trim()
    .slice(0, MAX_TEXT)
}

function cleanText(one: PanelText): PanelText {
  return { ...one, text: clean(one.text) }
}

function cleanRow(row: PanelRow): PanelRow {
  return {
    ...row,
    left: cleanText(row.left),
    ...(row.right && { right: cleanText(row.right) }),
  }
}

/** Applies the panel's limits to what a tool sent. */
export function admit(section: PanelSection): PanelSection {
  const rows = section.rows.map(row => cleanRow(row))
  const hidden = rows.length - MAX_ROWS
  const more: PanelRow = { left: { text: `${hidden + 1} more`, tone: 'muted' } }

  return {
    ...section,
    title: fit(clean(section.title), MAX_TITLE),
    rows: hidden > 0 ? [...rows.slice(0, MAX_ROWS - 1), more] : rows,
    summary: cleanText(section.summary),
  }
}

/** Ids end up in keys and in saved choices, so only plain ones are taken. */
export function isId(id: string): boolean {
  return /^[a-z0-9-]{1,32}$/.test(id)
}

/** The list with this section added or replaced, unless the panel is full. */
export function withSection(
  list: readonly PanelSection[],
  section: PanelSection,
): PanelSection[] | undefined {
  const others = without(list, section.id)

  return others.length < MAX_SECTIONS ? [...others, section] : undefined
}

/** The list with that section taken out. */
export function without(list: readonly PanelSection[], id: string): PanelSection[] {
  return list.filter(one => one.id !== id)
}

/** What the panel shows for a tool that cannot reach its own service. */
export function unavailable({ id, title }: { id: string; title: string }): PanelSection {
  return {
    id,
    title,
    summary: { text: 'unavailable', tone: 'warning' },
    rows: [{ dot: 'warning', left: { text: 'Unavailable. Reconnecting…', tone: 'warning' } }],
  }
}

function rank(id: string): number {
  const at = ORDER.indexOf(id)

  return at === -1 ? ORDER.length : at
}

/** Punt Labs' own tools in a fixed order, then the others by name. */
export function inOrder(sections: readonly PanelSection[]): PanelSection[] {
  return sections.toSorted((a, b) => rank(a.id) - rank(b.id) || a.id.localeCompare(b.id))
}
