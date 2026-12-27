/** This session's mailbox, from Biff's status file. */
export type Mailbox = {
  repo: string
  user: string
  tty: string
  count: number
  /** Whether Biff takes messages. Not rewritten when the setting changes. */
  isTaking: boolean
}

/** One session in Biff's list. */
export type Session = { repo: string; user: string; tty: string; isTaking: boolean }

type Fields = Readonly<Record<string, unknown>>

function isFields(value: unknown): value is Fields {
  return typeof value === 'object' && value !== null
}

function textIn(fields: Fields, key: string): string {
  const value = fields[key]

  return typeof value === 'string' ? value : ''
}

function sessionIn(fields: Fields): Session {
  return {
    repo: textIn(fields, 'repo'),
    user: textIn(fields, 'user'),
    tty: textIn(fields, 'tty_name'),
    isTaking: fields['biff_enabled'] !== false,
  }
}

/** Reads Biff's status file, or throws when it is not one. */
export function parseMailbox(text: string): Mailbox {
  const raw: unknown = JSON.parse(text)
  if (!isFields(raw) || typeof raw['user'] !== 'string' || typeof raw['count'] !== 'number') {
    throw new TypeError('not a Biff status file')
  }

  return { ...sessionIn(raw), count: raw['count'] }
}

/** Reads `biff --json who`, or throws when it is not a session list. */
export function parseSessions(text: string): Session[] {
  const raw: unknown = JSON.parse(text)
  if (!Array.isArray(raw)) throw new TypeError('not a Biff session list')

  return raw.filter(isFields).map(one => sessionIn(one))
}
