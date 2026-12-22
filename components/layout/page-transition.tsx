"use client"

import { usePathname } from "next/navigation"
import { ViewTransition, type ReactNode } from "react"

// The asset library moves between its own addresses in place, so all of them are one page.
const pageOf = (path: string) => /^\/settings\/[^/]+\/assets(?=\/|$)/.exec(path)?.[0] ?? path

/** The page under the header. On a navigation the old page fades out and the new one rises in (the `page` rules in globals.css). */
export function PageTransition({ children }: { children: ReactNode }) {
  const path = pageOf(usePathname())
  return (
    <ViewTransition key={path} enter="page" exit="page" default="none">
      {children}
    </ViewTransition>
  )
}
