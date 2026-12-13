import { ConvexClient } from "convex/browser"
import { makeFunctionReference } from "convex/server"
import type { HostPost } from "./host"

// The host's worker follows its game's queue live through Convex (convex/watch.ts hostQueue), so a guest's action
// wakes it at once and it seldom asks the website for work. A beat a minute, sent to Convex too (hostBeat), tells
// guests the host is online. The website issues the ticket and names the Convex deployment. Until the queue is
// followed, and whenever it drops, the worker asks every few seconds as before.

type Queue = { status: "ok"; jobs: string[]; seats?: string } | { status: "denied" | "expired" }
const hostQueue = makeFunctionReference<"query", { watch: string }, Queue>("watch:hostQueue")
const hostBeat = makeFunctionReference<"mutation", { watch: string }, { status: "ok" | "denied" | "expired" }>("watch:hostBeat")

// A ticket that could not be had is asked for again this long after.
const RETRY_MS = 30_000
const BEAT_MS = 60_000

export function followQueue(opts: { adventureId: string; post: HostPost; onChange: () => void; stopped: () => boolean }) {
  let client: ConvexClient | null = null
  let unsubscribe: (() => void) | null = null
  let following = false
  let timer: ReturnType<typeof setTimeout> | undefined
  let last = ""
  let waiting = 0
  let beats: ReturnType<typeof setInterval> | undefined
  // The last beat reached Convex. While none does, the worker's asks for work tell guests the host is online.
  let beaten = false

  const drop = () => {
    // The worker may be in a long wait it would not have begun without the queue to wake it.
    if (following) opts.onChange()
    following = false
    beaten = false
    if (beats) clearInterval(beats)
    beats = undefined
    unsubscribe?.()
    unsubscribe = null
  }
  const connected = () => Boolean(client?.connectionState().isWebSocketConnected)
  const missed = () => {
    if (beaten) opts.onChange()
    beaten = false
  }
  const beat = async (watch: string) => {
    // Without a socket the beat would wait for one, so the worker asks the website meanwhile.
    if (!client || !connected()) return missed()
    const sentBy = beats
    const status = await client.mutation(hostBeat, { watch }).then(
      (r) => r.status,
      () => null
    )
    // The queue was dropped or followed anew while this one was out.
    if (sentBy !== beats || opts.stopped()) return
    if (status === "ok") beaten = true
    else missed()
    // The queue query is not worked out again when its ticket runs out, so a quiet game learns of it here.
    if (status === "expired" || status === "denied") {
      drop()
      later()
    }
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
            // A ticket runs out after 12 hours and is then cleared, which reads as denied, so a new one is asked for. A
            // host whose game was taken away is refused it.
            drop()
            if (queue.status === "expired") void start()
            else later()
            return
          }
          following = true
          waiting = queue.jobs.length
          if (!beats) {
            beats = setInterval(() => void beat(watch), BEAT_MS)
            void beat(watch)
          }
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
    live: () => following && connected(),
    // Nothing waits or runs, and beats tell guests the host is online, so the worker has no need to ask for work.
    quiet: () => following && connected() && beaten && waiting === 0,
    close: async () => {
      if (timer) clearTimeout(timer)
      drop()
      await client?.close()
    },
  }
}
