import type { ExtensionAPI } from '@earendil-works/pi-coding-agent'

import { Type } from 'typebox'
import { Value } from 'typebox/value'

import type { PanelSection } from '../plugin/types'

import { Backoff } from '../plugin/hooks/backoff'
import { BiffStatus } from '../providers/biff/hooks/status'
import { luxSection } from '../providers/lux/hooks/scenes'

const count = Type.Integer({ minimum: 0, maximum: Number.MAX_SAFE_INTEGER })
const session = Type.String()
const available = Type.Object({ session })
const unavailable = Type.Object({
  session,
  connected: Type.Literal(true),
  unavailable: Type.Literal(true),
})
const disconnected = Type.Object({ session, connected: Type.Literal(false) })
const titles = Type.Array(Type.String())
const wake = Type.Union([Type.Literal('on'), Type.Literal('off')])
const lux = Type.Object({
  session,
  connected: Type.Literal(true),
  titles: Type.Optional(titles),
  wake,
})
const timestamp = Type.Integer({ minimum: 0, maximum: 8_640_000_000_000_000 })
const presence = Type.Object({ count, at: timestamp })
const biff = Type.Object({
  online: Type.Optional(presence),
  session,
  wake: Type.Optional(wake),
  connected: Type.Literal(true),
  mailbox: Type.Object({
    user: Type.String({ minLength: 1 }),
    tty: Type.String(),
    repo: Type.String(),
    count,
    isTaking: Type.Boolean(),
  }),
})

type Source = Pick<ExtensionAPI, 'events'> & {
  getAllTools?(): readonly { name: string }[]
  getCommands?(): readonly { name: string; source: string }[]
}
type Put = (section: PanelSection, facts?: object) => void

function inactive(title: string, text: string): PanelSection {
  return {
    id: title.toLowerCase(),
    title,
    summary: { text: text.toLowerCase(), tone: 'muted' },
    rows: [{ left: { text, tone: 'muted' } }],
  }
}

/** Read facts only from this Pi session. Neither adapter starts a connection. */
export function listen(pi: Source, current: string, put: Put): () => void {
  const names = new Set(pi.getAllTools?.().map(tool => tool.name))
  if (names.has('biff_who')) put(inactive('Biff', 'Unavailable'))
  if (names.has('lux_scene_ls')) put(inactive('Lux', 'Unavailable'))
  const stopLux = listenLux(pi, current, put)
  const stopBiff = listenBiff(pi, current, put)
  return () => {
    stopBiff()
    stopLux()
  }
}

function hasCommand(pi: Source, name: string): boolean {
  return pi.getCommands?.().some(cmd => cmd.source === 'extension' && cmd.name === name) ?? false
}

function listenLux(pi: Source, current: string, put: Put): () => void {
  return pi.events.on('punt-panel:lux', data => {
    if (Value.Check(disconnected, data) && data.session === current) {
      put(inactive('Lux', 'Disconnected'))
      return
    }
    if (!Value.Check(lux, data) || data.session !== current) return
    const section = luxSection(data.titles ?? [])
    if (data.titles === undefined) {
      section.rows.pop()
      section.summary = { text: 'connected', tone: 'muted' }
    }
    section.rows.splice(1, 0, {
      left: { text: `Wake ${data.wake}`, tone: data.wake === 'on' ? 'warning' : 'muted' },
      ...(hasCommand(pi, 'lux:wake') && { right: { text: '/lux:wake', tone: 'muted' as const } }),
    })
    put(section, data)
  })
}

function biffControls(pi: Source, section: PanelSection, choice: 'on' | 'off' | undefined): void {
  // Older providers report mesg only. Never infer automatic turns from that.
  if (choice === undefined) {
    section.rows = section.rows.filter(row => row.action !== 'wake')
    return
  }
  for (const row of section.rows) {
    if (row.action !== 'wake') continue
    if (hasCommand(pi, 'biff:wake')) row.right = { text: '/biff:wake', tone: 'muted' }
    else delete row.right
  }
}

function listenBiff(pi: Source, current: string, put: Put): () => void {
  const retry = new Backoff()
  let timer: NodeJS.Timeout | undefined
  function failed(): void {
    put(inactive('Biff', 'Unavailable'))
    timer = setTimeout(refresh, retry.next())
  }
  function refresh(): void {
    clearTimeout(timer)
    // Allow both 15-second CLI reads to finish. Arm before emitting because
    // an in-process provider can answer synchronously.
    timer = setTimeout(failed, 35000)
    pi.events.emit('punt-panel:biff:refresh', { session: current })
  }
  const stopAvailable = pi.events.on('punt-panel:biff:available', data => {
    if (Value.Check(available, data) && data.session === current) refresh()
  })
  const stopBiff = pi.events.on('punt-panel:biff', data => {
    if (!Value.Check(available, data) || data.session !== current) return
    if (Value.Check(disconnected, data)) {
      clearTimeout(timer)
      retry.reset()
      put(inactive('Biff', 'Disconnected'))
      return
    }
    const status = new BiffStatus()
    let choice: 'on' | 'off' | undefined
    if (Value.Check(biff, data)) {
      status.hearMailbox({ ...data.mailbox, isTaking: data.wake === 'on' })
      if (data.online) status.hearCount(data.online.count)
      choice = data.wake
    } else if (!Value.Check(unavailable, data)) return
    clearTimeout(timer)
    const section = status.section()
    if (!section) {
      failed()
      return
    }
    retry.reset()
    timer = setTimeout(refresh, 15000)
    biffControls(pi, section, choice)
    put(section, data)
  })
  return () => {
    clearTimeout(timer)
    stopAvailable()
    stopBiff()
  }
}
