import { emptyHazardState, type HazardRuntimeState, type TrapStatus } from "../sheet/hazards-state"

// A lit fuse is a visible trap. Keep the floor's fire patch in sync even
// when the round no longer repeats the scene fact, or a later save is loaded.
export function settleFuse(encounter: string, state: HazardRuntimeState | undefined, facts: readonly { id: string }[]) {
  if (encounter !== "into-the-catacombs") return state
  const key = encounter + ":fire-patch"
  const current = state?.traps?.[key]
  if (current === "disarmed" || current === "sprung") return state
  const has = (id: string) => facts.some(f => f.id === id)
  const status: TrapStatus | undefined = has("powder-blast") ? "sprung" : has("fuse-out") ? "disarmed" : has("fuse-burning") ? "detected" : undefined
  if (!status || status === current) return state
  return { ...(state ?? emptyHazardState()), traps: { ...state?.traps, [key]: status } }
}

// A turn can be replayed long after a room was searched. Store only visible
// changes in this encounter, never the adventure's undiscovered hazards.
export function roomChanges(encounter: string, state?: Partial<HazardRuntimeState>, from?: string) {
  // The finale starts with the previous scene’s closing paragraphs. An unlock
  // and departure can share a round. Leave the earlier turn’s snapshot intact.
  if (from === "well-met" && encounter === "the-fortune-teller") encounter = from
  if (from === "the-crate" && (encounter === "return-to-the-city" || encounter === "the-end")) encounter = from
  if (encounter === "mystery-cargo") {
    const lock = state?.locks?.["mystery-cargo:chained-crate-padlock"]
    return lock && lock !== "locked" ? { roomChanges: ["chained-crate-padlock:" + lock] } : {}
  }
  if (encounter === "into-the-catacombs") {
    const trap = state?.traps?.[encounter + ":fire-patch"]
    if (!trap || trap === "hidden") return {}
    return { roomChanges: [trap === "disarmed" ? "fuse-out" : trap === "sprung" ? "powder-blast" : "fuse-burning"] }
  }
  if (encounter === "through-the-labyrinth" || encounter === "the-sealed-door") {
    const id = encounter === "through-the-labyrinth" ? "shifting-tunnel-fork" : "ley-line-seal"
    const progress = state?.puzzles?.[encounter + ":" + id]
    return progress && progress.status !== "unsolved" ? { roomChanges: [id + ":" + progress.status] } : {}
  }
  if (encounter !== "well-met" && encounter !== "the-crate" && encounter !== "kordavos-watchhouse-cell" && encounter !== "the-wine-cellar" && encounter !== "thaddeus-blackthorns-private-chambers") return {}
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
