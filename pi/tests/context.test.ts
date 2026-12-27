import assert from 'node:assert/strict'
import { homedir } from 'node:os'
import { test } from 'node:test'
import { stripVTControlCharacters as plain } from 'node:util'

import { details } from '../context'
import panel from '../index'
import { Session } from './fakes'

void test('foldable MCP lists report a meaningful count', () => {
  const tools = ['one', 'two', 'three'].map(name => ({ name, namespace: { name: `mcp__${name}` } }))
  const info = details({ sessionManager: {} }, () => tools, { branch: '' })
  assert.equal(info().sections[0]?.summary.text, '3 servers')
})

const usage = { cacheRead: 990, cacheWrite: 0, input: 10 }
const messages = [
  { type: 'message', message: { role: 'assistant', usage } },
  { type: 'message', message: { role: 'user' } },
]

void test('sidebar shows live context, tool counts and the project without expanding the bar', () => {
  const host = new Session()
  let leaf = 'one'
  let reads = 0
  let scans = 0
  host.info = {
    cwd: '/work/pilot',
    getContextUsage: () => {
      reads++
      return leaf === 'one' ? { tokens: 46800, percent: 5 } : undefined
    },
    sessionManager: {
      getSessionId: () => 'local',
      getSessionName: () => (leaf === 'one' ? 'Review\nchanges' : undefined),
      getLeafId: () => leaf,
      getBranch: () => messages,
    },
  }
  const tools = [
    { name: 'read' },
    { name: 'mcp__docs__search', namespace: { name: 'mcp__docs' } },
    { name: 'mcp__docs__list', namespace: { name: 'mcp__docs' } },
  ]
  const getAllTools = (): typeof tools => {
    scans++
    return tools
  }
  panel(Object.assign(host, { getAllTools }))
  host.run()
  host.publish()
  const view = (): string[] => host.screen.root.render(144).map(row => plain(row).trim())
  const rows = view()
  assert.equal(rows[1], 'Review changes')
  assert.deepEqual(rows.slice(3, 7), ['Context', '46,800 tokens', '5% used', '99% cached'])
  assert.match(rows.join('\n'), /MCP\ndocs +2 tools\n\n▼ Biff/u)
  assert.equal(rows.at(-2), '/work/pilot')
  const before = scans
  view()
  assert.equal(scans, before, 'do not rebuild all Pi tool definitions during each redraw')
  assert.equal(reads, 1)
  leaf = 'two'
  tools.pop()
  assert.match(view().join('\n'), /docs +1 tool\n/u)
  assert.doesNotMatch(view().join('\n'), /Review|cached|tokens|% used/u)
  host.screen.terminal.columns = 100
  assert.equal(plain(host.widget?.render(100).join('') ?? ''), ' Biff 2 unread · Lux 2 scenes')
})

void test('the project line uses the working directory branch and clears it after checkout', async () => {
  const host = new Session()
  host.info = { cwd: '/work/demo' }
  let branch = 'fix/layout\n'
  const exec = (file: string, args: string[], options?: { cwd?: string | undefined }) => {
    assert.equal(file, 'git')
    assert.deepEqual(args, ['branch', '--show-current'])
    assert.equal(options?.cwd, '/work/demo')
    if (branch === 'missing') return Promise.reject(new Error('git unavailable'))
    return Promise.resolve({
      code: branch === 'outside' ? 128 : 0,
      stdout: branch,
      stderr: '',
      killed: false,
      truncated: false,
    })
  }
  panel(Object.assign(host, { exec }))
  host.run()
  host.publish()
  await Promise.resolve()
  const path = (): string => plain(host.screen.root.render(144).at(-2) ?? '').trim()
  assert.equal(path(), '/work/demo:fix/layout')
  branch = ''
  host.run('agent_settled')
  await Promise.resolve()
  assert.equal(path(), '/work/demo')
  for (const state of ['outside', 'missing']) {
    branch = state
    host.run('agent_settled')
    await Promise.resolve()
    assert.equal(path(), '/work/demo')
  }
  branch = 'stale'
  host.run('agent_settled')
  host.run('session_shutdown')
  await Promise.resolve()
  assert.equal(host.widget, undefined)
})

void test('missing usage and cache data do not become made-up percentages', () => {
  const host = new Session()
  let leaf = 'a'
  host.info = {
    cwd: `${homedir()}/pilot`,
    getContextUsage: () => ({ tokens: 0 }),
    sessionManager: {
      getSessionId: () => 'local',
      getLeafId: () => leaf,
      getBranch: () =>
        leaf === 'a'
          ? []
          : [
              {
                type: 'message',
                message: { role: 'assistant', usage: { cacheRead: 0, input: 0, cacheWrite: 0 } },
              },
            ],
    },
  }
  panel(host)
  host.run()
  host.publish()
  for (const id of ['a', 'b']) {
    leaf = id
    const screen = plain(host.screen.root.render(144).join('\n'))
    assert.ok(screen.includes('~/pilot'))
    assert.ok(screen.includes('0 tokens'))
    assert.doesNotMatch(screen, /cached|% used/u)
  }
})
