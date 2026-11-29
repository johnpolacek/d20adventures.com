// Minimal, zero-dependency fal.ai queue client for the desktop host worker (Phase 4).
// Keys are never printed or returned in error messages.

const scrub = (text: string, key: string) => text.slice(0, 400).replaceAll(key, "***")

export type FalQueueOptions = {
  key: string
  endpoint: string
  input: Record<string, unknown>
  label: string
  signal?: AbortSignal
  onStatus?: (status: string, pollIndex: number) => void | Promise<void>
  fetchImpl?: typeof fetch
  pollMs?: number
  maxPolls?: number
}

/** Submits a job to fal's async queue, polls until COMPLETED, and returns the final JSON payload. */
export async function falQueue<T>(opts: FalQueueOptions): Promise<T> {
  if (!opts.key?.trim()) throw new Error("Add your fal API key in Settings first.")
  if (opts.signal?.aborted) throw new Error("aborted")
  const get = opts.fetchImpl ?? fetch
  const headers = { Authorization: `Key ${opts.key}`, "Content-Type": "application/json" }

  const sub = await get(`https://queue.fal.run/${opts.endpoint}`, {
    method: "POST",
    headers,
    body: JSON.stringify(opts.input),
    signal: opts.signal,
  })
  if (!sub.ok) {
    throw new Error(`${opts.label}: fal HTTP ${sub.status} ${scrub(await sub.text().catch(() => ""), opts.key)}`.trim())
  }
  const { status_url, response_url } = (await sub.json()) as { status_url?: string; response_url?: string }
  if (!status_url || !response_url) throw new Error(`${opts.label}: fal did not return queue URLs.`)

  const pollMs = opts.pollMs ?? 5_000
  const maxPolls = opts.maxPolls ?? 240
  for (let i = 0; i < maxPolls; i++) {
    if (opts.signal?.aborted) throw new Error("aborted")
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(resolve, pollMs)
      const onAbort = () => {
        clearTimeout(timer)
        reject(new Error("aborted"))
      }
      if (opts.signal) {
        opts.signal.addEventListener("abort", onAbort, { once: true })
        timer.unref?.()
      }
    })
    if (opts.signal?.aborted) throw new Error("aborted")
    const statusRes = await get(status_url, { headers, signal: opts.signal })
    if (!statusRes.ok) {
      throw new Error(`${opts.label}: status HTTP ${statusRes.status}`)
    }
    const { status } = (await statusRes.json()) as { status?: string }
    await opts.onStatus?.(status ?? "UNKNOWN", i)
    if (status === "COMPLETED") break
    if (status !== "IN_QUEUE" && status !== "IN_PROGRESS") {
      throw new Error(`${opts.label}: fal job ended with ${status ?? "unknown status"}.`)
    }
    if (i === maxPolls - 1) throw new Error(`${opts.label}: timed out waiting for fal.`)
  }

  const res = await get(response_url, { headers, signal: opts.signal })
  if (!res.ok) {
    throw new Error(`${opts.label}: result HTTP ${res.status} ${scrub(await res.text().catch(() => ""), opts.key)}`.trim())
  }
  return (await res.json()) as T
}

export const pngDataUri = (buf: Buffer) => `data:image/png;base64,${buf.toString("base64")}`
