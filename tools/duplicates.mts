import { z } from 'zod'

import { mustPass, run } from './project.mts'

/**
 * Fails when npm could install fewer copies of some package. It changes nothing.
 * It also offers updates, which are no concern of this check: they change a copy
 * and remove none. The log level is set because `npm run --silent` would silence the report too.
 */
const dedupe = ['dedupe', '--dry-run', '--ignore-scripts', '--json', '--loglevel=error']
const output = mustPass('npm dedupe', await run('npm', dedupe))
const count = z.number()
const { added, removed } = z.object({ added: count, removed: count }).parse(JSON.parse(output))
if (removed > added) {
  throw new Error('A package is installed twice without need. Run `npm dedupe`.')
}
