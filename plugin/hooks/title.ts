/** Enough of the transcript's end to hold the last turns, which repeat the title. */
const TAIL_BYTES = 1_000_000

/**
 * Prints a transcript's last title records. The whole of it is searched only
 * when asked, as it can be very long.
 */
export function titleCommand(path: string, isWhole: boolean): string[] {
  const from = isWhole ? '+1' : String(TAIL_BYTES)
  const script = `tail -c "$2" "$1" | grep -aE '^\\{"type":"(custom|ai)-title",' | tail -n 50`

  return ['sh', '-c', script, 'sh', path, from]
}

/** The last title in these records: the person's own, or else the one Claude gave. */
export function titleIn(records: string): string {
  const lines = records.split('\n').filter(line => line !== '')
  const read = lines.map((line): unknown => JSON.parse(line)).filter(isFields)

  return lastOf(read, 'customTitle') || lastOf(read, 'aiTitle')
}

function isFields(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function lastOf(records: readonly Record<string, unknown>[], key: string): string {
  const titles = records.map(record => record[key]).filter(title => typeof title === 'string')

  return titles.at(-1) ?? ''
}
