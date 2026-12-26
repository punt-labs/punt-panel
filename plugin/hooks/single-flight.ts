/** Runs one task at a time. Asked while it runs, it runs once more afterwards. */
export class SingleFlight {
  #asked = 0
  #isRunning = false

  async run(task: () => Promise<void>): Promise<void> {
    this.#asked += 1
    if (this.#isRunning) return
    this.#isRunning = true
    try {
      let served: number
      do {
        served = this.#asked
        await task()
      } while (served !== this.#asked)
    } finally {
      this.#isRunning = false
    }
  }
}
