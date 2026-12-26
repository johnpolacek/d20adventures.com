// Dev-only: a scene played in a headset (packages/stage/src/vr.ts), to judge its comfort and its frame rate.
//
//   pnpm dev:vr, then open the address it prints in the headset's browser
//   /dev/vr?staging=the-midnight-summons/owlbear-confrontation  &tier=mobile|balanced  &scale=0.5..1.2  &rate=72|90  &mode=director|fixed|tabletop
//
// A staging with foes plays as a fight between them and the heroes (fight.ts), and its panel has a Roll d20 button.
//
// Gated to development: notFound() elsewhere.

import { STAGINGS } from "@d20/stage/sets"
import { notFound } from "next/navigation"
import { isDev } from "@/lib/auth-utils"
import { fightOf } from "./fight"
import { VRViewer } from "./vr-viewer"

const FIRST = "the-midnight-summons/owlbear-confrontation"

export default async function VRPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (!isDev()) notFound()
  const p = await searchParams
  const staging = p.staging && STAGINGS[p.staging] ? p.staging : FIRST
  return (
    <VRViewer
      staging={staging}
      fight={await fightOf(staging)}
      stagings={Object.keys(STAGINGS)}
      mode={p.mode === "tabletop" || p.mode === "fixed" ? p.mode : "director"}
      tier={p.tier === "balanced" ? "balanced" : "mobile"}
      scale={Math.min(1.2, Math.max(0.5, Number(p.scale) || 1))}
      rate={Number(p.rate) || 72}
    />
  )
}
