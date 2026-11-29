// Pure hosted 3D hero figure contract, stock shelf catalog, and upload validation helpers.
// Zero-import and ES2021-safe so Convex (relative import), Next/server, desktop runtime,
// and stage code share one source of truth.

export type HeroFigureKind = "stock" | "variant" | "custom"

export const FIGURE_JOB_MODES = ["variant", "sculpt"] as const
export type FigureJobMode = (typeof FIGURE_JOB_MODES)[number]
export const isFigureJobMode = (value: unknown): value is FigureJobMode =>
  typeof value === "string" && (FIGURE_JOB_MODES as readonly string[]).includes(value)

export const FIGURE_JOB_MAKERS = ["lowpoly", "hi3d"] as const
export type FigureJobMaker = (typeof FIGURE_JOB_MAKERS)[number]
export const isFigureJobMaker = (value: unknown): value is FigureJobMaker =>
  typeof value === "string" && (FIGURE_JOB_MAKERS as readonly string[]).includes(value)

/** Host-requested background 3D figure build job parameters. */
export type FigureJobRequest = {
  mode: FigureJobMode
  /** For `variant` mode: base stock 3D figure id to recolor / face-project. */
  baseId?: string
  /** For `sculpt` mode: Hyper3D Low Poly (~$0.40) or Hi3D v3.0 (~$2.30). */
  maker?: FigureJobMaker
  /** Optional outfit/palette note passed by the host. */
  recolor?: string
}

/** Detected local 3D figure tooling on the host's machine. */
export type HostFigureCapabilities = {
  stock: true
  blender: { available: boolean; path?: string }
  painter: { available: boolean; provider?: "grok" | "codex" }
  fal: { configured: boolean }
  /** True when the host can run $0 Blender recolor + face variants. */
  variant: boolean
  /** True when the host can run full fal + Blender 3D sculpts. */
  sculpt: boolean
}

export type HeroFigureMotion = {
  idle?: string
  walk?: string
  hit?: string
  fall?: string
  moves?: Record<string, string>
  lands?: Record<string, number>
  gaits?: Record<string, { clip: string; speed: number }>
}

/** A 3D figure assigned to a player's hero (stock shelf figure, $0 Blender variant, or host-sculpted custom model). */
export type HeroFigureRef = {
  kind: HeroFigureKind
  /** Folder path with no trailing slash: `/asset-library/characters/<id>`, `/shelf/<owner>/figures/<name>`, or `/hero-figures/<userId>/<heroId>/<hash>`. */
  folder: string
  label?: string
  baseId?: string
  generator?: string
  height?: number
  /** Optional motion override; omitted uses the figure's own `figure.json` motion. */
  motion?: HeroFigureMotion
  hash: string
}

export const HERO_FIGURE_FILES = ["lod0.glb", "lod1.glb", "figure.json", "thumb.webp"] as const
export type HeroFigureFile = (typeof HERO_FIGURE_FILES)[number]

export const HERO_FIGURE_FILE_RULES: Record<HeroFigureFile, { contentType: string; maxBytes: number; required: boolean }> = {
  "lod0.glb": { contentType: "model/gltf-binary", maxBytes: 32 * 1024 * 1024, required: true },
  "lod1.glb": { contentType: "model/gltf-binary", maxBytes: 12 * 1024 * 1024, required: true },
  "figure.json": { contentType: "application/json", maxBytes: 64 * 1024, required: true },
  "thumb.webp": { contentType: "image/webp", maxBytes: 1024 * 1024, required: false },
}

export const isHeroFigureFile = (value: unknown): value is HeroFigureFile =>
  typeof value === "string" && (HERO_FIGURE_FILES as readonly string[]).includes(value)

export const isHeroFigureKind = (value: unknown): value is HeroFigureKind =>
  value === "stock" || value === "variant" || value === "custom"

const SAFE_SEGMENT = /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/
const SAFE_HASH = /^[a-z0-9][a-z0-9_-]{2,63}$/
const SAFE_FOLDER = /^\/(asset-library\/characters\/[a-z0-9][a-z0-9-]{0,63}|shelf\/[a-z0-9][a-z0-9-]{0,63}\/figures\/[a-z0-9][a-z0-9-]{0,63}|hero-figures\/[A-Za-z0-9_-]{1,80}\/[A-Za-z0-9_-]{1,80}\/[a-z0-9][a-z0-9_-]{2,63})$/

export const isSafeFigureFolder = (folder: unknown): folder is string =>
  typeof folder === "string" && !folder.includes("..") && SAFE_FOLDER.test(folder)

export const isSafeFigureHash = (hash: unknown): hash is string =>
  typeof hash === "string" && SAFE_HASH.test(hash)

/** Canonical public path for a host-uploaded custom or variant hero figure (no trailing slash). */
export function heroFigureFolder(userId: string, heroId: string, hash: string): string {
  if (!SAFE_SEGMENT.test(userId) || !SAFE_SEGMENT.test(heroId) || !SAFE_HASH.test(hash)) {
    throw new Error("Invalid hero figure path segment.")
  }
  return `/hero-figures/${userId}/${heroId}/${hash}`
}

/** Validates and normalizes an untrusted HeroFigureRef (e.g. read from an S3 character sheet or client request). */
export function parseHeroFigureRef(value: unknown): HeroFigureRef | null {
  if (!value || typeof value !== "object") return null
  const v = value as Record<string, unknown>
  if (!isHeroFigureKind(v.kind) || !isSafeFigureFolder(v.folder) || !isSafeFigureHash(v.hash)) return null
  const label = typeof v.label === "string" && v.label.trim() ? v.label.trim().slice(0, 80) : undefined
  const baseId = typeof v.baseId === "string" && /^[a-z0-9][a-z0-9-]{0,63}$/.test(v.baseId) ? v.baseId : undefined
  const generator = typeof v.generator === "string" && v.generator.trim() ? v.generator.trim().slice(0, 80) : undefined
  const height = typeof v.height === "number" && Number.isFinite(v.height) && v.height >= 0.4 && v.height <= 3.5 ? v.height : undefined
  return {
    kind: v.kind,
    folder: v.folder,
    ...(label ? { label } : {}),
    ...(baseId ? { baseId } : {}),
    ...(generator ? { generator } : {}),
    ...(height !== undefined ? { height } : {}),
    hash: v.hash,
  }
}

export type Stock3DFigure = {
  id: string
  name: string
  role: string
  race: string
  build: "a" | "b"
  archetypes: readonly string[]
  height: number
  folder: string
  thumb: string
}

const stock = (
  id: string,
  name: string,
  role: string,
  race: string,
  build: "a" | "b",
  archetypes: readonly string[],
  height: number
): Stock3DFigure => ({
  id,
  name,
  role,
  race,
  build,
  archetypes,
  height,
  folder: `/asset-library/characters/${id}`,
  thumb: `/asset-library/characters/${id}/thumb.webp`,
})

/** Published humanoid 3D figures on the shared shelf that a host can assign to any joining hero at $0. */
export const STOCK_3D_FIGURES: readonly Stock3DFigure[] = [
  stock("thalbern-hi3d", "Thalbern", "Human Ranger", "Human", "a", ["Ranger", "Fighter", "Rogue", "Druid"], 1.82),
  stock("lyra-hi3d", "Lyra", "Human Arcanist", "Human", "b", ["Wizard", "Sorcerer", "Warlock", "Bard"], 1.7),
  stock("milos", "Milos", "Human Cleric", "Human", "a", ["Cleric", "Paladin", "Wizard"], 1.8),
  stock("sister-mira", "Sister Mira", "Human Cleric", "Human", "b", ["Cleric", "Paladin", "Druid"], 1.7),
  stock("garlan", "Garlan", "Human Fighter", "Human", "a", ["Fighter", "Paladin", "Barbarian"], 1.94),
  stock("reinhard-jerkin", "Reinhard", "Human Bruiser", "Human", "a", ["Barbarian", "Fighter", "Monk"], 1.92),
  stock("silas", "Silas", "Human Rogue", "Human", "a", ["Rogue", "Bard", "Warlock"], 1.78),
  stock("caravan-guard-a", "Guard (M)", "Human Guard", "Human", "a", ["Fighter", "Paladin", "Ranger"], 1.82),
  stock("caravan-guard-b", "Guard (F)", "Human Guard", "Human", "b", ["Fighter", "Ranger", "Rogue", "Paladin"], 1.72),
  stock("dmitri-kaftan", "Dmitri", "Human Scholar", "Human", "a", ["Wizard", "Bard", "Sorcerer", "Warlock"], 1.8),
  stock("teamster-tunic", "Traveller", "Human Traveller", "Human", "a", ["Monk", "Druid", "Ranger", "Fighter"], 1.76),
  stock("elf-fighter", "Elven Fighter", "Elf Fighter", "Elf", "a", ["Fighter", "Paladin", "Ranger"], 1.88),
  stock("aelar", "Aelar", "Elf Operative", "Elf", "a", ["Rogue", "Bard", "Ranger", "Wizard"], 1.86),
  stock("elf-archer", "Elven Archer", "Elf Archer", "Elf", "b", ["Ranger", "Rogue", "Fighter"], 1.8),
  stock("wollandora-rodin", "Wollandora", "Elf Druid", "Elf", "b", ["Druid", "Wizard", "Sorcerer", "Cleric", "Warlock"], 1.86),
  stock("elaraen", "Elaraen", "Half-Elf Bard", "Half-Elf", "a", ["Bard", "Rogue", "Wizard", "Sorcerer", "Ranger"], 1.8),
  stock("branka", "Branka", "Dwarf Fighter", "Dwarf", "b", ["Fighter", "Paladin", "Barbarian", "Cleric"], 1.38),
  stock("borina", "Borina", "Dwarf Mystic", "Dwarf", "b", ["Cleric", "Wizard", "Druid", "Bard", "Sorcerer"], 1.28),
  stock("poppen-hi3d-bright", "Poppen", "Halfling Rogue", "Halfling", "a", ["Rogue", "Bard", "Ranger", "Fighter", "Wizard"], 1.06),
]

export const STOCK_3D_BY_ID: Record<string, Stock3DFigure> = Object.fromEntries(STOCK_3D_FIGURES.map((f) => [f.id, f]))

const RACE_ALIAS: Record<string, string> = {
  asterian: "human",
  valkaran: "human",
  gnome: "halfling",
  "half-orc": "human",
}

const FEMININE = /\b(female|woman|girl|she|her)\b/i

function normalizeRace(race?: string): string {
  const r = (race ?? "human").trim().toLowerCase()
  return RACE_ALIAS[r] ?? r
}

/** Converts a stock 3D figure catalog entry into a persisted HeroFigureRef. */
export function stockFigureRef(figure: Stock3DFigure): HeroFigureRef {
  return {
    kind: "stock",
    folder: figure.folder,
    label: figure.name,
    baseId: figure.id,
    height: figure.height,
    hash: figure.id,
  }
}

/** Picks the best-matching stock 3D figure for a hero by species, build/gender, and class/archetype. */
export function matchStock3DFigure(hero: { race?: string; gender?: string; archetype?: string }): Stock3DFigure {
  const wantRace = normalizeRace(hero.race)
  const wantBuild: "a" | "b" = FEMININE.test(hero.gender ?? "") ? "b" : "a"
  const wantClass = (hero.archetype ?? "").trim().toLowerCase()
  let best = STOCK_3D_FIGURES[0]
  let bestScore = -1
  for (const fig of STOCK_3D_FIGURES) {
    const figRace = fig.race.toLowerCase()
    let score = 0
    if (figRace === wantRace) score += 100
    else if (wantRace === "half-elf" && (figRace === "elf" || figRace === "human")) score += 60
    else if (figRace === "half-elf" && (wantRace === "elf" || wantRace === "human")) score += 50
    else if (wantRace === "halfling" && figRace === "dwarf") score += 20
    if (fig.build === wantBuild) score += 25
    if (wantClass && fig.archetypes.some((a) => a.toLowerCase() === wantClass)) score += 15
    if (score > bestScore) {
      best = fig
      bestScore = score
    }
  }
  return best
}

/** Returns stock 3D figures sorted with the closest matches for this hero first. */
export function rankStock3DFigures(hero: { race?: string; gender?: string; archetype?: string }): Stock3DFigure[] {
  const wantRace = normalizeRace(hero.race)
  const wantBuild: "a" | "b" = FEMININE.test(hero.gender ?? "") ? "b" : "a"
  const wantClass = (hero.archetype ?? "").trim().toLowerCase()
  const scoreOf = (fig: Stock3DFigure) => {
    const figRace = fig.race.toLowerCase()
    let score = 0
    if (figRace === wantRace) score += 100
    else if (wantRace === "half-elf" && (figRace === "elf" || figRace === "human")) score += 60
    if (fig.build === wantBuild) score += 25
    if (wantClass && fig.archetypes.some((a) => a.toLowerCase() === wantClass)) score += 15
    return score
  }
  return [...STOCK_3D_FIGURES].sort((a, b) => scoreOf(b) - scoreOf(a))
}
