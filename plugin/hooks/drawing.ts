import type { ElementTable, EngineInterface, RenderElement } from 'claude-code'

import { inBar } from './bar'
import { BarView } from './bar-view'
import { readFolded, toggleFold } from './choices'
import { readFacts } from './facts'
import { readColors } from './look'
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

  const colors = await readColors($)

  return new SidebarView({ ui, colors }, actions, columns).draw({
    facts: await readFacts($),
    sections: await everySection($),
    folded: await readFolded($),
    height: rows,
  })
}

/** Draws the bar in the space it has, or nothing when it has no section to show. */
export async function drawBar(
  $: EngineInterface,
  ui: ElementTable,
  { columns, rows }: { columns: number; rows: number },
): Promise<RenderElement | undefined> {
  const shown = inBar(await everySection($), columns)
  if (shown.length === 0) return undefined
  const colors = await readColors($)

  const view = new BarView({ ui, colors }, (section, action) => press($, section, action))

  return view.draw(shown, rows)
}
