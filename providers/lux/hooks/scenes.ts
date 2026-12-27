import type { PanelSection } from 'punt-panel'

/** One window's content on the Lux display. */
export type Scene = {
  id: string
  /** The name its owner gave it, which another owner may use too. */
  localId: string
  title: string
  /** The connections it belongs to. None when its owner is gone. */
  owners: string[]
}

type Fields = Readonly<Record<string, unknown>>

function isFields(value: unknown): value is Fields {
  return typeof value === 'object' && value !== null
}

function textIn(fields: Fields, key: string): string {
  const value = fields[key]

  return typeof value === 'string' ? value : ''
}

function listIn(fields: Fields, key: string): Fields[] {
  const value = fields[key]
  if (!Array.isArray(value)) throw new TypeError('not a Lux scene list')

  return value.filter(isFields)
}

/** Reads `lux scene ls --json`, or throws when it is not that. */
export function parseScenes(text: string): Scene[] {
  const raw: unknown = JSON.parse(text)
  if (!isFields(raw) || raw['kind'] !== 'ok') throw new TypeError('not a Lux scene list')
  const titles = new Map(
    listIn(raw, 'frames')
      .filter(one => textIn(one, 'title') !== '')
      .map(one => [textIn(one, 'frame_id'), textIn(one, 'title')]),
  )

  return listIn(raw, 'scenes').map(one => ({
    id: textIn(one, 'scene_id'),
    localId: textIn(one, 'local_id'),
    title: titles.get(textIn(one, 'frame_id')) ?? textIn(one, 'local_id'),
    owners: listIn(one, 'owners').map(owner => textIn(owner, 'connection_id')),
  }))
}

/**
 * Whether Lux found a scene for the connection that asked. Lux finds only the
 * asker's own. Throws on any other refusal, which says nothing about the owner.
 */
export function wasFound(answer: { isError: boolean; text: string }): boolean {
  const isMissing = /"code":\s*"not_found"/.test(answer.text)
  const isRefused = answer.isError || /^\s*\{\s*"kind":\s*"error"/.test(answer.text)
  if (isRefused && !isMissing) throw new Error('Lux did not say whose scene it is')

  return !isRefused
}

/** Learns which scenes are this session's. Lux lists everyone's and does not say. */
export class OwnScenes {
  /** Connections known to be this session's. A new one starts after a reconnect. */
  readonly #mine = new Set<string>()
  #others = new Set<string>()

  /** The scenes that are this session's. `isFound` asks Lux for one by its local id. */
  async among(
    scenes: readonly Scene[],
    isFound: (localId: string) => Promise<boolean>,
  ): Promise<Scene[]> {
    this.#others = new Set(scenes.map(one => one.id).filter(id => this.#others.has(id)))
    for (const one of scenes) {
      const isShared = scenes.some(other => other !== one && other.localId === one.localId)
      const isKnown = this.#isMine(one) || this.#others.has(one.id)
      // With a name in use twice, the answer could be about the other scene.
      if (isKnown || isShared || one.owners.length === 0) continue
      if (await isFound(one.localId)) for (const owner of one.owners) this.#mine.add(owner)
      else this.#others.add(one.id)
    }

    return scenes.filter(one => this.#isMine(one))
  }

  #isMine(scene: Scene): boolean {
    return scene.owners.some(owner => this.#mine.has(owner))
  }
}

/** Lux's rows, for a display that answered: this session's scenes by name. */
export function luxSection(titles: readonly string[]): PanelSection {
  const count = `${titles.length} scene${titles.length === 1 ? '' : 's'}`

  return {
    id: 'lux',
    title: 'Lux',
    summary: { text: titles.length === 0 ? 'idle' : count, tone: 'muted' },
    rows: [
      { dot: 'success', left: { text: 'Connected', bold: true } },
      { left: { text: titles.length === 0 ? 'No scenes' : count, tone: 'muted' } },
      ...titles.map(text => ({ left: { text }, isNested: true })),
    ],
  }
}
