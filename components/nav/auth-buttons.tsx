"use client"

import { SignInButton, SignUpButton, UserButton, useUser } from "@clerk/nextjs"
import { User as UserIcon } from "@d20/ui/pen-icons"
import { useEffect, useState } from "react"
import { Button } from "@d20/ui/button"
import { Swap } from "@d20/ui/presence"

/** The header's account corner: Sign In and Sign Up, or the player's menu. A page in Ledger hides the two buttons. */
export default function AuthButtons() {
  const { user, isSignedIn } = useUser()
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  // Prevent hydration mismatch by showing a neutral state until mounted
  if (!mounted) {
    return (
      <div className="flex items-center overflow-hidden">
        <div data-auth-signed-out className="flex gap-2 sm:gap-4 whitespace-nowrap sm:px-2">
          {/* Placeholder buttons that match the signed-out state. Below md the menu holds Sign In, and below 360px Sign Up as well, since only the menu fits beside the name. */}
          <Button className="max-md:hidden text-3xs sm:text-sm py-1 px-2 sm:px-4 my-2 tracking-tight sm:tracking-normal font-display normal-case whitespace-nowrap opacity-0" variant="emboss">
            Sign In
          </Button>
          <Button className="max-[359px]:hidden text-3xs sm:text-sm py-1 px-2 sm:px-4 my-2 tracking-tight sm:tracking-normal font-display normal-case whitespace-nowrap opacity-0" variant="emboss">
            Sign Up
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex items-center overflow-hidden">
      <Swap id={isSignedIn ? "in" : "out"} asChild>
        {isSignedIn ? (
          <div className="flex items-center saturate-50">
            <UserButton userProfileUrl="/account">
              <UserButton.MenuItems>
                <UserButton.Link label="Player Page" href={user?.username ? `/player/${user.username}` : "/player"} labelIcon={<UserIcon className="size-4" />} />
              </UserButton.MenuItems>
            </UserButton>
          </div>
        ) : (
          <div data-auth-signed-out className="flex gap-2 sm:gap-4 whitespace-nowrap sm:px-2">
            <SignInButton mode="modal">
              <Button id="signinButton" className="max-md:hidden text-3xs sm:text-sm py-1 px-2 sm:px-4 my-2 tracking-tight sm:tracking-normal font-display normal-case whitespace-nowrap relative after:absolute after:-inset-y-2 after:inset-x-0 after:content-['']" variant="emboss">
                Sign In
              </Button>
            </SignInButton>
            <SignUpButton mode="modal">
              <Button id="signupButton" className="max-[359px]:hidden text-3xs sm:text-sm py-1 px-2 sm:px-4 my-2 tracking-tight sm:tracking-normal font-display normal-case whitespace-nowrap relative after:absolute after:-inset-y-2 after:inset-x-0 after:content-['']" variant="emboss">
                Sign Up
              </Button>
            </SignUpButton>
          </div>
        )}
      </Swap>
    </div>
  )
}
