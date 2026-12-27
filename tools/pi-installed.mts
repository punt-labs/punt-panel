import { existsSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

import { DisposableHome, LiveSession } from './live-session.mts'
import { ROOT } from './project.mts'

const binary = join(ROOT, 'node_modules', '.bin', 'pi')
const draft = 'Keep this draft'
const escape = '\u{1B}'
const warning = 'Pi could not dock'
const flags = [
  '--no-approve',
  '--no-session',
  '--no-extensions',
  '--no-mcp',
  '--no-skills',
  '--no-context-files',
  '--no-tools',
]

// Use a second extension as the provider. For the compatibility test only,
// supply a failing root reader to the same adapter in a real Pi viewport.
function fixture(home: DisposableHome, fallback: boolean): string {
  const file = join(home.path, 'sample.ts')
  const source = pathToFileURL(join(ROOT, 'pi', 'index.ts')).href
  const load = fallback ? `import panel from ${JSON.stringify(source)}` : ''
  const start = fallback ? `panel(pi, () => {throw new Error('missing viewport')})` : ''
  writeFileSync(
    file,
    `${load}
export default function sample(pi) {
  ${start}
  const send = (event) => {
    const live = {session:event.session, connected:true}
    pi.events.emit('punt-panel:lux',{...live, titles:['Board','Build results'], wake:'off'})
    pi.events.emit('punt-panel:biff',{...live, mailbox:{
      repo:'demo', user:'alex', tty:'dev', count:1, isTaking:true
    }})
  }
  pi.events.on('punt-panel:ready',send)
  pi.on('session_start',(_,ctx)=>send({session:ctx.sessionManager.getSessionId()}))
}`,
  )
  return file
}

function fits(screen: string, columns: number, wide: boolean): boolean {
  const width = wide ? columns - 42 : columns
  const rows = screen.split('\n')
  return (
    rows.filter(row => row.startsWith('─'.repeat(width)) && !row.startsWith('─'.repeat(width + 1)))
      .length >= 2 &&
    screen.includes('Build results') === wide &&
    screen.includes('alex:dev') === wide &&
    screen.includes('Wake off') === wide &&
    screen.includes('Biff 1 unread · Lux 2 scenes') !== wide
  )
}

async function switchMode(session: LiveSession, mode: 'regular' | 'fullscreen'): Promise<void> {
  await session.command('/settings')
  await session.until('settings search', () => session.screen().includes('Type to search'))
  session.typeDraft('tui')
  await session.until('filtered settings', () =>
    /TUI mode\s+(?:regular|fullscreen)/u.test(session.screen()),
  )
  session.typeDraft('\r')
  await session.until(`selected ${mode}`, () => session.screen().includes(`TUI mode: ${mode}`))
  session.typeDraft(escape)
  await session.until(`returned to ${mode}`, () => {
    const screen = session.screen()
    return !screen.includes('Type to search') && fits(screen, 144, mode === 'fullscreen')
  })
}

async function sidebarChoice(session: LiveSession, home: DisposableHome): Promise<void> {
  // Block writes without changing permissions or relying on the current user.
  const blocked = join(home.path, '.pi', 'agent', 'punt-panel')
  writeFileSync(blocked, 'blocked', { flag: 'wx' })
  await session.command('/punt-panel hide')
  await session.until('sidebar hidden', () => fits(session.screen(), 144, false))
  await session.command('/reload')
  await session.until(
    'hidden after reload',
    () => session.screen().includes('Reloaded keybindings') && fits(session.screen(), 144, false),
  )
  unlinkSync(blocked)
  const hidden = join(blocked, 'folds', '.hidden')
  await session.until('unsaved choice retried after reload', () => existsSync(hidden))
  await session.command('/punt-panel show')
  await session.until(
    'sidebar restored',
    () => !existsSync(hidden) && fits(session.screen(), 144, true),
  )
}

async function foldChoice(session: LiveSession): Promise<void> {
  const folded = (): boolean =>
    session.screen().includes('▶ Lux (2 scenes)') && !session.screen().includes('Build results')
  session.click('Lux')
  await session.until('folded Lux summary', folded)
  await session.command('/reload')
  await session.until(
    'fold stays after reload',
    () => session.screen().includes('Reloaded keybindings') && folded(),
  )
  session.click('Lux')
  await session.until(
    'expanded Lux',
    () => session.screen().includes('▼ Lux') && fits(session.screen(), 144, true),
  )
}

async function exercise(mode: 'fullscreen' | 'regular', fallback: boolean): Promise<void> {
  const home = new DisposableHome()
  const session = new LiveSession(home)
  try {
    home.preparePi(mode)
    const load = fallback ? [] : ['-e', ROOT]
    const dock = mode === 'fullscreen' && !fallback
    session.start(144, [...flags, ...load, '-e', fixture(home, fallback)], binary)
    await session.until('Pi panel startup', () => fits(session.screen(), 144, dock))
    if (dock) {
      await sidebarChoice(session, home)
      await foldChoice(session)
      await switchMode(session, 'regular')
      await switchMode(session, 'fullscreen')
      await session.command('/reload')
      await session.until('one sidebar after reload', () => {
        const screen = session.screen()
        return (
          screen.includes('Reloaded keybindings') &&
          fits(screen, 144, true) &&
          screen.split('Build results').length === 2
        )
      })
    }
    session.typeDraft(draft)
    for (const width of [120, 121, 60, 144]) {
      session.resize(width)
      await session.until(`Pi at ${width} columns`, () => {
        const screen = session.screen()
        return screen.includes(draft) && fits(screen, width, dock && width > 120)
      })
    }
    const count = session.screen().split(warning).length - 1
    if (count !== (fallback ? 1 : 0)) {
      throw new Error(`Unexpected dock warnings: ${count}\n${session.screen()}`)
    }
    console.log(
      `(pass) Pi ${mode}, forced fallback ${String(fallback)}: resize, draft and warning count`,
    )
  } finally {
    session.stop()
    home.remove()
  }
}

await exercise('fullscreen', false)
await exercise('fullscreen', true)
await exercise('regular', false)
