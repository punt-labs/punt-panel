import assert from 'node:assert/strict'
import { test } from 'node:test'

import { problems } from '../baseline.mts'
import { addHits, mustBeWhole, splitOutput } from '../hits.mts'
import { run } from '../project.mts'

const NONE = { statements: 0, branches: 0, functions: 0 }
const HERE = { start: { line: 1, column: 0 }, end: { line: 1, column: 1 } }

function oneFile() {
  return {
    path: 'a.ts',
    statementMap: { 0: HERE },
    fnMap: {},
    branchMap: {},
    s: { 0: 0 },
    f: {},
    b: { 0: [0, 0] },
  }
}

void test('hits are taken out of the output and counted once', () => {
  const { hits, text } = splitOutput('@@COV a.ts s 0\n(pass) x\n@@COV a.ts s 0\n@@COV a.ts b 0 1')
  assert.equal(text, '(pass) x')
  const file = oneFile()
  addHits({ 'a.ts': file }, hits)
  assert.deepEqual([file.s, file.b], [{ 0: 1 }, { 0: [0, 1] }])
})

/** Runs a line of JavaScript as a program of its own. */
const node = (code: string) => run(process.execPath, ['-e', code])

void test('a program writes to files, which never fill up as a pipe does', async () => {
  const { output } = await node(`
    const { fstatSync } = require('fs')
    console.log(fstatSync(1).isFile(), fstatSync(2).isFile())`)
  assert.equal(output, 'true true\n')
})

void test('a program that fails or does not exist is reported', async () => {
  const failed = await node('console.error("no"); process.exit(3)')
  assert.deepEqual(failed, { code: 3, output: 'no\n' })
  await assert.rejects(run('no-such-program', []), /ENOENT/u)
})

void test('diagnostics cannot split a coverage record', async () => {
  const { output } = await node(`
    const record = Buffer.from('@@COV 雪.ts s 0')
    const { writeSync } = require('fs')
    writeSync(1, record.subarray(0, 7))
    writeSync(2, 'diagnostic')
    writeSync(1, record.subarray(7))`)
  const { hits, text } = splitOutput(output)
  assert.deepEqual([...hits], ['@@COV 雪.ts s 0'])
  const file = oneFile()
  addHits({ '雪.ts': file }, hits)
  assert.equal(file.s[0], 1)
  assert.equal(text, 'diagnostic')
})

void test('a report that lost lines, or a whole test, stops the gate', () => {
  const one = '@@COV a.ts s 0\n@@COV a.ts b 0 1\n@@END 2'
  mustBeWhole(`${one}\n(pass) x\n@@END 0\n(pass) y`, 2)
  for (const [output, passed] of [
    [one, 2],
    ['@@COV a.ts s 0\n@@END 2', 1],
    ['@@COV a.ts s 0', 0],
  ] as const) {
    assert.throws(() => {
      mustBeWhole(output, passed)
    }, /coverage report is incomplete/u)
  }
  assert.equal(splitOutput(`${one}\n(pass) x`).text, '(pass) x')
})

void test('a hit that fits no counter stops the gate', () => {
  for (const hit of ['@@COV b.ts s 0', '@@COV a.ts s 9', '@@COV a.ts b 0 5', '@@COV a.ts x 0']) {
    assert.throws(() => {
      addHits({ 'a.ts': oneFile() }, new Set([hit]))
    })
  }
})

void test('a new gap, an unrecorded gain and a missing baseline are all reported', () => {
  assert.deepEqual(problems(NONE, NONE), [])
  assert.deepEqual(problems({ ...NONE, branches: 2 }, NONE), ['2 branches never run, up from 0'])
  assert.deepEqual(problems(NONE, { ...NONE, functions: 1 }), [
    'only 0 functions never run: lower 1 in coverage.json',
  ])
  assert.equal(problems(NONE, undefined).length, 1)
})
