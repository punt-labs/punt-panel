import type { Component, TUI } from '@earendil-works/pi-tui'

import { HStack } from '@earendil-works/pi-tui'

import type { PanelSection } from '../plugin/types'

import { canShowSidebar } from '../plugin/hooks/terminal'
import { TAKEN_COLUMNS } from '../plugin/hooks/theme'
import { bar, sidebar } from './view'

/** The layout surface Pi passes to a widget. */
export type Screen = Pick<TUI, 'mode'> & {
  terminal: { columns: number; rows: number }
  setLayoutRoot?: (root: Component) => void
}

/** The component returned to Pi, which disposes it on removal and reload. */
export type Widget = Component & { dispose(): void }

function hasReader(screen: Screen): screen is Screen & { getMountedRoots(): unknown } {
  return 'getMountedRoots' in screen && typeof screen.getMountedRoots === 'function'
}

/** Read Pi's protected viewport hook only here. Do not guess which children make up chat. */
export function mounted(screen: Screen): Component {
  if (hasReader(screen)) {
    const roots: unknown = screen.getMountedRoots()
    if (Array.isArray(roots) && roots.length === 1) {
      const root: unknown = roots[0]
      if (isComponent(root)) return root
    }
  }
  throw new Error('No single Pi layout root')
}

function isComponent(root: unknown): root is Component {
  return (
    typeof root === 'object' &&
    root !== null &&
    'render' in root &&
    typeof root.render === 'function' &&
    'invalidate' in root &&
    typeof root.invalidate === 'function'
  )
}

/** A live panel. Keep the original viewport, including its scroll position. */
export class Dock implements Widget {
  readonly #screen: Screen
  readonly #sections: readonly PanelSection[]
  readonly #warn: () => void
  readonly #read: typeof mounted
  #layout: HStack | undefined
  #original: Component | undefined
  #mode: Screen['mode']
  #generation = 0
  #disposed = false
  #fallback = false

  constructor(screen: Screen, sections: readonly PanelSection[], warn: () => void, read = mounted) {
    this.#read = read
    this.#screen = screen
    this.#mode = screen.mode
    this.#sections = sections
    this.#warn = warn
    if (screen.mode === 'fullscreen') this.#attach()
  }

  #attach(): void {
    const screen = this.#screen
    try {
      if (!screen.setLayoutRoot) throw new Error('No Pi viewport')
      const original = this.#read(screen)
      const pane: Component = {
        invalidate: () => {
          this.invalidate()
        },
        render: (width: number): string[] => sidebar(this.#sections, width, screen.terminal.rows),
      }
      const layout = new HStack([
        { component: original, basis: 0, grow: 1, minSize: 1 },
        {
          component: pane,
          basis: TAKEN_COLUMNS,
          shrink: 0,
          visible: ({ width }) => this.#wide(width) && this.#ownsLayout(),
        },
      ])
      // Roll back a failed synchronous mount while the original is still known.
      // A later failure cannot safely assume the layout still belongs to us.
      let installed: Component
      try {
        screen.setLayoutRoot(layout)
        installed = this.#read(screen)
      } catch (error) {
        screen.setLayoutRoot(original)
        throw error
      }
      if (installed !== layout) throw new Error('Pi did not install the panel')
      this.#layout = layout
      this.#original = original
      this.#fallback = false
    } catch {
      this.#fallback = true
      this.#warn()
    }
  }

  #wide(columns: number): boolean {
    // Each section reserves one blank line, its heading and all its rows.
    const height = this.#sections.reduce((total, section) => total + 2 + section.rows.length, 0)
    return (
      !this.#fallback &&
      height <= this.#screen.terminal.rows &&
      canShowSidebar({ columns, isFullscreen: this.#screen.mode === 'fullscreen' })
    )
  }

  #ownsLayout(): boolean {
    try {
      return this.#layout !== undefined && this.#read(this.#screen) === this.#layout
    } catch {
      // Keep the identity so disposal can still restore chat if the reader recovers.
      this.#fallback = true
      this.#warn()
      return false
    }
  }

  #switchMode(): void {
    // Pi keeps the widget but replaces the renderer and its chat root. Never
    // install a wrapper during a render, or after this widget was disposed.
    this.#mode = this.#screen.mode
    this.#layout = undefined
    this.#original = undefined
    const generation = ++this.#generation
    if (this.#mode === 'fullscreen') {
      queueMicrotask(() => {
        if (this.#generation === generation) this.#attach()
      })
    }
  }

  render(width: number): string[] {
    if (this.#disposed) return []
    if (this.#mode !== this.#screen.mode) this.#switchMode()
    return this.#wide(this.#screen.terminal.columns) && this.#ownsLayout()
      ? []
      : [bar(this.#sections, width)]
  }

  invalidate(): void {
    // Both views render from the current terminal size without a cache.
  }

  dispose(): void {
    this.#generation++
    this.#disposed = true
    const restore = this.#ownsLayout() ? this.#original : undefined
    this.#layout = undefined
    if (restore) {
      try {
        this.#screen.setLayoutRoot?.(restore)
      } catch {
        this.#warn()
      }
    }
  }
}
