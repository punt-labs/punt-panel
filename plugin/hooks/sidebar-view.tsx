import type { ElementTable, RenderElement } from 'claude-code'

import type { PanelFacts, PanelRow, PanelSection, PanelText } from '../types'
import type { Brush, OnPress } from './bar-view'
import type { Colors } from './look'
import type { Line } from './row'

import { nameOf } from './facts'
import { gutterOf, linesOf } from './row'
import { fit, fitPlace, widthOf } from './text'
import { TEXT_COLUMNS } from './theme'

/** What the sidebar shows. */
export type SidebarModel = {
  facts: PanelFacts
  sections: readonly PanelSection[]
  folded: readonly string[]
  height: number
}

/** What the sidebar calls when the person presses a row or a title. */
export type SidebarActions = { onPress: OnPress; onFold: (id: string) => Promise<void> }

/** Draws the sidebar in OpenCode's layout. */
export class SidebarView {
  readonly #ui: ElementTable
  readonly #colors: Colors
  readonly #actions: SidebarActions
  readonly #width: number

  constructor({ ui, colors }: Brush, actions: SidebarActions, bodyColumns: number) {
    this.#ui = ui
    this.#colors = colors
    this.#actions = actions
    this.#width = Math.min(TEXT_COLUMNS, Math.max(10, bodyColumns - 4))
  }

  draw({ facts, sections, folded, height }: SidebarModel): RenderElement {
    const { Box, Text } = this.#ui
    const { folder, branch } = facts

    return (
      <Box flexDirection="column" height={height} paddingLeft={2} paddingRight={2}>
        <Box flexShrink={0} paddingBottom={1}>
          <Text weight="bold" color={this.#colors.normal}>
            {fit(nameOf(facts), this.#width)}
          </Text>
        </Box>
        <Box flexDirection="column" flexGrow={1} flexShrink={1} overflowY="scroll" gap={1}>
          {this.#context(facts)}
          {sections.map(section => this.#section(section, folded.includes(section.id)))}
        </Box>
        <Box flexShrink={0} paddingTop={1}>
          <Text color={this.#colors.muted}>{fitPlace(folder, branch, this.#width)}</Text>
        </Box>
      </Box>
    )
  }

  #context({ tokens = 0, percent = 0, usd = 0 }: PanelFacts): RenderElement {
    const { Box, Text } = this.#ui

    return (
      <Box flexDirection="column">
        <Text weight="bold" color={this.#colors.normal}>
          Context
        </Text>
        <Text color={this.#colors.muted}>{tokens.toLocaleString('en-US')} tokens</Text>
        <Text color={this.#colors.muted}>{percent}% used</Text>
        {usd > 0 && <Text color={this.#colors.muted}>${usd.toFixed(2)} spent</Text>}
      </Box>
    )
  }

  #section(section: PanelSection, isClosed: boolean): RenderElement {
    const { Box, Button } = this.#ui
    // OpenCode's rule: a list of one or two servers does not fold.
    const canFold = section.id !== 'mcp' || section.rows.length > 2
    const isFolded = canFold && isClosed
    const heading = this.#heading(section, { canFold, isFolded })

    return (
      <Box key={section.id} flexDirection="column">
        {canFold ? (
          <Button key={`fold:${section.id}`} plain onPress={() => this.#actions.onFold(section.id)}>
            {heading}
          </Button>
        ) : (
          heading
        )}
        {!isFolded && section.rows.flatMap((row, i) => this.#row(section, row, i))}
      </Box>
    )
  }

  #heading(
    { title, summary }: PanelSection,
    { canFold, isFolded }: { canFold: boolean; isFolded: boolean },
  ): RenderElement {
    const { Text } = this.#ui
    const openMark = canFold ? '▼ ' : ''
    const mark = isFolded ? '▶ ' : openMark
    const room = this.#width - widthOf(mark) - widthOf(title) - 3
    const count = { text: ` (${fit(summary.text, room)})`, tone: summary.tone ?? 'muted' } as const

    return (
      <Text wrap="truncate-end">
        <Text color={this.#colors.normal}>{mark}</Text>
        <Text weight="bold" color={this.#colors.normal}>
          {title}
        </Text>
        {isFolded && this.#words(count)}
      </Text>
    )
  }

  /** Each line is its own button: in one that holds a Box, all would move a column right. */
  #row(section: PanelSection, row: PanelRow, i: number): RenderElement[] {
    const { Button } = this.#ui
    const gutter = gutterOf(section.rows)
    const { action } = row

    return linesOf(row, this.#width - gutter).map((line, at) => {
      const key = at === 0 ? `${section.id}:${i}` : `${section.id}:${i}:${at}`
      const mark = at === 0 && row.dot ? '• ' : ' '.repeat(gutter)
      const cells = this.#cells(row, line, mark)
      if (action === undefined) return cells

      return (
        <Button key={key} plain onPress={() => this.#actions.onPress(section.id, action)}>
          {cells}
        </Button>
      )
    })
  }

  #cells(row: PanelRow, { left, gap, right }: Line, mark: string): RenderElement {
    const { Text } = this.#ui

    return (
      <Text wrap="truncate-end">
        <Text color={this.#colors[row.dot ?? 'normal']}>{mark}</Text>
        {this.#words({ ...row.left, text: left })}
        {gap}
        {right && this.#words({ ...row.right, text: right })}
      </Text>
    )
  }

  #words({ text, tone = 'normal', bold = false }: PanelText): RenderElement {
    const { Text } = this.#ui

    return (
      <Text color={this.#colors[tone]} weight={bold ? 'bold' : 'regular'}>
        {text}
      </Text>
    )
  }
}
