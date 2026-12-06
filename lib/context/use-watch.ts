import { computeClockOffset } from "@d20/gm-core/host/table"
import { useCallback, useEffect, useState } from "react"

// A failed ticket request is tried again after 1s, 2s, 4s and so on, up to 30s apart, and at once when the tab
// comes back into view.
const RETRY_MS = 1000
const RETRY_MAX_MS = 30_000

/**
 * A watch ticket for following a game live through Convex (convex/watch.ts), or null until the site issues one.
 * `renew()` asks for a new one, for when the last has run out. `refused` is set when the site turns the player away
 * (signed out, or no longer at the table), since asking again would be refused too. `clockOffset` estimates
 * `serverNow - clientNow` in ms so presence and reaction countdowns stay accurate on skewed client clocks.
 */
export function useWatch(adventureId: string, enabled: boolean) {
  const [watch, setWatch] = useState<string | null>(null)
  const [clockOffset, setClockOffset] = useState(0)
  const [refused, setRefused] = useState<number | null>(null)
  const [round, setRound] = useState(0)

  useEffect(() => {
    setWatch(null)
    setRefused(null)
    if (!enabled) return
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | undefined
    let attempt = 0
    const request = async () => {
      if (timer) clearTimeout(timer)
      timer = undefined
      try {
        const before = Date.now()
        const res = await fetch(`/api/adventure/watch/${adventureId}`, { method: "POST" })
        const after = Date.now()
        if (cancelled) return
        if (res.status === 401 || res.status === 403 || res.status === 404) return setRefused(res.status)
        if (!res.ok) throw new Error(`watch ticket: ${res.status}`)
        const { watch, serverNow } = (await res.json()) as { watch: string; serverNow?: number }
        if (!cancelled) {
          if (typeof serverNow === "number" && Number.isFinite(serverNow)) {
            setClockOffset(computeClockOffset(serverNow, before, after))
          }
          setWatch(watch)
        }
      } catch (error) {
        if (cancelled) return
        console.error("[useWatch] could not get a watch ticket:", error)
        timer = setTimeout(request, Math.min(RETRY_MS * 2 ** attempt++, RETRY_MAX_MS))
      }
    }
    const onVisible = () => {
      if (!document.hidden && timer) {
        attempt = 0
        void request()
      }
    }
    void request()
    document.addEventListener("visibilitychange", onVisible)
    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
      document.removeEventListener("visibilitychange", onVisible)
    }
  }, [adventureId, enabled, round])

  const renew = useCallback(() => setRound((n) => n + 1), [])
  return { watch, refused, renew, clockOffset }
}
