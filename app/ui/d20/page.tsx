import type { Metadata } from "next"
import { Showcase } from "../showcase"
// Ledger, the look of the pages that are read, shown in its own box on the Ledger tile.
import "@d20/ui/ledger/ledger.css"

export const metadata: Metadata = {
  title: "D20 UI Catalog | D20 Adventures",
  description: "Live interactive catalog of D20 Adventures' Game HUD, Ledger parchment surfaces, and shared UI SDK components.",
}

export default async function D20CatalogPage({ searchParams }: { searchParams: Promise<{ look?: string }> }) {
  const { look } = await searchParams
  const initialLook = look === "ledger" || look === "shared" ? look : "game"
  return <Showcase initialLook={initialLook} />
}
