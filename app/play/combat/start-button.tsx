"use client"

import { useState, useTransition } from "react"
import { Button } from "@d20/ui/button"
import { startCombatDemo } from "@/app/_actions/combat-demo"
import { DEMO_LIMIT_MESSAGE, demoLimitReached } from "@/lib/demo-limit"

export function StartCombatDemoButton({ signedIn }: { signedIn: boolean }) {
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  const onClick = () => {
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

  return (
    <div className="flex flex-col items-start gap-2">
      <Button variant="epic" size="lg" onClick={onClick} disabled={pending}>
        {pending ? "Rolling Initiative…" : signedIn ? "Start Combat Demo" : "Sign In to Play Combat Demo"}
      </Button>
      {error && <p className="max-w-md font-sans text-sm text-red-300">{error}</p>}
    </div>
  )
}
