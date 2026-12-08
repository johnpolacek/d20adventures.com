import { existsSync, readdirSync, statSync } from "node:fs"
import { join, relative } from "node:path"
import { fileURLToPath } from "node:url"
import type { StoryBeat } from "@d20/gm-core/story/beats"
import { readSave, type Round, roundsOf } from "./scene-judge"

// Rounds drawn from saved playthroughs, kept whole enough to read and to judge again: the beats and who is who, with no
// sheets. The failure sample and the judge's labeled rounds are both made of these, so they stand without the save.

export const desktop = fileURLToPath(new URL("..", import.meta.url))
const logs = join(desktop, ".logs")

export type Kind = "combat" | "social" | "exploration"
export type SampledRound = {
  id: string
  adventure: string
  // The save it came from, from apps/desktop. Under .logs, so it may be gone later: the round itself is kept here.
  save: string
  order: number
  encounterId: string
  sceneRound?: number
  kind: Kind
  story: StoryBeat[]
  characters: { id: string; name: string; type: string; controlledBy?: string }[]
  // The round before in the same scene, for the judge's context.
  before?: StoryBeat[]
  // The authored scene as it stood when the round was kept, for the judge to hold it to.
  scene?: string
}

// A round's kind: a fight where anyone attacks, talk where an NPC speaks, exploration otherwise.
export function kindOf(round: Round): Kind {
  if (round.story.some((beat) => beat.kind === "roll" && "attack" in beat && beat.attack)) return "combat"
  const npcs = new Set(round.characters.filter((c) => c.type === "npc").map((c) => c.id))
  if (round.story.some((beat) => beat.kind === "line" && npcs.has(beat.speaker))) return "social"
  return "exploration"
}

export function slim(round: Round, adventure: string, save: string): SampledRound {
  return {
    id: `${save.replace(/^\.logs\//, "").replace(/\/adventure\.sqlite$/, "")}#${round.order}`,
    adventure,
    save,
    order: round.order,
    encounterId: round.encounterId,
    ...(round.sceneRound ? { sceneRound: round.sceneRound } : {}),
    kind: kindOf(round),
    story: round.story,
    ...(round.before ? { before: round.before } : {}),
    characters: round.characters.map((c) => {
      const by = "controlledBy" in c ? c.controlledBy : undefined
      return { id: c.id, name: c.name, type: c.type, ...(by ? { controlledBy: String(by) } : {}) }
    }),
  }
}

// The round as scene-judge.ts reads it.
export const asRound = (r: SampledRound): Round => ({ order: r.order, encounterId: r.encounterId, sceneRound: r.sceneRound, story: r.story, characters: r.characters as Round["characters"], ...(r.before ? { before: r.before } : {}), ...(r.scene ? { scene: r.scene } : {}) })

/** Every save under .logs written since `since`, with its adventure. */
export function savesSince(since: Date): { path: string; adventure: string }[] {
  const out: { path: string; adventure: string }[] = []
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name)
      const stat = statSync(path)
      if (stat.isDirectory()) walk(path)
      else if (name === "adventure.sqlite" && stat.mtime >= since) {
        try {
          out.push({ path: relative(desktop, path), adventure: readSave(path).adventure.planId })
        } catch {}
      }
    }
  }
  if (existsSync(logs)) walk(logs)
  return out.sort((a, b) => a.path.localeCompare(b.path))
}

/** A save's rounds with something the GM told, slimmed. A round of only an authored intro has nothing to read. */
export function roundsIn(save: string): SampledRound[] {
  const read = readSave(join(desktop, save))
  return roundsOf(read)
    .filter((r) => r.story.some((beat) => beat.by.step !== "intro"))
    .map((r) => slim(r, read.adventure.planId, save))
}

// A seeded shuffle, so a sample can be drawn again.
export function shuffle<T>(items: T[], seed: number): T[] {
  let a = seed >>> 0
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/** `per` rounds of each adventure, spread over the three kinds and at most `perSave` from one save. */
export function stratified(rounds: SampledRound[], adventures: string[], per: number, seed: number, perSave = 2): SampledRound[] {
  const picked: SampledRound[] = []
  for (const adventure of adventures) {
    const pool = shuffle(
      rounds.filter((r) => r.adventure === adventure),
      seed
    )
    const fromSave = new Map<string, number>()
    const take: SampledRound[] = []
    const room = (r: SampledRound) => (fromSave.get(r.save) ?? 0) < perSave && !take.includes(r)
    const add = (r: SampledRound) => {
      take.push(r)
      fromSave.set(r.save, (fromSave.get(r.save) ?? 0) + 1)
    }
    const kinds: Kind[] = ["combat", "social", "exploration"]
    // A third of each kind first, then whatever is left.
    for (const kind of kinds) for (const r of pool.filter((x) => x.kind === kind)) if (take.filter((t) => t.kind === kind).length < Math.ceil(per / 3) && take.length < per && room(r)) add(r)
    for (const r of pool) if (take.length < per && room(r)) add(r)
    for (const r of pool) if (take.length < per && !take.includes(r)) add(r)
    picked.push(...take)
  }
  return picked
}
