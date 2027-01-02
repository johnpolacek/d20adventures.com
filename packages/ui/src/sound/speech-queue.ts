/**
 * Runs one job at a time, in the order asked, and drops any whose signal is aborted before its turn comes. The
 * narrator makes one sentence at a time, so a skipped paragraph's sentences must not stand ahead of the one wanted now.
 * A job already running is left to finish, as the narrator cannot stop mid-sentence.
 */
export function oneAtATime() {
  type Waiting = { start: () => void }
  const waiting: Waiting[] = []
  let busy = false
  const next = () => {
    const job = waiting.shift()
    busy = !!job
    job?.start()
  }
  return <T>(run: () => Promise<T>, signal?: AbortSignal): Promise<T> =>
    new Promise<T>((resolve, reject) => {
      if (signal?.aborted) return reject(signal.reason)
      const drop = () => {
        const at = waiting.indexOf(job)
        if (at >= 0) waiting.splice(at, 1)
        reject(signal?.reason)
      }
      const job: Waiting = {
        start: () => {
          signal?.removeEventListener("abort", drop)
          void run().then(resolve, reject).finally(next)
        },
      }
      signal?.addEventListener("abort", drop, { once: true })
      waiting.push(job)
      if (!busy) next()
    })
}
