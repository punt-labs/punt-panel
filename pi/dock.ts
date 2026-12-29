import type { Component, TUI } from '@earendil-works/pi-tui'

import { HStack } from '@earendil-works/pi-tui'

import type { PanelSection } from '../plugin/types'
import type { Details } from './context'
import type { Folds } from './folds'
import type { HostTheme } from './view'

import { canShowSidebar } from '../plugin/hooks/terminal'
import { TAKEN_COLUMNS } from '../plugin/hooks/theme'
import { bar, heightOf, sidebar } from './view'

/** The layout surface Pi passes to a widget. */
export type Screen = Pick<TUI, 'mode'> & {
  terminal: { columns: number; rows: number }
  requestRender?(): void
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
  readonly #theme: (() => HostTheme | undefined) | undefined
  readonly #sections: readonly PanelSection[]
  readonly #warn: () => void
  readonly #folds: Folds | undefined
  readonly #headings = new Map<number, string>()
  readonly #read: typeof mounted
  readonly #metadata: (() => Details) | undefined
  readonly #update: ((sections: readonly PanelSection[], width?: number) => void) | undefined
  #layout: HStack | undefined
  #original: Component | undefined
  #mode: Screen['mode']
  #generation = 0
  #disposed = false
  #fallback = false

  constructor(
    screen: Screen,
    sections: readonly PanelSection[],
    warn: () => void,
    options: {
      theme?: () => HostTheme | undefined
      read?: typeof mounted
      folds?: Folds
      metadata?: () => Details
      update?: (sections: readonly PanelSection[], width?: number) => void
    } = {},
  ) {
    this.#theme = options.theme
    this.#folds = options.folds
    this.#update = options.update
    this.#metadata = options.metadata
    this.#read = options.read ?? mounted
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
        invalidate: this.invalidate.bind(this),
        render: (width: number): string[] =>
          sidebar(this.#sections, width, screen.terminal.rows, {
            metadata: this.#metadata?.(),
            folds: this.#folds,
            headings: this.#headings,
            theme: this.#theme?.(),
          }),
        handleMouse: event => {
          const id = this.#headings.get(event.y)
          if (!id || this.#disposed || event.button !== 'left' || !this.#ownsLayout()) {
            return undefined
          }
          if (event.type === 'click') void this.#folds?.toggle(id)
          return { handled: true }
        },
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
    return (
      this.#folds?.wanted !== false &&
      !this.#fallback &&
      canShowSidebar({ columns, isFullscreen: this.#screen.mode === 'fullscreen' }) &&
      heightOf(this.#sections, { metadata: this.#metadata?.(), folds: this.#folds }) <=
        this.#screen.terminal.rows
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
    const wide = this.#wide(this.#screen.terminal.columns) && this.#ownsLayout()
    this.#update?.(this.#sections, wide ? undefined : width)
    return wide ? [] : [bar(this.#sections, width, this.#theme?.())]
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
