import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join, relative } from 'node:path'

import { ESLint } from 'eslint'

import { LAYERS } from '../eslint.config.mts'
import { MODS, ROOT, mustPass, run } from './project.mts'

/** Copied into each mod because a mod is installed alone. The panel's is the original. */
const COPIES = [
  ['plugin/hooks/backoff.ts', 'providers/biff/hooks/backoff.ts', 'providers/lux/hooks/backoff.ts'],
  [
    'plugin/tests/backoff.test.ts',
    'providers/biff/tests/backoff.test.ts',
    'providers/lux/tests/backoff.test.ts',
  ],
  ['providers/biff/tests/panel.ts', 'providers/lux/tests/panel.ts'],
]

async function lines(command: string, args: readonly string[]): Promise<string[]> {
  return mustPass(command, await run(command, args))
    .split('\n')
    .filter(Boolean)
}

const listed = await lines('git', ['ls-files', '--cached', '--others', '--exclude-standard'])
const deleted = new Set(await lines('git', ['ls-files', '--deleted']))
const code = listed.filter(file => /\.[cm]?[jt]sx?$/.test(file) && !deleted.has(file)).toSorted()
assert.ok(code.length > 0, 'No source files found')

// Every source file is type-checked.
const tsc = join(ROOT, 'node_modules/typescript/bin/tsc')
const programs = await Promise.all(
  ['tsconfig.json', 'tools/tsconfig.json'].map(project =>
    lines(process.execPath, [tsc, '--listFilesOnly', '-p', project]),
  ),
)
const checked = new Set(programs.flat().map(file => relative(ROOT, file)))
assert.deepEqual(
  code.filter(file => !checked.has(file)),
  [],
  'Not type-checked',
)

// Every source file is linted, with the rules that need types.
const eslint = new ESLint({ cwd: ROOT })
for (const file of code) {
  const config: unknown = await eslint.calculateConfigForFile(join(ROOT, file))
  assert.match(JSON.stringify(config ?? {}), /no-floating-promises/, `Not linted: ${file}`)
}

// Every panel module has a layer, and every layer names a module.
const modules = code.flatMap(file => /^plugin\/hooks\/(.+)\.tsx?$/.exec(file)?.[1] ?? [])
assert.deepEqual(LAYERS.flat().toSorted(), modules.toSorted(), 'LAYERS in eslint.config.mts')

// Every mod has tests.
for (const mod of MODS) {
  assert.ok(
    code.some(file => file.startsWith(`${mod}/tests/`)),
    `No tests: ${mod}`,
  )
}

for (const [original = '', ...copies] of COPIES) {
  for (const copy of copies) {
    assert.equal(read(copy), read(original), `${copy} must be a copy of ${original}`)
  }
}

function read(file: string): string {
  return readFileSync(join(ROOT, file), 'utf8')
}

console.log(`${code.length} source files: all type-checked and linted`)
