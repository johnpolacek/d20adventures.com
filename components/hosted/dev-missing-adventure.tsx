import { buttonClassName } from "@d20/ui/button"
import { cardVariants } from "@d20/ui/card"
import { Rule, siteLabel } from "@d20/ui/site"
import { Heading } from "@d20/ui/typography/heading"
import { textShadow } from "@d20/ui/typography/styles"
import Link from "next/link"
import { cn } from "@/lib/utils"

const LIVE_ORIGIN = "https://d20adventures.com"

// Shown only in `NODE_ENV === "development"` when a hosted lobby or play link points at an adventure ID that does not
// exist in the local Convex database — most often because the desktop app hosted it on d20adventures.com instead.
export function DevMissingAdventure(props: {
  path: string
  adventureId: string
  kind: "lobby" | "play"
  backHref?: string
}) {
  const liveUrl = `${LIVE_ORIGIN}${props.path}`
  return (
    <main className="relative grid min-h-[calc(100vh-4rem)] place-items-center bg-zinc-950 px-6 py-16 font-serif text-white">
      <div aria-hidden="true" className="stage-grain pointer-events-none fixed inset-0 opacity-45" />
      <section className={cn(cardVariants({ variant: "frame" }), "relative w-[min(38rem,100%)] p-8 text-left")}>
        <div className={cn(siteLabel, "text-accent-300")}>Local Dev Server · Not Found Here</div>
        <Heading variant="h2" as="h1" className="mt-2" style={textShadow}>
          This game is not in your local database
        </Heading>
        <Rule className="my-5 w-40" />
        <div className="space-y-3 font-sans text-sm leading-relaxed text-zinc-300">
          <p>
            No {props.kind === "lobby" ? "lobby" : "adventure"} with ID{" "}
            <code className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-xs text-accent-200">{props.adventureId}</code> exists in your local Convex deployment.
          </p>
          <p>
            Hosted games live in the database of whichever website the desktop app was pointed at when you created them. If you ran{" "}
            <code className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-xs text-white">pnpm dev:app</code> (or switched the app to the live site), this game lives on{" "}
            <span className="font-mono text-white">d20adventures.com</span> instead.
          </p>
          <p className="text-zinc-400">
            To test local lobby or stage edits against a hosted game, run <code className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-xs text-white">pnpm dev</code> (or switch the dev desktop app&apos;s header site pill to{" "}
            <span className="font-mono text-zinc-200">localhost</span>) and host a new game there.
          </p>
        </div>
        <div className="mt-7 flex flex-wrap items-center gap-3">
          <a href={liveUrl} target="_blank" rel="noreferrer" className={buttonClassName("primary", "sm")}>
            Open on d20adventures.com
          </a>
          <Link href={props.backHref ?? "/"} className={buttonClassName("outline", "sm")}>
            {props.backHref ? "Back to Adventure" : "Home"}
          </Link>
        </div>
      </section>
    </main>
  )
}
