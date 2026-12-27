import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { ROOT, versions } from './project.mts'
import { releaseNotes, versionProblems } from './version.mts'

/** Checks that a tag may be released, and writes its notes to `.tmp/release-notes.md`. */
const tag = process.argv[2] ?? ''
assert.match(tag, /^v\d+\.\d+\.\d+$/, 'Name a tag, such as v0.2.0')
assert.deepEqual(versionProblems(versions(), tag), [])

const notes = releaseNotes(readFileSync(join(ROOT, 'CHANGELOG.md'), 'utf8'), tag.slice(1))
mkdirSync(join(ROOT, '.tmp'), { recursive: true })
writeFileSync(join(ROOT, '.tmp/release-notes.md'), `${notes}\n`)
console.log(notes)
