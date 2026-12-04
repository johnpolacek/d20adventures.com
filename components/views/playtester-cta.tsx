import Link from "next/link"
import { Button } from "@d20/ui/button"
import { Leaving } from "@/app/playtest/leaving"

// On a phone the large epic is wider than the screen, so it narrows and keeps its words on one line.
const phone = "whitespace-nowrap max-sm:py-3 max-sm:px-5 max-sm:text-sm min-[360px]:max-sm:px-7 min-[360px]:max-sm:text-base"

// Anyone may read /playtest, signed in or not.
export default function PlaytesterCta() {
  // The fade is on a wrapper, so it plays once and the button keeps its own hover and press.
  return (
    <div className="fade-in delay-[340ms] mt-2 relative z-10 flex">
      <Button variant="epic" size="lg" className={phone} render={<Link href="/playtest" />}>
        Become a Playtester
        <Leaving />
      </Button>
    </div>
  )
}
