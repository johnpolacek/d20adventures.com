"use client"

import { Button } from "@d20/ui/button"
import { Card } from "@d20/ui/card"
import { Tip } from "@d20/ui/tooltip"
import { CircleHelp } from "@d20/ui/pen-icons"
import Link from "next/link"
import type { ShownSponsor } from "@/convex/sponsors"
import { SponsorName } from "@/components/sponsors/sponsor-name"

// With no sponsor, the day's free play runs on John's own budget, so he is the one named.
const OWNER = { name: "John Polacek", url: "https://x.com/johnpolacek" }

const nameClass = "text-accent-300 underline underline-offset-2 transition-colors duration-150 hover:text-accent-200"

/**
 * On the demo's page: who is paying for free play right now, and a way to join them. When the day's budget is spent and
 * no sponsor is paying, it says so and puts the way to sponsor up front.
 */
export function SponsorBanner({ sponsor, spent, line }: { sponsor: ShownSponsor | null; spent?: boolean; /** One quiet line, for a page whose first screen belongs to the game. A spent day still gets the card. */ line?: boolean }) {
  if (line && !spent) {
    const payer = sponsor ?? OWNER
    const quiet = "underline underline-offset-2 transition-colors duration-150 hover:text-zinc-200"
    return (
      <p className="text-center font-sans text-xs text-zinc-500 [overflow-wrap:anywhere]">
        Free play today is sponsored by <SponsorName name={payer.name} url={payer.url} className={payer.url ? `text-zinc-400 ${quiet}` : "text-zinc-400"} />.{" "}
        <Link href="/sponsors" className={`text-zinc-400 ${quiet}`}>
          Sponsor the Demo
        </Link>
      </p>
    )
  }
  if (spent) {
    return (
      <Card variant="quiet" className="mx-auto w-fit max-w-md items-center gap-4 px-8 py-5 text-center text-sm text-zinc-300">
        <div className="flex items-center gap-2">
          Free demo play has been used up for today.
          <Tip label="Each day’s free play runs on a set AI budget, which resets at midnight US Central time. You can still host a game in the desktop app.">
            <button type="button" aria-label="About the daily limit" className="cursor-help text-zinc-500 transition-colors duration-150 hover:text-zinc-200">
              <CircleHelp className="size-4" />
            </button>
          </Tip>
        </div>
        <Link href="/sponsors">
          <Button variant="epic" size="sm">
            Sponsor
          </Button>
        </Link>
      </Card>
    )
  }
  const payer = sponsor ?? OWNER
  return (
    <Card variant="quiet" className="mx-auto w-full max-w-md min-w-0 items-center px-6 py-4 text-center text-sm text-zinc-400 sm:w-fit">
      <p className="w-full min-w-0 [overflow-wrap:anywhere]">
        Free demo play today is sponsored by <SponsorName name={payer.name} url={payer.url} className={payer.url ? nameClass : "text-zinc-200"} />.
        {sponsor?.message && <span className="mt-1 block italic text-zinc-500 [overflow-wrap:anywhere]">“{sponsor.message}”</span>}
      </p>
      <Link href="/sponsors" className="mt-1 inline-block text-xs text-zinc-500 underline-offset-2 transition-colors duration-150 hover:text-zinc-300 hover:underline">
        Sponsor the Demo
      </Link>
    </Card>
  )
}
