import type { EngineInterface, Register } from 'claude-code'

import { biffSection, parseMailbox, retryDelay, takesMessages } from './section'
import type { Listed, Mailbox, Presence } from './section'

const SERVER = 'plugin:biff:tty'
const POLL_MS = 2000
const PRESENCE_MS = 60_000

let box: Mailbox | undefined
let presence: Presence | undefined
let isTaking: boolean | undefined
let changes = 0
/** The latest session list, until the mailbox says which session is this one. */
let listed: Listed[] | undefined
let failures = 0
let sent = ''

/** Takes this session's message setting from the list, once both are here. */
function learnSetting(): void {
  if (!box || !listed) return
  isTaking = takesMessages(listed, box) ?? isTaking
  listed = undefined
}

async function show($: EngineInterface): Promise<void> {
  const now = box && { ...box, biff_enabled: isTaking ?? box.biff_enabled }
  const section = biffSection(now, presence)
  const text = JSON.stringify(section)
  if (text === sent) return
  try {
    if ((await $.panel.put(section)).isShown) sent = text
  } catch {
    // The panel may be reloading. `sent` is unchanged, so the next poll resends.
  }
}

async function readBox($: EngineInterface): Promise<void> {
  const home = await $.env.get('HOME')
  const id = await $.session.id()
  box = parseMailbox(await $.fs.read(`${home}/.punt-labs/biff/unread/${id}.json`))
  learnSetting()
}

/** Reads the mailbox for as long as the session lasts, slowing while it fails. */
async function poll($: EngineInterface): Promise<void> {
  try {
    await readBox($)
    failures = 0
  } catch {
    box = undefined
    failures += 1
  }
  try {
    await show($)
  } finally {
    $.clock.after(failures > 0 ? retryDelay(failures) : POLL_MS, () => poll($))
  }
}

async function readPresence($: EngineInterface): Promise<void> {
  const changesBefore = changes
  const who = await $.process.run(['biff', '--json', 'who']).catch(() => undefined)
  try {
    const list: unknown = who?.exitCode === 0 ? JSON.parse(who.stdout) : undefined
    const at = new Date(await $.clock.now())
    const two = (n: number) => String(n).padStart(2, '0')
    presence = Array.isArray(list)
      ? { online: list.length, at: `${two(at.getHours())}:${two(at.getMinutes())}` }
      : undefined
    // A list asked for before the last change does not know of it.
    if (Array.isArray(list) && changes === changesBefore) {
      listed = list
      learnSetting()
    }
  } catch {
    presence = undefined
  }
  try {
    await show($)
  } finally {
    $.clock.after(presence ? PRESENCE_MS : 10_000, () => readPresence($))
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    void poll($)
    void readPresence($)

    return next(e)
  })

  on('panel.press', { section: 'biff' }, async ($, e, next) => {
    if (e.action === 'read') {
      void $.command.run({ command: 'biff:read' }).catch(() => {
        $.ui.toast('Could not open Biff mail. Run /biff:read.')
      })

      return { value: { isHandled: true } }
    }
    if (e.action === 'mesg') {
      const enabled = !(isTaking ?? box?.biff_enabled ?? true)
      const result = await $.mcp.call(SERVER, 'mesg', { enabled }).catch(() => ({ isError: true }))
      if (result.isError) $.ui.toast('Biff did not change the setting. Try again.')
      else {
        isTaking = enabled
        changes += 1
        listed = undefined
        await show($)
      }

      return { value: { isHandled: true } }
    }

    return next(e)
  })
}
