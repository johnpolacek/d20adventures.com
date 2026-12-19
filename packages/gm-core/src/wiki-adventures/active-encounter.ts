import { evaluateCondition, type WorldState } from "../story/world-state"
import type { RuntimeArtifacts, RuntimeEncounter } from "./types"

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

// Select the opening before building the first floor, cast, journal or lobby preview.
export function openingEncounter({ encounters, manifest }: RuntimeArtifacts, world?: Partial<WorldState>) {
  const alternate = world && Object.values(encounters).find(e => e.startWhen && evaluateCondition(world, e.startWhen))
  return alternate ?? encounters[manifest.startEncounterId]
}
