/** A scene as a test describes it. Without an owner, its session is gone. */
export type Listed = { id: string; owner?: string; title?: string }

/** What `lux scene ls --json` prints for these scenes. */
export function listing(...scenes: readonly Listed[]): string {
  const key = ({ id, owner = 'gone' }: Listed) => `${owner}/${id}`

  return JSON.stringify({
    kind: 'ok',
    scenes: scenes.map(one => ({
      scene_id: key(one),
      local_id: one.id,
      frame_id: key(one),
      owners: one.owner === undefined ? [] : [{ connection_id: one.owner }],
    })),
    frames: scenes.map(one => ({ frame_id: key(one), title: one.title })),
  })
}
