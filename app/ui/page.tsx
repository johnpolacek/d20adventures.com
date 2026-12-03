import type { Metadata } from "next"
import { Showcase } from "./showcase"
// Ledger, the look of the pages that are read, shown in its own box on the Ledger tile.
import "@d20/ui/ledger/ledger.css"

export const metadata: Metadata = {
  title: "UI | D20 Adventures",
  robots: { index: false, follow: false },
}

export default async function UIPage({ searchParams }: { searchParams: Promise<{ look?: string }> }) {
  const { look } = await searchParams
  const initialLook = look === "ledger" || look === "shared" ? look : "game"
  return <Showcase initialLook={initialLook} />
}
