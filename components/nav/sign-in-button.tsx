"use client"

import { useClerk } from "@clerk/nextjs"
import { cloneElement, type MouseEvent, type ReactElement } from "react"
import { startSignIn } from "./sign-in"

type Clickable = ReactElement<{ onClick?: (event: MouseEvent<HTMLElement>) => void }>

/**
 * Makes its one child the site's Sign In (./sign-in.ts): straight to Google for a player who came that way before,
 * else Clerk's form, which signs in a known email and makes an account for a new one. The child's own onClick runs
 * first. `redirectTo` is where they land after; the page they are on when it is left out.
 */
export function SignInButton({ children, redirectTo }: { children: Clickable; redirectTo?: string }) {
  const clerk = useClerk()
  return cloneElement(children, {
    onClick: (event: MouseEvent<HTMLElement>) => {
      children.props.onClick?.(event)
      startSignIn(clerk, redirectTo)
    },
  })
}
