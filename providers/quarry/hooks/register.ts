import type { EngineInterface, Register } from 'claude-code'

import type { Collection, Library } from './library'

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

/** Each question starts up to seven programs, and what Quarry holds changes slowly. */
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
async function askAgent($: EngineInterface, cwd: string): Promise<Collection | undefined> {
  const agent = await findAgent($, cwd).catch(() => undefined)

  return agent && parseMemory(agent.name, await documentsIn($, cwd, agent.collection))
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

/** Asks Quarry once and shows the answer. Resolves to whether there was one. */
async function refresh($: EngineInterface): Promise<boolean> {
  turns += 1
  const mine = turns
  const answer = await ask($).catch(() => undefined)
  // During a change, the answer may be from before it.
  if (mine === turns && !isChanging) library = answer
  await show($)

  return answer !== undefined
}

/** Asks Quarry for as long as the session lasts, slowing while it fails. */
async function poll($: EngineInterface): Promise<void> {
  const isAnswered = await refresh($)
  if (isAnswered) backoff.reset()
  $.clock.after(isAnswered ? POLL_MS : backoff.next(), () => {
    void poll($)
  })
}

/** Turns Quarry on or off for this folder. The row changes at once, and back on a refusal. */
async function changePower($: EngineInterface, now: Library): Promise<void> {
  isChanging = true
  library = { ...now, isOn: !now.isOn }
  // An answer from before the press is dropped.
  turns += 1
  await show($)
  try {
    await run($, await $.session.root(), 'quarry', now.isOn ? 'disable' : 'enable')
  } catch {
    library = now
    await show($)
    $.ui.toast('Quarry did not make the change. Try again.')
  }
  isChanging = false
  void refresh($)
}

/** Where Claude Code enters the mod. */
export const register: Register = on => {
  on('session.start', ($, e, next) => {
    void poll($)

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
