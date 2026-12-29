import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'

import { DisposableHome, LiveSession } from './live-session.mts'
import { CLAUDE, PLUGINS, ROOT } from './project.mts'

/**
 * Installs the mods as a person would, into an empty home folder, and uses the
 * panel in a real session: the bar, `/punt-panel` both ways, and a restart.
 */
const BAR = /Biff unavailable · Lux unavailable · Vox unavailable/
const SIDEBAR = /Context[\s\S]*▼ Biff[\s\S]*▼ Lux[\s\S]*▼ Vox/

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
  // A color code that starts with 48 paints a background.
  const heading = () => {
    const line =
      session
        .painted()
        .split('\n')
        .find(text => text.includes('Context')) ?? ''
    // Its color codes can come just before the dividing line.
    return line.slice(line.lastIndexOf(' ', line.indexOf('│')) + 1)
  }
  await check(
    'the sidebar has no gray frame',
    () => heading() !== '' && !heading().includes('[48;'),
  )
  // Claude Code can be on its dark theme in a light terminal, where white is lost.
  const colorOfName = () => {
    const line =
      session
        .painted()
        .split('\n')
        .find(text => text.includes('Context')) ?? ''

    return line.slice(0, line.indexOf('Context')).match(/\[(?:[\d;]*;)?(?:38;[\d;]+|39|0)?m/g)
  }
  await check(
    "names are in the terminal's own text color",
    () => !(colorOfName()?.at(-1) ?? '38;').includes('38;'),
  )
  const dark = heading()
  await session.command('/config theme=light')
  await check('a light theme recolors it', () => heading() !== '' && heading() !== dark)
  const light = heading()
  await session.command('/config theme=dark-ansi')
  await check(
    'the ANSI dark theme has its own colors',
    () => !['', dark, light].includes(heading()),
  )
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
