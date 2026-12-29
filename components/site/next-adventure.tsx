"use client"

import { Button } from "@d20/ui/button"
import { useHandheld } from "@/lib/demo-next/use-handheld"

export type NextAdventure = {
  href: string
  title: string
  /** Its card on the closing panel. Without one the panel has a plain button to it. */
  card?: { image: string; teaser: string; refused?: { encounterId: string; label: string; teaser: string } }
}

/** The adventure that comes next, on the closing panel of the one just finished: its picture, a line, and the way to it. */
export function NextAdventureCard({ next, endingId }: { next: NextAdventure & { card: NonNullable<NextAdventure["card"]> }; endingId?: string }) {
  const handheld = useHandheld()
  const { image, teaser, refused } = next.card
  const turnedAway = refused && refused.encounterId === endingId ? refused : null
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-hud border border-brass/50 bg-black/70">
      <div className="relative min-h-24 flex-1 [@media(min-height:521px)]:sm:min-h-28 [@media(max-height:520px)]:min-h-20">
        <img src={image} alt="" className="absolute inset-0 size-full object-cover object-[40%_48%] [mask-image:linear-gradient(#000_45%,transparent)]" />
      </div>
      <div className="relative -mt-11 px-4 pb-4 [@media(max-height:520px)]:pb-3 text-center text-balance">
        <p className="font-sans text-2xs font-semibold tracking-label text-accent-200 uppercase [text-shadow:0_1px_4px_#000]">{turnedAway?.label ?? "The Story Continues"}</p>
        <p className="mt-0.5 font-display text-2xl text-accent [text-shadow:0_2px_4px_#000]">{next.title}</p>
        <p className="mt-1 font-serif text-sm leading-normal text-white/90">{turnedAway?.teaser ?? teaser}</p>
        <Button variant="epic" size="sm" className="mt-4 [@media(max-height:520px)]:mt-3 scale-100 not-disabled:hover:scale-105" render={<a href={next.href} />}>
          {handheld ? "See How to Play Next" : "Continue the Story"}
        </Button>
        <p className="mt-3 [@media(max-height:520px)]:mt-2 font-sans text-xs text-white/70">{handheld ? "Needs a computer, or a friend who has one." : "Plays in the free desktop app, alone or with friends."}</p>
      </div>
    </div>
  )
}
