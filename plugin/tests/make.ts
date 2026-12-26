import type { PanelSection, PanelTone } from '../types'

/** A section with no rows. */
export const section = (id: string, text: string, tone: PanelTone = 'muted'): PanelSection => ({
  id,
  title: id,
  rows: [],
  summary: { text, tone },
})
