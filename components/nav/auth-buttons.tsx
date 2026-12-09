"use client"

import { SignInButton, SignUpButton, UserButton, useUser } from "@clerk/nextjs"
import { User as UserIcon } from "@d20/ui/pen-icons"
import { Button } from "@d20/ui/button"
import { Swap } from "@d20/ui/presence"
import { cn } from "@d20/ui/utils"

const buttonClass = "text-3xs sm:text-sm py-1 px-2 sm:px-4 my-2 tracking-tight sm:tracking-normal font-display normal-case whitespace-nowrap"

/** The header's account corner: Sign In and Sign Up, or the player's menu. A page in Ledger hides the two buttons. */
export default function AuthButtons() {
  const { user, isLoaded, isSignedIn } = useUser()

  // The corner is always as tall as the two buttons, so the header keeps its height whether they or the player's
  // smaller menu show. An unseen, zero-width Sign Up holds that height (below 360px the menu holds Sign Up too, and
  // the corner is the menu's height). Ledger hides it with the buttons. Until Clerk knows who is here the corner stays
  // empty, then what belongs there fades in, so a player never sees Sign In first.
  return (
    <div className="grid items-center overflow-hidden [&>*]:col-start-1 [&>*]:row-start-1">
      <div data-auth-signed-out aria-hidden="true" inert className="invisible flex w-0 overflow-hidden">
        <Button tabIndex={-1} className={cn(buttonClass, "shrink-0 max-[359px]:hidden")} variant="emboss">
          Sign Up
        </Button>
      </div>
      {isLoaded && (
        <Swap id={isSignedIn ? "in" : "out"} motion="fade" asChild>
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
                <Button id="signinButton" className={cn(buttonClass, "max-md:hidden relative after:absolute after:-inset-y-2 after:inset-x-0 after:content-['']")} variant="emboss">
                  Sign In
                </Button>
              </SignInButton>
              <SignUpButton mode="modal">
                <Button id="signupButton" className={cn(buttonClass, "max-[359px]:hidden relative after:absolute after:-inset-y-2 after:inset-x-0 after:content-['']")} variant="emboss">
                  Sign Up
                </Button>
              </SignUpButton>
            </div>
          )}
        </Swap>
      )}
    </div>
  )
}
