"use client"

import { Trash2 } from "@d20/ui/pen-icons"
import { useRouter } from "next/navigation"
import { useRef, useTransition } from "react"
import { removeOwnAdventure } from "@/app/_actions/adventure"
import { Button } from "@d20/ui/button"
import type { Id } from "@/convex/_generated/dataModel"

// The owner's remove control on a player page adventure card. The card fades out and the refresh takes it away.
export function RemoveAdventureButton({ adventureId, title }: { adventureId: string; title: string }) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const root = useRef<HTMLButtonElement>(null)

  const handleRemove = () => {
    if (!window.confirm(`Remove “${title}” and all of its turns and chat? This cannot be undone.`)) return
    startTransition(async () => {
      try {
        await removeOwnAdventure(adventureId as Id<"adventures">)
        const card = root.current?.closest("[data-adventure-card]")
        card?.classList.remove("enter-rise")
        card?.classList.add("exit-fade")
        router.refresh()
      } catch (err) {
        window.alert(err instanceof Error ? err.message : "The adventure could not be removed.")
      }
    })
  }

  return (
    <Button
      ref={root}
      type="button"
      variant="destructive"
      size="icon"
      className="absolute top-2 right-2 z-20 size-7"
      onClick={handleRemove}
      loading={isPending}
      disabled={isPending}
      aria-label={`Remove ${title}`}
    >
      <Trash2 className="h-4 w-4" />
    </Button>
  )
}
