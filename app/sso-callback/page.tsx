"use client"

import { AuthenticateWithRedirectCallback } from "@clerk/nextjs"

// Where Google sends a player back after Sign In went straight to it (components/nav/sign-in.ts). Clerk finishes the
// sign-in here, then goes on to the page they started from.
export default function SsoCallbackPage() {
  return <AuthenticateWithRedirectCallback />
}
