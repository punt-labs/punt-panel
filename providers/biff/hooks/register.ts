import type { EngineInterface, Register } from 'claude-code'

import type { Mailbox } from './wire'

import { Backoff } from './backoff'
import { BiffStatus } from './status'
import { parseMailbox, parseSessions } from './wire'

const SERVER = 'plugin:biff:tty'
const POLL_MS = 2000
const SESSIONS_MS = 60_000

const status = new BiffStatus()
const mailboxBackoff = new Backoff()
const sessionsBackoff = new Backoff()
let sent = ''
let showing = Promise.resolve()

/** Sends the section when it changed. */
async function showNow($: EngineInterface): Promise<void> {
  const section = status.section()
  const text = JSON.stringify(section ?? 'unavailable')
  if (text === sent) return
  try {
    const answer = section
      ? await $.panel.put(section)
      : await $.panel.unavailable({ id: 'biff', title: 'Biff' })
    if (answer.isShown) sent = text
  } catch {
    // The panel may be reloading. `sent` is unchanged, so the next poll resends.
  }
}

/** Shows one section at a time, so that a slow one cannot replace a newer one. */
function show($: EngineInterface): Promise<void> {
  showing = showing.then(() => showNow($))

  return showing
}

async function readMailbox($: EngineInterface): Promise<Mailbox> {
  const home = (await $.env.get('HOME')) ?? ''
  const id = await $.session.id()

  return parseMailbox(await $.fs.read(`${home}/.punt-labs/biff/unread/${id}.json`))
}

/** Reads the mailbox for as long as the session lasts, slowing while it fails. */
async function pollMailbox($: EngineInterface): Promise<void> {
  let wait = POLL_MS
  try {
    status.hearMailbox(await readMailbox($))
    mailboxBackoff.reset()
  } catch {
    status.hearMailbox(undefined)
    wait = mailboxBackoff.next()
  }
  await show($)
  $.clock.after(wait, () => {
    void pollMailbox($)
  })
}

/** Asks who is online for as long as the session lasts. */
async function pollSessions($: EngineInterface): Promise<void> {
  const asOf = status.changes
  let wait = SESSIONS_MS
  try {
    // Biff lists the team of the folder it runs in, and the session's shell may move.
    const cwd = await $.session.root()
    const who = await $.process.run(['biff', '--json', 'who'], { cwd })
    const sessions = parseSessions(who.stdout)
    status.hearSessions(sessions, new Date(await $.clock.now()), asOf)
    sessionsBackoff.reset()
  } catch {
    status.loseSessions()
    wait = sessionsBackoff.next()
  }
  await show($)
  $.clock.after(wait, () => {
    void pollSessions($)
  })
}

function openInbox($: EngineInterface): void {
  $.command.run({ command: 'biff:read' }).catch(() => {
    $.ui.toast('Could not open Biff mail. Run /biff:read.')
  })
}

async function toggleWake($: EngineInterface): Promise<void> {
  const enabled = !status.isTaking
  const result = await $.mcp.call(SERVER, 'mesg', { enabled }).catch(() => ({ isError: true }))
  if (result.isError) {
    $.ui.toast('Biff did not change the setting. Try again.')

    return
  }
  status.setTaking(enabled)
  await show($)
}

/** Where Claude Code enters the mod. */
export const register: Register = on => {
  on('session.start', ($, e, next) => {
    void pollMailbox($)
    void pollSessions($)

    return next(e)
  })

  on('panel.press', { section: 'biff' }, async ($, e, next) => {
    if (e.action === 'read') openInbox($)
    else if (e.action === 'wake') await toggleWake($)
    else return next(e)

    return { value: { isHandled: true } }
  })
}
