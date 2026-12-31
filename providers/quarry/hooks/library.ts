import type { PanelRow, PanelSection } from 'punt-panel'

/** One Quarry collection: its name, and how much is in it. */
export type Collection = { name: string; count: number }

/** What Quarry holds for the session's repository and its agent. */
export type Library = {
  isOn: boolean
  /** The collection that covers the folder. None before the first sync. */
  repo: Collection | undefined
  /** When the repository's newest document was indexed, in milliseconds. */
  indexedAt: number | undefined
  /** The agent's own memory. None when the session has no Ethos identity. */
  agent: { name: string; count: number | undefined } | undefined
}

type Fields = Readonly<Record<string, unknown>>

function isFields(value: unknown): value is Fields {
  return typeof value === 'object' && value !== null
}

function textIn(fields: Fields, key: string): string {
  const value = fields[key]
  if (typeof value !== 'string') throw new TypeError(`No ${key} in the answer`)

  return value
}

function parse(text: string): Fields {
  const raw: unknown = JSON.parse(text)
  if (!isFields(raw)) throw new TypeError('Not an answer')

  return raw
}

function asList(raw: unknown): Fields[] {
  if (!Array.isArray(raw) || !raw.every(isFields)) throw new TypeError('Not a list')

  return raw
}

function listIn(text: string): Fields[] {
  return asList(JSON.parse(text))
}

/** Reads `quarry status`: whether Quarry is on in the folder it was run in. */
export function parseIsOn(text: string): boolean {
  return textIn(parse(text), 'enablement').startsWith('Quarry on')
}

/** The collection of the nearest registered folder at or above this one, as in Quarry. */
export function covering(folder: string, registrations: string): string | undefined {
  const above = listIn(registrations)
    .map(one => ({ at: textIn(one, 'directory'), collection: textIn(one, 'collection') }))
    .filter(({ at }) => folder === at || folder.startsWith(at === '/' ? at : `${at}/`))
    .toSorted((a, b) => b.at.length - a.at.length)

  return above[0]?.collection
}

/**
 * Reads `ethos session show`: who the session's own agent is. The person has no
 * parent, the agent has the person, and a subagent has the agent.
 */
export function parseAgent(text: string): string {
  const all = asList(parse(text)['participants'])
  const person = all.find(one => one['parent'] === undefined)
  const agent = person && all.find(one => one['parent'] === person['agent_id'])
  if (!agent) throw new TypeError('No agent in the session')

  return textIn(agent, 'persona')
}

/** Reads `ethos ext get`: the collection that holds an agent's memory. */
export function parseCollection(text: string): string {
  return textIn(parse(text), 'memory_collection')
}

/** Quarry prints `2026-12-27 06:27:23.833828+00:00`. */
function timeIn(document: Fields): number {
  const at = Date.parse(
    textIn(document, 'ingestion_timestamp')
      .replace(' ', 'T')
      .replace(/(\.\d{3})\d+/, '$1'),
  )
  if (Number.isNaN(at)) throw new TypeError('Not a time')

  return at
}

/** Counts a repository's documents. Notes that were saved there have no path. */
export function parseRepo(name: string, documents: string): Pick<Library, 'repo' | 'indexedAt'> {
  const times = listIn(documents)
    .filter(one => textIn(one, 'document_path') !== '')
    .map(one => timeIn(one))

  return {
    repo: { name, count: times.length },
    indexedAt: times.length > 0 ? Math.max(...times) : undefined,
  }
}

/** Counts what an agent has remembered. */
export function parseMemory(name: string, documents: string): Collection {
  return { name, count: listIn(documents).length }
}

function counted(count: number, one: string, many: string): string {
  return `${count.toLocaleString('en-US')} ${count === 1 ? one : many}`
}

const documentsIn = ({ count }: Collection) => counted(count, 'document', 'documents')
const memoriesIn = (count: number) => counted(count, 'memory', 'memories')

function age(ms: number): string {
  const minutes = Math.floor(ms / 60_000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.floor(minutes / 60)
  const text =
    hours < 24 ? counted(hours, 'hour', 'hours') : counted(Math.floor(hours / 24), 'day', 'days')

  return `${text} ago`
}

function countRow(name: string, right: string): PanelRow {
  return { left: { text: name }, right: { text: right, tone: 'muted' } }
}

function agentRow({ name, count }: NonNullable<Library['agent']>): PanelRow {
  return count === undefined
    ? { left: { text: name }, right: { text: 'Unavailable', tone: 'warning' } }
    : countRow(name, memoriesIn(count))
}

function switchRow(isOn: boolean): PanelRow {
  return {
    dot: isOn ? 'success' : 'muted',
    left: isOn ? { text: 'Quarry on', bold: true } : { text: 'Quarry off', tone: 'muted' },
    right: { text: `/quarry:quarry ${isOn ? 'disable' : 'enable'}`, tone: 'muted' },
    action: 'power',
  }
}

function rowsOf({ isOn, agent, repo, indexedAt }: Library, now: number): PanelRow[] {
  const rows = [switchRow(isOn)]
  if (!isOn) return rows
  if (agent) rows.push(agentRow(agent))
  if (repo) rows.push(countRow(repo.name, documentsIn(repo)))
  rows.push(
    indexedAt === undefined
      ? { left: { text: 'Nothing indexed yet', tone: 'muted' } }
      : {
          left: { text: 'Indexed', tone: 'muted' },
          right: { text: age(now - indexedAt), tone: 'muted' },
        },
  )

  return rows
}

function summaryOf({ isOn, agent, repo }: Library): string {
  if (!isOn) return 'off'
  const parts = [
    agent?.count === undefined ? undefined : memoriesIn(agent.count),
    repo && documentsIn(repo),
  ]

  return parts.filter(part => part !== undefined).join(' · ') || 'on'
}

/** Quarry's rows, for a server that answered. */
export function quarrySection(library: Library, now: number): PanelSection {
  return {
    id: 'quarry',
    title: 'Quarry',
    summary: { text: summaryOf(library), tone: 'muted' },
    rows: rowsOf(library, now),
  }
}
