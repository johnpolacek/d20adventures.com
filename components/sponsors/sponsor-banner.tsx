import { Card } from "@d20/ui/card"
import Link from "next/link"
import type { ShownSponsor } from "@/convex/sponsors"
import { SponsorName } from "@/components/sponsors/sponsor-name"

/** On the demo's page: who is paying for free play right now, and a quiet way to join them. */
export function SponsorBanner({ sponsor }: { sponsor: ShownSponsor | null }) {
  return (
    <Card variant="quiet" className="mx-auto mt-6 w-fit max-w-md items-center px-6 py-4 text-center text-sm text-zinc-400">
      {sponsor && (
        <p>
          Free demo play right now is covered by <SponsorName name={sponsor.name} url={sponsor.url} className={sponsor.url ? "text-accent-300 underline underline-offset-2 transition-colors duration-150 hover:text-accent-200" : "text-zinc-200"} />.
          {sponsor.message && <span className="mt-1 block italic text-zinc-500">“{sponsor.message}”</span>}
        </p>
      )}
      <Link href="/sponsors" className="mt-1 inline-block text-xs text-zinc-500 underline-offset-2 transition-colors duration-150 hover:text-zinc-300 hover:underline">
        Sponsor the Demo
      </Link>
    </Card>
  )
}
