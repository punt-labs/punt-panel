import type { ElementTable, RenderElement } from 'claude-code'

import type { PanelSection } from '../types'

import { SEPARATOR } from './bar'
import { COLORS } from './theme'

/** Called with the section and the action of the row that was pressed. */
export type OnPress = (section: string, action: string) => Promise<void>

/** Draws the one line above the prompt. */
export class BarView {
  readonly #ui: ElementTable
  readonly #onPress: OnPress

  constructor(ui: ElementTable, onPress: OnPress) {
    this.#ui = ui
    this.#onPress = onPress
  }

  draw(sections: readonly PanelSection[]): RenderElement {
    const { Box, Text } = this.#ui

    return (
      <Box flexDirection="row">
        {sections.map((section, i) => (
          <Box key={section.id} flexDirection="row" flexShrink={0}>
            {i > 0 && <Text color={COLORS.muted}>{SEPARATOR}</Text>}
            {this.#cell(section)}
          </Box>
        ))}
      </Box>
    )
  }

  #cell({ id, title, summary, action }: PanelSection): RenderElement {
    const { Button, Text } = this.#ui
    const words = (
      <Text>
        <Text color={COLORS.normal}>{title}</Text>
        <Text color={COLORS[summary.tone ?? 'muted']}> {summary.text}</Text>
      </Text>
    )
    if (action === undefined) return words

    return (
      <Button key={`bar:${id}`} plain onPress={() => this.#onPress(id, action)}>
        {words}
      </Button>
    )
  }
}
