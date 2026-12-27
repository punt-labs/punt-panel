/**
 * The modules that Pi runs too. They know nothing of Claude Code: no import of
 * it, not even of a type, and none of a module that is not on this list.
 */
export const SHARED = [
  'theme',
  'text',
  'backoff',
  'single-flight',
  'row',
  'terminal',
  'section',
  'bar',
  'mcp',
  'saved-choices',
  'request',
]
