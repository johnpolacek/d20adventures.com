"use client"

import { usePathname, useSearchParams } from "next/navigation"
import { useCallback, useEffect, useRef, useState } from "react"
import { tabTitle } from "@/lib/share"
import { fieldsAt, libraryAddress } from "../address"
import { libraryTitle } from "../share"
import type { Fields, Library } from "../types"

// The library writes its own address, without asking the server for a page. Opening an asset, a tab or a group is a step
// the browser's Back button returns from. How it is seen (a clip, a camera, a search) only amends the step it is on.

/** What the address opened. Read from the router, which knows it before the browser does on the way in from another page. */
export function useOpening(library: Library): Fields {
  const pathname = usePathname()
  const search = useSearchParams()
  const [opening] = useState(() => fieldsAt(library, pathname, search))
  return opening
}

export function useAddress(library: Library, travel: (fields: Fields) => void) {
  const push = useCallback(
    (fields: Fields) => {
      const to = libraryAddress(library, fields)
      if (to !== location.pathname + location.search) history.pushState({ pushed: true }, "", to)
    },
    [library]
  )
  const write = useCallback(
    (fields: Fields) => {
      const to = libraryAddress(library, fields)
      // A room writes as it mounts, which on a page load is just before the router takes over the history. A step written
      // then would lose the router's mark, and Back onto it would load the whole page again.
      queueMicrotask(() => {
        const now = location.pathname + location.search
        // The library's own address shows the places, so it is left as it was asked for.
        if (to === now || (now === libraryAddress(library, {}) && to === libraryAddress(library, { tab: "environments" }))) return
        history.replaceState({ pushed: pushed() }, "", to)
      })
    },
    [library]
  )
  const latest = useRef(travel)
  useEffect(() => {
    latest.current = travel
  })
  // Back and Forward. A step to another page of the site is the router's alone.
  useEffect(() => {
    const home = libraryAddress(library, {})
    const onTravel = () => {
      if (location.pathname === home || location.pathname.startsWith(`${home}/`)) latest.current(fieldsAt(library, location.pathname, new URLSearchParams(location.search)))
    }
    window.addEventListener("popstate", onTravel)
    return () => window.removeEventListener("popstate", onTravel)
  }, [library])
  return { push, write }
}

/** Whether the step showing was made from the library, so the one before it is the library too. */
export const pushed = (): boolean => !!(history.state as { pushed?: boolean } | null)?.pushed

/** Keeps the browser tab's title with the address. The server has already named the first one. */
export function LibraryTitle({ library }: { library: Library }) {
  const title = tabTitle(libraryTitle(library, fieldsAt(library, usePathname(), useSearchParams())))
  useEffect(() => {
    if (document.title && document.title !== title) document.title = title
  }, [title])
  return null
}
