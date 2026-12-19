import { evaluateCondition, type WorldState } from "../story/world-state"
import type { RuntimeEncounter } from "./types"

// A lock attached to an absent object cannot be inspected, picked or opened with magic.
// Keep hidden (undiscovered) objects eligible. Only world conditions remove them.
export function activeEncounter(encounter: RuntimeEncounter, world?: Partial<WorldState>): RuntimeEncounter {
  if (!encounter?.locks?.length) return encounter
  const locks = encounter.locks.filter(lock => {
    const spot = lock.hotspotId && encounter.hotspots?.find(h => h.id === lock.hotspotId)
    return !spot || evaluateCondition(world, spot.requires)
  })
  return locks.length === encounter.locks.length ? encounter : { ...encounter, locks }
}
