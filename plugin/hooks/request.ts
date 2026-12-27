/** The command that shows and hides the sidebar, without its slash. */
export const COMMAND = 'punt-panel'
/** How to use it, for an answer to anything else. */
export const USAGE = `Use /${COMMAND} show or /${COMMAND} hide.`

/** What the person typed after the command: true to show, false to hide, or neither. */
export function requestIn(typed: string): boolean | undefined {
  const word = typed.trim().toLowerCase()

  if (word === 'show') return true

  return word === 'hide' ? false : undefined
}
