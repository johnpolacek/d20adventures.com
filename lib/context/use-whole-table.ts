import { useConvex } from "convex/react"
import { useEffect, useState } from "react"
import { api } from "@/convex/_generated/api"
import { emptyWhole, type LiveTable, takeLive, takePast, tableKey, type Whole } from "@/lib/host/whole-table"

const RETRY_MS = 3000

/** A live table with every turn of its game. Null until it has them all, or when `live` is. */
export function useWholeTable<T extends LiveTable>(live: T | null, watch: string | null): T | null {
  const convex = useConvex()
  const [kept, setKept] = useState<Whole<T>>(emptyWhole)
  const [tries, setTries] = useState(0)
  // Taken in while rendering, so a new turn is on the page in the same frame as its table.
  const whole = kept.live === live ? kept : takeLive(kept, live)
  if (whole !== kept) setKept(whole)

  const key = live ? tableKey(live) : null
  const { from, before } = whole.missing ?? {}
  useEffect(() => {
    if (!watch || key === null || from === undefined || before === undefined) return
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const again = () => {
      timer = setTimeout(() => setTries((n) => n + 1), RETRY_MS)
    }
    convex
      .query(api.watch.pastTurns, { watch, from, before })
      .then((res) => {
        if (cancelled) return
        // Another viewer key means a seat changed on the way. The live table says so too, and asks again.
        if (res.status !== "ok" || `${res.adventureId} ${res.viewerKey}` !== key) return again()
        setKept((now) => takePast(now, key, { from, before }, res.turns as unknown as T["turns"]))
      })
      .catch((error) => {
        if (cancelled) return
        console.error("[useWholeTable] could not get the earlier turns:", error)
        again()
      })
    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
    }
  }, [convex, watch, key, from, before, tries])
  return whole.table
}
