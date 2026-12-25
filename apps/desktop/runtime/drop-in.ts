import { raisedTo } from "@d20/gm-core/sheet/milestone"
import { mergeWorldState, type WorldState } from "@d20/gm-core/story/world-state"
import type { TurnCharacter } from "@d20/gm-core/types/adventure"
import type { RuntimeArtifacts, RuntimeEncounter } from "@d20/gm-core/wiki-adventures/types"
import { z } from "zod"
import type { Pack } from "./game"

// Drop In: a new game that begins at any encounter, with heroes of any adventure, for testing and for recording play.
// After its first turn it is a normal game. `game` refuses it unless told it runs in a development build, so a player
// cannot skip a story. The terminal's way in is scripts/drop.ts.
export const dropInSchema = z.strictObject({
  encounter: z.string().max(100),
  // What happened before, as the adventure's own world flags.
  flags: z.record(z.string().max(100), z.union([z.string().max(200), z.number(), z.boolean()])).optional(),
  // A line or two the GM is told about the road here.
  story: z.string().trim().min(1).max(1200).optional(),
  // The heroes have not heard each other's names.
  strangers: z.boolean().optional(),
  // The level the heroes play at. Without it, the encounter's own, or the adventure's.
  level: z.number().int().min(1).max(20).optional(),
})
export type DropIn = z.infer<typeof dropInSchema>

export function dropInEncounter(artifacts: RuntimeArtifacts, { encounter }: DropIn): RuntimeEncounter {
  const found = Object.hasOwn(artifacts.encounters, encounter) ? artifacts.encounters[encounter] : undefined
  if (!found) throw new Error(`${artifacts.manifest.title} has no encounter “${encounter}”. It has ${Object.keys(artifacts.encounters).join(", ")}.`)
  return found
}

/** The world as it stands on arrival. A flag the adventure does not declare is a slip, so it is refused. */
export function dropInFlags(artifacts: RuntimeArtifacts, world: WorldState | undefined, { flags }: DropIn): WorldState | undefined {
  if (!flags) return world
  const declared = artifacts.manifest.worldFlags ?? {}
  for (const [id, value] of Object.entries(flags)) {
    const flag = Object.hasOwn(declared, id) ? declared[id] : undefined
    if (!flag) throw new Error(`${artifacts.manifest.title} has no world flag “${id}”.`)
    if (flag.type === "enum" ? !flag.values?.includes(String(value)) : typeof value !== flag.type)
      throw new Error(`The world flag “${id}” takes ${flag.type === "enum" ? flag.values?.join(", ") : `a ${flag.type}`}, not “${value}”.`)
  }
  return mergeWorldState(world, { flags })
}

/** The characters ready to play: every hero at the level of the scene, with no level left to choose first. */
export function dropInHeroes(characters: TurnCharacter[], { manifest }: RuntimeArtifacts, encounter: RuntimeEncounter, floor: { party: readonly unknown[]; spare: readonly unknown[] } | undefined, wanted?: number): TurnCharacter[] {
  const heroes = characters.filter((c) => c.type === "pc")
  // Only as many as the scene can stand: the app stages each hero in one of its places.
  const places = floor ? floor.party.length + floor.spare.length : heroes.length
  if (heroes.length > places) throw new Error(`${encounter.title} has places for ${places} ${places === 1 ? "hero" : "heroes"}.`)
  const level = wanted ?? Math.max(manifest.level ?? 1, encounter.level ?? 1)
  return characters.map((c) => {
    if (c.type !== "pc") return c
    // Raised as an AI companion is, by the choices that need no player.
    const raised = raisedTo({ ...c, controlledBy: "ai" as const }, level)
    return { ...raised, controlledBy: c.controlledBy } as TurnCharacter
  })
}

/** The pack with the road here in its premise, which every GM prompt carries. */
export function withRoad(pack: Pack, road: string | undefined): Pack {
  if (!road) return pack
  const { manifest } = pack.artifacts
  const premise = [manifest.premise?.trim(), `WHAT HAS HAPPENED SO FAR IN THIS ADVENTURE. It is settled fact, and every hero present lived it.\n\n${road}`].filter(Boolean).join("\n\n")
  return { ...pack, artifacts: { ...pack.artifacts, manifest: { ...manifest, premise } } }
}
