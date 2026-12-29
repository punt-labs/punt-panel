import type { Color, ConfigSetResult, EngineInterface, TextHoverProps } from 'claude-code'

import { atom, read, update } from 'claude-code'

import type { PanelTone } from '../types'

import { COLORS, HOVERED, OWN_COLORS } from './theme'

/** The color of each meaning a tool can give its text. */
export type Colors = Record<PanelTone, Color>

/**
 * What colors a text at rest. Main text is left to the terminal's own text color on
 * every theme: Claude Code's theme can be dark while the terminal is light, and its
 * white is lost there.
 */
export function atRest(color: Color): { color?: Color } {
  return color === COLORS.normal || color === OWN_COLORS.normal ? {} : { color }
}

/**
 * What gives a pressable text one quiet background under the pointer. Claude Code
 * swaps its two colors there and no mod can stop it, so they are given swapped.
 */
export function pointedAt(color: Color): TextHoverProps {
  return { color: HOVERED, backgroundColor: color }
}

/** Whether the theme is the plain dark one, which OpenCode's colors are for. */
const isDark = atom({ plugin: 'punt-panel', key: 'isDark' } as const, true, { shape: 'isDark-1' })

/** Whether a change was just taken that the settings may not list yet. */
let isJustChanged = false

/**
 * OpenCode's colors on the dark theme, and Claude Code's own on any other. The
 * colorblind and ANSI themes are picked for their colors, and `auto` and custom
 * themes do not say whether they are light or dark.
 */
export async function readColors($: EngineInterface): Promise<Colors> {
  return (await read($, isDark)) ? COLORS : OWN_COLORS
}

async function setTheme($: EngineInterface, theme: unknown): Promise<void> {
  const isNowDark = theme === 'dark'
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
