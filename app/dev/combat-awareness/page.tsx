// Dev-only: the Tactics Lens of a fight (@d20/ui/stage/tactics, apps/desktop/src/tactics-layer.tsx) on the game's own
// stage, in five moments of Covert Cargo's Battle on the Boat. The parts and the numbers are the game's: this page
// only sets the moment. No Convex and no model.
//
//   /dev/combat-awareness?scene=fresh|spent|mark|melee|cover
//   &select=focus   -> opens with the scene's target chosen      &lens=1 -> opens with the lens up
//   &chrome=0       -> without the page's own switcher, for screenshots
//
// Gated to development: notFound() elsewhere.

import { notFound } from "next/navigation"
import { isDev } from "@/lib/auth-utils"
import { boatCast } from "./cast"
import { CombatLab } from "./combat-lab"

export default async function CombatAwarenessPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (!isDev()) notFound()
  const [{ view, cast }, params] = await Promise.all([boatCast(), searchParams])
  return <CombatLab view={view} cast={cast} params={params} />
}
