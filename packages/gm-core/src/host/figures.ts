// Pure hosted 3D hero figure contract, stock shelf catalog, and upload validation helpers.
// Zero-import and ES2021-safe so Convex (relative import), Next/server, desktop runtime,
// and stage code share one source of truth.

export type HeroFigureKind = "stock" | "variant" | "custom"

/** The portrait a guest's hero wears until the host paints theirs, at the same path on the site and in the app. */
export const HERO_SILHOUETTE = "/images/app/characters/silhouette.jpg"
/** Whether a sheet's image is a silhouette still waiting to be painted, the wide first one included. */
export const isHeroSilhouette = (image?: string) => image === HERO_SILHOUETTE || image === "/images/app/characters/default.png"

export const FIGURE_JOB_MODES = ["variant", "sheet", "sculpt"] as const
export type FigureJobMode = (typeof FIGURE_JOB_MODES)[number]
export const isFigureJobMode = (value: unknown): value is FigureJobMode =>
  typeof value === "string" && (FIGURE_JOB_MODES as readonly string[]).includes(value)

export const FIGURE_JOB_MAKERS = ["lowpoly", "hi3d"] as const
export type FigureJobMaker = (typeof FIGURE_JOB_MAKERS)[number]
export const isFigureJobMaker = (value: unknown): value is FigureJobMaker =>
  typeof value === "string" && (FIGURE_JOB_MAKERS as readonly string[]).includes(value)

/** Host-chosen cap on which 3D figure options seated players may use or request for their hero. */
export const FIGURE_POLICIES = ["none", "stock", "variant", "lowpoly", "hi3d"] as const
export type FigurePolicy = (typeof FIGURE_POLICIES)[number]
export const DEFAULT_FIGURE_POLICY: FigurePolicy = "stock"
/** Per-hero cap on player-initiated paid fal sculpts in one adventure (host can always override). */
export const MAX_PLAYER_SCULPTS_PER_HERO = 2

export const isFigurePolicy = (value: unknown): value is FigurePolicy =>
  typeof value === "string" && (FIGURE_POLICIES as readonly string[]).includes(value)

export const figurePolicyRank = (policy: FigurePolicy): number => FIGURE_POLICIES.indexOf(policy)
export const policyAllowsStock = (policy: FigurePolicy): boolean => figurePolicyRank(policy) >= 1
export const policyAllowsVariant = (policy: FigurePolicy): boolean => figurePolicyRank(policy) >= 2
export const policyAllowsSheet = (policy: FigurePolicy): boolean => figurePolicyRank(policy) >= 3
export const policyAllowsSculpt = (policy: FigurePolicy, maker: FigureJobMaker): boolean =>
  maker === "lowpoly" ? figurePolicyRank(policy) >= 3 : figurePolicyRank(policy) >= 4

// What hosts and players read. Cost is per hero. Stock and variant read as one choice, Pick a Figure: the variant
// recolor rides along wherever Blender is installed.
export const FIGURE_POLICY_META: Record<
  FigurePolicy,
  { label: string; shortLabel: string; cost: string; summary: string; needs?: "blender" | "fal" }
> = {
  none: { label: "2D Only", shortLabel: "2D Only", cost: "$0", summary: "Heroes stand as flat cards, with no 3D figures." },
  stock: { label: "Pick a Figure", shortLabel: "Pick a Figure", cost: "$0", summary: "Each player picks a 3D figure from the shelf." },
  variant: {
    label: "Pick a Figure",
    shortLabel: "Pick a Figure",
    cost: "$0",
    summary: "Each player picks a 3D figure from the shelf, recolored to suit their hero.",
    needs: "blender",
  },
  lowpoly: {
    label: "Fast Render",
    shortLabel: "Fast Render",
    cost: "~$0.40",
    summary: "A quick 3D figure made from each player's description, paid from your fal account.",
    needs: "fal",
  },
  hi3d: {
    label: "Game Ready",
    shortLabel: "Game Ready",
    cost: "~$2.30",
    summary: "A detailed 3D figure made from each player's description, paid from your fal account.",
    needs: "fal",
  },
}


/** Host-chosen portrait for guests' heroes: their stock figure's, or one the host's image CLI paints once they join. */
export const PORTRAIT_POLICIES = ["stock", "paint"] as const
export type PortraitPolicy = (typeof PORTRAIT_POLICIES)[number]
// Unset, guests' heroes are painted, as every hosted table did before hosts could choose.
export const DEFAULT_PORTRAIT_POLICY: PortraitPolicy = "paint"
export const isPortraitPolicy = (value: unknown): value is PortraitPolicy =>
  typeof value === "string" && (PORTRAIT_POLICIES as readonly string[]).includes(value)

export const PORTRAIT_POLICY_META: Record<PortraitPolicy, { shortLabel: string; summary: string }> = {
  stock: { shortLabel: "Stock", summary: "Heroes wear the portrait of the stock figure they stand as." },
  paint: { shortLabel: "Painted", summary: "Your Grok or Codex paints each guest's hero after they join." },
}

/** How many times a guest may have their hero painted again at one table, as the host sets it. Each spends the host's image credits. */
export const PORTRAIT_REPAINT_CHOICES = [0, 1, 2, 3] as const
// Unset, as for a table hosted before hosts could choose.
export const DEFAULT_PORTRAIT_REPAINTS = 2
export const isPortraitRepaints = (value: unknown): value is number =>
  typeof value === "number" && (PORTRAIT_REPAINT_CHOICES as readonly number[]).includes(value)

export const portraitSupportedBy = (policy: PortraitPolicy, caps?: HostFigureCapabilities | null): boolean =>
  policy === "stock" || Boolean(caps?.painter.available)

/** What a player making a hero for a hosted table is told about the art their hero will get. */
export function playerArtNote(portrait: PortraitPolicy, figure: FigurePolicy): string[] {
  const made = [portrait === "paint" && "a portrait", (figure === "lowpoly" || figure === "hi3d") && "a 3D figure"].filter(Boolean)
  const pick = figure === "stock" || figure === "variant" ? "pick a 3D figure" : ""
  if (!made.length && !pick) return ["This table plays with stock portraits and 2D standees."]
  const create = made.length ? `create ${made.join(" and ")} from your character description` : ""
  return [`After you have joined the adventure, you will be able to ${[create, pick].filter(Boolean).join(" and ")}.`]
}

/** Highest 3D policy this host machine can actually execute given its installed tools. */
export function maxPolicyForCapabilities(caps?: HostFigureCapabilities | null): FigurePolicy {
  if (caps?.sculpt) return "hi3d"
  if (caps?.variant) return "variant"
  return "stock"
}

export function policySupportedBy(policy: FigurePolicy, caps?: HostFigureCapabilities | null): boolean {
  if (policy === "none" || policy === "stock") return true
  if (policy === "variant") return Boolean(caps?.variant)
  return Boolean(caps?.sculpt)
}

export const FIGURE_SHEET_FILES = ["sheet.png", "front.png", "back.png"] as const
export type FigureSheetFile = (typeof FIGURE_SHEET_FILES)[number]
export const FIGURE_SHEET_MAX_BYTES = 10 * 1024 * 1024
export const isFigureSheetFile = (value: unknown): value is FigureSheetFile =>
  typeof value === "string" && (FIGURE_SHEET_FILES as readonly string[]).includes(value)

/** An A-pose reference sheet preview uploaded by the host for visual review before spending fal 3D credits. */
export type FigureSheetPreview = {
  sheet: string
  front: string
  back: string
  hash: string
}

/** A recent or active figure build job shown to players and hosts in the lobby. */
export type LobbyFigureJob = {
  id: string
  characterId?: string
  status: "queued" | "running" | "done" | "failed"
  mode?: FigureJobMode
  maker?: FigureJobMaker
  progress?: string
  error?: string
}

/** Hosted table 3D figure policy, assigned figures, A-pose previews, and live build jobs for the website lobby. */
export type LobbyFiguresState = {
  policy: FigurePolicy
  portrait: PortraitPolicy
  figures: Record<string, HeroFigureRef>
  sheets: Record<string, FigureSheetPreview>
  jobs: LobbyFigureJob[]
  /** Recent portrait paint jobs, newest first, so a player sees their portrait being painted. */
  paints?: LobbyPaintJob[]
  /** How many repaints the host allows each guest's hero, and how many each has had, by hero sheet id. */
  repaints?: { limit: number; used: Record<string, number> }
}

/** A guest's portrait being painted by the host's image CLI, as the lobby shows it. */
export type LobbyPaintJob = {
  id: string
  characterId?: string
  status: "queued" | "running" | "done" | "failed"
  error?: string
}

/** Host-requested background 3D figure build job parameters. */
export type FigureJobRequest = {
  mode: FigureJobMode
  /** For `variant` mode: base stock 3D figure id to recolor / face-project. */
  baseId?: string
  /** For `sculpt` mode: Hyper3D Low Poly (~$0.40) or Hi3D v3.0 (~$2.30). */
  maker?: FigureJobMaker
  /** Optional outfit/palette note passed by the host. */
  recolor?: string
  /** Optional approved A-pose sheet hash from a prior `sheet` preview job. */
  sheetHash?: string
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
  return resolveHeroFigureRef({
    kind: v.kind,
    folder: v.folder,
    ...(label ? { label } : {}),
    ...(baseId ? { baseId } : {}),
    ...(generator ? { generator } : {}),
    ...(height !== undefined ? { height } : {}),
    hash: v.hash,
  })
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
  stock("thalbern-hand-sculpt", "Thalbern", "Human Ranger", "Human", "a", ["Ranger", "Fighter", "Rogue", "Druid"], 1.82),
  stock("lyra-scholar", "Lyra", "Human Arcanist", "Human", "b", ["Wizard", "Sorcerer", "Warlock", "Bard"], 1.7),
  stock("milos-hi3d", "Milos", "Human Cleric", "Human", "a", ["Cleric", "Paladin", "Wizard"], 1.8),
  stock("sister-mira", "Sister Mira", "Human Cleric", "Human", "b", ["Cleric", "Paladin", "Druid"], 1.7),
  stock("garlan-hi3d", "Garlan", "Human Fighter", "Human", "a", ["Fighter", "Paladin", "Barbarian"], 1.94),
  stock("reinhard-jerkin", "Reinhard", "Human Bruiser", "Human", "a", ["Barbarian", "Fighter", "Monk"], 1.92),
  stock("silas", "Silas", "Human Rogue", "Human", "a", ["Rogue", "Bard", "Warlock"], 1.78),
  stock("caravan-guard-a", "Guard (M)", "Human Guard", "Human", "a", ["Fighter", "Paladin", "Ranger"], 1.82),
  stock("caravan-guard-b", "Guard (F)", "Human Guard", "Human", "b", ["Fighter", "Ranger", "Rogue", "Paladin"], 1.72),
  stock("dmitri-kaftan", "Dmitri", "Human Scholar", "Human", "a", ["Wizard", "Bard", "Sorcerer", "Warlock"], 1.8),
  stock("teamster-tunic", "Traveller", "Human Traveller", "Human", "a", ["Monk", "Druid", "Ranger", "Fighter"], 1.76),
  stock("elf-fighter", "Elven Fighter", "Elf Fighter", "Elf", "a", ["Fighter", "Paladin", "Ranger"], 1.88),
  stock("aelar", "Aelar", "Elf Operative", "Elf", "a", ["Rogue", "Bard", "Ranger", "Wizard"], 1.86),
  stock("elf-archer", "Elven Archer", "Elf Archer", "Elf", "b", ["Ranger", "Rogue", "Fighter"], 1.8),
  stock("wollandora-hi3d-polish", "Wollandora", "Elf Druid", "Elf", "b", ["Druid", "Wizard", "Sorcerer", "Cleric", "Warlock"], 1.86),
  stock("elaraen", "Elaraen", "Half-Elf Bard", "Half-Elf", "a", ["Bard", "Rogue", "Wizard", "Sorcerer", "Ranger"], 1.8),
  stock("branka-hi3d", "Branka", "Dwarf Fighter", "Dwarf", "b", ["Fighter", "Paladin", "Barbarian", "Cleric"], 1.38),
  stock("borina", "Borina", "Dwarf Mystic", "Dwarf", "b", ["Cleric", "Wizard", "Druid", "Bard", "Sorcerer"], 1.28),
  stock("poppen-hi3d-bright", "Poppen", "Halfling Rogue", "Halfling", "a", ["Rogue", "Bard", "Ranger", "Fighter", "Wizard"], 1.06),
  stock("dwarf-warden", "Torvald", "Dwarf Fighter", "Dwarf", "a", ["Fighter", "Paladin", "Barbarian", "Cleric"], 1.4),
  stock("halfling-wayfarer", "Tansy", "Halfling Rogue", "Halfling", "b", ["Rogue", "Bard", "Druid", "Wizard", "Sorcerer", "Ranger"], 0.98),
  stock("half-orc-brawler", "Grusk", "Half-Orc Barbarian", "Half-Orc", "a", ["Barbarian", "Fighter", "Paladin", "Monk"], 1.98),
  stock("half-orc-ranger", "Vasha", "Half-Orc Ranger", "Half-Orc", "b", ["Ranger", "Druid", "Rogue", "Warlock", "Fighter"], 1.85),
]

export const STOCK_3D_BY_ID: Record<string, Stock3DFigure> = Object.fromEntries(STOCK_3D_FIGURES.map((f) => [f.id, f]))

/** Retired stock figure IDs mapped to their current Hi3D/Hyper3D replacements, so saved heroes upgrade automatically. */
export const RETIRED_STOCK_3D_IDS: Readonly<Record<string, string>> = {
  milos: "milos-hi3d",
  garlan: "garlan-hi3d",
  branka: "branka-hi3d",
  thalbern: "thalbern-hand-sculpt",
  "thalbern-hi3d": "thalbern-hand-sculpt",
  "thalbern-hi3d-polish": "thalbern-hand-sculpt",
  "thalbern-skintokens": "thalbern-hand-sculpt",
  "thalbern-scabbard": "thalbern-hand-sculpt",
  lyra: "lyra-scholar",
  "lyra-hi3d": "lyra-scholar",
  poppen: "poppen-hi3d-bright",
  "poppen-hi3d": "poppen-hi3d-bright",
  wollandora: "wollandora-hi3d-polish",
  "wollandora-rodin": "wollandora-hi3d-polish",
  "wollandora-hi3d": "wollandora-hi3d-polish",
}

/** Maps a retired stock figure ID to its current shelf ID, leaving current or unknown IDs unchanged. */
export function resolveStock3DId(id: string): string {
  return RETIRED_STOCK_3D_IDS[id] ?? id
}

/** Upgrades a retired stock HeroFigureRef (from an older save or character sheet) to its current shelf figure. */
export function resolveHeroFigureRef(ref: HeroFigureRef): HeroFigureRef {
  if (ref.kind !== "stock") return ref
  const folderId = ref.folder.startsWith("/asset-library/characters/")
    ? ref.folder.slice("/asset-library/characters/".length)
    : undefined
  const rawId = ref.baseId ?? folderId
  const nextId = rawId ? RETIRED_STOCK_3D_IDS[rawId] : undefined
  if (!nextId) return ref
  const replacement = STOCK_3D_BY_ID[nextId]
  return replacement ? stockFigureRef(replacement) : ref
}

/** Applies resolveHeroFigureRef to every entry in a hero-id -> HeroFigureRef map. */
export function resolveHeroFigureMap(figures: Record<string, HeroFigureRef> | undefined): Record<string, HeroFigureRef> {
  if (!figures) return {}
  const out: Record<string, HeroFigureRef> = {}
  for (const [id, ref] of Object.entries(figures)) out[id] = resolveHeroFigureRef(ref)
  return out
}

/** What a figure is called on screen. A stock figure goes by its role ("Human Cleric"), since the name it was made
 *  under belongs to another character. Figures saved before this carry that name as their label. */
export function figureCaption(ref: HeroFigureRef): string | undefined {
  const resolved = resolveHeroFigureRef(ref)
  return (resolved.kind === "stock" && resolved.baseId ? STOCK_3D_BY_ID[resolved.baseId]?.role : undefined) ?? resolved.label
}

const RACE_ALIAS: Record<string, string> = {
  asterian: "human",
  valkaran: "human",
  gnome: "halfling",
  dragonborn: "half-orc",
  goliath: "half-orc",
  orc: "half-orc",
  tiefling: "half-elf",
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
    label: figure.role,
    baseId: figure.id,
    height: figure.height,
    hash: figure.id,
  }
}

function scoreStock3DFigure(hero: { race?: string; gender?: string; archetype?: string }, fig: Stock3DFigure): number {
  const wantRace = normalizeRace(hero.race)
  const wantBuild: "a" | "b" = FEMININE.test(hero.gender ?? "") ? "b" : "a"
  const wantClass = (hero.archetype ?? "").trim().toLowerCase()
  const figRace = fig.race.toLowerCase()
  let score = 0
  if (figRace === wantRace) score += 100
  else if (wantRace === "half-elf" && (figRace === "elf" || figRace === "human")) score += 60
  else if (figRace === "half-elf" && (wantRace === "elf" || wantRace === "human")) score += 50
  else if (wantRace === "halfling" && figRace === "dwarf") score += 20
  if (fig.build === wantBuild) score += 25
  if (wantClass && fig.archetypes.some((a) => a.toLowerCase() === wantClass)) score += 15
  return score
}

/** Picks the best-matching stock 3D figure for a hero by species, build/gender, and class/archetype. */
export function matchStock3DFigure(hero: { race?: string; gender?: string; archetype?: string }): Stock3DFigure {
  let best = STOCK_3D_FIGURES[0]
  let bestScore = -1
  for (const fig of STOCK_3D_FIGURES) {
    const score = scoreStock3DFigure(hero, fig)
    if (score > bestScore) {
      best = fig
      bestScore = score
    }
  }
  return best
}

/** Returns stock 3D figures sorted with the closest matches for this hero first. */
export function rankStock3DFigures(hero: { race?: string; gender?: string; archetype?: string }): Stock3DFigure[] {
  const scores = new Map(STOCK_3D_FIGURES.map((fig) => [fig.id, scoreStock3DFigure(hero, fig)]))
  return [...STOCK_3D_FIGURES].sort((a, b) => (scores.get(b.id) ?? 0) - (scores.get(a.id) ?? 0))
}

/** Returns only the stock 3D figures tied for the closest match to this hero (1 when there is an obvious fit). */
export function closeStock3DFigures(hero: { race?: string; gender?: string; archetype?: string }): Stock3DFigure[] {
  const scored = STOCK_3D_FIGURES.map((fig) => ({ fig, score: scoreStock3DFigure(hero, fig) }))
  const best = Math.max(...scored.map((s) => s.score))
  return scored.filter((s) => s.score === best).map((s) => s.fig)
}

/**
 * Generates a concise, self-contained setup prompt that a host can paste directly to an AI coding/setup agent
 * (Claude Code, Codex, Antigravity, Cursor, etc.), tailored to what is already detected vs missing on their machine.
 */
export function buildHostSetupPrompt(caps: HostFigureCapabilities, providers: readonly string[] = []): string {
  const ready: string[] = ["Stock & local 3D figures ($0, instant)"]
  const missing: string[] = []

  if (providers.length) ready.push(`GM CLI (${providers.join(", ")})`)
  else missing.push("A signed-in AI GM CLI (install and sign in to Claude Code, Codex, Grok, or Antigravity) — required to host games.")

  if (caps.blender.available) ready.push(`Blender (${caps.blender.path ?? "detected"}) — unlocks $0 3D variants & sculpt rigging`)
  else {
    missing.push(
      "Blender (headless 3D tool, free) — unlocks $0 outfit-recolored & face-projected 3D hero variants and sculpt optimization. Install via `brew install --cask blender` (macOS), `winget install BlenderFoundation.Blender` (Windows), or `sudo apt install blender` / `sudo snap install blender --classic` (Linux)."
    )
  }

  if (caps.painter.available) ready.push(`Image CLI (${caps.painter.provider}) — unlocks $0 custom faces & A-pose sheets`)
  else missing.push("Optional: Codex or Grok CLI (signed in) — paints $0 custom hero portraits and A-pose reference sheets.")

  if (caps.fal.configured) ready.push("fal.ai API key (saved privately on device) — unlocks bespoke Low Poly (~$0.40) and Hi3D (~$2.30) sculpts")
  else {
    missing.push(
      "Optional for bespoke 3D sculpts (~$0.40 Low Poly / ~$2.30 Hi3D): a fal.ai API key. DO NOT ask me to paste the key into chat or save it to git — guide me to paste it directly into D20 Adventures -> Settings -> 3D Figure Tools -> fal API key."
    )
  }

  return [
    "Help me finish setting up D20 Adventures hosting (including 3D character figures for players who join my games) on this computer.",
    "",
    "Current status reported by the D20 Adventures desktop app:",
    ...ready.map((r) => `- READY: ${r}`),
    ...(missing.length ? missing.map((m) => `- MISSING: ${m}`) : ["- Everything is already installed and configured! Just verify with `blender --version` if needed."]),
    "",
    "Setup rules:",
    "1. Install only the missing tools I want (ask me if I want Tier 2 $0 Blender variants and/or Tier 3 fal.ai custom sculpts before installing).",
    "2. Never ask me to paste API keys into chat, shell history, or git. If I want fal.ai custom sculpts, have me paste the key inside D20 Adventures -> Settings -> 3D Figure Tools (it stores it privately at 0600 on disk).",
    "3. After installing Blender, verify `blender --version` succeeds (and if Blender is in a non-standard path, tell me to set the `BLENDER` env var) and have me click Re-check in D20 Adventures Settings.",
    "4. If this is the D20 Adventures repo checkout, you can verify everything in one command with `pnpm host:doctor --json`.",
  ].join("\n")
}
