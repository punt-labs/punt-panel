import type { PanelSection, PanelTone } from '../types'

import { admit } from './section'

/** The parts of an MCP server that Claude Code reports and the panel shows. */
export type McpServer = {
  name: string
  state: 'connected' | 'pending' | 'failed' | 'needs-auth' | 'disabled'
}

/** OpenCode's words and dot colors, in the order that puts trouble first. */
const STATES: Record<McpServer['state'], { word: string; dot: PanelTone; rank: number }> = {
  failed: { word: 'Error', dot: 'error', rank: 0 },
  'needs-auth': { word: 'Sign in', dot: 'warning', rank: 1 },
  pending: { word: 'Connecting', dot: 'muted', rank: 2 },
  connected: { word: 'Connected', dot: 'success', rank: 3 },
  disabled: { word: 'Disabled', dot: 'muted', rank: 4 },
}

/**
 * Gives servers the names a reader knows them by. A plugin's only server goes by
 * the plugin (`plugin:biff:tty` is `biff`); one of several goes by its own name,
 * with the plugin in front when another server uses that name. A server from no
 * plugin then keeps its full name.
 */
export function withShortNames<T extends { name: string }>(servers: readonly T[]): T[] {
  const parsed = servers.map(one => {
    const [, plugin, server] = /^plugin:([^:]+):(.+)$/.exec(one.name) ?? []

    return { one, plugin, server }
  })
  const short = parsed.map(({ one, plugin, server }) => {
    if (!plugin || !server) return { one, plugin, name: one.name.replace(/^claude\.ai /, '') }
    const isOnly = parsed.filter(other => other.plugin === plugin).length === 1

    return { one, plugin, name: isOnly ? plugin : server }
  })

  return short.map(({ one, plugin, name }) => {
    const isTaken = short.filter(other => other.name === name).length > 1

    if (!isTaken) return { ...one, name }

    return { ...one, name: plugin ? `${plugin}:${name}` : one.name }
  })
}

/** The MCP section, or nothing when the session has no servers. */
export function mcpSection(servers: readonly McpServer[]): PanelSection | undefined {
  if (servers.length === 0) return undefined
  const active = servers.filter(one => one.state === 'connected').length
  const errors = servers.filter(one => one.state === 'failed' || one.state === 'needs-auth').length
  const trouble = errors > 0 ? `, ${errors} error${errors === 1 ? '' : 's'}` : ''
  const sorted = withShortNames(servers).toSorted(
    (a, b) => STATES[a.state].rank - STATES[b.state].rank || a.name.localeCompare(b.name),
  )

  return admit({
    id: 'mcp',
    title: 'MCP',
    summary: { text: `${active} active${trouble}`, tone: 'muted' },
    rows: sorted.map(one => ({
      dot: STATES[one.state].dot,
      left: { text: one.name, bold: true },
      right: {
        text: STATES[one.state].word,
        tone: one.state === 'failed' ? 'error' : 'muted',
      },
    })),
  })
}
