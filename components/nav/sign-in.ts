"use client"

import type { useClerk, useUser } from "@clerk/nextjs"

type Clerk = ReturnType<typeof useClerk>
type User = NonNullable<ReturnType<typeof useUser>["user"]>

// How a player last came in on this browser. It outlives signing out, which is the point: Sign In takes them the same
// way next time without asking. Only the way is kept, never who they are.
const KEY = "d20.signInWith"
const GOOGLE = "oauth_google"

/** Notes how the signed-in player comes in: by Google when their account has it, else by Clerk's own form. */
export function rememberSignIn(user: User, clerk: Clerk) {
  const last = clerk.client?.lastAuthenticationStrategy
  const google = user.externalAccounts.some((account) => account.provider === "google" && account.verification?.status === "verified")
  const way = last?.startsWith("oauth_") ? last : google ? GOOGLE : "form"
  try {
    localStorage.setItem(KEY, way)
  } catch {
    // Storage can be off. Then Sign In opens the form, as it would on a new browser.
  }
}

function remembered(): string | null {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}

/**
 * Sign In, one way in for everyone. A player who came by Google before goes straight to Google. Anyone else gets
 * Clerk's form, which offers Google first, then asks for an email: an email it knows signs in, a new one makes an
 * account. Either way they come back to `redirectTo`, or to the page they are on.
 */
export function startSignIn(clerk: Clerk, redirectTo?: string) {
  const back = redirectTo ?? window.location.pathname + window.location.search
  const form = () => clerk.openSignIn({ withSignUp: true, ...(redirectTo ? { forceRedirectUrl: redirectTo, signUpForceRedirectUrl: redirectTo } : {}) })
  const signIn = clerk.client?.signIn
  if (remembered() === GOOGLE && signIn) {
    signIn.authenticateWithRedirect({ strategy: GOOGLE, redirectUrl: "/sso-callback", redirectUrlComplete: back }).catch((error: unknown) => {
      console.error("[signIn] Google", error)
      form()
    })
    return
  }
  form()
}
