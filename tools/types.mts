import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { DisposableHome, LiveSession } from './live-session.mts'
import { CLAUDE, ROOT, mustPass, run } from './project.mts'

/**
 * Claude Code writes its own type files, and only when a session loads a mod.
 * This starts one in an empty home folder, sends it nothing, and stops it.
 */
const TYPES = join(ROOT, 'plugin/.claude-plugin/types')
const FILES = ['claude-code', 'claude-code-tools'].map(name => join(TYPES, name, 'index.d.ts'))

const [version = ''] = mustPass('claude', await run(CLAUDE, ['--version'])).split(' ')

function isCurrent(): boolean {
  const [api = ''] = FILES
  if (!FILES.every(file => existsSync(file))) return false

  return readFileSync(api, 'utf8').startsWith(`// Written by Claude Code ${version}.`)
}

if (!isCurrent()) {
  const home = new DisposableHome()
  const session = new LiveSession(home)
  try {
    await home.prepare()
    session.start(120, ['--plugin-dir', 'plugin'])
    await session.until('Claude Code writes its types', isCurrent)
  } finally {
    session.stop()
    home.remove()
  }
}
console.log(`Types of Claude Code ${version}`)
