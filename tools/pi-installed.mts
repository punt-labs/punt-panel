import { writeFileSync } from 'node:fs'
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
    for(const id of ['Lux','Biff']) {
      const text = id==='Lux'?'2 scenes':'1 unread'
      const section={id:id.toLowerCase(),title:id,summary:{text: text},rows:[{left:{text:id+' details'}}]}
      pi.events.emit('punt-panel:section',{session:event.session,section})
    }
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
    screen.includes('Lux details') === wide &&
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
      await switchMode(session, 'regular')
      await switchMode(session, 'fullscreen')
      await session.command('/reload')
      await session.until('one sidebar after reload', () => {
        const screen = session.screen()
        return (
          screen.includes('Reloaded keybindings') &&
          fits(screen, 144, true) &&
          screen.split('Lux details').length === 2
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
