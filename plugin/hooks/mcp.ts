import type { PanelSection, PanelTone } from '../types'
import { admit } from './layout'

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
 * The names a reader knows servers by. A plugin's only server goes by the
 * plugin (`plugin:biff:tty` is `biff`); one of several goes by its own name,
 * with the plugin in front when two plugins use that name.
 */
export function shortNames(names: readonly string[]): string[] {
  const pluginOf = (name: string) => /^plugin:([^:]+):(.+)$/.exec(name)
  const plugins = names.map(name => pluginOf(name)?.[1])

  const short = names.map(name => {
    const [, plugin, server] = pluginOf(name) ?? []
    if (!plugin || !server) return name.replace(/^claude\.ai /, '')

    return plugins.filter(one => one === plugin).length > 1 ? server : plugin
  })

  return short.map((name, i) => {
    const isTaken = short.filter(one => one === name).length > 1

    return isTaken && plugins[i] ? `${plugins[i]}:${name}` : name
  })
}

/** The MCP section, or nothing when the session has no servers. */
export function mcpSection(servers: readonly McpServer[]): PanelSection | undefined {
  if (servers.length === 0) return undefined
  const active = servers.filter(one => one.state === 'connected').length
  const errors = servers.filter(one => one.state === 'failed' || one.state === 'needs-auth').length
  const trouble = errors > 0 ? `, ${errors} error${errors === 1 ? '' : 's'}` : ''
  const names = shortNames(servers.map(one => one.name))
  const named = servers.map((one, i) => ({ ...one, name: names[i] ?? one.name }))
  const sorted = named.sort(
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
