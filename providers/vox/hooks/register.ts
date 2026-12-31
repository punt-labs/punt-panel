import type { EngineInterface, Register } from 'claude-code'

import type { VoxStatus } from './voice'

import { Backoff } from './backoff'
import { isVoxCall } from './tool-call'
import { NO_MUSIC, parseMusic, parseStatus, voxSection } from './voice'

/**
 * Each question starts two programs, so it is not asked often. This is for what
 * others change: this session's own changes are asked about at once.
 */
const POLL_MS = 30_000
/** Asking which folder the session is in starts nothing. */
const FOLDER_MS = 1000

const backoff = new Backoff()
/** The latest answer, and nothing while Vox is unavailable. */
let status: VoxStatus | undefined
/** The folder that answer is about. Vox's settings are per folder. */
let folder = ''
/** The folder last asked about, whether or not Vox has answered. */
let asked = ''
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

async function vox($: EngineInterface, cwd: string, args: readonly string[]): Promise<string> {
  const { exitCode, stdout } = await $.process.run(['vox', ...args], { cwd })
  if (exitCode !== 0) throw new Error(`vox ended with ${exitCode}`)

  return stdout
}

type Answer = { status: VoxStatus; folder: string }

/** Resolves to what Vox answers. The music comes sooner, so `onMusic` gets it first. */
async function ask(
  $: EngineInterface,
  onMusic: (text: string) => void,
): Promise<Answer | undefined> {
  try {
    // Vox's hooks go by the folder the session is in now, not where it started.
    const cwd = await $.session.cwd()
    asked = cwd
    const playing = vox($, cwd, ['music', 'status', '--json'])
    // A failure is met below, where both are awaited.
    playing.then(onMusic).catch(() => undefined)
    const [settings, music] = await Promise.all([
      vox($, cwd, ['status', '--json']),
      // The settings are shown even when only the music cannot be read.
      playing.then(parseMusic).catch(() => NO_MUSIC),
    ])
    const here = parseStatus(settings, music)
    const root = await $.session.root()

    // A visit to a folder without Vox does not turn it off for the session.
    return root === cwd || here.isOn
      ? { status: here, folder: cwd }
      : { status: parseStatus(await vox($, root, ['status', '--json']), music), folder: root }
  } catch {
    return undefined
  }
}

/** Asks Vox once and shows the answer. Resolves to whether there was one. */
async function refresh($: EngineInterface): Promise<boolean> {
  turns += 1
  const mine = turns
  const answer = await ask($, text => {
    if (mine !== turns || !status) return
    status = { ...status, ...parseMusic(text) }
    void show($)
  })
  if (mine === turns) {
    status = answer?.status
    folder = answer?.folder ?? folder
  }
  await show($)

  return answer !== undefined
}

/** Asks Vox for as long as the session lasts, slowing while it fails. */
async function poll($: EngineInterface): Promise<void> {
  const isAnswered = await refresh($)
  if (isAnswered) backoff.reset()
  $.clock.after(isAnswered ? POLL_MS : backoff.next(), () => {
    void poll($)
  })
}

/** Shows a folder's own settings soon after the session moves there. */
async function follow($: EngineInterface): Promise<void> {
  // Claude Code's CwdChanged event does not come for a `cd`.
  const cwd = await $.session.cwd().catch(() => asked)
  if (cwd !== asked) await refresh($)
}

/** Has Vox make a change, and shows it without waiting for the next poll. */
async function change(
  $: EngineInterface,
  args: string[],
  known: Partial<VoxStatus>,
  advice = 'Try again.',
): Promise<void> {
  try {
    await vox($, folder, args)
    turns += 1
    // Taken from what is known now: another press may have ended meanwhile.
    status &&= { ...status, ...known }
    // An answer about a new folder may have just been dropped: `follow` asks again.
    asked = folder
    await show($)
  } catch {
    $.ui.toast(`Vox did not make the change. ${advice}`)
    // Its trouble, if any, shows without waiting for the next poll.
    void refresh($)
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
  if (now.music === 'unavailable') return
  const verbs = { on: 'pause', paused: 'resume', off: 'play' }
  const music = now.music === 'on' ? 'paused' : 'on'
  const advice = 'Run /vox:music play to see why.'
  await change($, ['music', verbs[now.music]], { music, fault: '' }, advice)
}

/** Where Claude Code enters the mod. */
export const register: Register = on => {
  on('session.start', ($, e, next) => {
    void poll($)
    $.clock.every(FOLDER_MS, () => {
      void follow($)
    })

    return next(e)
  })

  // Claude may have changed something in Vox.
  on('tool.call', async ($, e, next) => {
    const result = await next(e)
    if (isVoxCall(e)) void refresh($)

    return result
  })

  on('panel.press', { section: 'vox' }, async ($, e, next) => {
    if (status && e.action === 'notify') await changeNotify($, status)
    else if (status && e.action === 'voice') await changeVoice($, status)
    else if (status && e.action === 'music') await changeMusic($, status)
    else return next(e)

    return { value: { isHandled: true } }
  })
}
