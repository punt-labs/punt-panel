import type { ElementTable, RenderElement } from 'claude-code'

import type { PanelSection } from '../types'
import type { Colors } from './look'

import { SEPARATOR } from './bar'

/** Called with the section and the action of the row that was pressed. */
export type OnPress = (section: string, action: string) => Promise<void>

/** What a view draws with. */
export type Brush = { ui: ElementTable; colors: Colors }

/** Draws the one line above the prompt, with a blank one over it where two fit. */
export class BarView {
  readonly #ui: ElementTable
  readonly #colors: Colors
  readonly #onPress: OnPress

  constructor({ ui, colors }: Brush, onPress: OnPress) {
    this.#ui = ui
    this.#colors = colors
    this.#onPress = onPress
  }

  draw(sections: readonly PanelSection[], rows: number): RenderElement {
    const { Box, Text } = this.#ui

    return (
      <Box flexDirection="row" paddingTop={rows > 1 ? 1 : 0}>
        {sections.map((section, i) => (
          <Box key={section.id} flexDirection="row" flexShrink={0}>
            {i > 0 && <Text color={this.#colors.muted}>{SEPARATOR}</Text>}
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
        <Text color={this.#colors.normal}>{title}</Text>
        <Text color={this.#colors[summary.tone ?? 'muted']}> {summary.text}</Text>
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
