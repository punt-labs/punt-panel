const FIRST_MS = 500
const LONGEST_MS = 30_000

/** The wait before each retry: half a second at first, doubling up to 30 seconds. */
export class Backoff {
  #failures = 0

  /** True until something fails, and again after a success. */
  get isFresh(): boolean {
    return this.#failures === 0
  }

  /** Counts a failure and returns how long to wait before trying again. */
  next(): number {
    const growth = 2 ** this.#failures
    const wait = Math.min(FIRST_MS * growth, LONGEST_MS)
    this.#failures += 1

    return wait
  }

  /** Counts a success. */
  reset(): void {
    this.#failures = 0
  }
}
