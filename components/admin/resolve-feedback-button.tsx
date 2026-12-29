"use client"

import { Button } from "@d20/ui/button"
import { useState, useTransition } from "react"
import { setFeedbackResolved } from "@/app/_actions/admin/feedback"

/** Resolves a note, which hides it, or reopens a resolved one. */
export function ResolveFeedbackButton({ id, resolved }: { id: string; resolved: boolean }) {
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  const save = () =>
    startTransition(async () => {
      setError(null)
      const result = await setFeedbackResolved(id, !resolved).catch(() => ({ error: "That did not save. Try again." }))
      if (result.error) setError(result.error)
    })

  return (
    <span className="ml-auto inline-flex items-center gap-2">
      {error && (
        <span role="alert" className="up-bad !text-xs">
          {error}
        </span>
      )}
      <Button variant="plain" type="button" className="up-btn is-xs" onClick={save} disabled={pending} loading={pending} loadingLabel={resolved ? "Reopening…" : "Resolving…"}>
        {resolved ? "Reopen" : "Resolve"}
      </Button>
    </span>
  )
}
