import type { CoverageMapData, FileCoverageData } from 'istanbul-lib-coverage'

const MARK = '@@COV'
/** Ends each test's report, with the number of lines in it. */
const END = '@@END'
const COMMAND = 'coverage-hits'

/**
 * Goes at the top of an instrumented module. `coverageHits` lists the counters
 * that moved, one to a line.
 */
export const PREAMBLE = `;(globalThis as any).coverageHits ??= (): string => {
  const lines: string[] = []
  for (const [name, file] of Object.entries<any>((globalThis as any).__coverage__ ?? {})) {
    const add = (...at: string[]) => lines.push(['${MARK}', name, ...at].join(' '))
    for (const [id, n] of Object.entries(file.s)) if (n) add('s', id)
    for (const [id, n] of Object.entries(file.f)) if (n) add('f', id)
    for (const [id, arms] of Object.entries<any>(file.b)) {
      arms.forEach((n: number, arm: number) => n && add('b', id, String(arm)))
    }
  }
  return lines.join('\\n')
};
`

/** Goes into an instrumented `register`: the only way out of the engine is a hook's answer. */
export const REPORTER = `
  on('command.run', { command: '${COMMAND}' }, () => ({ text: (globalThis as any).coverageHits() }))
`

/** Stands in for the test kit: each test ends by printing its own hits and the engine's. */
export const KIT = `import { expect, mock, test as run } from 'claude-code/testing'
export { expect, mock }

const ASK = {
  command: '${COMMAND}',
  args: '',
  origin: { kind: 'composer' },
  presentation: { isFullscreen: true, columns: 170 },
} as const

export const test = (name: string, ...rest: any[]): void => {
  const body = rest.pop()
  const [options = {}] = rest
  run(name, options, async ($: any, on: any) => {
    await body($, on)
    // A test of plain functions may leave out the panel, which the mod needs to load.
    const { text } = await $.command.run(ASK).catch((error: unknown) => {
      if (!String(error).includes('no loaded plugin provides $.panel')) throw error
      return { text: '' }
    })
    const own = (globalThis as any).coverageHits?.() ?? ''
    const lines = [own, text].filter(Boolean).flatMap(part => part.split('\\n'))
    console.log([...lines, '${END} ' + lines.length].join('\\n'))
  })
}
`

/** Loaded before Pi's tests: writes the counters of its process when that ends. */
export const WRITER = `import { writeFileSync } from 'node:fs'

process.on('exit', () => {
  const file = new URL(\`reports/\${process.pid}.json\`, import.meta.url)
  writeFileSync(file, JSON.stringify(globalThis.__coverage__ ?? {}))
})
`

/** Splits test output into the hits and the lines meant for people. */
export function splitOutput(output: string): { hits: Set<string>; text: string } {
  const lines = output.split('\n')

  return {
    hits: new Set(lines.filter(line => line.startsWith(MARK))),
    text: lines.filter(line => !line.startsWith(MARK) && !line.startsWith(END)).join('\n'),
  }
}

/** Throws unless every passed test's report arrived, with every line. */
export function mustBeWhole(output: string, passed: number): void {
  let reports = 0
  let lines = 0
  for (const line of output.split('\n')) {
    if (line.startsWith(MARK)) lines += 1
    if (!line.startsWith(END)) continue
    if (line !== `${END} ${lines}`) {
      throw new Error(`The coverage report is incomplete: ${line}, got ${lines} lines`)
    }
    reports += 1
    lines = 0
  }
  if (reports !== passed || lines > 0) {
    throw new Error(`The coverage report is incomplete: ${reports} of ${passed} tests reported`)
  }
}

/** Counts one printed hit. Throws on a line that names no known counter. */
function count(file: FileCoverageData, [kind, id = '', arm = '']: readonly string[]): void {
  const counters = kind === 'b' ? file.b[id] : { s: file.s, f: file.f }[kind ?? '']
  const key = kind === 'b' ? arm : id
  if (!counters || !Object.hasOwn(counters, key)) {
    throw new Error(`Unknown counter ${kind} ${id} ${arm}`)
  }
  if (Array.isArray(counters)) counters[Number(key)] = 1
  else counters[key] = 1
}

/** Adds hits to files whose counters all stand at zero. */
export function addHits(files: CoverageMapData, hits: ReadonlySet<string>): void {
  for (const hit of hits) {
    const [, name = '', ...counter] = hit.trim().split(' ')
    const file = files[name]
    if (!file) throw new Error(`Coverage for an unknown file: ${name}`)
    count('data' in file ? file.data : file, counter)
  }
}
