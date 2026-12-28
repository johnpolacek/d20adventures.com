import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { Starter } from "./starter"

export const metadata: Metadata = {
  title: "Game UI Design System | D20 Adventures",
  description:
    "Open-source starter architecture for building a game HUD, parchment docs, and shared UI SDK primitives in one React package, with copy-paste agent prompts.",
}

export default async function UIPage({ searchParams }: { searchParams: Promise<{ look?: string }> }) {
  const { look } = await searchParams
  if (look === "ledger" || look === "shared" || look === "game") {
    redirect(look === "game" ? "/ui/d20" : `/ui/d20?look=${look}`)
  }
  return <Starter />
}
