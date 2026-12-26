import { z } from 'zod'

const percent = z.number().positive().max(100)
const floor = z.strictObject({ statements: percent, branches: percent, functions: percent })

export type Floor = z.infer<typeof floor>

/** The least coverage each mod may have, from `coverage.json`. */
export const baseline = z.record(z.string(), floor)

const KINDS = ['statements', 'branches', 'functions'] as const

/** What is wrong with a mod's coverage. A gain must be recorded, so it cannot be lost. */
export function problems(measured: Floor, least: Floor | undefined): string[] {
  if (!least) return ['no baseline in coverage.json']

  return KINDS.flatMap(kind => {
    const [now, before] = [measured[kind], least[kind]]
    if (now < before) return [`${kind} fell from ${before}% to ${now}%`]

    return now > before ? [`${kind} rose to ${now}%: raise ${before} in coverage.json`] : []
  })
}
