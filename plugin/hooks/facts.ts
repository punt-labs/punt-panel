import type { EngineInterface } from 'claude-code'

import { atom, read, update } from 'claude-code'

import type { PanelFacts } from '../types'

import { SingleFlight } from './single-flight'
import { titleCommand, titleIn } from './title'

const facts = atom(
  { plugin: 'punt-panel', key: 'facts' } as const,
  { title: '', folder: '', branch: '' },
  { shape: 'facts-2' },
)

let isPlaceLost = false
let titledPath = ''
const titleReads = new SingleFlight()

/** The parts of Claude Code's usage report that the panel shows. */
type Usage = {
  context: { tokens?: number | undefined; percent?: number | undefined }
  cost?: { usd: number } | undefined
}

/** What the top of the sidebar says about this session. */
export function readFacts($: EngineInterface): Promise<PanelFacts> {
  return read($, facts)
}

/** Reads the title, one read at a time, so that a slow one cannot undo a newer one. */
export function refreshTitle($: EngineInterface): Promise<void> {
  return titleReads.run(() => readTitle($))
}

/**
 * Reads the session's title from its transcript, as Claude Code tells it nowhere
 * else. The first read searches all of it, later ones only the end. A title that
 * is no longer near the end is kept until the session changes.
 */
async function readTitle($: EngineInterface): Promise<void> {
  try {
    const { transcriptPath } = await $.session.info()
    const isNew = transcriptPath !== titledPath
    const found = await $.process.run(titleCommand(transcriptPath, isNew))
    const title = titleIn(found.stdout)
    if (!title && !isNew) return
    titledPath = transcriptPath
    await update($, facts, now => ({ ...now, title }))
  } catch (error) {
    $.ui.log(`Cannot read the title: ${String(error)}`, { to: 'debug' })
  }
}

/** Takes a usage report that an event carried. */
export async function setUsage($: EngineInterface, { context, cost }: Usage): Promise<void> {
  const { tokens, percent } = context
  await update($, facts, now => ({ ...now, tokens, percent, usd: cost?.usd }))
}

/** Asks for a usage report, for when no event has brought one. */
export async function refreshUsage($: EngineInterface): Promise<void> {
  await setUsage($, await $.session.usage())
}

/** Reads the folder and branch. If it cannot, keeps the last ones until the next read. */
export async function refreshPlace($: EngineInterface): Promise<void> {
  try {
    const place = await readPlace($)
    await update($, facts, now => ({ ...now, ...place }))
    isPlaceLost = false
  } catch (error) {
    if (!isPlaceLost) $.ui.log(`Cannot read the folder: ${String(error)}`, { to: 'debug' })
    isPlaceLost = true
  }
}

async function readPlace($: EngineInterface): Promise<Pick<PanelFacts, 'folder' | 'branch'>> {
  const cwd = await $.session.cwd()
  const home = await $.env.get('HOME')
  const folder = home && `${cwd}/`.startsWith(`${home}/`) ? `~${cwd.slice(home.length)}` : cwd
  const git = await $.process
    .run(['git', '-C', cwd, 'branch', '--show-current'])
    .catch(() => undefined)

  return { folder, branch: git?.exitCode === 0 ? git.stdout.trim() : '' }
}

/** The session's title, or else the name of its folder. */
export function nameOf({ title, folder }: PanelFacts): string {
  return title || folder.slice(folder.lastIndexOf('/') + 1) || 'Claude Code'
}
