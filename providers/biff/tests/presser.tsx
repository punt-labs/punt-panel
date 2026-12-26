import type { Plugin } from 'claude-code/testing'

/** The band above the prompt, where `presser` draws. */
export const BAND = {
  plugin: 'presser',
  surface: 'terminal',
  component: 'AbovePrompt',
  viewport: { columns: 170, rows: 45, isFullscreen: true },
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 10,
    bodyColumns: 95,
    scroll: { offset: 0, bodyRows: 10 },
    view: {},
  },
} as const

/** Draws a button for each of Biff's actions and passes presses on, as punt-panel does. */
export const presser: Plugin = {
  name: 'presser',
  register(on) {
    on('ui.render', { component: 'AbovePrompt' }, ($, e) => {
      const { Box, Button, Text } = $.ui.resolve(e)

      return (
        <Box>
          {['read', 'mesg', 'other'].map(action => (
            <Button
              key={action}
              plain
              onPress={async () => {
                const { isHandled } = await $.panel.press({ section: 'biff', action })
                if (!isHandled) $.ui.toast(`${action} not handled`)
              }}
            >
              <Text>{action}</Text>
            </Button>
          ))}
        </Box>
      )
    })
  },
}
