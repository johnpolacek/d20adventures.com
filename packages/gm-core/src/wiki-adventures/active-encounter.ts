import { allCameBy } from "../story/leaving"
import { activeVariants, evaluateCondition, type WorldState } from "../story/world-state"
import type { RuntimeArtifacts, RuntimeEncounter } from "./types"

// Locks attached to absent objects and pockets whose world condition is unmet are removed cleanly.
// Keep hidden (undiscovered) objects eligible. Only world conditions remove them.
export function activeEncounter(encounter: RuntimeEncounter, world?: Partial<WorldState>): RuntimeEncounter {
  if (!encounter) return encounter
  const locks = encounter.locks?.length
    ? encounter.locks.filter((lock) => {
        const spot = lock.hotspotId && encounter.hotspots?.find((h) => h.id === lock.hotspotId)
        return !spot || evaluateCondition(world, spot.requires)
      })
    : encounter.locks
  const pockets = encounter.pockets?.length
    ? encounter.pockets.filter((pocket) => evaluateCondition(world, pocket.requires))
    : encounter.pockets
  const locksChanged = locks !== encounter.locks && locks?.length !== encounter.locks?.length
  const pocketsChanged = pockets !== encounter.pockets && pockets?.length !== encounter.pockets?.length
  if (!locksChanged && !pocketsChanged) return encounter
  return {
    ...encounter,
    ...(locksChanged ? { locks } : {}),
    ...(pocketsChanged ? { pockets } : {}),
  }
}

/** What an encounter opens on: its own intro, or the opening a variant puts in its place. */
export function openingOf(encounter: Pick<RuntimeEncounter, "sections" | "variants"> | undefined, world?: Partial<WorldState>): string | undefined {
  return activeVariants(world, encounter?.variants).matched.find((variant) => variant.opening?.trim())?.opening ?? encounter?.sections.intro
}

// Select the opening before building the first floor, cast, journal or lobby preview. How the heroes of this party left
// the last adventure decides it where that is known, since some may be new and others may have gone their own way.
export function openingEncounter({ encounters, manifest }: RuntimeArtifacts, world: Partial<WorldState> | undefined, heroes: readonly string[]) {
  const alternate =
    world && Object.values(encounters).find((e) => e.startWhen && ((e.opensFor && allCameBy(e.opensFor, heroes, world)) ?? evaluateCondition(world, e.startWhen)))
  return alternate ?? encounters[manifest.startEncounterId]
}
