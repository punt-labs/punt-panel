import { SIDEBAR_ABOVE, TAKEN_COLUMNS } from './theme'

/** What Claude Code tells a drawing about the terminal. */
export type Size = { columns: number; isFullscreen?: boolean | undefined }

/** Whether a terminal of this size can show the sidebar: OpenCode's rule. */
export function canShowSidebar(size: Size): boolean {
  return size.isFullscreen === true && size.columns > SIDEBAR_ABOVE
}

/** The terminal, as the band above the prompt was last told of it. */
export class Terminal {
  #columns = 0
  #isFullscreen = false
  #isInline = false

  /** False until the band is first drawn. */
  get isKnown(): boolean {
    return this.#columns > 0
  }

  /** Takes a new size. Returns whether anything changed. */
  see({ columns, isFullscreen = false }: Size): boolean {
    const isSame = columns === this.#columns && isFullscreen === this.#isFullscreen
    this.#columns = columns
    this.#isFullscreen = isFullscreen

    return !isSame
  }

  /**
   * Takes where the pane was drawn. A docked pane moves into the conversation
   * when the terminal gets narrow. Returns whether that is news.
   */
  seePane(isInline: boolean): boolean {
    const isSame = isInline === this.#isInline
    this.#isInline = isInline

    return !isSame
  }

  /**
   * Whether the sidebar has room. Docking it narrows the width a band is told.
   * That is added back, or the sidebar would close itself, find room again and
   * flicker for ever.
   */
  hasRoom(isPlaced: boolean): boolean {
    const columns = this.#columns + (isPlaced && !this.#isInline ? TAKEN_COLUMNS : 0)

    return canShowSidebar({ columns, isFullscreen: this.#isFullscreen })
  }
}
