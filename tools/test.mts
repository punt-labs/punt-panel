import { join } from 'node:path'

import { CLAUDE, MODS, ROOT, mustPass, run } from './project.mts'

/** Runs each mod's tests, unchanged, in the real engine. */
await Promise.all(
  MODS.map(async mod => {
    const output = mustPass(`test ${mod}`, await run(CLAUDE, ['plugin', 'test', join(ROOT, mod)]))
    if (!/^ [1-9]\d* pass$/m.test(output)) throw new Error(`${mod}: no test ran\n${output}`)
    console.log(output.trimEnd())
  }),
)
