import type { EngineInterface, Register } from 'claude-code'

import type { VoxStatus } from './voice'

import { Backoff } from './backoff'
import { parseStatus, voxSection } from './voice'

/** Each question starts two programs, so it is not asked often. */
const POLL_MS = 30_000

const backoff = new Backoff()
/** The latest answer, and nothing while Vox is unavailable. */
let status: VoxStatus | undefined
let sent = ''
let showing = Promise.resolve()
/** Counts questions and changes, so that an answer older than another is dropped. */
let turns = 0

/** Sends the section when it changed. Without a status, Vox is unavailable. */
async function showNow($: EngineInterface): Promise<void> {
  const section = status && voxSection(status)
  const text = JSON.stringify(section ?? 'unavailable')
  if (text === sent) return
  try {
    const answer = section
      ? await $.panel.put(section)
      : await $.panel.unavailable({ id: 'vox', title: 'Vox' })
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

/** Runs Vox in the folder where Claude Code started: its settings are per folder. */
async function vox($: EngineInterface, args: readonly string[]): Promise<string> {
  const cwd = await $.session.root()
  const { exitCode, stdout } = await $.process.run(['vox', ...args], { cwd })
  if (exitCode !== 0) throw new Error(`vox ended with ${exitCode}`)

  return stdout
}

async function readStatus($: EngineInterface): Promise<VoxStatus | undefined> {
  try {
    const [settings, music] = await Promise.all([
      vox($, ['status', '--json']),
      vox($, ['music', 'status', '--json']),
    ])

    return parseStatus(settings, music)
  } catch {
    return undefined
  }
}

/** Asks Vox for as long as the session lasts, slowing while it fails. */
async function poll($: EngineInterface): Promise<void> {
  turns += 1
  const mine = turns
  const answer = await readStatus($)
  if (mine === turns) status = answer
  await show($)
  if (answer) backoff.reset()
  $.clock.after(answer ? POLL_MS : backoff.next(), () => {
    void poll($)
  })
}

/** Has Vox make a change, and shows it without waiting for the next poll. */
async function change(
  $: EngineInterface,
  args: string[],
  known: Partial<VoxStatus>,
): Promise<void> {
  try {
    await vox($, args)
    turns += 1
    // Taken from what is known now: another press may have ended meanwhile.
    status &&= { ...status, ...known }
    await show($)
  } catch {
    $.ui.toast('Vox did not make the change. Try again.')
  }
}

/** Vox has no command for turning only notifications off, so a press never does. */
async function changeNotify($: EngineInterface, now: VoxStatus): Promise<void> {
  const [level, notify] =
    now.notify === 'on' ? (['continuous', 'cont.'] as const) : (['normal', 'on'] as const)
  await change($, ['notify', level], { notify })
}

async function changeVoice($: EngineInterface, now: VoxStatus): Promise<void> {
  const isSpeaking = !now.isSpeaking
  await change($, ['speak', isSpeaking ? 'y' : 'n'], { isSpeaking })
}

/** Pausing keeps the place in the album. With none loaded, Vox plays the last one. */
async function changeMusic($: EngineInterface, now: VoxStatus): Promise<void> {
  const verbs = { on: 'pause', paused: 'resume', off: 'play' }
  const music = now.music === 'on' ? 'paused' : 'on'
  await change($, ['music', verbs[now.music]], { music, fault: '' })
}

/** Where Claude Code enters the mod. */
export const register: Register = on => {
  on('session.start', ($, e, next) => {
    void poll($)

    return next(e)
  })

  on('panel.press', { section: 'vox' }, async ($, e, next) => {
    if (status && e.action === 'notify') await changeNotify($, status)
    else if (status && e.action === 'voice') await changeVoice($, status)
    else if (status && e.action === 'music') await changeMusic($, status)
    else return next(e)

    return { value: { isHandled: true } }
  })
}
