import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'

import { DisposableHome, LiveSession } from './live-session.mts'
import { CLAUDE, PLUGINS, ROOT } from './project.mts'

/**
 * Installs the mods as a person would, into an empty home folder, and uses the
 * panel in a real session: the bar, `/punt-panel` both ways, and a restart.
 */
const BAR = /Biff unavailable · Lux unavailable · Vox unavailable · Quarry unavailable/
const SIDEBAR = /Context[\s\S]*▼ Biff[\s\S]*▼ Lux[\s\S]*▼ Vox[\s\S]*▼ Quarry/

const home = new DisposableHome()
const session = new LiveSession(home)

function claude(...args: string[]): void {
  const { status, stdout, stderr } = spawnSync(CLAUDE, ['plugin', ...args], {
    cwd: ROOT,
    env: home.environment,
    encoding: 'utf8',
  })
  assert.equal(status, 0, `claude plugin ${args.join(' ')}\n${stdout}${stderr}`)
}

/** A choice shows before it is saved, and stopping a session kills it. */
const isSaved = (what: RegExp) => () => what.test(home.saved())
const shows = (what: RegExp) => () => what.test(session.screen())

async function check(name: string, isTrue: () => boolean): Promise<void> {
  await session.until(name, isTrue)
  console.log(`(pass) ${name}`)
}

try {
  await home.prepare()
  claude('marketplace', 'add', ROOT)
  for (const plugin of PLUGINS) claude('install', `${plugin}@punt-panel`)

  session.start(170)
  await check('a wide terminal shows the sidebar unasked', shows(SIDEBAR))
  await session.command('/punt-panel hide')
  await check('/punt-panel hide hides it and the bar takes over', shows(BAR))
  await check('the hiding is saved', isSaved(/"sidebar": false/))
  session.stop()

  session.start(170)
  await check('after a restart it is still hidden', shows(BAR))
  await session.command('/punt-panel show')
  await check('/punt-panel show shows it again', shows(SIDEBAR))
  session.resize(100)
  await check('a narrow terminal gets the bar', shows(BAR))
  session.resize(170)
  await check('a wide one gets the sidebar back', shows(SIDEBAR))
  await session.command('/rename panel check')
  await check('the heading follows a rename', shows(/│ +panel check\s*\n/))
  session.click('▼ Biff')
  await check('a click folds a section', shows(/▶ Biff \(unavailable\)/))
  session.click('✕')
  await check('a click on ✕ hides the sidebar', shows(BAR))
  await check('the fold is saved', isSaved(/"folded": \[\s*"biff"/))
  await check('the closing is saved', isSaved(/"sidebar": false/))
  session.stop()

  session.start(170)
  await check('after a restart it is hidden, because a person closed it', shows(BAR))
  await session.command('/punt-panel show')
  await check('/punt-panel show shows it once more, still folded', shows(/▶ Biff[\s\S]*▼ Lux/))
  session.pointAt('▶ Biff')
  // Claude Code swaps the colors under the pointer, so a text color fills the row.
  const fills = () => {
    const line =
      session
        .painted()
        .split('\n')
        .find(text => text.includes('▶')) ?? ''
    const swapped = /\[(?:0;)?7m(.*)/.exec(line)?.[1] ?? ''

    return new Set(swapped.match(/\[38;[\d;]+m/g))
  }
  await check('a row under the pointer gets one plain background', () => fills().size === 1)
  const lineWith = (words: string) =>
    session
      .painted()
      .split('\n')
      .find(text => text.includes(words)) ?? ''
  // Its color codes can come just before the dividing line.
  const paintOf = (words: string) => {
    const line = lineWith(words)

    return line.slice(line.lastIndexOf(' ', line.indexOf('│')) + 1)
  }
  // A color code that starts with 48 paints a background.
  await check(
    'the sidebar has no gray frame',
    () => paintOf('Context') !== '' && !paintOf('Context').includes('[48;'),
  )
  // A terminal can be light while Claude Code's theme is dark, where white is lost.
  const isNameUncolored = () => {
    const line = lineWith('Context')
    const codes = line
      .slice(0, line.indexOf('Context'))
      .match(/\[(?:[\d;]*;)?(?:[39]\d|38;[\d;]+|0)?m/g)

    return /\[(?:[\d;]*;)?(?:39|0)?m/.test(codes?.at(-1) ?? '')
  }
  await check("names are in the terminal's own text color", isNameUncolored)
  const muted = () => paintOf('% used')
  const dark = muted()
  await session.command('/config theme=dark-daltonized')
  await check('the colorblind dark theme recolors it', () => !['', dark].includes(muted()))
  await check("names keep the terminal's color there", isNameUncolored)
  await session.command('/config theme=light')
  await check('a light theme recolors it', () => !['', dark].includes(muted()))
  const light = muted()
  await session.command('/config theme=dark-ansi')
  await check('the ANSI dark theme has its own colors', () => !['', dark, light].includes(muted()))
  await check("names keep the terminal's color there too", isNameUncolored)
  session.stop()

  const right = { text: '2 unread' }
  const rows = [
    { dot: 'success', left: { text: 'plain row' }, right },
    { dot: 'success', left: { text: 'pressed row' }, right, action: 'read' },
    { left: { text: 'A pressed name too long for one line' }, isNested: true, action: 'go' },
  ] as const
  const tool = home.addTool({
    id: 'some-tool',
    title: 'Some tool',
    summary: right,
    rows: [...rows],
  })
  session.start(170, ['--plugin-dir', tool])
  await check(
    'a row that can be pressed lines up with one that cannot',
    shows(/( +)• plain row {18}2 unread.*\n.*[^ ]\1• pressed row {16}2 unread/),
  )
  await check(
    'a long pressed name wraps',
    shows(/ {4}A pressed name too long for one l.*\n.* {4}ine/),
  )
} finally {
  session.stop()
  home.remove()
}
