import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { floorPlanFor, setPlanFor } from "@d20/stage/plans/index"
import { type FloorPlan, joinPlan, parseEncounterPlan, parseSetPlan } from "@d20/stage/spec/plan"

const SETTINGS_ROOT = join(process.cwd(), "content", "settings")

/**
 * Resolves an encounter's FloorPlan from the compiled `@d20/stage` index first, then falls back
 * to v2 adventure-local plans (`content/settings/<setting>/adventures/<adventure>/stage/plans/`),
 * giving Rules Lab and future v2/custom adventures full web + desktop parity.
 */
export async function resolveFloorPlan(encounterId: string): Promise<FloorPlan | undefined> {
  const builtIn = await floorPlanFor(encounterId)
  if (builtIn) return builtIn
  if (!existsSync(SETTINGS_ROOT)) return undefined
  for (const setting of readdirSync(SETTINGS_ROOT)) {
    const advRoot = join(SETTINGS_ROOT, setting, "adventures")
    if (!existsSync(advRoot)) continue
    for (const adv of readdirSync(advRoot)) {
      const plansDir = join(advRoot, adv, "stage", "plans")
      const encFile = join(plansDir, "encounters", `${encounterId}.json`)
      if (!existsSync(encFile)) continue
      const encounter = parseEncounterPlan(JSON.parse(readFileSync(encFile, "utf8")))
      const setFile = join(plansDir, "sets", `${encounter.set.replaceAll("/", "-")}.json`)
      const set = existsSync(setFile)
        ? parseSetPlan(JSON.parse(readFileSync(setFile, "utf8")))
        : await setPlanFor(encounter.set)
      if (!set) continue
      return joinPlan(encounter, set)
    }
  }
  return undefined
}
