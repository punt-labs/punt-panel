import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import type { PanelFacts } from '../types'

const facts = atom(
  { plugin: 'punt-panel', key: 'facts' } as const,
  { title: '', place: '' },
  { shape: 'facts-1' },
)

/** The parts of Claude Code's usage report that the panel shows. */
type Usage = {
  context: { tokens?: number | undefined; percent?: number | undefined }
  cost?: { usd: number } | undefined
}

export function readFacts($: EngineInterface): Promise<PanelFacts> {
  return read($, facts)
}

/** Takes the session's title. Without one, the panel shows the folder's name. */
export async function setTitle($: EngineInterface, title: string | undefined): Promise<void> {
  if (title) await update($, facts, now => ({ ...now, title }))
}

export async function setUsage($: EngineInterface, { context, cost }: Usage): Promise<void> {
  const { tokens, percent } = context
  await update($, facts, now => ({ ...now, tokens, percent, usd: cost?.usd }))
}

export async function refreshUsage($: EngineInterface): Promise<void> {
  await setUsage($, await $.session.usage())
}

/** Reads the folder and branch shown at the foot of the sidebar. */
export async function refreshPlace($: EngineInterface): Promise<void> {
  const cwd = await $.session.cwd()
  const home = await $.env.get('HOME')
  const path = home && `${cwd}/`.startsWith(`${home}/`) ? `~${cwd.slice(home.length)}` : cwd
  const git = await $.process
    .run(['git', '-C', cwd, 'branch', '--show-current'])
    .catch(() => undefined)
  const branch = git?.exitCode === 0 ? git.stdout.trim() : ''
  await update($, facts, now => ({ ...now, place: branch ? `${path}:${branch}` : path }))
}

/** The session's title, or else the name of its folder. */
export function nameOf({ title, place }: PanelFacts): string {
  return title || place.replace(/^.*\//, '').replace(/:.*$/, '') || 'Claude Code'
}
