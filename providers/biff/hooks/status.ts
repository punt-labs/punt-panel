import type { PanelRow, PanelSection } from 'punt-panel'

import type { Mailbox, Session } from './wire'

function clockTime(at: Date): string {
  return [at.getHours(), at.getMinutes()].map(n => String(n).padStart(2, '0')).join(':')
}

/** What is known about Biff, and the section that says it. */
export class BiffStatus {
  #box: Mailbox | undefined
  #online: { count: number; at: string | undefined } | undefined
  /** The setting from the session list or a press; the status file's goes stale. */
  #isTaking: boolean | undefined
  /** The latest list, until the mailbox says which session is this one. */
  #sessions: readonly Session[] | undefined
  #changes = 0

  /** Grows with every change of the setting. Pass it to `hearSessions`. */
  get changes(): number {
    return this.#changes
  }

  /** Whether new messages wake this session. Biff's own name for it is `mesg`. */
  get isTaking(): boolean {
    return this.#isTaking ?? this.#box?.isTaking ?? true
  }

  /** Takes the mailbox, or nothing when it cannot be read. */
  hearMailbox(box: Mailbox | undefined): void {
    this.#box = box
    this.#learnSetting()
  }

  /** Takes a session list asked for when `changes` was `asOf`. */
  hearSessions(sessions: readonly Session[], at: Date, asOf: number): void {
    this.hearCount(sessions.length, at)
    // A list asked for before the last change does not know of it.
    if (asOf !== this.#changes) return
    this.#sessions = sessions
    this.#learnSetting()
  }

  /** A local bridge can report the count without sharing anyone else's details. */
  hearCount(count: number, at?: Date): void {
    this.#online = { count, at: at ? clockTime(at) : undefined }
  }

  loseSessions(): void {
    this.#online = undefined
  }

  /** Records a setting that Biff has just accepted. */
  setTaking(isTaking: boolean): void {
    this.#isTaking = isTaking
    this.#changes += 1
    this.#sessions = undefined
  }

  /** Biff's rows, worded as its OpenCode sidebar words them. Nothing without a mailbox. */
  section(): PanelSection | undefined {
    const box = this.#box
    if (!box) return undefined
    const text = `${box.count} unread`
    const tone = box.count > 0 ? 'warning' : 'muted'

    return {
      id: 'biff',
      title: 'Biff',
      action: 'read',
      summary: { text: this.isTaking ? `${text} · wake` : text, tone },
      rows: [
        {
          dot: 'success',
          left: { text: box.tty ? `${box.user}:${box.tty}` : box.user, bold: true },
          right: { text, tone },
          action: 'read',
        },
        this.#settingRow(),
        ...this.#onlineRows(),
      ],
    }
  }

  #settingRow(): PanelRow {
    return {
      left: this.isTaking
        ? { text: 'Wake on', tone: 'warning' }
        : { text: 'Wake off', tone: 'muted' },
      right: { text: '/biff:wake', tone: 'muted' },
      action: 'wake',
    }
  }

  #onlineRows(): PanelRow[] {
    if (!this.#online) return []
    const { count, at } = this.#online
    const text = `${count} session${count === 1 ? '' : 's'} online`

    const row: PanelRow = { left: { text, tone: 'muted' } }
    if (at !== undefined) row.right = { text: at, tone: 'muted' }
    return [row]
  }

  #learnSetting(): void {
    const box = this.#box
    if (!box || !this.#sessions) return
    const mine = this.#sessions.find(
      one => one.user === box.user && one.tty === box.tty && one.repo === box.repo,
    )
    this.#isTaking = mine?.isTaking ?? this.#isTaking
    this.#sessions = undefined
  }
}
