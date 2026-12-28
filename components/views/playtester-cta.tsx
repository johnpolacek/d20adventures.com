import Link from "next/link"
import { Button } from "@d20/ui/button"
import { Leaving } from "@/app/playtest/leaving"

// On a phone the large epic is wider than the screen, so it narrows and keeps its words on one line.
const phone = "whitespace-nowrap max-sm:py-3 max-sm:px-5 max-sm:text-sm min-[360px]:max-sm:px-7 min-[360px]:max-sm:text-base"

// The two outline calls are one width, so they pair cleanly on phones and keep the center button on the page's centre line on desktop.
const quiet = "whitespace-nowrap w-full max-sm:px-3 max-sm:py-2 max-sm:tracking-wide max-[399px]:text-2xs max-[359px]:px-2 max-[359px]:py-1.5 max-[359px]:text-3xs sm:w-56 sm:px-6 sm:py-2.5 sm:text-sm"

// The home page's calls. Anyone may read /playtest, signed in or not. Under it, the two quickest looks at the game:
// the demo that plays in a browser, and the gameplay video further down the page.
export default function HomeCta({ demoHref }: { demoHref: string }) {
  // The fade is on a wrapper, so it plays once and the button keeps its own hover and press.
  return (
    // On a phone the two outline calls sit side by side under the button. From lg up they flank it, which keeps the
    // block short enough to leave the die's face in view.
    <div className="home-cta fade-in delay-[340ms] relative z-10 mt-2 grid grid-cols-2 items-center justify-items-center gap-x-3 gap-y-4 lg:flex lg:gap-8">
      <Button variant="epic" size="lg" className={`col-span-2 ${phone}`} render={<Link href="/playtest" />}>
        Become a Playtester
        <Leaving />
      </Button>
      <Button variant="ring" size="sm" className={`${quiet} lg:order-first`} render={<Link href={demoHref} />}>
        Browser Demo
      </Button>
      <Button variant="ring" size="sm" className={quiet} render={<a href="#gameplay" />}>
        Watch Gameplay
      </Button>
    </div>
  )
}
