import { expect, mock, test } from 'claude-code/testing'

import { FakeVox } from './fake-vox'
import { FakePanel, START } from './panel'
import { BAND, presser } from './presser'

test(
  'in a folder without Vox, the settings of the first folder stay',
  { plugins: [presser] },
  async ($, on) => {
    const clock = mock.clock(on)
    const panel = new FakePanel(on)
    const vox = new FakeVox(on)
    vox.offIn.add('/other')
    await $.session.start(START)
    await clock.advance(1)
    const { lines } = panel
    vox.folder = '/other'
    await clock.advance(1000)
    expect(panel.lines).toEqual(lines)
    vox.folders.clear()
    const ui = await $.ui.mount(BAND)
    await ui.press({ key: 'vox voice' })
    await clock.advance(1)
    expect([...vox.folders]).toEqual(['/start'])
    await ui.unmount()
  },
)

test(
  'with Vox off in both folders, only the music can be changed',
  { plugins: [presser] },
  async ($, on) => {
    const clock = mock.clock(on)
    const panel = new FakePanel(on)
    const vox = new FakeVox(on)
    vox.offIn.add('/work').add('/start')
    await $.session.start(START)
    await clock.advance(1)
    expect(panel.lines).toEqual(['adam', 'Notify off', 'Music on'])
    const ui = await $.ui.mount(BAND)
    await ui.press({ key: 'vox music' })
    await clock.advance(1)
    expect(vox.changes).toEqual(['music pause'])
    await ui.unmount()
  },
)
