import { expect, test } from 'claude-code/testing'

import { Terminal, canShowSidebar } from '../hooks/terminal'
import { TAKEN_COLUMNS } from '../hooks/theme'

test('the sidebar needs the fullscreen layout and more than 120 columns', () => {
  expect(canShowSidebar({ columns: 121, isFullscreen: true })).toBe(true)
  expect(canShowSidebar({ columns: 120, isFullscreen: true })).toBe(false)
  expect(canShowSidebar({ columns: 200, isFullscreen: false })).toBe(false)
  expect(canShowSidebar({ columns: 200 })).toBe(false)
})

test('a size is news once, and unknown until the first', () => {
  const terminal = new Terminal()
  expect(terminal.isKnown).toBe(false)
  expect(terminal.see({ columns: 100 })).toBe(true)
  expect(terminal.isKnown).toBe(true)
  expect(terminal.see({ columns: 100, isFullscreen: false })).toBe(false)
  expect(terminal.see({ columns: 100, isFullscreen: true })).toBe(true)
})

test('the columns a docked sidebar takes are added back', () => {
  const terminal = new Terminal()
  terminal.see({ columns: 121 - TAKEN_COLUMNS, isFullscreen: true })
  expect(terminal.hasRoom(true)).toBe(true)
  expect(terminal.hasRoom(false)).toBe(false)
})
