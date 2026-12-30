import { expect, test } from 'claude-code/testing'

import { parseLibrary, quarrySection } from '../hooks/library'
import { answers } from './answers'

const HOLDS = { home: 1, app: 4, 'app-captures': 2847, 'app-lessons': 9 }

function sectionAt(folder: string, holds: Record<string, number> = HOLDS, isOn = true) {
  return quarrySection(parseLibrary(folder, answers(holds, isOn)))
}

const linesAt = (...args: Parameters<typeof sectionAt>) =>
  sectionAt(...args).rows.map(({ left, right }) => [left.text, right?.text ?? ''])

test('a folder shows its collection and what was kept from its sessions', () => {
  expect(linesAt('/home/me/app')).toEqual([
    ['app', '4 documents'],
    ['2,847 transcripts', ''],
    ['9 lessons', ''],
  ])
  expect(sectionAt('/home/me/app').summary.text).toBe('4 documents')
})

test('a folder goes with the nearest one above it that Quarry knows', () => {
  expect(linesAt('/home/me/app/src')[0]).toEqual(['app', '4 documents'])
  expect(linesAt('/home/me/application')).toEqual([['home', '1 document']])
})

test('a registration of the whole disk covers every folder', () => {
  const registrations = '[{"collection":"disk","directory":"/"}]'
  const library = parseLibrary('/srv/app', { ...answers({ disk: 2 }), registrations })
  expect(library.collection).toBe('disk')
  expect(library.documents).toBe(2)
})

test('a collection that is still empty says so with a zero', () => {
  expect(linesAt('/home/me', {})).toEqual([['home', '0 documents']])
})

test('where Quarry is off, the section says how to turn it on', () => {
  expect(linesAt('/home/me/app', HOLDS, false)).toEqual([['Off here', '/quarry:quarry enable']])
  expect(sectionAt('/home/me/app', HOLDS, false).summary.text).toBe('off')
})

test('a folder that Quarry has not indexed says so', () => {
  expect(linesAt('/srv')).toEqual([['Nothing indexed yet', '']])
  expect(sectionAt('/srv').summary.text).toBe('nothing indexed')
})

test('anything but Quarry’s answers is refused', () => {
  const good = answers(HOLDS)
  const wrong = [
    { ...good, status: 'null' },
    { ...good, status: '{}' },
    { ...good, registrations: '{}' },
    { ...good, registrations: '[null]' },
    { ...good, collections: '[7]' },
    { ...good, collections: '[{"collection":"app"}]' },
    { ...good, collections: '' },
  ]
  for (const one of wrong) expect(() => parseLibrary('/home/me', one)).toThrow()
})
