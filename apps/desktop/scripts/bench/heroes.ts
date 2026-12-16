import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import type { Character } from "@d20/gm-core/types/character"

export type ProbeHero = Extract<Character, { type: "pc" }>

const here = fileURLToPath(new URL(".", import.meta.url))
export const BENCH_HEROES_DIR = resolve(here, "heroes")
const settingsDir = resolve(here, "../../../../content/settings")

function adventureHeroPath(adventure: string, heroId: string): string {
  const defaultPath = join(settingsDir, "realm-of-myr/adventures", adventure, "characters", `${heroId}.json`)
  if (existsSync(defaultPath)) return defaultPath
  if (existsSync(settingsDir)) {
    for (const entry of readdirSync(settingsDir, { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.name.startsWith(".")) continue
      const candidate = join(settingsDir, entry.name, "adventures", adventure, "characters", `${heroId}.json`)
      if (existsSync(candidate)) return candidate
    }
  }
  return defaultPath
}

/** Loads a bench hero fixture when present, otherwise falls back to the adventure's premade hero file. */
export function loadProbeHero(adventure: string, heroId: string): ProbeHero {
  const benchPath = join(BENCH_HEROES_DIR, `${heroId}.json`)
  const path = existsSync(benchPath) ? benchPath : adventureHeroPath(adventure, heroId)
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
