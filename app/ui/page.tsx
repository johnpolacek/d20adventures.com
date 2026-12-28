import type { Metadata } from "next"
import { Showcase } from "./showcase"
// Ledger, the look of the pages that are read, shown in its own box on the Ledger tile.
import "@d20/ui/ledger/ledger.css"

export const metadata: Metadata = {
  title: "D20 UI Game Starter Kit | D20 Adventures",
  description:
    "D20 UI Game Starter Kit for your AI Agents: Game HUD, Ledger parchment surfaces, shared UI SDK primitives, and hand-drawn icons.",
}

export default async function UIPage({ searchParams }: { searchParams: Promise<{ look?: string }> }) {
  const { look } = await searchParams
  const initialLook = look === "ledger" || look === "shared" || look === "icons" ? look : "game"
  return <Showcase initialLook={initialLook} />
}
