import type { ExtensionContext } from '@earendil-works/pi-coding-agent'

import { homedir } from 'node:os'
import { basename } from 'node:path'

import type { PanelSection } from '../plugin/types'

import { admit } from '../plugin/hooks/section'
import { fit, fitPlace } from '../plugin/hooks/text'
import { TEXT_COLUMNS } from '../plugin/hooks/theme'

/** Only the public identity of a registered tool, never its arguments. */
export type Tool = { name: string; namespace?: { name: string } }
type Manager = ExtensionContext['sessionManager']
type Info = Partial<Pick<ExtensionContext, 'cwd' | 'getContextUsage'>> & {
  sessionManager: Partial<Pick<Manager, 'getLeafId' | 'getBranch' | 'getSessionName'>>
}
/** Header, bottom path and sidebar-only sections for the current conversation. */
export type Details = { title: string; path: string; sections: PanelSection[] }

function clean(value: string): string {
  return value.replaceAll(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+/gu, ' ').trim()
}

function project(cwd: string): string {
  const home = homedir()
  const path = cwd.startsWith(`${home}/`) ? `~${cwd.slice(home.length)}` : cwd
  return clean(path)
}

/** Pi's footer uses the latest assistant prompt, not cumulative session usage. */
function cache(manager: Info['sessionManager']): string | undefined {
  const entry = manager
    .getBranch?.()
    .findLast(one => one.type === 'message' && one.message.role === 'assistant')
  if (entry?.type !== 'message' || entry.message.role !== 'assistant') return undefined
  const { input, cacheRead, cacheWrite } = entry.message.usage
  const total = input + cacheRead + cacheWrite
  return total > 0 ? `${Number(((100 * cacheRead) / total).toFixed(1))}% cached` : undefined
}

function context(info: Info): PanelSection[] {
  const usage = info.getContextUsage?.()
  if (typeof usage?.tokens !== 'number') return []
  const lines = [`${usage.tokens.toLocaleString('en-US')} tokens`]
  if (typeof usage.percent === 'number') lines.push(`${Math.round(usage.percent)}% used`)
  const cached = cache(info.sessionManager)
  if (cached) lines.push(cached)
  return [
    {
      id: 'context',
      title: 'Context',
      summary: { text: '' },
      rows: lines.map(text => ({ left: { text, tone: 'muted' } })),
    },
  ]
}

/** Tool registration is observable; a cached tool list does not prove a live connection. */
function servers(tools: readonly Tool[]): PanelSection[] {
  const counts = new Map<string, number>()
  for (const tool of tools) {
    const name = tool.namespace?.name
    if (name?.startsWith('mcp__') === true) {
      counts.set(name.slice(5), (counts.get(name.slice(5)) ?? 0) + 1)
    }
  }
  if (counts.size === 0) return []
  const rows = [...counts].map(([text, n]) => ({
    left: { text, bold: true },
    right: { text: `${n} tool${n === 1 ? '' : 's'}`, tone: 'muted' as const },
  }))
  const summary = { text: `${counts.size} server${counts.size === 1 ? '' : 's'}` }
  return [admit({ id: 'mcp', title: 'MCP', summary, rows })]
}

/** Session-specific metadata belongs only in the dock, not in the single-line bar. */
export function details(
  info: Info,
  tools: () => readonly Tool[],
  place: { branch: string },
): () => Details {
  const manager = info.sessionManager
  const cwd = info.cwd ?? ''
  const path = project(cwd)
  let leaf: ReturnType<Manager['getLeafId']> | undefined
  let usage: PanelSection[] = []
  let sections: PanelSection[] = []
  let refreshAt = 0
  return () => {
    const next = manager.getLeafId?.()
    const now = performance.now()
    if (leaf !== next || now >= refreshAt) {
      if (leaf !== next) usage = context(info)
      leaf = next
      sections = [...usage, ...servers(tools())]
      refreshAt = now + 2000
    }
    const title = fit(clean(manager.getSessionName?.() ?? '') || clean(basename(cwd)), TEXT_COLUMNS)
    return { title, path: fitPlace(path, clean(place.branch), TEXT_COLUMNS), sections }
  }
}
