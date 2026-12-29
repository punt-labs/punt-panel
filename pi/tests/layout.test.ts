import { visibleWidth } from '@earendil-works/pi-tui'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { stripVTControlCharacters as plain } from 'node:util'

import panel from '../index'
import { bar as renderBar, sidebar } from '../view'
import { Session } from './fakes'

const escape = '\u{1B}'

void test('the panel leaves a gutter after the footer and follows live theme changes', () => {
  const host = new Session()
  host.screen.chat.addChild({
    render: width => ['model'.padStart(width)],
    invalidate: () => undefined,
  })
  panel(host)
  host.run()
  host.publish()
  const frame = (): string => host.screen.root.render(144).join('\n')
  assert.ok(frame().includes('48;2;20;20;20m'))
  const custom = { ...host.theme, sourcePath: '/themes/dark.json' }
  host.theme = custom
  assert.ok(frame().includes(`${escape}[47m`))
  host.screen.terminal.columns = 120
  assert.ok(host.widget)
  assert.ok(host.widget.render(120).join('').includes(`${escape}[30m`))
  host.screen.terminal.columns = 144
  const { getFgAnsi, getBgAnsi } = host.theme
  host.theme = { name: 'light', getFgAnsi, getBgAnsi }
  const light = frame()
  assert.ok(light.includes(`${escape}[47m`))
  assert.ok(light.includes(`${escape}[30m`))
  assert.ok(!light.includes('48;2;20;20;20m'))
  const first = light.split('\n', 1)[0] ?? ''
  assert.equal(visibleWidth(first), 144)
  assert.equal(visibleWidth(first.split(`${escape}[47m`, 1)[0] ?? ''), 103)
  assert.ok(plain(first).startsWith('model'.padStart(102)))
  host.screen.terminal.columns = 120
  assert.ok(host.widget.render(120).join('').includes(`${escape}[30m`))
  host.theme = { ...host.theme, name: 'dark' }
  assert.ok(!host.widget.render(120).join('').includes(`${escape}[30m`))
  host.screen.terminal.columns = 144
  assert.ok(frame().includes('48;2;20;20;20m'))
  host.run('session_shutdown')
})

void test('a faint separator does not dim the next heading or a warning column', () => {
  const esc = `${escape}[`
  const theme = {
    name: 'system',
    getFgAnsi: (role: string): string => (role === 'muted' ? `${esc}2m` : `${esc}31m`),
    getBgAnsi: (): string => `${esc}47m`,
  }
  const left = { text: 'state', tone: 'muted' as const }
  const right = { text: 'offline', tone: 'warning' as const }
  const first = { id: 'biff', title: 'Biff', summary: left, rows: [{ left, right }] }
  const second = { ...first, id: 'lux', title: 'Lux' }
  const strip = renderBar([first, second], 100, theme)
  assert.ok(strip.includes(`${esc}2m · ${esc}22m${esc}31m${esc}1mLux`))
  const rows = sidebar([first], 42, 5, { metadata: undefined, theme })
  assert.ok(rows.join('').includes(`${esc}22m${esc}31m${right.text}`))
})

void test('a folded section without a tone keeps its summary', () => {
  const section = { id: 'demo', title: 'Demo', summary: { text: 'idle' }, rows: [] }
  const layout = { metadata: undefined, folds: { has: () => true } }
  assert.equal(plain(sidebar([section], 42, 3, layout)[1] ?? '').trim(), '▶ Demo (idle)')
})

void test('the same draft gets the full width back at 120 columns', () => {
  const host = new Session()
  panel(host)
  host.run()
  host.publish()
  const { screen, widget } = host
  assert.ok(widget)
  for (const width of [144, 120, 121, 60, 144]) {
    screen.terminal.columns = width
    const lines = screen.root
      .render(width)
      .map(line => plain(line))
      .join('\n')
    const bar = widget.render(width)
    if (width > 120) {
      assert.deepEqual(bar, [])
      assert.match(lines, /Biff[\s\S]*Lux[\s\S]*Connected/)
    } else {
      assert.equal(bar.length, 1)
      assert.match(plain(bar[0] ?? ''), /Biff 2 unread · Lux 2 scenes/)
    }
  }
  for (let width = 1; width <= 120; width++) {
    screen.terminal.columns = width
    const row: readonly string[] = widget.render(width)
    assert.equal(row.length, 1)
    assert.ok(visibleWidth(row[0] ?? '') <= width)
  }
  host.run('session_shutdown')
  assert.equal(screen.root, screen.chat)
  assert.equal(host.widget, undefined)
})

void test('a broken layout getter leaves chat alone, explains once and shows one bar', () => {
  const host = new Session()
  host.screen.getMountedRoots = () => {
    throw new Error('changed Pi')
  }
  panel(host)
  host.run()
  host.publish()
  host.publish()
  assert.equal(host.screen.root, host.screen.chat)
  assert.equal(host.notices.length, 1)
  assert.match(host.notices[0] ?? '', /bar/)
  assert.equal(host.widget?.render(144).length, 1)
})

void test('a long nested name takes the lines it needs, and counts toward the height', () => {
  const host = new Session()
  panel(host)
  host.run()
  const rows = [
    { left: { text: 'A name far too long for one line of the sidebar' }, isNested: true },
  ]
  const section = { id: 'lux', title: 'Lux', summary: { text: '1 scene' }, rows }
  host.events.emit('punt-panel:section', { session: 'local', section })
  const { screen, widget } = host
  assert.ok(widget)
  screen.terminal.rows = 4
  const lines = screen.root.render(144).map(line => plain(line).trim())
  assert.deepEqual(lines, ['', '▼ Lux', 'A name far too long for one line of', 'the sidebar'])
  assert.deepEqual(widget.render(144), [])
  screen.terminal.rows = 3
  assert.equal(widget.render(144).length, 1)
})
