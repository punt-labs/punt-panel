import type { PanelRow, PanelSection, PanelText, PanelTone } from '../types'

/** OpenCode's sidebar: 42 columns, of which Claude Code's own border is one. */
export const PANE_COLUMNS = 41
/** What the docked sidebar takes from the conversation: itself and its border. */
export const TAKEN_COLUMNS = PANE_COLUMNS + 1
/** What is left for text after OpenCode's padding: 2 left, 3 right. */
export const TEXT_COLUMNS = 37
/** OpenCode shows its sidebar only above this terminal width. */
export const SIDEBAR_ABOVE = 120

export const MAX_ROWS = 8
export const MAX_SECTIONS = 12
const MAX_TEXT = 200

/** OpenCode's sidebar colors as its terminal paints them. */
export const BACKGROUND = '#141414'

export const COLORS: Record<PanelTone, string> = {
  normal: '#ffffff',
  muted: '#808080',
  warning: '#f5a742',
  success: '#9ee77a',
  error: '#e06c75',
}

const ORDER = ['mcp', 'biff', 'lux', 'vox', 'quarry']

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' })

function widthOfOne(grapheme: string): number {
  if (/\p{Emoji_Presentation}|\uFE0F/u.test(grapheme)) return 2
  const code = grapheme.codePointAt(0) ?? 0
  const isWide =
    (code >= 0x1100 && code <= 0x115f) ||
    (code >= 0x2e80 && code <= 0xa4cf) ||
    (code >= 0xac00 && code <= 0xd7a3) ||
    (code >= 0xf900 && code <= 0xfaff) ||
    (code >= 0xfe30 && code <= 0xfe6f) ||
    (code >= 0xff00 && code <= 0xff60) ||
    (code >= 0xffe0 && code <= 0xffe6) ||
    (code >= 0x20000 && code <= 0x3fffd)

  return isWide ? 2 : 1
}

export function widthOf(text: string): number {
  let width = 0
  for (const { segment } of graphemes.segment(text)) width += widthOfOne(segment)

  return width
}

/** Cuts `text` to `width` columns, ending in an ellipsis when it was cut. */
export function fit(text: string, width: number): string {
  if (widthOf(text) <= width) return text
  if (width < 1) return ''
  let line = ''
  let used = 1
  for (const { segment } of graphemes.segment(text)) {
    used += widthOfOne(segment)
    if (used > width) break
    line += segment
  }

  return `${line}…`
}

/** Keeps the end of a path, which is the part that tells two apart. */
export function fitPath(path: string, width: number): string {
  if (widthOf(path) <= width) return path
  const kept = [...graphemes.segment(path)].map(one => one.segment)
  while (kept.length > 0 && widthOf(kept.join('')) > width - 1) kept.shift()

  return `…${kept.join('')}`
}

function clean(text: string): string {
  return text
    .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+/gu, ' ')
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
  const rows = section.rows.map(cleanRow)
  const hidden = rows.length - MAX_ROWS
  const kept: PanelRow[] =
    hidden > 0
      ? [...rows.slice(0, MAX_ROWS - 1), { left: { text: `${hidden + 1} more`, tone: 'muted' } }]
      : rows

  return {
    ...section,
    title: fit(clean(section.title), 16),
    rows: kept,
    summary: cleanText(section.summary),
  }
}

export function isId(id: string): boolean {
  return /^[a-z0-9-]{1,32}$/.test(id)
}

function rank(id: string): number {
  const at = ORDER.indexOf(id)

  return at < 0 ? ORDER.length : at
}

export function inOrder(sections: readonly PanelSection[]): PanelSection[] {
  return [...sections].sort((a, b) => rank(a.id) - rank(b.id) || a.id.localeCompare(b.id))
}

/** Columns kept for status dots; rows without one line up with rows that have it. */
export function gutterOf(rows: readonly PanelRow[]): number {
  return rows.some(row => row.dot) ? 2 : 0
}

/** The two halves of a row, cut so that together they fill `width`. */
export function halves(row: PanelRow, width: number): { left: string; right: string } {
  const right = row.right ? fit(row.right.text, width) : ''
  const left = fit(row.left.text, right ? width - widthOf(right) - 1 : width)

  return { left, right }
}

const URGENCY: Record<PanelTone, number> = {
  error: 3,
  warning: 2,
  normal: 1,
  success: 0,
  muted: 0,
}

function barWidth(sections: readonly PanelSection[]): number {
  return sections.reduce(
    (sum, one, i) => sum + widthOf(one.title) + 1 + widthOf(one.summary.text) + (i ? 3 : 0),
    0,
  )
}

/**
 * The sections that fit the one-line bar. The least urgent goes first, and
 * among equals the one furthest down the panel.
 */
export function inBar(sections: readonly PanelSection[], width: number): PanelSection[] {
  const kept = inOrder(sections)
  while (kept.length > 1 && barWidth(kept) > width) {
    let drop = kept.length - 1
    for (let i = kept.length - 1; i >= 0; i--) {
      const one = kept[i]
      const least = kept[drop]
      if (one && least && urgency(one) < urgency(least)) drop = i
    }
    kept.splice(drop, 1)
  }

  return kept.map(one => ({
    ...one,
    summary: {
      ...one.summary,
      text: fit(one.summary.text, Math.max(1, width - widthOf(one.title) - 1)),
    },
  }))
}

/** A section is as urgent as its summary or its most urgent dot. */
function urgency(section: PanelSection): number {
  const dots = section.rows.map(row => (row.dot ? URGENCY[row.dot] : 0))

  return Math.max(URGENCY[section.summary.tone ?? 'normal'], ...dots)
}
