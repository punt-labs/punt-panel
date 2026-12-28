import type { Color, ConfigSetResult, EngineInterface } from 'claude-code'

import { atom, read, update } from 'claude-code'

import type { PanelTone } from '../types'

import { COLORS, OWN_COLORS } from './theme'

/** The color of each meaning a tool can give its text. */
export type Colors = Record<PanelTone, Color>

const isDark = atom({ plugin: 'punt-panel', key: 'isDark' } as const, true, { shape: 'isDark-1' })

/** Whether a change was just taken that the settings may not list yet. */
let isJustChanged = false

/**
 * OpenCode's colors on a dark theme, and Claude Code's own on any other. Its
 * `auto` and custom themes do not say which they are, and its own suit both.
 */
export async function readColors($: EngineInterface): Promise<Colors> {
  return (await read($, isDark)) ? COLORS : OWN_COLORS
}

async function setTheme($: EngineInterface, theme: unknown): Promise<void> {
  const isNowDark = String(theme).startsWith('dark')
  if ((await read($, isDark)) !== isNowDark) await update($, isDark, () => isNowDark)
}

/** Takes a change of theme from its own event: the settings list it only later. */
export async function followTheme($: EngineInterface, change: ConfigSetResult): Promise<void> {
  if (change.deny !== undefined) return
  isJustChanged = true
  await setTheme($, change.value)
}

/** Reads the theme from the settings. If it cannot, keeps the last one. */
export async function refreshTheme($: EngineInterface): Promise<void> {
  try {
    const rows = await $.config.list()
    if (!isJustChanged) await setTheme($, rows.find(row => row.key === 'theme')?.value)
    isJustChanged = false
  } catch (error) {
    $.ui.log(`Cannot read the theme: ${String(error)}`, { to: 'debug' })
  }
}
