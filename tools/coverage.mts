import libCoverage from 'istanbul-lib-coverage'
import libReport from 'istanbul-lib-report'
import reporters from 'istanbul-reports'
import { globSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { z } from 'zod'

import type { Gaps } from './baseline.mts'

import { baseline, problems } from './baseline.mts'
import { addHits, mustBeWhole, splitOutput } from './hits.mts'
import { instrument, instrumentPi } from './instrument.mts'
import { BUILD, CLAUDE, MODS, mustPass, readJson, run } from './project.mts'

const known = baseline.parse(readJson('coverage.json'))

/** What a process wrote about its counters. */
const report = z.custom<libCoverage.CoverageMapData>(
  value => typeof value === 'object' && value !== null,
)

type Coverage = { mod: string; map: libCoverage.CoverageMap; found: string[] }

/** Runs a mod's tests with counters in its code, and compares with the baseline. */
async function measure(mod: string): Promise<Coverage> {
  const { copy, files } = instrument(mod)
  const { code, output } = await run(CLAUDE, ['plugin', 'test', copy])
  const { hits, text } = splitOutput(output)
  mustPass(`coverage of ${mod}`, { code, output: text })
  const passed = /^ ([1-9]\d*) pass$/m.exec(text)?.[1]
  if (!passed) throw new Error(`${mod}: no test ran\n${text}`)
  mustBeWhole(output, Number(passed))
  addHits(files, hits)

  return compare(mod, libCoverage.createCoverageMap(files))
}

/** The same for Pi's code, whose tests run in Node. */
async function measurePi(): Promise<Coverage> {
  const { copy, reports, files } = instrumentPi()
  const loaders = ['--import', 'jiti/register', '--import', join(copy, 'report.mjs')]
  const tests = join(copy, 'pi/tests/*.test.ts')
  mustPass('coverage of pi', await run(process.execPath, [...loaders, '--test', tests]))
  const written = globSync(join(reports, '*.json'))
  if (written.length === 0) throw new Error('pi: no test ran')
  const map = libCoverage.createCoverageMap(files)
  for (const file of written) {
    const counters: unknown = JSON.parse(readFileSync(file, 'utf8'))
    map.merge(report.parse(counters))
  }

  return compare('pi', map)
}

function compare(mod: string, map: libCoverage.CoverageMap): Coverage {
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

const results = await Promise.all([...MODS.map(mod => measure(mod)), measurePi()])
const all = libCoverage.createCoverageMap()
for (const { map } of results) all.merge(map)
const context = libReport.createContext({ dir: join(BUILD, 'report'), coverageMap: all })
reporters.create('text').execute(context)
reporters.create('html').execute(context)

const found = results.flatMap(one => one.found.map(problem => `${one.mod}: ${problem}`))
if (found.length > 0) throw new Error(`Coverage\n  ${found.join('\n  ')}`)
