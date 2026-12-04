"use client"

import { SignUpButton, useUser } from "@clerk/nextjs"
import Link from "next/link"
import { Button } from "@d20/ui/button"
import { Leaving } from "@/app/playtest/leaving"

// On a phone the large epic is wider than the screen, so it narrows and keeps its words on one line.
const phone = "whitespace-nowrap max-sm:py-3 max-sm:px-5 max-sm:text-sm min-[360px]:max-sm:px-7 min-[360px]:max-sm:text-base"

export default function PlaytesterCta() {
  const { isSignedIn, isLoaded } = useUser()

  // The fade is on a wrapper, so it plays once and the button keeps its own hover and press.
  return (
    <div className="fade-in delay-[340ms] mt-2 relative z-10 flex">
      {isLoaded && !isSignedIn ? (
        <SignUpButton mode="modal" forceRedirectUrl="/playtest" signInForceRedirectUrl="/playtest">
          <Button variant="epic" size="lg" className={phone}>
            Become a Playtester
          </Button>
        </SignUpButton>
      ) : (
        <Button variant="epic" size="lg" className={phone} render={<Link href="/playtest" />}>
          Become a Playtester
          <Leaving />
        </Button>
      )}
    </div>
  )
}
