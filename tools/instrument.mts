import type { ParserOptions } from '@babel/parser'
import type { CoverageMapData } from 'istanbul-lib-coverage'

import { createInstrumenter } from 'istanbul-lib-instrument'
import { cpSync, globSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { KIT, PREAMBLE, REPORTER, WRITER } from './hits.mts'
import { BUILD, ROOT } from './project.mts'

/**
 * Claude Code reads a module's source before it loads it, and refuses a counter
 * in front of `atom(...)` or `await next(e)`. Both sit in statements that always
 * run with their neighbors, so nothing goes unmeasured without them.
 */
const REFUSED = /\(cov_\w+\(\)\.s\[(\d+)\]\+\+, (?=atom\(|await next\(e\)\))/g

/** Copies a mod and puts counters in its modules. Returns the copy and the counters. */
export function instrument(mod: string): { copy: string; files: CoverageMapData } {
  const copy = join(BUILD, 'coverage', mod)
  rmSync(copy, { recursive: true, force: true })
  cpSync(join(ROOT, mod), copy, { recursive: true, filter: from => !isEngineTypes(from) })
  const files: CoverageMapData = {}
  const modules = globSync('hooks/**/*.{ts,tsx}', { cwd: copy })
  for (const name of modules) {
    const path = join(ROOT, mod, name)
    const { code, coverage } = addCounters(path)
    writeFileSync(join(copy, name), PREAMBLE + code)
    files[path] = coverage
  }
  useKit(copy)

  return { copy, files }
}

/**
 * Copies Pi's code, and the mod it borrows from, and puts counters in Pi's own.
 * Node runs these tests, so each process can write its counters to `reports`.
 */
export function instrumentPi(): { copy: string; reports: string; files: CoverageMapData } {
  const copy = join(BUILD, 'coverage-pi')
  const reports = join(copy, 'reports')
  rmSync(copy, { recursive: true, force: true })
  mkdirSync(reports, { recursive: true })
  for (const folder of ['pi', 'plugin', 'providers']) {
    cpSync(join(ROOT, folder), join(copy, folder), {
      recursive: true,
      filter: from => !isEngineTypes(from),
    })
  }
  const files: CoverageMapData = {}
  const modules = globSync('pi/**/*.{ts,tsx,mts}', {
    cwd: copy,
    exclude: ['pi/tests/**', 'pi/types/**'],
  })
  for (const name of modules) {
    const path = join(ROOT, name)
    const { code, coverage } = addCounters(path)
    writeFileSync(join(copy, name), code)
    files[path] = coverage
  }
  writeFileSync(join(copy, 'report.mjs'), WRITER)

  return { copy, reports, files }
}

/** Has the copied tests, and the copied `register`, report their hits. */
function useKit(copy: string): void {
  const tests = globSync('tests/**/*.test.{ts,tsx}', { cwd: copy })
  for (const name of tests) {
    edit(join(copy, name), "'claude-code/testing'", "'./coverage-kit'")
  }
  writeFileSync(join(copy, 'tests', 'coverage-kit.ts'), KIT)
  edit(
    join(copy, 'hooks', 'register.ts'),
    /(?<=export const register: Register = .*=> \{)/,
    REPORTER,
  )
}

function edit(path: string, from: string | RegExp, to: string): void {
  const before = readFileSync(path, 'utf8')
  const after = before.replace(from, () => to)
  if (after === before) throw new Error(`Nothing to replace in ${path}`)
  writeFileSync(path, after)
}

function isEngineTypes(path: string): boolean {
  return path.endsWith(join('.claude-plugin', 'types'))
}

function addCounters(path: string) {
  const plugins: ParserOptions['plugins'] = path.endsWith('x')
    ? ['typescript', 'jsx']
    : ['typescript']
  const instrumenter = createInstrumenter({
    esModules: true,
    compact: false,
    coverageGlobalScope: 'globalThis',
    coverageGlobalScopeFunc: false,
    parserPlugins: plugins,
  })
  const counted = instrumenter.instrumentSync(readFileSync(path, 'utf8'), path)
  const coverage = instrumenter.lastFileCoverage()
  const uncounted = new Set(counted.matchAll(REFUSED).map(match => match[1]))
  const keep = <T,>(entries: Record<string, T>): Record<string, T> =>
    Object.fromEntries(Object.entries(entries).filter(([id]) => !uncounted.has(id)))
  coverage.s = keep(coverage.s)
  coverage.statementMap = keep(coverage.statementMap)

  return { code: counted.replaceAll(REFUSED, '('), coverage }
}
