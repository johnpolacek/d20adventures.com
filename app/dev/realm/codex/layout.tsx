import type { ReactNode } from "react"
import { notFound } from "next/navigation"
import { isDev } from "@/lib/auth-utils"
import { Codex } from "./codex"
import { load } from "./data"

// The codex lives here, above the page, so moving between its tabs and entries never remounts it.
export default async function CodexLayout({ children }: { children: ReactNode }) {
  if (!isDev()) notFound()
  return (
    <>
      <Codex data={await load()} />
      {children}
    </>
  )
}
