import { ESLint } from 'eslint'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import ts from 'typescript'
import { z } from 'zod'

import { LAYERS } from '../eslint.config.mts'
import { SHARED } from '../pi/shared.mts'
import { MODS, ROOT, mustPass, readJson, run, versions } from './project.mts'

/** The files each mod writes for itself. Any other name that two mods share is a copy. */
const OWN = /^(?:types\/index\.d\.ts|hooks\/register\.ts|tests\/register\.test\.ts)$/

/** Where a mod's code may be. Coverage and the layers count only `hooks/`. */
const PLACES = /^(hooks\/[^/]+\.tsx?|tests\/[^/]+\.tsx?|types\/index\.d\.ts)$/

/** How a mod's hooks may spell an import. LAYERS and the copies rely on it. */
const IMPORTS = /^(claude-code|punt-panel|\.\/[a-z-]+|\.\.\/types)$/

/** What Pi hands to an extension. Its docs want these as peers at `*`, never bundled. */
const PI_PEERS = z.enum([
  '@earendil-works/pi-agent-core',
  '@earendil-works/pi-ai',
  '@earendil-works/pi-coding-agent',
  '@earendil-works/pi-tui',
  'typebox',
])

/** Comments that tell the spelling, Markdown, format, unused or workflow check to skip. */
const SWITCH =
  /\b(?:c?spell|spell-?checker): ?\w|(?:markdownlint|prettier)-(?:disable|capture|configure|ignore)|zizmor: ?ignore|@(?:public|internal|alias)\b/i

const byName = (a: string, b: string): number => a.localeCompare(b)

async function lines(command: string, args: readonly string[]): Promise<string[]> {
  return mustPass(command, await run(command, args))
    .split('\n')
    .filter(Boolean)
}

const listed = await lines('git', ['ls-files', '--cached', '--others', '--exclude-standard'])
const deleted = new Set(await lines('git', ['ls-files', '--deleted']))
const code = listed
  .filter(file => /\.[cm]?[jt]sx?$/.test(file) && !deleted.has(file))
  .toSorted(byName)
assert.ok(code.length > 0, 'No source files found')

// Every source file is type-checked.
const tsc = join(ROOT, 'node_modules/typescript/bin/tsc')
const programs = await Promise.all(
  ['tsconfig.json', 'tools/tsconfig.json', 'pi/tsconfig.json'].map(project =>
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
const isError = z.tuple([z.literal(2)], z.unknown())
const lintConfig = z.object({
  rules: z.object({
    '@typescript-eslint/no-floating-promises': isError,
    '@typescript-eslint/no-unsafe-assignment': isError,
    '@typescript-eslint/strict-boolean-expressions': isError,
  }),
})
const eslint = new ESLint({ cwd: ROOT })
for (const file of code) {
  const config = lintConfig.safeParse(await eslint.calculateConfigForFile(join(ROOT, file)))
  assert.ok(config.success, `Not linted, or a rule that needs types is not an error: ${file}`)
}

// Every panel module has a layer, and every layer names a module.
const modules = code.flatMap(file => /^plugin\/hooks\/(.+)\.tsx?$/.exec(file)?.[1] ?? [])
assert.deepEqual(
  LAYERS.flat().toSorted(byName),
  modules.toSorted(byName),
  'LAYERS in eslint.config.mts',
)

// Every shared module is there, so its rule applies to something.
assert.deepEqual(
  SHARED.filter(name => !modules.includes(name)),
  [],
  'SHARED in pi/shared.mts',
)

// The marketplace lists every mod.
const manifest = /^(.+)\/\.claude-plugin\/plugin\.json$/
const mods = listed.flatMap(file => manifest.exec(file)?.[1] ?? [])
assert.deepEqual(MODS.toSorted(byName), mods.toSorted(byName), 'Mods in marketplace.json')

// The mods are released together, under one version.
assert.equal(new Set(versions().values()).size, 1, 'Versions in package.json and the mods')

// Every package is pinned, so two installs a day apart are the same.
const pins = z.record(z.string(), z.string().regex(/^\d+\.\d+\.\d+$/))
const packages = z.object({
  dependencies: z.undefined().optional(),
  optionalDependencies: z.undefined().optional(),
  peerDependencies: z.partialRecord(PI_PEERS, z.literal('*')).default({}),
  devDependencies: pins,
  overrides: pins,
})
const { devDependencies, peerDependencies } = packages.parse(readJson('package.json'))
assert.deepEqual(
  Object.keys(peerDependencies).filter(name => !Object.hasOwn(devDependencies, name)),
  [],
  'Peers without a pinned version in devDependencies',
)

// No file switches a check off for itself. ESLint refuses that on its own.
const present = listed.filter(file => !deleted.has(file) && !file.startsWith('.punt-labs/'))
assert.deepEqual(
  present.filter(file => SWITCH.test(read(file))),
  [],
  'Files that switch a check off for themselves',
)

// Every mod has tests, keeps its code where the other checks look, and imports
// in the one way that the layers can see.
const originals = new Map<string, string>()
for (const mod of MODS) {
  const names = code.filter(file => file.startsWith(`${mod}/`)).map(file => relative(mod, file))
  assert.ok(
    names.some(name => name.endsWith('.test.ts')),
    `No tests: ${mod}`,
  )
  for (const name of names) {
    const file = `${mod}/${name}`
    assert.match(name, PLACES, `${file} is where no check looks`)
    if (name.startsWith('hooks/')) checkImports(file)
    if (!OWN.test(name)) checkCopy(file, name)
  }
}

function checkImports(file: string): void {
  const { importedFiles } = ts.preProcessFile(read(file))
  for (const { fileName } of importedFiles) {
    assert.match(fileName, IMPORTS, `${file}: import it as ./name`)
  }
}

/** A mod is installed alone, so shared code is copied. The copies must not drift. */
function checkCopy(file: string, name: string): void {
  const original = originals.get(name) ?? file
  originals.set(name, original)
  assert.equal(read(file), read(original), `${file} must be a copy of ${original}`)
}

function read(file: string): string {
  return readFileSync(join(ROOT, file), 'utf8')
}

console.log(`${code.length} source files: all type-checked and linted`)
