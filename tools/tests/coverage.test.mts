import assert from 'node:assert/strict'
import { test } from 'node:test'

import { problems } from '../baseline.mts'
import { addHits, splitOutput } from '../hits.mts'

const FULL = { statements: 100, branches: 100, functions: 100 }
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

void test('a hit that fits no counter stops the gate', () => {
  for (const hit of ['@@COV b.ts s 0', '@@COV a.ts s 9', '@@COV a.ts b 0 5', '@@COV a.ts x 0']) {
    assert.throws(() => {
      addHits({ 'a.ts': oneFile() }, new Set([hit]))
    })
  }
})

void test('a drop, an unrecorded gain and a missing baseline are all reported', () => {
  assert.deepEqual(problems(FULL, FULL), [])
  assert.deepEqual(problems({ ...FULL, branches: 90 }, FULL), ['branches fell from 100% to 90%'])
  assert.deepEqual(problems(FULL, { ...FULL, functions: 95 }), [
    'functions rose to 100%: raise 95 in coverage.json',
  ])
  assert.equal(problems(FULL, undefined).length, 1)
})
