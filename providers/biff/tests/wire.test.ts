import { expect, test } from 'claude-code/testing'

import { parseMailbox, parseSessions } from '../hooks/wire'

test('a mailbox is read, with messages on unless Biff says off', () => {
  const text = '{"user":"me","tty_name":"t","repo":"r","count":2}'
  expect(parseMailbox(text)).toEqual({ user: 'me', tty: 't', repo: 'r', count: 2, isTaking: true })
})

test('a file that is not a mailbox is refused', () => {
  for (const text of ['{}', 'null', '[]', '{"user":"me"}', 'not json']) {
    expect(() => parseMailbox(text)).toThrow()
  }
})

test('a session list keeps its sessions and drops anything else', () => {
  expect(parseSessions('[{"user":"me","biff_enabled":false}, 7, null]')).toEqual([
    { user: 'me', tty: '', repo: '', isTaking: false },
  ])
  expect(() => parseSessions('{"error":"no relay"}')).toThrow()
})
