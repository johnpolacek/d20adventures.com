import type { RuntimeEncounter } from "@d20/gm-core/wiki-adventures/types"

// A skirmish is a battle that belongs to no story, for testing combat and for filming it. Each is one encounter of the
// internal adventure “skirmishes” (content/settings/realm-of-myr/adventures/skirmishes), staged as any other is
// (packages/stage/src/stagings/skirmishes), with its heroes, their level and the road there in drops.json. Internal keeps it off the
// site and out of the catalog, and only `pnpm drop` builds it in, so no shipped game holds one. plans/drop-in.md says
// how to add one.
export const SKIRMISHES = "skirmishes"

type Stage = {
  scenes: Record<string, { staging: string; party?: string[]; spare?: unknown[]; score?: string }>
  stagings: Record<string, { cast?: { id: string }[] }>
  figures: Record<string, string>
}

/** What keeps an encounter from being played as a skirmish, in words. None when it is ready. */
export function skirmishProblems(encounter: RuntimeEncounter, stage: Stage): string[] {
  const problems: string[] = []
  if (encounter.mode !== "combat") problems.push("does not open in combat")
  if (!encounter.npcRefs.length) problems.push("has no foes")
  if (!encounter.sections.intro?.trim()) problems.push("has no intro")
  const scene = stage.scenes[encounter.id]
  const cast = scene && stage.stagings[scene.staging]?.cast
  if (!scene || !cast) return [...problems, "has no staging"]
  if (!scene.party?.length) problems.push("has no places for heroes")
  if (!scene.score) problems.push("names no battle music")
  const staged = new Set(cast.map((c) => c.id))
  for (const { id } of encounter.npcRefs) if (!staged.has(id)) problems.push(`does not stage ${id}`)
  for (const id of scene.party ?? []) if (!staged.has(id)) problems.push(`does not stage ${id}`)
  for (const id of staged) if (!stage.figures[id]) problems.push(`has no figure for ${id}`)
  return problems
}
