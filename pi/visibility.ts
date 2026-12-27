import type { ExtensionAPI } from '@earendil-works/pi-coding-agent'

import type { PanelSection } from '../plugin/types'

import { inBar } from '../plugin/hooks/bar'

type Visibility = {
  facts: WeakMap<PanelSection, object>
  update: (sections: readonly PanelSection[], width?: number) => void
}

function visibleIds(sections: readonly PanelSection[], width?: number): Set<string> {
  const visible = width === undefined ? sections : inBar(sections, width - 1)
  const ids = new Set<string>()
  for (const one of visible) {
    const original = sections.find(section => section.id === one.id)
    if (original?.summary.text === one.summary.text) ids.add(one.id)
  }
  return ids
}

/** Acknowledge the exact snapshot on display, not just admission to the section list. */
export function visibility(bus: ExtensionAPI['events']): Visibility {
  const facts = new WeakMap<PanelSection, object>()
  const shown = new Map<string, object>()
  function update(sections: readonly PanelSection[], width?: number): void {
    const ids = visibleIds(sections, width)
    const next = new Map<string, object>()
    for (const section of sections) {
      const data = facts.get(section)
      if (data && ids.has(section.id)) next.set(section.id, data)
    }
    for (const [id, data] of shown) {
      if (next.get(id) === data) continue
      shown.delete(id)
      bus.emit(`punt-panel:${id}:hidden`, data)
    }
    for (const [id, data] of next) {
      if (shown.get(id) === data) continue
      shown.set(id, data)
      bus.emit(`punt-panel:${id}:shown`, data)
    }
  }
  return { facts, update }
}
