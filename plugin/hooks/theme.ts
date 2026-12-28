import type { PanelTone } from '../types'

/** OpenCode's sidebar: 42 columns, of which Claude Code's own border is one. */
export const PANE_COLUMNS = 41
/** What the docked sidebar takes from the conversation: itself and its border. */
export const TAKEN_COLUMNS = PANE_COLUMNS + 1
/** What is left for text after OpenCode's padding: 2 left, 3 right. */
export const TEXT_COLUMNS = 37
/** OpenCode shows its sidebar only above this terminal width. */
export const SIDEBAR_ABOVE = 120

/** OpenCode's sidebar colors as its terminal paints them. */
export const BACKGROUND = '#141414'

/** OpenCode's color for each meaning a tool can give its text. */
export const COLORS: Record<PanelTone, string> = {
  normal: '#ffffff',
  muted: '#808080',
  warning: '#f5a742',
  success: '#9ee77a',
  error: '#e06c75',
}

/** Claude Code's name for the background of a person's message, in every theme. */
export const HOVERED = 'userMessageBackground'

/** Claude Code's names for its own colors: it paints them to suit the theme. */
export const OWN_COLORS: Record<PanelTone, string> = {
  normal: 'text',
  muted: 'inactive',
  warning: 'warning',
  success: 'success',
  error: 'error',
}
