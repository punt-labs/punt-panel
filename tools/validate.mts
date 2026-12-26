import { join } from 'node:path'

import { CLAUDE, MODS, ROOT, mustPass, run } from './project.mts'

/** Checks each mod as Claude Code will read it. */
await Promise.all(
  MODS.map(async mod => {
    mustPass(`validate ${mod}`, await run(CLAUDE, ['plugin', 'validate', join(ROOT, mod)]))
    console.log(`${mod}: valid`)
  }),
)
