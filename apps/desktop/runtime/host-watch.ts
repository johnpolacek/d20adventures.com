import { ConvexClient } from "convex/browser"
import { makeFunctionReference } from "convex/server"
import type { HostPost } from "./host"

// The host's worker follows its game's queue live through Convex (convex/watch.ts hostQueue), so a guest's action
// wakes it at once and it asks the website for work only as a heartbeat. The website issues the ticket and names the
// Convex deployment. Until the queue is followed, and whenever it drops, the worker asks every few seconds as before.

type Queue = { status: "ok"; jobs: string[]; seats?: string } | { status: "denied" | "expired" }
const hostQueue = makeFunctionReference<"query", { watch: string }, Queue>("watch:hostQueue")

// A ticket that could not be had is asked for again this long after.
const RETRY_MS = 30_000

export function followQueue(opts: { adventureId: string; post: HostPost; onChange: () => void; stopped: () => boolean }) {
  let client: ConvexClient | null = null
  let unsubscribe: (() => void) | null = null
  let following = false
  let timer: ReturnType<typeof setTimeout> | undefined
  let last = ""

  const drop = () => {
    following = false
    unsubscribe?.()
    unsubscribe = null
  }
  const later = () => {
    if (opts.stopped() || timer) return
    timer = setTimeout(() => {
      timer = undefined
      void start()
    }, RETRY_MS)
  }
  async function start() {
    drop()
    if (opts.stopped()) return
    try {
      const { watch, convex } = (await opts.post(`/api/desktop/host/${opts.adventureId}/jobs`, { op: "watch" })) as { watch?: string; convex?: string }
      if (!watch || !convex) throw new Error("The website gave no watch ticket.")
      if (opts.stopped()) return
      client ??= new ConvexClient(convex, { unsavedChangesWarning: false })
      unsubscribe = client.onUpdate(
        hostQueue,
        { watch },
        (queue) => {
          if (queue.status !== "ok") {
            // A ticket runs out after 12 hours, and a host whose game was taken away is turned away.
            drop()
            if (queue.status === "expired") void start()
            return
          }
          following = true
          const key = `${queue.jobs.join(",")}|${queue.seats ?? ""}`
          if (key !== last) {
            last = key
            opts.onChange()
          }
        },
        () => {
          drop()
          later()
        }
      )
    } catch {
      later()
    }
  }
  void start()

  return {
    // Followed just now: subscribed, and the socket is up. A dropped socket reconnects on its own and catches up.
    live: () => following && Boolean(client?.connectionState().isWebSocketConnected),
    close: async () => {
      if (timer) clearTimeout(timer)
      drop()
      await client?.close()
    },
  }
}
