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

/** Draws a button for each section's actions and passes presses on, as punt-panel does. */
export const presser: Plugin = {
  name: 'presser',
  register(on) {
    on('ui.render', { component: 'AbovePrompt' }, ($, e) => {
      const { Box, Button, Text } = $.ui.resolve(e)

      return (
        <Box>
          {[
            ['biff', 'read'],
            ['biff', 'wake'],
            ['biff', 'other'],
            ['vox', 'notify'],
            ['vox', 'voice'],
            ['vox', 'music'],
            ['vox', 'other'],
            ['quarry', 'power'],
            ['quarry', 'other'],
          ].map(([section = '', action = '']) => (
            <Button
              key={`${section} ${action}`}
              plain
              onPress={async () => {
                const { isHandled } = await $.panel.press({ section, action })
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
