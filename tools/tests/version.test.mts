import assert from 'node:assert/strict'
import { test } from 'node:test'

import { releaseNotes, versionProblems } from '../version.mts'

const CHANGELOG = `# Changelog

## [Unreleased]

## [0.2.0] - 2027-01-05

### Added

- A thing.

## [0.1.1] - 2026-12-27

### Added

## [0.1.0] - 2026-12-26`

void test('every file that disagrees with the tag is named', () => {
  const versions = new Map([
    ['package.json', '0.2.0'],
    ['plugin/.claude-plugin/plugin.json', '0.1.0'],
  ])
  assert.deepEqual(versionProblems(versions, 'v0.2.0'), [
    'plugin/.claude-plugin/plugin.json says 0.1.0, not v0.2.0',
  ])
})

void test('the notes are that version’s and nothing else', () => {
  assert.equal(releaseNotes(CHANGELOG, '0.2.0'), '### Added\n\n- A thing.')
})

void test('a change the notes would leave out stops the release', () => {
  for (const section of [
    '## [Unreleased]\n\n### Fixed\n\n- A bug.\n',
    '## [Unreleased]\n\n  - A bug.\n',
    '## Unreleased\n\n- A bug.\n',
    '',
  ]) {
    const changelog = CHANGELOG.replace('## [Unreleased]\n', () => section)
    assert.throws(() => releaseNotes(changelog, '0.2.0'), /Unreleased/)
  }
})

void test('a version with no notes cannot be released', () => {
  for (const version of ['0.1.0', '0.1.1', '0.3.0', 'Unreleased']) {
    assert.throws(() => releaseNotes(CHANGELOG, version), /no notes/)
  }
})
