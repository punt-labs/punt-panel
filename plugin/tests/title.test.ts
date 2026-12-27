import { expect, test } from 'claude-code/testing'

import { titleIn } from '../hooks/title'

const custom = (customTitle: string) => JSON.stringify({ type: 'custom-title', customTitle })
const ai = (aiTitle: string) => JSON.stringify({ type: 'ai-title', aiTitle })

test('the last name a person gave wins over the title Claude gave', () => {
  expect(titleIn('')).toBe('')
  expect(titleIn(`${ai('Fix login')}\n${ai('Fix logout')}\n`)).toBe('Fix logout')
  expect(titleIn([custom('first'), ai('Fix login'), custom('second'), ''].join('\n'))).toBe(
    'second',
  )
  expect(titleIn([ai('Fix login'), custom('')].join('\n'))).toBe('Fix login')
})
