import type { ElementTable, EngineInterface, RenderElement } from 'claude-code'

import { inBar } from './bar'
import { BarView } from './bar-view'
import { readFolded, toggleFold } from './choices'
import { readFacts } from './facts'
import { SidebarView } from './sidebar-view'
import { everySection, press } from './tools'

/** Draws the sidebar in the space it has. */
export async function drawSidebar(
  $: EngineInterface,
  ui: ElementTable,
  { columns, rows }: { columns: number; rows: number },
): Promise<RenderElement> {
  const actions = {
    onPress: (section: string, action: string) => press($, section, action),
    onFold: (id: string) => toggleFold($, id),
  }

  return new SidebarView(ui, actions, columns).draw({
    facts: await readFacts($),
    sections: await everySection($),
    folded: await readFolded($),
    height: rows,
  })
}

/** Draws the bar, or nothing when it has no section to show. */
export async function drawBar(
  $: EngineInterface,
  ui: ElementTable,
  columns: number,
): Promise<RenderElement | undefined> {
  const shown = inBar(await everySection($), columns)
  return shown.length === 0
    ? undefined
    : new BarView(ui, (section, action) => press($, section, action)).draw(shown)
}
