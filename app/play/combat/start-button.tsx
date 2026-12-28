"use client"

import { useEffect, useState, useTransition } from "react"
import { Button } from "@d20/ui/button"
import { startCombatDemo } from "@/app/_actions/combat-demo"
import { COMBAT_DEMO_START } from "@/lib/combat-demo-start"
import { DEMO_LIMIT_MESSAGE, demoLimitReached } from "@/lib/demo-limit"

export function StartCombatDemoButton({ signedIn }: { signedIn: boolean }) {
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  const start = () => {
    setError(null)
    startTransition(async () => {
      try {
        await startCombatDemo()
      } catch (e) {
        if (e && typeof e === "object" && "digest" in e && String((e as { digest?: unknown }).digest).startsWith("NEXT_REDIRECT")) {
          throw e
        }
        const limit = await demoLimitReached().catch(() => false)
        const told = e instanceof Error && !("digest" in e) ? e.message : ""
        setError(limit ? DEMO_LIMIT_MESSAGE : told || "Could not start the combat demo. Try again.")
      }
    })
  }

  // Someone who pressed Play on /demo, or signed in to play, has asked for the fight already. The address is cleared
  // first, so a reload or a step back from the game does not start another.
  useEffect(() => {
    const url = new URL(window.location.href)
    if (!signedIn || !url.searchParams.has(COMBAT_DEMO_START)) return
    url.searchParams.delete(COMBAT_DEMO_START)
    window.history.replaceState(null, "", url.pathname + url.search)
    start()
  }, [signedIn])

  return (
    <div className="flex flex-col items-start gap-2">
      <Button variant="epic" size="lg" onClick={start} disabled={pending}>
        {pending ? "Rolling Initiative…" : signedIn ? "Start Combat Demo" : "Sign In to Play Combat Demo"}
      </Button>
      {error && <p className="max-w-md font-sans text-sm text-red-300">{error}</p>}
    </div>
  )
}
