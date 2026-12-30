import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { type Drift, floorOf } from "@d20/gm-core/sheet/drift"
import { floorFromMetres } from "@d20/gm-core/sheet/placement"
import { joinPlan, parseEncounterPlan, parseSetPlan } from "@d20/stage/spec/plan"
import { stageRoots } from "./scenes-node"

/** Direct `plans/` directories (each with `encounters/` and `sets/`) for internal eval/bench adventures. */
export const planRoots: string[] = []

function findSetPlan(plansDirs: readonly string[], setId: string) {
  const fileName = `${setId.replace("/", "-")}.json`
  for (const plans of plansDirs) {
    const setFile = join(plans, "sets", fileName)
    if (existsSync(setFile)) return parseSetPlan(JSON.parse(readFileSync(setFile, "utf8")))
  }
  return undefined
}

/** The floor a turn is played on: its encounter's, with a boat that cast off as far away as it is by then. */
export const floorAt = (turn: { encounterId: string; drift?: Drift }) => floorOf({ floor: encounterFloor }, turn)

// An encounter's floor in the engine's feet, from the plan generated from its 3D set, as the adventure's package
// carries it (stage/plans), a creator's first. Undefined when no package has a plan for it.
export const encounterFloor = async (encounterId: string) => {
  const plansDirs: string[] = []
  for (const root of [...stageRoots].reverse()) {
    for (const id of existsSync(root) ? readdirSync(root) : []) {
      plansDirs.push(join(root, id, "stage/plans"))
    }
  }
  for (const plans of [...planRoots].reverse()) {
    plansDirs.push(plans)
  }
  for (const plans of plansDirs) {
    const file = join(plans, "encounters", `${encounterId}.json`)
    if (!existsSync(file)) continue
    const encounter = parseEncounterPlan(JSON.parse(readFileSync(file, "utf8")))
    // Check the encounter's own plans dir first, then fall back to shared/other plan dirs (for hybrid v1+v2 sets).
    const set = findSetPlan([plans, ...plansDirs], encounter.set)
    if (!set) throw new Error(`floor plan ${encounterId} names unknown set ${encounter.set}`)
    return floorFromMetres(joinPlan(encounter, set))
  }
  return undefined
}
