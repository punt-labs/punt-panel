import type { EngineInterface, Register } from 'claude-code'

import type { Library } from './library'

import { Backoff } from './backoff'
import {
  covering,
  parseAgent,
  parseCollection,
  parseIsOn,
  parseMemory,
  parseRepo,
  quarrySection,
} from './library'
import { isQuarryCall } from './quarry-call'

/** Each question starts up to six programs, and what Quarry holds changes slowly. */
const POLL_MS = 60_000

const backoff = new Backoff()
/** The latest answer, and nothing while Quarry is unavailable. */
let library: Library | undefined
let sent = ''
let showing = Promise.resolve()
/** Counts questions and presses, so that an answer older than another is dropped. */
let turns = 0
let isChanging = false

/** Sends the section when it changed. Without an answer, Quarry is unavailable. */
async function showNow($: EngineInterface): Promise<void> {
  const section = library && quarrySection(library, await $.clock.now())
  const text = JSON.stringify(section ?? 'unavailable')
  if (text === sent) return
  try {
    const answer = section
      ? await $.panel.put(section)
      : await $.panel.unavailable({ id: 'quarry', title: 'Quarry' })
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

async function run($: EngineInterface, cwd: string, ...argv: string[]): Promise<string> {
  const { exitCode, stdout } = await $.process.run(argv, { cwd })
  if (exitCode !== 0) throw new Error(`${argv.join(' ')} ended with ${exitCode}`)

  return stdout
}

function documentsIn($: EngineInterface, cwd: string, collection: string): Promise<string> {
  return run($, cwd, 'quarry', '--json', 'list', 'documents', '--collection', collection)
}

/**
 * Asks Ethos by the session's id. `ethos whoami` finds the session through its
 * environment, which Claude Code does not give to what a mod runs.
 */
async function findAgent(
  $: EngineInterface,
  cwd: string,
): Promise<{ name: string; collection: string }> {
  const session = await $.session.id()
  const name = parseAgent(await run($, cwd, 'ethos', 'session', 'show', session, '--json'))
  const answer = await run($, cwd, 'ethos', 'ext', 'get', name, 'quarry', '--json')

  return { name, collection: parseCollection(answer) }
}

/** Without Ethos the session has no named agent, and Quarry no memory for it. */
async function askAgent($: EngineInterface, cwd: string): Promise<Library['agent']> {
  const agent = await findAgent($, cwd).catch(() => undefined)

  return (
    agent &&
    documentsIn($, cwd, agent.collection)
      .then(text => parseMemory(agent.name, text))
      // The rest is shown even when only the memory cannot be read.
      .catch(() => ({ name: agent.name, count: undefined }))
  )
}

async function askRepo(
  $: EngineInterface,
  cwd: string,
): Promise<Pick<Library, 'repo' | 'indexedAt'>> {
  const name = covering(cwd, await run($, cwd, 'quarry', '--json', 'list', 'registrations'))

  return name === undefined
    ? { repo: undefined, indexedAt: undefined }
    : parseRepo(name, await documentsIn($, cwd, name))
}

async function ask($: EngineInterface): Promise<Library> {
  // The session's shell may move. What is indexed goes with where it started.
  const cwd = await $.session.root()
  const [status, agent, repo] = await Promise.all([
    run($, cwd, 'quarry', '--json', 'status'),
    askAgent($, cwd),
    askRepo($, cwd),
  ])

  return { isOn: parseIsOn(status), agent, ...repo }
}

/**
 * Asks Quarry, shows the answer, and asks again later: soon after a failure, and
 * slower while it goes on. A newer question or a press takes over from this one.
 * Resolves to what is shown, if there was an answer.
 */
async function refresh($: EngineInterface): Promise<Library | undefined> {
  turns += 1
  const mine = turns
  const answer = await ask($).catch(() => undefined)
  if (mine !== turns) return undefined
  library = answer
  if (answer) backoff.reset()
  $.clock.after(answer ? POLL_MS : backoff.next(), () => {
    if (mine === turns) void refresh($)
  })
  await show($)

  return answer
}

/** Resolves to whether Quarry reported success. Turning off keeps what is indexed. */
async function setPower($: EngineInterface, isOn: boolean): Promise<boolean> {
  try {
    const cwd = await $.session.root()
    if (isOn) await run($, cwd, 'quarry', 'enable')
    else await run($, cwd, 'quarry', 'disable', '--keep-data')

    return true
  } catch {
    return false
  }
}

/** Turns Quarry on or off for this folder. The row changes at once, and back on a refusal. */
async function changePower($: EngineInterface, now: Library): Promise<void> {
  isChanging = true
  library = { ...now, isOn: !now.isOn }
  // An answer from before the press is dropped.
  turns += 1
  await show($)
  const isDone = await setPower($, !now.isOn)
  isChanging = false
  // Quarry may have changed and still reported an error, so its own answer decides.
  const answer = await refresh($)
  if (isDone || answer?.isOn === !now.isOn) return
  const [state, command] = now.isOn ? ['on', 'disable'] : ['off', 'enable']
  const what = answer ? `is still ${state}` : 'reported an error'
  $.ui.toast(`Quarry ${what}. Run /quarry:quarry ${command} to see why.`)
}

/** Where Claude Code enters the mod. */
export const register: Register = on => {
  on('session.start', ($, e, next) => {
    void refresh($)

    return next(e)
  })

  // Claude may have changed something in Quarry.
  on('tool.call', async ($, e, next) => {
    const result = await next(e)
    if (!isChanging && isQuarryCall(e)) void refresh($)

    return result
  })

  on('panel.press', { section: 'quarry' }, async ($, e, next) => {
    if (e.action !== 'power') return next(e)
    if (library && !isChanging) await changePower($, library)

    return { value: { isHandled: true } }
  })
}
