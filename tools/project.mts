import { spawn } from 'node:child_process'
import { closeSync, mkdirSync, mkdtempSync, openSync, readFileSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { z } from 'zod'

/** The repository, whatever folder a tool is started from. */
export const ROOT = resolve(import.meta.dirname, '..')

const entry = z.object({ name: z.string(), source: z.string() })
const marketplace = z
  .object({ plugins: z.array(entry).min(1) })
  .parse(readJson('.claude-plugin/marketplace.json'))

/** The mods a person can install, by name. */
export const PLUGINS = marketplace.plugins.map(plugin => plugin.name)

/** The same mods, as folders from the root. */
export const MODS = marketplace.plugins.map(plugin => plugin.source.replace(/^\.\//, ''))

/** The Claude Code to check against: the pinned one inside `nix develop`. */
export const CLAUDE = process.env['PUNT_PANEL_CLAUDE'] ?? 'claude'

/** The terminal for live sessions, pinned the same way. */
export const TMUX = process.env['PUNT_PANEL_TMUX'] ?? 'tmux'

/** Everything a check writes goes here, out of the way of Git. */
export const BUILD = join(ROOT, '.tmp', 'quality')

/** The version that each manifest states, by file. */
export function versions(): Map<string, string> {
  const files = ['package.json', ...MODS.map(mod => `${mod}/.claude-plugin/plugin.json`)]
  const manifest = z.object({ version: z.string() })

  return new Map(files.map(file => [file, manifest.parse(readJson(file)).version]))
}

/** Reads a file of this repository, by its path from the root. */
export function readJson(file: string): unknown {
  return JSON.parse(readFileSync(join(ROOT, file), 'utf8'))
}

/** How a finished program ended, with stdout and stderr as one text. */
export type Result = { code: number; output: string }

/**
 * Runs a program to its end and returns everything it printed. It prints to
 * files: Claude Code drops what does not fit in a pipe while we are slow to read.
 */
export async function run(command: string, args: readonly string[], cwd = ROOT): Promise<Result> {
  mkdirSync(BUILD, { recursive: true })
  const folder = mkdtempSync(join(BUILD, 'run-'))
  const files = [join(folder, 'stdout'), join(folder, 'stderr')]
  const streams = files.map(file => openSync(file, 'w'))
  try {
    const child = spawn(command, args, { cwd, stdio: ['ignore', ...streams] })
    const code = await new Promise<number>((done, fail) => {
      child.on('error', fail)
      child.on('close', status => {
        done(status ?? 1)
      })
    })
    const printed = files.map(file => readFileSync(file, 'utf8'))

    return { code, output: printed.filter(Boolean).join('\n') }
  } finally {
    for (const stream of streams) closeSync(stream)
    rmSync(folder, { recursive: true, force: true })
  }
}

/** Fails the gate unless the program succeeded. */
export function mustPass(what: string, { code, output }: Result): string {
  if (code !== 0) throw new Error(`${what} failed (exit ${code})\n${output}`)

  return output
}
