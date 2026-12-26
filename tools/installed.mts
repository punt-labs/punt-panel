import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'

import { DisposableHome, LiveSession } from './live-session.mts'
import { CLAUDE, ROOT } from './project.mts'

/**
 * Installs the mods as a person would, into an empty home folder, and uses the
 * panel in a real session: the bar, `/panel` both ways, and a restart.
 */
const PLUGINS = ['punt-panel', 'punt-panel-biff', 'punt-panel-lux']
const BAR = /Biff unavailable · Lux unavailable/
const SIDEBAR = /Context[^]*▼ Biff[^]*▼ Lux/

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

const shows = (what: RegExp) => () => what.test(session.screen())

async function check(name: string, isTrue: () => boolean): Promise<void> {
  await session.until(name, isTrue)
  console.log(`(pass) ${name}`)
}

await home.prepare()
claude('marketplace', 'add', ROOT)
for (const plugin of PLUGINS) claude('install', `${plugin}@punt-panel`)

try {
  session.start(170)
  await check('a wide terminal shows the sidebar unasked', shows(SIDEBAR))
  await session.command('/panel')
  await check('/panel hides it and the bar takes over', shows(BAR))
  session.stop()

  session.start(170)
  await check('after a restart it is still hidden', shows(BAR))
  await session.command('/panel')
  await check('/panel shows it again', shows(SIDEBAR))
  session.resize(100)
  await check('a narrow terminal gets the bar', shows(BAR))
  session.resize(170)
  await check('a wide one gets the sidebar back', shows(SIDEBAR))
  session.click('▼ Biff')
  await check('a click folds a section', shows(/▶ Biff \(unavailable\)/))
  session.click('✕')
  await check('a click on ✕ hides the sidebar', shows(BAR))
  session.stop()

  session.start(170)
  await check('after a restart it is hidden, because a person closed it', shows(BAR))
} finally {
  session.stop()
  home.remove()
}
