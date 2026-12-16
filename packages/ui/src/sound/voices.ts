// Kokoro TTS voice catalog and deterministic per-character voice assignment.
// All voice ids here are English voices bundled with kokoro-js (en-gb: bf_*, bm_*; en-us: af_*, am_*).

export type VoiceGender = "female" | "male"
export type VoiceAccent = "british" | "american"
export type VoiceTone = "warm" | "refined" | "crisp" | "gentle" | "rugged" | "lively" | "formal" | "theatrical"

export interface KokoroVoiceEntry {
  readonly id: KokoroVoiceId
  readonly name: string
  readonly label: string
  readonly gender: VoiceGender
  readonly accent: VoiceAccent
  readonly tone: string
  readonly tags: readonly VoiceTone[]
  /** Whether this voice is eligible for automatic cast assignment and hero creation. */
  readonly castable: boolean
}

export const KOKORO_VOICES = [
  // British Female
  { id: "bf_emma", name: "Emma", label: "Emma · British", gender: "female", accent: "british", tone: "Warm, poised", tags: ["warm", "refined"], castable: true },
  { id: "bf_isabella", name: "Isabella", label: "Isabella · British", gender: "female", accent: "british", tone: "Refined, articulate", tags: ["refined", "formal"], castable: true },
  { id: "bf_alice", name: "Alice", label: "Alice · British", gender: "female", accent: "british", tone: "Crisp, brisk", tags: ["crisp", "lively"], castable: true },
  { id: "bf_lily", name: "Lily", label: "Lily · British", gender: "female", accent: "british", tone: "Gentle, soft-spoken", tags: ["gentle", "warm"], castable: true },

  // British Male
  { id: "bm_george", name: "George", label: "George · British", gender: "male", accent: "british", tone: "Measured, distinguished", tags: ["formal", "refined"], castable: true },
  { id: "bm_fable", name: "Fable", label: "Fable · British", gender: "male", accent: "british", tone: "Theatrical, expressive", tags: ["theatrical", "lively"], castable: true },
  { id: "bm_lewis", name: "Lewis", label: "Lewis · British", gender: "male", accent: "british", tone: "Sturdy, weathered", tags: ["rugged", "warm"], castable: true },
  { id: "bm_daniel", name: "Daniel", label: "Daniel · British", gender: "male", accent: "british", tone: "Calm, formal", tags: ["formal", "crisp"], castable: true },

  // American Female
  { id: "af_heart", name: "Heart", label: "Heart · American", gender: "female", accent: "american", tone: "Warm, expressive", tags: ["warm", "theatrical"], castable: true },
  { id: "af_bella", name: "Bella", label: "Bella · American", gender: "female", accent: "american", tone: "Bright, confident", tags: ["lively", "warm"], castable: true },
  { id: "af_nicole", name: "Nicole", label: "Nicole · American", gender: "female", accent: "american", tone: "Soft, hushed", tags: ["gentle", "refined"], castable: true },
  { id: "af_aoede", name: "Aoede", label: "Aoede · American", gender: "female", accent: "american", tone: "Lyrical, measured", tags: ["refined", "theatrical"], castable: true },
  { id: "af_kore", name: "Kore", label: "Kore · American", gender: "female", accent: "american", tone: "Crisp, clear", tags: ["crisp", "formal"], castable: true },
  { id: "af_sarah", name: "Sarah", label: "Sarah · American", gender: "female", accent: "american", tone: "Steady, grounded", tags: ["warm", "rugged"], castable: true },
  { id: "af_alloy", name: "Alloy", label: "Alloy · American", gender: "female", accent: "american", tone: "Composed, even", tags: ["formal", "crisp"], castable: true },
  { id: "af_nova", name: "Nova", label: "Nova · American", gender: "female", accent: "american", tone: "Brisk, sharp", tags: ["crisp", "lively"], castable: true },
  { id: "af_sky", name: "Sky", label: "Sky · American", gender: "female", accent: "american", tone: "Light, airy", tags: ["gentle", "lively"], castable: true },
  { id: "af_jessica", name: "Jessica", label: "Jessica · American", gender: "female", accent: "american", tone: "Direct, conversational", tags: ["crisp", "warm"], castable: true },
  { id: "af_river", name: "River", label: "River · American", gender: "female", accent: "american", tone: "Mellow, understated", tags: ["gentle", "rugged"], castable: true },

  // American Male
  { id: "am_michael", name: "Michael", label: "Michael · American", gender: "male", accent: "american", tone: "Warm, clear", tags: ["warm", "formal"], castable: true },
  { id: "am_fenrir", name: "Fenrir", label: "Fenrir · American", gender: "male", accent: "american", tone: "Deep, rugged", tags: ["rugged", "theatrical"], castable: true },
  { id: "am_puck", name: "Puck", label: "Puck · American", gender: "male", accent: "american", tone: "Lively, nimble", tags: ["lively", "theatrical"], castable: true },
  { id: "am_echo", name: "Echo", label: "Echo · American", gender: "male", accent: "american", tone: "Steady, resonant", tags: ["formal", "rugged"], castable: true },
  { id: "am_eric", name: "Eric", label: "Eric · American", gender: "male", accent: "american", tone: "Plain, earnest", tags: ["warm", "crisp"], castable: true },
  { id: "am_liam", name: "Liam", label: "Liam · American", gender: "male", accent: "american", tone: "Youthful, direct", tags: ["lively", "crisp"], castable: true },
  { id: "am_onyx", name: "Onyx", label: "Onyx · American", gender: "male", accent: "american", tone: "Low, gravelly", tags: ["rugged", "formal"], castable: true },
  { id: "am_santa", name: "Santa", label: "Santa · American", gender: "male", accent: "american", tone: "Jovial, booming", tags: ["warm", "theatrical"], castable: true },
  // Valid if explicitly authored, excluded from automatic assignment due to lower synthesis quality.
  { id: "am_adam", name: "Adam", label: "Adam · American", gender: "male", accent: "american", tone: "Rough, gruff", tags: ["rugged"], castable: false },
] as const

export type KokoroVoiceId = (typeof KOKORO_VOICES)[number]["id"]

/** Curated voices offered for player hero creation and automatic character casting. */
export const CASTABLE_VOICES = KOKORO_VOICES.filter((v) => v.castable)

export const KOKORO_VOICE_IDS: readonly KokoroVoiceId[] = KOKORO_VOICES.map((v) => v.id)

const VOICE_MAP = new Map<string, KokoroVoiceEntry>(KOKORO_VOICES.map((v) => [v.id, v]))

export function isKokoroVoice(value: unknown): value is KokoroVoiceId {
  return typeof value === "string" && VOICE_MAP.has(value)
}

export function voiceById(id: string | undefined): KokoroVoiceEntry | undefined {
  return id ? VOICE_MAP.get(id) : undefined
}

/** Curated sample line used when previewing a voice in the Hero Creator. */
export function voicePreviewLine(name?: string): string {
  const who = name?.trim()
  return who ? `I am ${who}. Watch the shadows ahead.` : "Steel ready. Keep your eyes on the road ahead."
}

// A character's gender as their voice hears it: what the sheet says, or failing that the pronouns of their description.
// Undefined for a creature or character that is neither.
export function parseVoiceGender(c: { gender?: string; appearance?: string; personality?: string; background?: string }): VoiceGender | undefined {
  const g = c.gender?.toLowerCase() ?? ""
  if (/\b(female|woman|girl|she|her)\b/.test(g)) return "female"
  if (/\b(male|man|boy|he|him)\b/.test(g)) return "male"
  const words = `${c.appearance ?? ""} ${c.personality ?? ""} ${c.background ?? ""}`.toLowerCase()
  const she = words.match(/\b(she|her|hers|herself)\b/g)?.length ?? 0
  const he = words.match(/\b(he|him|his|himself)\b/g)?.length ?? 0
  return she > he ? "female" : he > she ? "male" : undefined
}

// Elves speak with British voices. Everyone else speaks with American ones.
// The race is authored text on the sheet, not a player's words, so a pattern reads it.
export function voiceAccentFor(race: string | undefined): VoiceAccent {
  return race && /\b(elf|elves|elven|eladrin|drow)\b/i.test(race) ? "british" : "american"
}

// Deterministic 32-bit FNV-1a hash so every character keeps the same voice across turns, scenes, and sessions.
function hashString(input: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

// Subtle tone affinity from archetype/role keywords. Never restricts the fallback pool, only prefers fitting voices first.
const ARCHETYPE_TONES: ReadonlyArray<readonly [RegExp, readonly VoiceTone[]]> = [
  [/\b(barbarian|fighter|warrior|knight|soldier|guard|captain|mercenary|warden|hunter|ranger|blacksmith|smith|veteran)\b/i, ["rugged", "crisp"]],
  [/\b(rogue|thief|assassin|bard|trickster|scout|smuggler|urchin|pirate|spy)\b/i, ["lively", "crisp"]],
  [/\b(wizard|mage|sorcerer|warlock|sage|scholar|noble|lord|lady|magistrate|archmage|alchemist|advisor|merchant)\b/i, ["refined", "formal", "theatrical"]],
  [/\b(cleric|paladin|druid|monk|priest|healer|hermit|acolyte|innkeeper|bartender|baker)\b/i, ["warm", "gentle"]],
]

function preferredTonesFor(archetype: string | undefined): readonly VoiceTone[] {
  if (!archetype) return []
  for (const [pattern, tones] of ARCHETYPE_TONES) {
    if (pattern.test(archetype)) return tones
  }
  return []
}

export type CastVoiceMap = ReadonlyMap<string, KokoroVoiceId> | Readonly<Record<string, KokoroVoiceId>> | readonly KokoroVoiceId[]

export interface VoiceForCharacterInput {
  characterId?: string
  name?: string
  gender?: string
  archetype?: string
  race?: string
  appearance?: string
  personality?: string
  background?: string
  explicitVoice?: string
  narratorVoice?: KokoroVoiceId
  castVoices?: CastVoiceMap
}

function readCastVoices(castVoices: CastVoiceMap | undefined, characterId: string | undefined): { existing?: KokoroVoiceId; taken: Set<KokoroVoiceId> } {
  const taken = new Set<KokoroVoiceId>()
  if (!castVoices) return { taken }
  if (Array.isArray(castVoices)) {
    for (const v of castVoices) if (isKokoroVoice(v)) taken.add(v)
    return { taken }
  }
  const entries: Iterable<[string, KokoroVoiceId]> = castVoices instanceof Map ? castVoices.entries() : Object.entries(castVoices)
  let existing: KokoroVoiceId | undefined
  for (const [id, v] of entries) {
    if (!isKokoroVoice(v)) continue
    if (characterId && id === characterId) existing = v
    else taken.add(v)
  }
  return { existing, taken }
}

/**
 * Resolves a deterministic, collision-minimized Kokoro voice for a speaking character:
 * 1. Explicit authored or player-chosen `explicitVoice` if valid.
 * 2. Existing voice already assigned to `characterId` in `castVoices` (if provided as a map/record and not equal to `narratorVoice`).
 * 3. Deterministic hash-selected Kokoro voice from the gender- and accent-matched pool (excluding `narratorVoice`),
 *    preferring archetype-fitting tones and avoiding voices already held in `castVoices`.
 */
export function voiceForCharacter(input: VoiceForCharacterInput): KokoroVoiceId {
  if (isKokoroVoice(input.explicitVoice)) return input.explicitVoice

  const { existing, taken } = readCastVoices(input.castVoices, input.characterId)
  if (existing && existing !== input.narratorVoice) return existing

  const gender = parseVoiceGender(input)
  const accent = voiceAccentFor(input.race)
  const open = CASTABLE_VOICES.filter((v) => v.id !== input.narratorVoice)
  const fitting = open.filter((v) => (!gender || v.gender === gender) && v.accent === accent)
  const gendered = open.filter((v) => !gender || v.gender === gender)
  const pool = fitting.length ? fitting : gendered.length ? gendered : open

  const key = (input.characterId?.trim() || input.name?.trim() || "").toLowerCase()
  if (!key) {
    // Unnamed speaker fallback: pick the first voice matching gender (and different from narrator).
    return pool[0]?.id ?? input.narratorVoice ?? "bf_emma"
  }

  const hash = hashString(key)
  const tones = preferredTonesFor(input.archetype)
  if (tones.length) {
    const preferred = pool.filter((v) => v.tags.some((t) => tones.includes(t)))
    if (preferred.length) {
      const start = hash % preferred.length
      for (let i = 0; i < preferred.length; i++) {
        const candidate = preferred[(start + i) % preferred.length]
        if (!taken.has(candidate.id)) return candidate.id
      }
    }
  }

  const start = hash % pool.length
  for (let i = 0; i < pool.length; i++) {
    const candidate = pool[(start + i) % pool.length]
    if (!taken.has(candidate.id)) return candidate.id
  }
  return pool[start].id
}

export interface CastVoiceCharacter {
  id: string
  name?: string
  gender?: string
  archetype?: string
  race?: string
  appearance?: string
  personality?: string
  background?: string
  voice?: string
}

/**
 * Assigns a deterministic, collision-minimized voice map for a cast of characters.
 * Order-independent (sorts by `id`), reserves explicit voices first so auto-assigned
 * speakers never collide with authored or player-picked voices, and avoids `narratorVoice`.
 */
export function assignCastVoices(characters: readonly CastVoiceCharacter[], narratorVoice?: KokoroVoiceId): Map<string, KokoroVoiceId> {
  const assigned = new Map<string, KokoroVoiceId>()
  const unique = new Map<string, CastVoiceCharacter>()
  for (const c of characters) {
    if (!unique.has(c.id)) unique.set(c.id, c)
  }
  const sorted = [...unique.values()].sort((a, b) => a.id.localeCompare(b.id))

  // Pass 1: Lock explicit authored or player-chosen voices first.
  for (const c of sorted) {
    if (isKokoroVoice(c.voice)) assigned.set(c.id, c.voice)
  }

  // Pass 2: Assign deterministic voices to the remaining cast, minimizing collisions.
  for (const c of sorted) {
    if (assigned.has(c.id)) continue
    const v = voiceForCharacter({
      characterId: c.id,
      name: c.name,
      gender: c.gender,
      archetype: c.archetype,
      race: c.race,
      appearance: c.appearance,
      personality: c.personality,
      background: c.background,
      explicitVoice: c.voice,
      narratorVoice,
      castVoices: assigned,
    })
    assigned.set(c.id, v)
  }

  return assigned
}
