import type { HazardRuntimeState } from "../sheet/hazards-state"

// A turn can be replayed long after a room was searched. Store only visible
// changes in this encounter, never the adventure's undiscovered hazards.
export function roomChanges(encounter: string, state?: Partial<HazardRuntimeState>) {
  if (encounter !== "kordavos-watchhouse-cell" && encounter !== "the-wine-cellar" && encounter !== "thaddeus-blackthorns-private-chambers") return {}
  const changes: string[] = []
  const prefix = encounter + ":"
  for (const [key, found] of Object.entries(state?.secrets ?? {}))
    if (key.startsWith(prefix) && found === "found") changes.push(key.slice(prefix.length) + ":found")
  for (const [key, lock] of Object.entries(state?.locks ?? {}))
    if (key.startsWith(prefix) && lock !== "locked") changes.push(key.slice(prefix.length) + ":" + lock)
  for (const [key, trap] of Object.entries(state?.traps ?? {}))
    if (key.startsWith(prefix) && trap !== "hidden") changes.push(key.slice(prefix.length) + ":" + trap)
  for (const [key, prop] of Object.entries(state?.props ?? {})) {
    if (!key.startsWith(prefix)) continue
    for (const action of ["open", "looted", "read", "pulled", "destroyed"] as const)
      if (prop[action]) changes.push(key.slice(prefix.length) + ":" + action)
  }
  return changes.length ? { roomChanges: changes.sort() } : {}
}
