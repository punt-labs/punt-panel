import { Type } from 'typebox'
import { Value } from 'typebox/value'

import type { PanelSection } from '../plugin/types'

import { admit, isId, without, withSection } from '../plugin/hooks/section'

const tone = Type.Union(
  ['normal', 'muted', 'warning', 'success', 'error'].map(name => Type.Literal(name)),
)
const text = Type.Object({
  text: Type.String(),
  tone: Type.Optional(tone),
  bold: Type.Optional(Type.Boolean()),
})
const row = Type.Object({
  left: text,
  right: Type.Optional(text),
  dot: Type.Optional(tone),
  isNested: Type.Optional(Type.Boolean()),
})
const section = Type.Object({
  id: Type.String(),
  title: Type.String(),
  summary: text,
  rows: Type.Array(row),
})
const put = Type.Object({ session: Type.String(), section })
const remove = Type.Object(
  { session: Type.String(), id: Type.String() },
  { additionalProperties: false },
)

function isUpdate(input: unknown): input is { session: string; section: PanelSection } {
  return Value.Check(put, input)
}

/** Reject stale messages and malformed data before applying shared limits. */
export function change(
  sections: readonly PanelSection[],
  session: string,
  input: unknown,
): PanelSection[] | undefined {
  if (isUpdate(input) && input.session === session && isId(input.section.id)) {
    return withSection(sections, admit(input.section))
  }
  if (Value.Check(remove, input) && input.session === session) return without(sections, input.id)
  return undefined
}
