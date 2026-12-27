import { expect, test } from 'claude-code/testing'

import { inBar } from '../hooks/bar'
import { mcpSection, withShortNames } from '../hooks/mcp'

const shortNames = (names: string[]) =>
  withShortNames(names.map(name => ({ name }))).map(one => one.name)

test('servers read as people know them, and stay distinct', () => {
  expect(
    shortNames([
      'plugin:biff:tty',
      'plugin:eng:linear',
      'plugin:eng:slack',
      'claude.ai Miro',
      'qodo',
    ]),
  ).toEqual(['biff', 'linear', 'slack', 'Miro', 'qodo'])
})

test('two plugins with a server of one name are told apart', () => {
  expect(shortNames(['plugin:a:gmail', 'plugin:a:x', 'plugin:b:gmail', 'plugin:b:y'])).toEqual([
    'a:gmail',
    'x',
    'b:gmail',
    'y',
  ])
})

test('a server that shares its short name with another keeps its full one', () => {
  expect(shortNames(['claude.ai Linear', 'Linear'])).toEqual(['claude.ai Linear', 'Linear'])
})

test('the MCP section counts and words servers as OpenCode does', () => {
  const section = mcpSection([
    { name: 'a', state: 'connected' },
    { name: 'b', state: 'needs-auth' },
    { name: 'c', state: 'failed' },
    { name: 'd', state: 'disabled' },
    { name: 'e', state: 'pending' },
  ])
  expect(section?.summary.text).toBe('1 active, 2 errors')
  expect(section?.rows.map(row => `${row.left.text} ${row.right?.text}`)).toEqual([
    'c Error',
    'b Sign in',
    'e Connecting',
    'a Connected',
    'd Disabled',
  ])
  expect(mcpSection([])).toBeUndefined()
})

test("a failed server keeps MCP in a crowded bar, in OpenCode's quiet color", () => {
  const mcp = mcpSection([{ name: 'a', state: 'failed' }])
  if (!mcp) throw new Error('no section')
  const biff = {
    id: 'biff',
    title: 'Biff',
    summary: { text: 'unavailable', tone: 'warning' as const },
    rows: [],
  }
  expect(mcp.summary.tone).toBe('muted')
  expect(inBar([mcp, biff], 25).map(one => one.id)).toEqual(['mcp'])
})

test('servers in the same state are listed by name', () => {
  const section = mcpSection([
    { name: 'b', state: 'connected' },
    { name: 'a', state: 'connected' },
  ])
  expect(section?.rows.map(row => row.left.text)).toEqual(['a', 'b'])
  expect(section?.summary.text).toBe('2 active')
})
