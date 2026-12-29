import type { Color, ElementTable, RenderElement } from 'claude-code'

import type { PanelSection } from '../types'
import type { Colors } from './look'

import { SEPARATOR } from './bar'
import { atRest, pointedAt } from './look'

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
    const { Box, Button, Text } = this.#ui
    const { normal } = this.#colors
    const color = this.#colors[summary.tone ?? 'muted']
    const hover = (own: Color) => (action === undefined ? {} : { hover: pointedAt(own) })
    const words = (
      <Text>
        <Text {...atRest(normal)} {...hover(normal)}>
          {title}
        </Text>
        <Text {...atRest(color)} {...hover(color)}>
          {' '}
          {summary.text}
        </Text>
      </Text>
    )
    if (action === undefined) return words

    return (
      <Box key={`at:${id}`}>
        <Button key={`bar:${id}`} plain onPress={() => this.#onPress(id, action)}>
          {words}
        </Button>
      </Box>
    )
  }
}
