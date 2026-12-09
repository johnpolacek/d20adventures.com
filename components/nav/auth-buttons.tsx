"use client"

import { SignInButton, UserButton, useUser } from "@clerk/nextjs"
import { ShieldCheckIcon, User as UserIcon } from "@d20/ui/pen-icons"
import { useEffect, useState } from "react"
import { Button } from "@d20/ui/button"
import { Swap } from "@d20/ui/presence"
import { cn } from "@d20/ui/utils"

const buttonClass = "text-3xs sm:text-sm py-1 px-2 sm:px-4 my-2 tracking-tight sm:tracking-normal font-display normal-case whitespace-nowrap shrink-0 max-[359px]:hidden"

/** Whether the signed-in player runs the site, asked of the server once per player. */
function useIsAdmin(userId: string | undefined) {
  const [admin, setAdmin] = useState<{ userId: string; isAdmin: boolean } | null>(null)

  useEffect(() => {
    if (!userId) return
    const controller = new AbortController()
    fetch("/api/check-admin", { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : { isAdmin: false }))
      .then((data: { isAdmin?: boolean }) => setAdmin({ userId, isAdmin: Boolean(data.isAdmin) }))
      .catch((error) => {
        if (!controller.signal.aborted) console.error("[AuthButtons] admin check", error)
      })
    return () => controller.abort()
  }, [userId])

  return Boolean(userId && admin?.userId === userId && admin.isAdmin)
}

/**
 * The header's account corner: Sign In, or the player's menu. A page in Ledger hides Sign In. There is one way in:
 * the form asks for an email first, signs in an email it knows and goes on to make an account for one it does not.
 */
export default function AuthButtons() {
  const { user, isLoaded, isSignedIn } = useUser()
  const isAdmin = useIsAdmin(isSignedIn ? user?.id : undefined)

  // The corner is always as tall as Sign In, so the header keeps its height whether it or the player's smaller menu
  // shows. An unseen, zero-width copy holds that height (below 360px the phone menu holds Sign In, and the corner is
  // the menu's height). Ledger hides it with the button. Until Clerk knows who is here the corner stays empty, then
  // what belongs there fades in, so a player never sees Sign In first.
  return (
    <div className="grid items-center overflow-hidden [&>*]:col-start-1 [&>*]:row-start-1">
      <div data-auth-signed-out aria-hidden="true" inert className="invisible flex w-0 overflow-hidden">
        <Button tabIndex={-1} className={buttonClass} variant="emboss">
          Sign In
        </Button>
      </div>
      {isLoaded && (
        <Swap id={isSignedIn ? "in" : "out"} motion="fade" asChild>
          {isSignedIn ? (
            <div className="flex items-center saturate-50">
              <UserButton userProfileUrl="/account">
                <UserButton.MenuItems>
                  <UserButton.Link label="Player Page" href={user?.username ? `/player/${user.username}` : "/player"} labelIcon={<UserIcon className="size-4" />} />
                  {isAdmin && <UserButton.Link label="Admin" href="/admin" labelIcon={<ShieldCheckIcon className="size-4" />} />}
                </UserButton.MenuItems>
              </UserButton>
            </div>
          ) : (
            <div data-auth-signed-out className="flex whitespace-nowrap sm:px-2">
              <SignInButton mode="modal" withSignUp>
                <Button id="signinButton" className={cn(buttonClass, "relative after:absolute after:-inset-y-2 after:inset-x-0 after:content-['']")} variant="emboss">
                  Sign In
                </Button>
              </SignInButton>
            </div>
          )}
        </Swap>
      )}
    </div>
  )
}
