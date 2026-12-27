import { expect, test } from 'claude-code/testing'

import type { Listed } from './scene-list'

import { OwnScenes, luxSection, parseScenes, wasFound } from '../hooks/scenes'
import { listing } from './scene-list'

const mine = (id: string, owner = 'me'): Listed => ({ id, owner, title: id.toUpperCase() })
const always = () => Promise.resolve(true)

test('scenes are counted and named, and none is said so', () => {
  expect(luxSection([]).rows.map(row => row.left.text)).toEqual(['Connected', 'No scenes'])
  expect(luxSection(['Plan']).rows.map(row => row.left.text)).toEqual([
    'Connected',
    '1 scene',
    'Plan',
  ])
  expect([[], ['a'], ['a', 'b']].map(titles => luxSection(titles).summary.text)).toEqual([
    'idle',
    '1 scene',
    '2 scenes',
  ])
})

test('a scene goes by the title of its window, or else by its own name', () => {
  const [plan, bare] = parseScenes(listing(mine('plan'), { id: 'bare', owner: 'me' }))
  expect(plan).toEqual({ id: 'me/plan', localId: 'plan', title: 'PLAN', owners: ['me'] })
  expect(bare?.title).toBe('bare')
})

test('anything but a scene list is refused', () => {
  for (const text of ['{"kind":"error"}', '{"kind":"ok"}', 'null', '7', '']) {
    expect(() => parseScenes(text)).toThrow()
  }
})

test('only a scene that was not found is someone else’s', () => {
  const missing = '{\n  "kind": "error",\n  "code": "not_found"\n}'
  expect(wasFound({ isError: false, text: '{"kind":"ok"}' })).toBe(true)
  expect(wasFound({ isError: false, text: 'Saved to a file' })).toBe(true)
  expect(wasFound({ isError: false, text: missing })).toBe(false)
  expect(() => wasFound({ isError: true, text: 'Run /lux enable' })).toThrow()
  expect(() => wasFound({ isError: false, text: '{"kind":"error","code":"busy"}' })).toThrow()
})

test('each scene is asked about once, and a new one of a known owner never', async () => {
  const own = new OwnScenes()
  const asked: string[] = []
  const names = async (...scenes: Listed[]) => {
    const found = await own.among(parseScenes(listing(...scenes)), id => {
      asked.push(id)

      return Promise.resolve(id.startsWith('my'))
    })

    return found.map(one => one.localId)
  }
  expect(await names({ id: 'left' }, mine('shell', 'other'), mine('my-plan'))).toEqual(['my-plan'])
  expect(await names(mine('shell', 'other'), mine('my-plan'), mine('my-chart'))).toEqual([
    'my-plan',
    'my-chart',
  ])
  expect(asked).toEqual(['shell', 'my-plan'])
  expect(await names(mine('my-new', 'me-again'))).toEqual(['my-new'])
})

test('two owners of one name are told apart by another scene, or not guessed', async () => {
  const own = new OwnScenes()
  const twins = [mine('plan', 'other'), mine('plan')]
  const before = await own.among(parseScenes(listing(...twins)), always)
  expect(before).toEqual([])
  const all = parseScenes(listing(...twins, mine('chart')))
  const found = await own.among(all, always)
  expect(found.map(one => one.id)).toEqual(['me/plan', 'me/chart'])
})
