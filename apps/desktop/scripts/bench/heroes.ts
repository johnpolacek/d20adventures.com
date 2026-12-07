import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import type { Character } from "@d20/gm-core/types/character"

export type ProbeHero = Extract<Character, { type: "pc" }>

const here = fileURLToPath(new URL(".", import.meta.url))
export const BENCH_HEROES_DIR = resolve(here, "heroes")
const adventuresDir = resolve(here, "../../../../content/settings/realm-of-myr/adventures")

/** Loads a bench hero fixture when present, otherwise falls back to the adventure's premade hero file. */
export function loadProbeHero(adventure: string, heroId: string): ProbeHero {
  const benchPath = join(BENCH_HEROES_DIR, `${heroId}.json`)
  const path = existsSync(benchPath) ? benchPath : join(adventuresDir, adventure, "characters", `${heroId}.json`)
  return JSON.parse(readFileSync(path, "utf8")) as ProbeHero
}

/** Loads every reusable bench hero fixture under `apps/desktop/scripts/bench/heroes/`. */
export function loadBenchHeroes(): ProbeHero[] {
  if (!existsSync(BENCH_HEROES_DIR)) return []
  return readdirSync(BENCH_HEROES_DIR)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => JSON.parse(readFileSync(join(BENCH_HEROES_DIR, f), "utf8")) as ProbeHero)
}
