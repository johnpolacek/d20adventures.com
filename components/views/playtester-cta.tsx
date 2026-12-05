import Link from "next/link"
import { Button } from "@d20/ui/button"
import { Leaving } from "@/app/playtest/leaving"

// On a phone the large epic is wider than the screen, so it narrows and keeps its words on one line.
const phone = "whitespace-nowrap max-sm:py-3 max-sm:px-5 max-sm:text-sm min-[360px]:max-sm:px-7 min-[360px]:max-sm:text-base"

// The two quiet calls are one width from lg up, so the button between them stays on the page's centre line.
const quiet = "whitespace-nowrap max-[359px]:px-1 max-[359px]:text-[11px] max-[359px]:tracking-normal sm:text-sm lg:w-52"

// The home page's calls. Anyone may read /playtest, signed in or not. Under it, the two quickest looks at the game:
// the demo that plays in a browser, and the gameplay video further down the page.
export default function HomeCta({ demoHref }: { demoHref: string }) {
  // The fade is on a wrapper, so it plays once and the button keeps its own hover and press.
  return (
    // On a phone the two quiet calls sit side by side under the button. From lg up they flank it, which keeps the
    // block short enough to leave the die's face in view.
    <div className="home-cta fade-in delay-[340ms] relative z-10 mt-2 grid grid-cols-2 items-center justify-items-center gap-x-2 gap-y-4 lg:flex lg:gap-8">
      <Button variant="epic" size="lg" className={`col-span-2 ${phone}`} render={<Link href="/playtest" />}>
        Become a Playtester
        <Leaving />
      </Button>
      <Button variant="caps" size="sm" className={`${quiet} lg:order-first lg:justify-end`} render={<Link href={demoHref} />}>
        Play the Solo Demo
      </Button>
      <Button variant="caps" size="sm" className={`${quiet} lg:justify-start`} render={<a href="#gameplay" />}>
        Watch Gameplay
      </Button>
    </div>
  )
}
