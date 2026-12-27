import assert from 'node:assert/strict'
import { test } from 'node:test'

import type { PanelSection } from '../../plugin/types'

import { inBar } from '../../plugin/hooks/bar'
import { mcpSection } from '../../plugin/hooks/mcp'
import { SHARED } from '../shared.mts'

const section = (id: string, text: string): PanelSection => ({
  id,
  title: id,
  rows: [],
  summary: { text },
})

for (const name of SHARED) {
  void test(`${name} loads without Claude Code`, async () => {
    const loaded: unknown = await import(`../../plugin/hooks/${name}`)
    assert.ok(typeof loaded === 'object' && loaded !== null)
    assert.notEqual(Object.keys(loaded).length, 0)
  })
}

void test('sections are ordered and fitted as in Claude Code', () => {
  const sections = [section('lux', 'connected'), section('biff', '2 unread')]
  assert.deepEqual(
    inBar(sections, 80).map(({ id }) => id),
    ['biff', 'lux'],
  )
  assert.equal(inBar(sections, 16).length, 1)
})

void test('no MCP server makes no section', () => {
  assert.equal(mcpSection([]), undefined)
})
