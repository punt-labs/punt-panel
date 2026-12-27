import type { Plugin } from 'claude-code/testing'

/** A separate mod, as Biff is: it knows only `$.panel` and `panel.press`. */
export const tool: Plugin = {
  name: 'some-tool',
  register(on) {
    on('command.run', { command: 'fill' }, async $ => {
      const { isShown } = await $.panel.put({
        id: 'biff',
        title: 'Biff',
        action: 'read',
        summary: { text: '2 unread', tone: 'warning' },
        rows: [
          {
            dot: 'success',
            left: { text: 'claude:tty31' },
            right: { text: '2 unread' },
            action: 'read',
          },
          { left: { text: 'mesg on' } },
          { left: { text: 'A name too long to fit on one line' }, isNested: true, action: 'read' },
        ],
      })
      const bad = await $.panel.put({ id: 'No!', title: 'x', summary: { text: '' }, rows: [] })

      return { text: `${isShown} ${bad.isShown}` }
    })
    on('command.run', { command: 'flood' }, async $ => {
      const answers: string[] = []
      for (let i = 0; i < 13; i += 1) {
        const id = `tool-${i}`
        const answer = await $.panel.put({ id, title: id, summary: { text: 'x' }, rows: [] })
        answers.push(answer.reason ?? 'shown')
      }

      return { text: answers.at(-1) ?? '' }
    })
    on('command.run', { command: 'lose' }, async $ => {
      await $.panel.unavailable({ id: 'biff', title: 'Biff' })

      return { text: '' }
    })
    on('command.run', { command: 'clear' }, async $ => {
      await $.panel.remove({ id: 'biff' })

      return { text: '' }
    })
    on('panel.press', { section: 'biff' }, async ($, e) => {
      $.ui.toast(`heard ${e.action}`)
      await $.panel.put({
        id: 'biff',
        title: 'Biff',
        summary: { text: '0 unread', tone: 'muted' },
        rows: [{ left: { text: 'all read' } }],
      })

      return { value: { isHandled: true } }
    })
  },
}

/** A mod that shows a pressable row and never answers. */
export const mute: Plugin = {
  name: 'mute-tool',
  register(on) {
    on('command.run', { command: 'fill' }, async $ => {
      await $.panel.put({
        id: 'mute',
        title: 'Mute',
        action: 'go',
        summary: { text: 'x' },
        rows: [],
      })

      return { text: '' }
    })
  },
}
