import type { EngineInterface } from 'claude-code'

import { atom, read, update } from 'claude-code'

import type { Size } from './terminal'

import { Backoff } from './backoff'
import { chooseSidebar, isChoiceKnown, loadChoices, readWanted } from './choices'
import { COMMAND, USAGE, requestIn } from './request'
import { Terminal, canShowSidebar } from './terminal'
import { PANE_COLUMNS, SIDEBAR_ABOVE } from './theme'

/** The id Claude Code knows the sidebar by. */
export const PANE = 'punt-panel'

const isDocked = atom({ plugin: 'punt-panel', key: 'isDocked' } as const, false, {
  shape: 'isDocked-1',
})

const terminal = new Terminal()
const settleBackoff = new Backoff()
const restoreBackoff = new Backoff()
let settling = Promise.resolve()
let isRetrying = false

/** Whether the sidebar is on screen. */
export function readDocked($: EngineInterface): Promise<boolean> {
  return read($, isDocked)
}

/** Makes the sidebar match the terminal and the choice, one call at a time. */
function settle($: EngineInterface): Promise<void> {
  settling = settling.then(() => settleOnce($))

  return settling
}

/** Takes the size the band reports, and follows it when it changed. */
export function seeTerminal($: EngineInterface, size: Size | undefined): void {
  if (size && terminal.see(size)) settleSoon($)
}

/** Takes where the sidebar was drawn, and follows that when it changed. */
export function seePane($: EngineInterface, placement: string): void {
  if (terminal.seePane(placement === 'inline')) settleSoon($)
}

/** A drawing may not change the screen itself, so this waits until it is done. */
function settleSoon($: EngineInterface): void {
  $.clock.after(0, () => {
    void settle($)
  })
}

async function settleOnce($: EngineInterface): Promise<void> {
  // Until the saved choice and the width are known, a guess could open a
  // sidebar left off, or close one that a reload left open.
  if (!isChoiceKnown() || !terminal.isKnown) return
  try {
    const isPlaced = await matchPane($)
    if ((await read($, isDocked)) !== isPlaced) await update($, isDocked, () => isPlaced)
    settleBackoff.reset()
  } catch {
    retrySettle($)
  }
}

/** Opens or closes the pane as needed. Returns whether it is on screen. */
async function matchPane($: EngineInterface): Promise<boolean> {
  const open = (await $.ui.panes()).find(pane => pane.id === PANE)
  const isPlaced = open?.isPlaced ?? false
  const shouldShow = terminal.hasRoom(isPlaced) && (await readWanted($))
  if (!shouldShow) {
    if (open) await $.ui.close({ id: PANE })

    return false
  }
  if (isPlaced) return true
  // Also for a pane that waits undrawn: asked by a person, it is placed.
  terminal.seePane(false)
  const opened = await $.ui.open({
    id: PANE,
    title: 'Punt Labs',
    columns: PANE_COLUMNS,
    // Claude Code paints a gray frame around a pane of any other color.
    backgroundColor: 'transparent',
  })

  return opened.isPlaced
}

function retrySettle($: EngineInterface): void {
  if (isRetrying) return
  isRetrying = true
  $.clock.after(settleBackoff.next(), () => {
    isRetrying = false

    void settle($)
  })
}

/** Reads the saved choices, trying again until it can, then applies them. */
export async function restore($: EngineInterface): Promise<void> {
  try {
    await loadChoices($)
    restoreBackoff.reset()
  } catch {
    if (restoreBackoff.isFresh) $.ui.toast('Could not read your saved panel choices. Retrying.')
    $.clock.after(restoreBackoff.next(), () => {
      void restore($)
    })
  }
  await settle($)
}

/** Records that the person closed the sidebar. */
export async function closeByHand($: EngineInterface): Promise<void> {
  await chooseSidebar($, false)
  await update($, isDocked, () => false)
}

/** Answers `/punt-panel show` and `hide`, and says what happened. */
export async function runCommand($: EngineInterface, typed: string, size: Size): Promise<string> {
  const isWanted = requestIn(typed)
  const wasWanted = await readWanted($)
  if (isWanted === undefined) return `Sidebar is ${wasWanted ? 'on' : 'off'}. ${USAGE}`
  const wasShown = await read($, isDocked)
  // Also when it is the same: the saved choice may not have been read yet.
  await chooseSidebar($, isWanted)
  await settle($)
  if (!isWanted) return whatWasHidden(wasShown, wasWanted)
  if (await read($, isDocked)) return wasShown ? 'Sidebar is already shown.' : 'Sidebar shown.'

  return whyNotShown(size)
}

function whatWasHidden(wasShown: boolean, wasWanted: boolean): string {
  if (wasShown) return 'Sidebar hidden. Tools now show in the bar above the prompt.'
  if (!wasWanted) return 'Sidebar is already hidden.'

  return `Sidebar off. It will not appear when there is room. Run /${COMMAND} show to turn it on.`
}

function whyNotShown(size: Size): string {
  if (canShowSidebar(size)) return 'Sidebar is on. It appears as soon as Claude Code places it.'
  if (size.isFullscreen !== true) {
    return 'Sidebar is on, but needs the fullscreen layout. Turn it on with /tui.'
  }

  return `Sidebar is on, and appears once the terminal is wider than ${SIDEBAR_ABOVE} columns.`
}
