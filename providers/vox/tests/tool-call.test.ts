import { expect, mock, test } from 'claude-code/testing'

import { FakeVox } from './fake-vox'
import { FakePanel, START } from './panel'

const CALLS = [
  [{ tool: 'mcp__plugin_vox_mic__music', subcommand: 'play' }, true],
  [{ tool: 'Bash', command: 'vox music play' }, true],
  [{ tool: 'Bash', command: 'ls voxels' }, false],
  [{ tool: 'Read', file_path: '/work/vox' }, false],
] as const

for (const [call, isVox] of CALLS) {
  test(`after ${JSON.stringify(call)} the music is ${isVox ? '' : 'not '}asked for at once`, async ($, on) => {
    const clock = mock.clock(on)
    const panel = new FakePanel(on)
    const vox = new FakeVox(on)
    on('tool.call', () => ({ result: {} }))
    vox.mode = 'off'
    await $.session.start(START)
    await clock.advance(1)
    expect(panel.lines).toContain('Music off')
    vox.mode = 'playing'
    const slow = Promise.withResolvers<undefined>()
    vox.slowSettings = slow.promise
    await $.tool.call(call)
    await clock.advance(1)
    // The settings are slow, and the music does not wait for them.
    expect(panel.lines).toContain(isVox ? 'Music on' : 'Music off')
    slow.resolve(undefined)
    await clock.advance(1)
    expect(vox.reads).toBe(isVox ? 2 : 1)
  })
}
