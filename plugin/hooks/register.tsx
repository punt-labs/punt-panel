import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Panel, PanelFacts, PanelRow, PanelSection, PanelText } from '../types'
import {
  BACKGROUND,
  COLORS,
  MAX_SECTIONS,
  PANE_COLUMNS,
  SIDEBAR_ABOVE,
  TAKEN_COLUMNS,
  TEXT_COLUMNS,
  admit,
  fit,
  fitPath,
  gutterOf,
  halves,
  inBar,
  inOrder,
  isId,
  widthOf,
} from './layout'
import { mcpSection } from './mcp'

const PANE = 'punt-panel'
const FOLDED = 'folded'
const WANTED = 'sidebar'
const SHAPE = 'sections-1'

const sections = atom({ plugin: 'punt-panel', key: 'sections' } as const, [], {
  shape: SHAPE,
})
const folded = atom({ plugin: 'punt-panel', key: 'folded' } as const, [], {
  shape: 'folded-1',
})
const isWanted = atom({ plugin: 'punt-panel', key: 'isWanted' } as const, true, {
  shape: 'isWanted-1',
})
const isDocked = atom({ plugin: 'punt-panel', key: 'isDocked' } as const, false, {
  shape: 'isDocked-1',
})
const facts = atom(
  { plugin: 'punt-panel', key: 'facts' } as const,
  { title: '', place: '' },
  { shape: 'facts-1' },
)

type Change = (list: PanelSection[]) => PanelSection[]

/**
 * The calls this mod adds. `put` and `remove` do their work here and not in a
 * hook: a tool may call them while it answers a press, and the engine skips a
 * mod's hooks on a call that mod itself set off.
 */
function panelOf(change: (edit: Change) => Promise<void>): Panel {
  return {
    put: async section => {
      if (!isId(section.id)) {
        return { isShown: false, reason: 'id must be 1 to 32 of a-z, 0-9 and -' }
      }
      const admitted = admit(section)
      let isShown = true
      await change(list => {
        const others = list.filter(one => one.id !== section.id)
        isShown = others.length < MAX_SECTIONS

        return isShown ? [...others, admitted] : list
      })

      return isShown ? { isShown } : { isShown, reason: `the panel holds ${MAX_SECTIONS} sections` }
    },
    remove: ({ id }) => change(list => list.filter(one => one.id !== id)),
    press: () => Promise.resolve({ isHandled: false }),
  }
}

/** Applies a choice at once, then saves it, retrying until the save lands. */
async function save(
  $: EngineInterface,
  key: string,
  value: boolean | string[],
  isCurrent: () => boolean,
  delay = 500,
): Promise<void> {
  if (!isCurrent()) return
  try {
    await $.store.set(key, value)
  } catch {
    if (delay === 500) {
      $.ui.toast('Panel choice applied but not saved yet. A restart may undo it. Retrying.')
    }
    $.clock.after(delay, () => save($, key, value, isCurrent, Math.min(delay * 2, 30_000)))
  }
}

let columns = 0
let isFullscreen = false
let isChoiceKnown = false
let isSettling = false
let mustSettleAgain = false
const latest = new Map<string, number>()

function choose($: EngineInterface, key: string, value: boolean | string[]): void {
  const mine = (latest.get(key) ?? 0) + 1
  latest.set(key, mine)
  void save($, key, value, () => latest.get(key) === mine)
}

/** Opens or closes the sidebar so that it matches the terminal and the choice. */
async function settle($: EngineInterface): Promise<void> {
  // Until the saved choice is read, opening could undo a person's "off".
  if (!isChoiceKnown) return
  if (isSettling) {
    mustSettleAgain = true
    return
  }
  isSettling = true
  try {
    do {
      mustSettleAgain = false
      const open = (await $.ui.panes()).find(pane => pane.id === PANE)
      let isPlaced = open?.isPlaced ?? false
      // Docking the sidebar narrows the width a band is told. Add it back, or
      // the sidebar would close itself, find room again and flicker for ever.
      const terminal = columns + (isPlaced ? TAKEN_COLUMNS : 0)
      const hasRoom = isFullscreen && terminal > SIDEBAR_ABOVE
      const shouldShow = hasRoom && (await read($, isWanted))
      if (shouldShow && !open) {
        const opened = await $.ui.open({
          id: PANE,
          title: 'Punt Labs',
          columns: PANE_COLUMNS,
          backgroundColor: BACKGROUND,
        })
        isPlaced = opened.isPlaced
      } else if (!shouldShow && open) {
        await $.ui.close({ id: PANE })
        isPlaced = false
      }
      if ((await read($, isDocked)) !== isPlaced) await update($, isDocked, () => isPlaced)
    } while (mustSettleAgain)
  } finally {
    isSettling = false
  }
}

async function want($: EngineInterface, value: boolean): Promise<void> {
  await update($, isWanted, () => value)
  choose($, WANTED, value)
  await settle($)
}

async function toggleFold($: EngineInterface, id: string): Promise<void> {
  await update($, folded, ids => (ids.includes(id) ? ids.filter(one => one !== id) : [...ids, id]))
  choose($, FOLDED, await read($, folded))
}

async function press($: EngineInterface, section: string, action: string): Promise<void> {
  const { isHandled } = await $.panel.press({ section, action })
  if (!isHandled) $.ui.toast(`${section} did not answer. Try again in a moment.`)
}

async function setFacts($: EngineInterface, some: Partial<PanelFacts>): Promise<void> {
  await update($, facts, now => ({ ...now, ...some }))
}

async function readChoices($: EngineInterface): Promise<void> {
  try {
    const wanted = await $.store.get(WANTED)
    if (typeof wanted === 'boolean') await update($, isWanted, () => wanted)
    const ids = await $.store.get(FOLDED)
    if (Array.isArray(ids)) {
      await update($, folded, () => ids.filter(id => typeof id === 'string'))
    }
  } catch {
    $.ui.toast('Could not read your saved panel choices. Showing the defaults.')
  }
  isChoiceKnown = true
}

async function readUsage($: EngineInterface): Promise<void> {
  const { context, cost } = await $.session.usage()
  await setFacts($, { tokens: context.tokens, percent: context.percent, usd: cost?.usd })
}

async function readPlace($: EngineInterface): Promise<void> {
  const cwd = await $.session.cwd()
  const home = await $.env.get('HOME')
  const path = home && `${cwd}/`.startsWith(`${home}/`) ? `~${cwd.slice(home.length)}` : cwd
  const git = await $.process
    .run(['git', '-C', cwd, 'branch', '--show-current'])
    .catch(() => undefined)
  const branch = git?.exitCode === 0 ? git.stdout.trim() : ''
  await setFacts($, { place: branch ? `${path}:${branch}` : path })
}

export const register: Register = on => {
  on('engine.create', async ($, e, next) => {
    const beneath: Omit<EngineInterface, 'panel'> = await next(e)

    async function change(edit: Change): Promise<void> {
      for (;;) {
        const held = await beneath.state.get({ plugin: 'punt-panel', key: 'sections' })
        const list = held.value?.shape === SHAPE ? held.value.value : []
        const { isSet } = await beneath.state.set(
          { plugin: 'punt-panel', key: 'sections' },
          { shape: SHAPE, value: edit(list) },
          { ifVersion: held.version },
        )
        if (isSet) return
      }
    }

    return { ...beneath, panel: panelOf(change) }
  })

  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'panel',
      description: 'Show or hide the Punt Labs sidebar',
      immediate: true,
    })
    await readChoices($)
    await settle($)
    await readPlace($)
    await readUsage($)
    $.clock.every(5000, () => readPlace($))

    return next(e)
  })

  on('classic.SessionStart', async ($, e, next) => {
    if (e.session_title) await setFacts($, { title: e.session_title })

    return next(e)
  })

  on('classic.UserPromptSubmit', async ($, e, next) => {
    if (e.session_title) await setFacts($, { title: e.session_title })

    return next(e)
  })

  on('session.measure', async ($, e, next) => {
    await setFacts($, {
      tokens: e.context.tokens,
      percent: e.context.percent,
      usd: e.cost?.usd,
    })

    return next(e)
  })

  on('command.run', { command: 'panel' }, async $ => {
    const isShown = await read($, isDocked)
    await want($, !isShown)
    if (isShown) return { text: 'Sidebar hidden. Tools now show in the bar above the prompt.' }
    if (await read($, isDocked)) return { text: 'Sidebar shown.' }

    return {
      text: isFullscreen
        ? `Sidebar is on, and appears once the terminal is wider than ${SIDEBAR_ABOVE} columns.`
        : 'Sidebar is on, but needs the fullscreen layout. Turn it on with /tui.',
    }
  })

  on('ui.close', { id: PANE }, async ($, e, next) => {
    const closed = await next(e)
    if (e.origin.kind === 'person') {
      await update($, isDocked, () => false)
      await update($, isWanted, () => false)
      choose($, WANTED, false)
    }

    return closed
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Button, Text } = $.ui.resolve(e)
    const now = await read($, facts)
    const closedIds = await read($, folded)
    const all = await everySection($)
    const width = Math.min(TEXT_COLUMNS, Math.max(10, e.props.bodyColumns - 4))

    const words = (one: PanelText, text = one.text) => (
      <Text color={COLORS[one.tone ?? 'normal']} bold={one.bold ?? false}>
        {text}
      </Text>
    )

    const line = (section: PanelSection, row: PanelRow, i: number) => {
      const gutter = gutterOf(section.rows)
      const { left, right } = halves(row, width - gutter)
      const used = gutter + widthOf(left) + widthOf(right)
      const cells = (
        <Text wrap="truncate-end">
          {row.dot ? <Text color={COLORS[row.dot]}>• </Text> : ' '.repeat(gutter)}
          {words(row.left, left)}
          {' '.repeat(Math.max(0, width - used))}
          {row.right && words(row.right, right)}
        </Text>
      )
      const { action } = row
      if (action === undefined) return cells

      return (
        <Button key={`${section.id}:${i}`} plain onPress={() => press($, section.id, action)}>
          {cells}
        </Button>
      )
    }

    const block = (section: PanelSection) => {
      const canFold = section.id !== 'mcp' || section.rows.length > 2
      const isFolded = canFold && closedIds.includes(section.id)
      const mark = canFold ? (isFolded ? '▶ ' : '▼ ') : ''
      const room = width - widthOf(mark) - widthOf(section.title) - 3
      const heading = (
        <Text wrap="truncate-end">
          <Text color={COLORS.normal}>{mark}</Text>
          <Text bold color={COLORS.normal}>
            {section.title}
          </Text>
          {isFolded &&
            words(
              { tone: section.summary.tone ?? 'muted', text: '' },
              ` (${fit(section.summary.text, room)})`,
            )}
        </Text>
      )

      return (
        <Box key={section.id} flexDirection="column">
          {canFold ? (
            <Button key={`fold:${section.id}`} plain onPress={() => toggleFold($, section.id)}>
              {heading}
            </Button>
          ) : (
            heading
          )}
          {!isFolded && section.rows.map((row, i) => line(section, row, i))}
        </Box>
      )
    }

    return (
      <Box flexDirection="column" height={e.props.scroll.bodyRows} paddingLeft={2} paddingRight={2}>
        <Box flexShrink={0} paddingBottom={1}>
          <Text bold color={COLORS.normal}>
            {fit(now.title || folderOf(now.place) || 'Claude Code', width)}
          </Text>
        </Box>
        <Box flexDirection="column" flexGrow={1} flexShrink={1} overflowY="scroll" gap={1}>
          <Box flexDirection="column">
            <Text bold color={COLORS.normal}>
              Context
            </Text>
            <Text color={COLORS.muted}>{(now.tokens ?? 0).toLocaleString('en-US')} tokens</Text>
            <Text color={COLORS.muted}>{now.percent ?? 0}% used</Text>
            {(now.usd ?? 0) > 0 && (
              <Text color={COLORS.muted}>${(now.usd ?? 0).toFixed(2)} spent</Text>
            )}
          </Box>
          {all.map(block)}
        </Box>
        <Box flexShrink={0} paddingTop={1}>
          <Text color={COLORS.muted}>{fitPath(now.place, width)}</Text>
        </Box>
      </Box>
    )
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const seen = e.viewport
    if (seen && (seen.columns !== columns || (seen.isFullscreen ?? false) !== isFullscreen)) {
      columns = seen.columns
      isFullscreen = seen.isFullscreen ?? false
      $.clock.after(0, () => settle($))
    }
    if (e.props.hasSurvey || (await read($, isDocked))) return next(e)
    const shown = inBar(await everySection($), e.props.bodyColumns)
    if (shown.length === 0) return next(e)
    const { Box, Button, Text } = $.ui.resolve(e)

    return (
      <Box flexDirection="row">
        {shown.map((section, i) => {
          const { action, summary } = section
          const cells = (
            <Text>
              <Text color={COLORS.normal}>{section.title}</Text>
              <Text color={COLORS[summary.tone ?? 'muted']}> {summary.text}</Text>
            </Text>
          )

          return (
            <Box key={section.id} flexDirection="row" flexShrink={0}>
              {i > 0 && <Text color={COLORS.muted}> · </Text>}
              {action === undefined ? (
                cells
              ) : (
                <Button
                  key={`bar:${section.id}`}
                  plain
                  onPress={() => press($, section.id, action)}
                >
                  {cells}
                </Button>
              )}
            </Box>
          )
        })}
      </Box>
    )
  })
}

function folderOf(place: string): string {
  return (
    place
      .replace(/:[^/]*$/, '')
      .split('/')
      .at(-1) ?? ''
  )
}

async function everySection($: EngineInterface): Promise<PanelSection[]> {
  const { value } = await $.state.get({ plugin: 'engine', key: 'servers' })
  const mcp = mcpSection(value ?? [])
  const tools = await read($, sections)

  return inOrder(mcp ? [mcp, ...tools] : tools)
}
