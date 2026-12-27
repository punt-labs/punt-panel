import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

import { z } from 'zod'

export const ROOT = resolve(import.meta.dirname, '..')

const marketplace = z
  .object({ plugins: z.array(z.object({ name: z.string(), source: z.string() })).min(1) })
  .parse(JSON.parse(readFileSync(join(ROOT, '.claude-plugin/marketplace.json'), 'utf8')))

/** The mods a person can install, by name. */
export const PLUGINS = marketplace.plugins.map(plugin => plugin.name)

/** The same mods, as folders from the root. */
export const MODS = marketplace.plugins.map(plugin => plugin.source.replace(/^\.\//, ''))

/** The Claude Code to check against: the pinned one inside `nix develop`. */
export const CLAUDE = process.env['PUNT_PANEL_CLAUDE'] ?? 'claude'

/** The terminal for live sessions, pinned the same way. */
export const TMUX = process.env['PUNT_PANEL_TMUX'] ?? 'tmux'

export const BUILD = join(ROOT, '.tmp', 'quality')

/** The version that each manifest states, by file. */
export function versions(): Map<string, string> {
  const files = ['package.json', ...MODS.map(mod => `${mod}/.claude-plugin/plugin.json`)]
  const manifest = z.object({ version: z.string() })
  return new Map(
    files.map(file => [
      file,
      manifest.parse(JSON.parse(readFileSync(join(ROOT, file), 'utf8'))).version,
    ]),
  )
}

export type Result = { code: number; output: string }

/** Runs a program to its end and returns everything it printed. */
export function run(command: string, args: readonly string[], cwd = ROOT): Promise<Result> {
  return new Promise((done, fail) => {
    const child = spawn(command, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] })
    const chunks: Buffer[] = []
    child.stdout.on('data', (chunk: Buffer) => chunks.push(chunk))
    child.stderr.on('data', (chunk: Buffer) => chunks.push(chunk))
    child.on('error', fail)
    child.on('close', code => {
      done({ code: code ?? 1, output: Buffer.concat(chunks).toString('utf8') })
    })
  })
}

/** Fails the gate unless the program succeeded. */
export function mustPass(what: string, { code, output }: Result): string {
  if (code !== 0) throw new Error(`${what} failed (exit ${code})\n${output}`)

  return output
}
