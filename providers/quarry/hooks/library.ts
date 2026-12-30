import type { PanelRow, PanelSection } from 'punt-panel'

/** What Quarry holds for the session's folder. */
export type Library = {
  isOn: boolean
  /** The collection that covers the folder. Empty before the first sync. */
  collection: string
  documents: number
  transcripts: number
  lessons: number
}

/** What Quarry printed for each of the three questions. */
export type Answers = { status: string; registrations: string; collections: string }

type Fields = Readonly<Record<string, unknown>>

function isFields(value: unknown): value is Fields {
  return typeof value === 'object' && value !== null
}

function textIn(fields: Fields, key: string): string {
  const value = fields[key]
  if (typeof value !== 'string') throw new TypeError(`Quarry did not give a ${key}`)

  return value
}

function countIn(fields: Fields, key: string): number {
  const value = fields[key]
  if (typeof value !== 'number') throw new TypeError(`Quarry did not give a ${key}`)

  return value
}

function listIn(text: string): Fields[] {
  const raw: unknown = JSON.parse(text)
  if (!Array.isArray(raw) || !raw.every(isFields)) throw new TypeError('not a Quarry list')

  return raw
}

function isOnIn(text: string): boolean {
  const raw: unknown = JSON.parse(text)
  if (!isFields(raw)) throw new TypeError('not a Quarry status')

  return textIn(raw, 'enablement').startsWith('Quarry on')
}

/** The collection of the nearest registered folder at or above this one, as in Quarry. */
function covering(folder: string, registrations: readonly Fields[]): string {
  const above = registrations
    .map(one => ({ at: textIn(one, 'directory'), collection: textIn(one, 'collection') }))
    .filter(({ at }) => folder === at || folder.startsWith(at === '/' ? at : `${at}/`))
    .toSorted((a, b) => b.at.length - a.at.length)

  return above[0]?.collection ?? ''
}

/** Reads Quarry's answers about a folder, or throws when they are not that. */
export function parseLibrary(folder: string, answers: Answers): Library {
  const collection = covering(folder, listIn(answers.registrations))
  const counts = new Map(
    listIn(answers.collections).map(one => [
      textIn(one, 'collection'),
      countIn(one, 'document_count'),
    ]),
  )
  const count = (name: string) => counts.get(name) ?? 0

  return {
    isOn: isOnIn(answers.status),
    collection,
    documents: count(collection),
    transcripts: count(`${collection}-captures`),
    lessons: count(`${collection}-lessons`),
  }
}

function counted(count: number, name: string): string {
  return `${count.toLocaleString('en-US')} ${name}${count === 1 ? '' : 's'}`
}

function rowsOf(library: Library): PanelRow[] {
  const { isOn, collection, documents, transcripts, lessons } = library
  if (!isOn) {
    return [
      {
        dot: 'muted',
        left: { text: 'Off here' },
        right: { text: '/quarry:quarry enable', tone: 'muted' },
      },
    ]
  }
  if (!collection) return [{ dot: 'warning', left: { text: 'Nothing indexed yet' } }]
  const kept = [
    { count: transcripts, name: 'transcript' },
    { count: lessons, name: 'lesson' },
  ]

  return [
    {
      dot: 'success',
      left: { text: collection, bold: true },
      right: { text: counted(documents, 'document'), tone: 'muted' },
    },
    ...kept
      .filter(({ count }) => count > 0)
      .map(({ count, name }): PanelRow => ({
        left: { text: counted(count, name), tone: 'muted' },
      })),
  ]
}

function summaryOf({ isOn, collection, documents }: Library): string {
  if (!isOn) return 'off'

  return collection ? counted(documents, 'document') : 'nothing indexed'
}

/** Quarry's rows, for a server that answered. */
export function quarrySection(library: Library): PanelSection {
  return {
    id: 'quarry',
    title: 'Quarry',
    summary: { text: summaryOf(library), tone: 'muted' },
    rows: rowsOf(library),
  }
}
