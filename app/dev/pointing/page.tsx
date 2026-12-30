// Dev-only: moving by pointing (apps/desktop/src/step-layer.tsx) on the play screen, in Covert Cargo's Battle on the
// Boat. A click is worked out and taken by the engine's own rules here in the page, dice and all, so walks, leaps at the
// tug's windows and sneaking can be tried with no Convex and no model. Drift a Round cuts the tug's line, and after that
// takes her a round farther down the river.
//
//   /dev/pointing?hero=poppen|thalbern|lyra&mode=fight|free
//   &at=x,z   -> the hero stands at that point of the set, in metres
//
// Gated to development: notFound() elsewhere.

import { notFound } from "next/navigation"
import { isDev } from "@/lib/auth-utils"
import { loadLocalWikiAdventureRuntime } from "@/lib/wiki-adventures/local-runtime"
import { boatCast } from "../combat-awareness/cast"
import { PointingPlay } from "./pointing-play"

export default async function PointingPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (!isDev()) notFound()
  const [{ view, cast }, { hero = "poppen", mode, at }] = await Promise.all([boatCast(), searchParams])
  const spot = at?.split(",").map(Number)
  const { drift } = loadLocalWikiAdventureRuntime("realm-of-myr", "covert-cargo").artifacts.encounters[view.encounterId]
  return <PointingPlay view={view} rule={drift} cast={cast} hero={hero} fight={mode !== "free"} at={spot?.length === 2 && spot.every(Number.isFinite) ? [spot[0], spot[1]] : undefined} />
}
