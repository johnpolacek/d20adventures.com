// Dev-only design lab: three layouts for the decision screen, where the player chooses or writes their hero's next
// action, over the stage of Covert Cargo's "The Transaction". No Convex and no model. The game's own card is untouched.
//
//   /dev/decision?alt=b&draft=long          alt: a (card), b (dock), c (rails)
//   /dev/decision?alt=c&phase=narration     phase: narration, decision
//   /dev/decision?alt=a&mode=ask&earlier=1  Ask the GM, and the earlier lines opened
//   /dev/decision?chrome=0                  without the lab's own bar
//
// Gated to development: notFound() elsewhere.

import { notFound } from "next/navigation"
import { isDev } from "@/lib/auth-utils"
import { DecisionLab } from "./decision-lab"

export default async function DecisionLabPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (!isDev()) notFound()
  const q = await searchParams
  return (
    <DecisionLab
      start={{
        alt: q.alt === "b" || q.alt === "c" ? q.alt : "a",
        phase: q.phase === "narration" ? "narration" : "decision",
        longDraft: q.draft === "long",
        ask: q.mode === "ask",
        earlier: q.earlier === "1",
        chrome: q.chrome !== "0",
      }}
    />
  )
}
