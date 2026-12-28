/** What a piece of text means. punt-panel decides the color. */
export type PanelTone = 'normal' | 'muted' | 'warning' | 'success' | 'error'

/** A piece of text. Without a tone it is drawn as normal text. */
export type PanelText = { text: string; tone?: PanelTone; bold?: boolean }

/** One line of a section: text on the left, optional text at the right edge. */
export type PanelRow = {
  left: PanelText
  right?: PanelText
  /** Draws a status dot in this tone. */
  dot?: PanelTone
  /**
   * Marks a name in a list under the row above. It is drawn further in, and one
   * that is too long goes on to the next line where other rows are cut.
   */
  isNested?: boolean
  /** Makes the row pressable. A press raises `panel.press` with this name. */
  action?: string
}

/**
 * Everything a tool tells the panel. A tool never draws and never learns
 * which form is on screen, so it always sends both: `rows` for the sidebar
 * and `summary` for the folded heading and the one-line bar.
 */
export type PanelSection = {
  /** 1 to 32 lowercase letters, digits and dashes. */
  id: string
  title: string
  rows: PanelRow[]
  summary: PanelText
  /** What a press on the summary does in the bar. */
  action?: string
}

/** Which row was pressed: the action is the one its tool gave it. */
export type PanelPress = { section: string; action: string }

/** Whether the panel took a section, and why not when it did not. */
export type PanelAnswer = { isShown: boolean; reason?: string }

/** What a tool calls to show itself in the panel, as `$.panel`. */
export type Panel = {
  /** Adds the section, or replaces the one with the same id. */
  put: (section: PanelSection) => Promise<PanelAnswer>
  /**
   * Says that the tool cannot reach its own service and is trying again.
   * The panel words it, so that every tool says it alike. A `put` ends it.
   */
  unavailable: (tool: { id: string; title: string }) => Promise<PanelAnswer>
  /** Takes the section away. */
  remove: (target: { id: string }) => Promise<void>
  /**
   * Raised by punt-panel when a person presses a row. A tool answers its own:
   * `on('panel.press', { section: 'biff' }, async ($, e) => …)`.
   */
  press: (press: PanelPress) => Promise<{ isHandled: boolean }>
}

declare module 'claude-code' {
  interface EngineInterface {
    panel: Panel
  }
  interface PluginState {
    'punt-panel': {
      sections: Shaped<PanelSection[]>
      folded: Shaped<string[]>
      isWanted: Shaped<boolean>
      unsaved: Shaped<PanelUnsaved>
      isDocked: Shaped<boolean>
      facts: Shaped<PanelFacts>
      isDark: Shaped<boolean>
    }
  }
}

/** Choices a person made that are not in the store yet. */
export type PanelUnsaved = { sidebar?: boolean; folds: Record<string, boolean> }

/** What the panel itself reads from Claude Code. */
export type PanelFacts = {
  title: string
  folder: string
  /** Empty outside Git. */
  branch: string
  tokens?: number | undefined
  percent?: number | undefined
  usd?: number | undefined
}
