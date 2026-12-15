/** Admission control for concurrently dispatched provider requests. */

/**
 * Caps in-flight work at a live capacity and wakes queued callers in arrival order.
 * One instance is shared by every translation so multiple disclosures cannot
 * exceed the configured bound together.
 */
export class RequestLimiter {
  private active = 0
  private readonly waiting = new Set<() => void>()

  /** @param capacity - live limit, read whenever a slot is requested or handed over. */
  constructor(private readonly capacity: () => number) {}

  /**
   * Run one provider request when a slot is free.
   * @param signal - caller cancellation; a queued caller leaves the queue instead of dispatching.
   * @param work - the provider request.
   * @returns the request result; cancellation rejects with the caller's reason.
   */
  async run<T>(signal: AbortSignal, work: () => Promise<T>): Promise<T> {
    const release = await this.acquire(signal)
    try {
      signal.throwIfAborted()
      return await work()
    } finally {
      release()
    }
  }

  private async acquire(signal: AbortSignal): Promise<() => void> {
    signal.throwIfAborted()
    if (this.active < this.limit()) {
      this.active += 1
      return this.release()
    }
    await new Promise<void>((resolve, reject) => {
      const wake = (): void => {
        signal.removeEventListener('abort', onAbort)
        this.active += 1
        resolve()
      }
      const onAbort = (): void => {
        if (!this.waiting.delete(wake)) return
        reject(signal.reason)
      }
      this.waiting.add(wake)
      signal.addEventListener('abort', onAbort, { once: true })
    })
    return this.release()
  }

  private limit(): number {
    const value = this.capacity()
    return Number.isFinite(value) ? Math.max(1, Math.floor(value)) : 1
  }

  private release(): () => void {
    let released = false
    return () => {
      if (released) return
      released = true
      this.active -= 1
      // A lowered capacity is honored on the next release; a raised one only waits for
      // the next completion, because no caller observes the settings document here.
      while (this.active < this.limit()) {
        const wake = this.waiting.values().next().value
        if (wake === undefined) break
        this.waiting.delete(wake)
        wake()
      }
    }
  }
}
