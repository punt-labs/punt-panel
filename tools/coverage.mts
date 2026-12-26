import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import libCoverage from 'istanbul-lib-coverage'
import libReport from 'istanbul-lib-report'
import reports from 'istanbul-reports'

import { baseline, problems } from './baseline.mts'
import type { Gaps } from './baseline.mts'
import { addHits, splitOutput } from './hits.mts'
import { instrument } from './instrument.mts'
import { BUILD, CLAUDE, MODS, ROOT, mustPass, run } from './project.mts'

const known = baseline.parse(JSON.parse(readFileSync(join(ROOT, 'coverage.json'), 'utf8')))

type Coverage = { mod: string; map: libCoverage.CoverageMap; found: string[] }

/** Runs a mod's tests with counters in its code, and compares with the baseline. */
async function measure(mod: string): Promise<Coverage> {
  const { copy, files } = instrument(mod)
  const { code, output } = await run(CLAUDE, ['plugin', 'test', copy])
  const { hits, text } = splitOutput(output)
  mustPass(`coverage of ${mod}`, { code, output: text })
  if (!/^ [1-9]\d* pass$/m.test(text)) throw new Error(`${mod}: no test ran\n${text}`)
  addHits(files, hits)
  const map = libCoverage.createCoverageMap(files)

  return { mod, map, found: [...untouched(map), ...problems(gapsIn(map), known[mod])] }
}

function gapsIn(map: libCoverage.CoverageMap): Gaps {
  const { statements, branches, functions } = map.getCoverageSummary()

  return {
    statements: statements.total - statements.covered,
    branches: branches.total - branches.covered,
    functions: functions.total - functions.covered,
  }
}

/** Modules that no test loads. */
function untouched(map: libCoverage.CoverageMap): string[] {
  return map
    .files()
    .filter(file => map.fileCoverageFor(file).toSummary().statements.covered === 0)
    .map(file => `${file} is never run`)
}

const results = await Promise.all(MODS.map(measure))
const all = libCoverage.createCoverageMap()
for (const { map } of results) all.merge(map)
const context = libReport.createContext({ dir: join(BUILD, 'report'), coverageMap: all })
reports.create('text').execute(context)
reports.create('html').execute(context)

const found = results.flatMap(one => one.found.map(problem => `${one.mod}: ${problem}`))
if (found.length > 0) throw new Error(`Coverage\n  ${found.join('\n  ')}`)
