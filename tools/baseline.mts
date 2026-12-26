import { z } from 'zod'

const count = z.number().int().nonnegative()
const gaps = z.strictObject({ statements: count, branches: count, functions: count })

/** How much of a mod no test runs. A count, so that new tested code cannot hide a loss. */
export type Gaps = z.infer<typeof gaps>

/** The gaps each mod is known to have, from `coverage.json`. */
export const baseline = z.record(z.string(), gaps)

const KINDS = ['statements', 'branches', 'functions'] as const

/** What changed in a mod's gaps. Fewer must be recorded too, so the gain cannot be lost. */
export function problems(measured: Gaps, known: Gaps | undefined): string[] {
  if (!known) return ['no baseline in coverage.json']

  return KINDS.flatMap(kind => {
    const [now, before] = [measured[kind], known[kind]]
    if (now > before) return [`${now} ${kind} never run, up from ${before}`]

    return now < before ? [`only ${now} ${kind} never run: lower ${before} in coverage.json`] : []
  })
}
