/**
 * Runs one task at a time. Callers that ask while it runs share one more run
 * afterwards, and each learns how the run made for it ended.
 */
export class SingleFlight {
  #running: Promise<void> | undefined
  #next: Promise<void> | undefined

  /** Every caller passes the same task: a shared run uses the first one's. */
  run(task: () => Promise<void>): Promise<void> {
    if (!this.#running) return this.#start(task)
    const again = () => this.#start(task)
    this.#next ??= this.#running.then(again, again)

    return this.#next
  }

  #start(task: () => Promise<void>): Promise<void> {
    this.#next = undefined
    this.#running = task().finally(() => {
      // With a next run waiting this stays set, so nobody starts one beside it.
      if (!this.#next) this.#running = undefined
    })

    return this.#running
  }
}
