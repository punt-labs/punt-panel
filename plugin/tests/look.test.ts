import type { On } from 'claude-code'

import { expect, mock, test } from 'claude-code/testing'

import { Host, PANE, START, Store, at, typed } from './host'
import { tool } from './tool'

/** The color of every text in a drawing that has one. */
function colorsIn(drawing: unknown): Set<string> {
  const found = JSON.stringify(drawing).matchAll(/"color":"([^"]+)"/g)

  return new Set(Array.from(found, match => match[1] ?? ''))
}

/** The person changes the theme from dark to light in the settings. */
const PICK_LIGHT = {
  key: 'theme',
  value: 'light',
  previous: 'dark',
  provider: { plugin: 'engine', tier: 'core' },
  origin: { kind: 'composer' },
} as const

function setUp(on: On, theme: string) {
  const clock = mock.clock(on)
  new Store(on)
  const host = new Host(on)
  host.theme = theme

  return { clock, host }
}

for (const theme of ['dark', 'dark-daltonized', 'dark-ansi']) {
  test(`the ${theme} theme gets OpenCode's colors`, { plugins: [tool] }, async ($, on) => {
    const { clock, host } = setUp(on, theme)
    await $.session.start(START)
    await $.command.run(typed('fill', 170))
    const band = await $.ui.mount(at(170))
    await clock.advance(1)
    expect(host.backgrounds).toEqual(['transparent'])
    const ui = await $.ui.mount(PANE)
    expect(colorsIn(await ui.drawn())).toContain('#ffffff')
    await ui.unmount()
    await band.unmount()
  })
}

for (const theme of ['light', 'light-daltonized', 'light-ansi', 'auto', 'custom:mine']) {
  test(`the ${theme} theme gets Claude Code's own colors`, { plugins: [tool] }, async ($, on) => {
    const { clock, host } = setUp(on, theme)
    await $.session.start(START)
    await $.command.run(typed('fill', 170))
    const band = await $.ui.mount(at(170))
    await clock.advance(1)
    expect(host.backgrounds).toEqual(['transparent'])
    const ui = await $.ui.mount(PANE)
    const colors = colorsIn(await ui.drawn())
    expect(colors).toContain('text')
    expect([...colors].filter(color => color.startsWith('#'))).toEqual([])
    await ui.unmount()
    await band.unmount()
  })
}

test(
  'an open sidebar and the bar follow a new theme at once',
  { plugins: [tool] },
  async ($, on) => {
    const { host } = setUp(on, 'dark')
    await $.session.start(START)
    await $.command.run(typed('fill', 100))
    const views = [await $.ui.mount(PANE), await $.ui.mount(at(100))]
    for (const view of views) expect(colorsIn(await view.drawn())).toContain('#ffffff')
    await $.config.set(PICK_LIGHT)
    // The settings still list the old theme.
    expect(host.theme).toBe('dark')
    for (const view of views) {
      const colors = colorsIn(await view.drawn())
      expect(colors).toContain('text')
      expect(colors.has('#ffffff')).toBe(false)
      await view.unmount()
    }
  },
)

test('a routine read just after a change does not bring the old theme back', async ($, on) => {
  const { clock, host } = setUp(on, 'dark')
  await $.session.start(START)
  const ui = await $.ui.mount(PANE)
  await $.config.set(PICK_LIGHT)
  await clock.advance(5000)
  expect(host.theme).toBe('light')
  expect(colorsIn(await ui.drawn())).toContain('text')
  host.theme = 'dark'
  await clock.advance(5000)
  expect(colorsIn(await ui.drawn())).toContain('#ffffff')
  await ui.unmount()
})

test('a theme the settings refuse changes nothing', async ($, on) => {
  const { host } = setUp(on, 'dark')
  host.isThemeLocked = true
  await $.session.start(START)
  const ui = await $.ui.mount(PANE)
  await $.config.set(PICK_LIGHT)
  expect(colorsIn(await ui.drawn())).toContain('#ffffff')
  await ui.unmount()
})

test('a theme changed elsewhere is found, and one that cannot be read is kept', async ($, on) => {
  const { clock, host } = setUp(on, 'light')
  await $.session.start(START)
  const ui = await $.ui.mount(PANE)
  host.theme = undefined
  await clock.advance(5000)
  expect(colorsIn(await ui.drawn())).toContain('text')
  host.theme = 'dark'
  await clock.advance(5000)
  expect(colorsIn(await ui.drawn())).toContain('#ffffff')
  await ui.unmount()
})
