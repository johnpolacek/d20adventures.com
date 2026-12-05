"use client"

import { useState } from "react"
import { unsubscribe } from "@/app/_actions/mailing-list"
import { Button } from "@d20/ui/button"
import { Input } from "@d20/ui/input"
import { Label } from "@d20/ui/label"
import { Presence, Swap } from "@d20/ui/presence"

export default function UnsubscribeForm() {
  const [email, setEmail] = useState("")
  const [status, setStatus] = useState<"idle" | "success" | "error">("idle")
  const [error, setError] = useState<string | null>(null)

  async function handleUnsubscribe(e: React.FormEvent) {
    e.preventDefault()
    setStatus("idle")
    setError(null)
    try {
      const result = await unsubscribe(email)
      if (result.success) {
        setStatus("success")
      } else {
        setStatus("error")
        setError(result.error || "Could not unsubscribe. Please check your email.")
      }
    } catch (err: unknown) {
      setStatus("error")
      setError(err instanceof Error ? err.message : "Could not unsubscribe. Please try again.")
    }
  }

  return (
    <Swap id={status === "success" ? "done" : "form"}>
      {status === "success" ? (
        <p className="up-prose" role="status">
          You have been unsubscribed from our mailing list.
        </p>
      ) : (
        <form onSubmit={handleUnsubscribe} className="up-form">
          <div className="up-form-row">
            <Label plain htmlFor="email" className="up-label">
              Email Address
            </Label>
            <Input plain id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required className="up-field" />
          </div>
          <div>
            <Button type="submit" variant="plain" className="up-btn is-primary is-lg">
              Unsubscribe
            </Button>
          </div>
          <Presence show={status === "error"} asChild motion="drop">
            <p className="up-small up-bad" role="alert">
              {error}
            </p>
          </Presence>
        </form>
      )}
    </Swap>
  )
}
