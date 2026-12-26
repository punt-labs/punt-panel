export type Mailbox = {
  repo: string
  user: string
  tty_name: string
  count: number
  biff_enabled: boolean
}

export type Presence = { online: number; at: string }

/** Reads Biff's status file, or throws when it is not one. */
export function parseMailbox(text: string): Mailbox {
  const raw = JSON.parse(text) as Partial<Mailbox> | null
  if (typeof raw?.user !== 'string' || typeof raw.count !== 'number') {
    throw new Error('not a Biff status file')
  }

  return {
    repo: typeof raw.repo === 'string' ? raw.repo : '',
    user: raw.user,
    tty_name: typeof raw.tty_name === 'string' ? raw.tty_name : '',
    count: raw.count,
    biff_enabled: raw.biff_enabled !== false,
  }
}

export type Listed = { user?: string; tty_name?: string; repo?: string; biff_enabled?: boolean }

/**
 * Whether this session takes messages, from Biff's session list. The status
 * file has the setting too, but Biff does not rewrite it when the setting changes.
 */
export function takesMessages(list: readonly Listed[], box: Mailbox): boolean | undefined {
  return list.find(
    one => one.user === box.user && one.tty_name === box.tty_name && one.repo === box.repo,
  )?.biff_enabled
}

/** The delay before try number `failures + 1`; it stops growing at 30 seconds. */
export function retryDelay(failures: number): number {
  return Math.min(500 * 2 ** Math.max(0, failures - 1), 30_000)
}

/** Biff's rows, worded as Biff's OpenCode sidebar words them. */
export function biffSection(box: Mailbox | undefined, presence: Presence | undefined) {
  if (!box) {
    return {
      id: 'biff',
      title: 'Biff',
      summary: { text: 'unavailable', tone: 'warning' as const },
      rows: [
        {
          dot: 'warning' as const,
          left: { text: 'Unavailable. Reconnecting…', tone: 'warning' as const },
        },
      ],
    }
  }
  const isUrgent = box.biff_enabled && box.count > 0
  const unread = {
    text: `${box.count} unread`,
    tone: isUrgent ? ('warning' as const) : ('muted' as const),
  }

  return {
    id: 'biff',
    title: 'Biff',
    action: 'read',
    summary: { ...unread, text: box.biff_enabled ? unread.text : `${unread.text} · mesg off` },
    rows: [
      {
        dot: 'success' as const,
        left: { text: box.tty_name ? `${box.user}:${box.tty_name}` : box.user, bold: true },
        right: unread,
        action: 'read',
      },
      {
        left: box.biff_enabled
          ? { text: 'mesg on', tone: 'muted' as const }
          : { text: 'mesg off', tone: 'warning' as const },
        right: { text: '/mesg', tone: 'muted' as const },
        action: 'mesg',
      },
      ...(presence
        ? [
            {
              left: {
                text: `${presence.online} session${presence.online === 1 ? '' : 's'} online`,
                tone: 'muted' as const,
              },
              right: { text: presence.at, tone: 'muted' as const },
            },
          ]
        : []),
    ],
  }
}
