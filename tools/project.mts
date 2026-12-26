import { spawn } from 'node:child_process'
import { join, resolve } from 'node:path'

export const ROOT = resolve(import.meta.dirname, '..')

/** Every mod in this repo, as a folder from the root. */
export const MODS = ['plugin', 'providers/biff', 'providers/lux'] as const

/** The Claude Code to check against: the pinned one inside `nix develop`. */
export const CLAUDE = process.env['PUNT_PANEL_CLAUDE'] ?? 'claude'

export const BUILD = join(ROOT, '.tmp', 'quality')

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
