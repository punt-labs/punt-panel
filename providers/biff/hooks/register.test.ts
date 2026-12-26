import { expect, mock, test } from 'claude-code/testing'

test('the online count keeps updating after the panel refuses a section', async ($, on) => {
  const clock = mock.clock(on)
  mock.env(on, { HOME: '/home/me' })
  let lists = 0
  let puts = 0
  on('engine.create', async (_, e, next) => ({
    ...(await next(e)),
    panel: {
      put: () => {
        puts += 1

        return puts <= 2
          ? Promise.reject(new Error('reloading'))
          : Promise.resolve({ isShown: true })
      },
      remove: () => Promise.resolve(),
      press: () => Promise.resolve({ isHandled: false }),
    },
  }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.id', () => ({ value: 'abc' }))
  on('fs.read', () => ({ value: '{"user":"me","tty_name":"t","repo":"r","count":0}' }))
  on('process.run', () => {
    lists += 1

    return {
      value: {
        exitCode: 0,
        stdout: '[]',
        stderr: '',
        isStdoutTruncated: false,
        isStderrTruncated: false,
      },
    }
  })
  await $.session.start({ cwd: '/home/me', surface: 'terminal', isInteractive: true })
  for (let i = 0; i < 100; i += 1) await clock.advance(2000)
  expect(lists).toBeGreaterThan(2)
})

test('the live message setting wins when the session list arrives first', async ($, on) => {
  const clock = mock.clock(on)
  mock.env(on, { HOME: '/home/me' })
  let isFileThere = false
  let shown = ''
  on('engine.create', async (_, e, next) => ({
    ...(await next(e)),
    panel: {
      put: section => {
        shown = JSON.stringify(section)

        return Promise.resolve({ isShown: true })
      },
      remove: () => Promise.resolve(),
      press: () => Promise.resolve({ isHandled: false }),
    },
  }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.id', () => ({ value: 'abc' }))
  on('fs.read', () => {
    if (!isFileThere) throw new Error('ENOENT')

    return { value: '{"user":"me","tty_name":"t","repo":"r","count":0,"biff_enabled":true}' }
  })
  on('process.run', () => ({
    value: {
      exitCode: 0,
      stdout: '[{"user":"me","tty_name":"t","repo":"r","biff_enabled":false}]',
      stderr: '',
      isStdoutTruncated: false,
      isStderrTruncated: false,
    },
  }))
  await $.session.start({ cwd: '/home/me', surface: 'terminal', isInteractive: true })
  await clock.advance(1)
  isFileThere = true
  await clock.advance(5000)
  expect(shown).toContain('mesg off')
})
