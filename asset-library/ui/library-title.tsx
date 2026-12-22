"use client"

import { useSearchParams } from "next/navigation"
import { useEffect, useRef } from "react"
import { tabTitle } from "@/lib/share"
import { libraryTitle } from "../share"
import type { Library } from "../types"

// The library writes its address as it goes, without asking the server for a new page, so the tab's title follows the
// address from here. The server has already named the first one.
export function LibraryTitle({ library }: { library: Library }) {
  const title = tabTitle(libraryTitle(library, Object.fromEntries(useSearchParams())))
  const last = useRef(title)
  useEffect(() => {
    if (last.current === title) return
    last.current = title
    document.title = title
  }, [title])
  return null
}
