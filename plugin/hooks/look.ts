import type { Color, EngineInterface } from 'claude-code'

import { atom, read, update } from 'claude-code'

import type { PanelTone } from '../types'

import { COLORS } from './theme'

/** The color of each meaning a tool can give its text. */
export type Colors = Record<PanelTone, Color>

/** Claude Code's names for its own colors: it paints them to suit the theme. */
const OWN_COLORS: Colors = {
  normal: 'text',
  muted: 'inactive',
  warning: 'warning',
  success: 'success',
  error: 'error',
}

const isDark = atom({ plugin: 'punt-panel', key: 'isDark' } as const, true, { shape: 'isDark-1' })

/**
 * OpenCode's colors on a dark theme, and Claude Code's own on any other. Its
 * `auto` and custom themes do not say which they are, and its own suit both.
 */
export async function readColors($: EngineInterface): Promise<Colors> {
  return (await read($, isDark)) ? COLORS : OWN_COLORS
}

/** Takes the name of the theme now in use. */
export async function setTheme($: EngineInterface, theme: unknown): Promise<void> {
  const isNowDark = String(theme).startsWith('dark')
  if ((await read($, isDark)) !== isNowDark) await update($, isDark, () => isNowDark)
}

/** Reads the theme from the settings. If it cannot, keeps the last one. */
export async function refreshTheme($: EngineInterface): Promise<void> {
  try {
    await setTheme($, (await $.config.list()).find(row => row.key === 'theme')?.value)
  } catch (error) {
    $.ui.log(`Cannot read the theme: ${String(error)}`, { to: 'debug' })
  }
}
