// Kokoro TTS voice catalog and deterministic per-character voice assignment.
// All voice ids here are English voices bundled with kokoro-js (en-gb: bf_*, bm_*; en-us: af_*, am_*).

export type VoiceGender = "female" | "male"
export type VoiceAccent = "british" | "american"
export type VoiceTone = "warm" | "refined" | "crisp" | "gentle" | "rugged" | "lively" | "formal" | "theatrical"

export interface VoiceEntry {
  readonly id: KokoroVoiceId | MixedVoiceId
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

// Voices mixed from Kokoro's own as they speak (mixed.ts), each a share of its sources, and some shaped after
// (altered.ts). A share below nothing takes that voice's sound away, which reaches lower than any one voice goes.
// Players may choose them and sheets may name them, but none is cast by itself: a new name in that pool would change
// the voice of everyone cast from it. Where a mix has a `manner`, its tune and pace come from those voices instead.
export const MIXED_VOICES = [
  { id: "mx_giant", name: "Giant", label: "Giant · American", gender: "male", accent: "american", tone: "Deepest of all, vast", tags: ["rugged"], castable: false, mix: { am_onyx: 1.35, am_liam: -0.35 } },
  { id: "mx_ogre", name: "Ogre", label: "Ogre · American", gender: "male", accent: "american", tone: "Deepest, heavy", tags: ["rugged"], castable: false, mix: { am_onyx: 1.35, am_liam: -0.35 } },
  { id: "mx_old_bear", name: "Old Bear", label: "Old Bear · American", gender: "male", accent: "american", tone: "Deep, slow", tags: ["rugged", "warm"], castable: false, mix: { am_fenrir: 1 }, manner: { am_onyx: 1 } },
  { id: "mx_brute", name: "Brute", label: "Brute · American", gender: "male", accent: "american", tone: "Deep, blunt", tags: ["rugged"], castable: false, mix: { am_onyx: 0.5, am_echo: 0.5 } },
  { id: "mx_gravel", name: "Gravel", label: "Gravel · American", gender: "male", accent: "american", tone: "Deep, coarse", tags: ["rugged"], castable: false, mix: { am_adam: 0.8, am_onyx: 0.6, am_puck: -0.4 } },
  { id: "mx_quarry", name: "Quarry", label: "Quarry · American", gender: "male", accent: "american", tone: "Deep, solid", tags: ["rugged", "formal"], castable: false, mix: { am_onyx: 0.6, am_adam: 0.4 } },
  { id: "mx_warlord", name: "Warlord", label: "Warlord · American", gender: "male", accent: "american", tone: "Deep, forceful", tags: ["rugged", "theatrical"], castable: false, mix: { am_adam: 0.8, am_onyx: 0.6, am_puck: -0.4 } },
  { id: "mx_cellar", name: "Cellar", label: "Cellar · American", gender: "male", accent: "american", tone: "Deepest, cold", tags: ["rugged"], castable: false, mix: { am_onyx: 1.35, am_liam: -0.35 } },
  { id: "mx_smuggler", name: "Smuggler", label: "Smuggler · American", gender: "male", accent: "american", tone: "Deep, rough", tags: ["rugged"], castable: false, mix: { am_onyx: 0.6, im_nicola: 0.4 } },
  { id: "mx_captain", name: "Captain", label: "Captain · American", gender: "male", accent: "american", tone: "Deep, commanding", tags: ["rugged", "formal"], castable: false, mix: { am_onyx: 0.6, zm_yunjian: 0.4 } },
  { id: "mx_stranger", name: "Stranger", label: "Stranger · American", gender: "male", accent: "american", tone: "Low, guarded", tags: ["formal"], castable: false, mix: { am_onyx: 0.6, hm_omega: 0.4 } },
  { id: "mx_innkeeper", name: "Innkeeper", label: "Innkeeper · American", gender: "male", accent: "american", tone: "Low, hearty", tags: ["warm"], castable: false, mix: { am_onyx: 0.5, am_santa: 0.5 } },
  { id: "mx_magistrate", name: "Magistrate", label: "Magistrate · American", gender: "male", accent: "american", tone: "Measured, official", tags: ["formal"], castable: false, mix: { am_michael: 0.5, bm_george: 0.5 } },
  { id: "mx_farmer", name: "Farmer", label: "Farmer · American", gender: "male", accent: "american", tone: "Plain, weathered", tags: ["warm", "rugged"], castable: false, mix: { am_eric: 0.5, am_echo: 0.5 } },
  { id: "mx_scout", name: "Scout", label: "Scout · American", gender: "male", accent: "american", tone: "Quick, wry", tags: ["lively"], castable: false, mix: { am_michael: 0.6, em_alex: 0.4 } },
  { id: "mx_halfling", name: "Halfling", label: "Halfling · American", gender: "male", accent: "american", tone: "High, nimble", tags: ["lively"], castable: false, mix: { am_eric: 1 } },
  { id: "mx_old_king", name: "Old King", label: "Old King · British", gender: "male", accent: "british", tone: "Deep, aged", tags: ["formal", "refined"], castable: false, mix: { bm_lewis: 1, am_onyx: 0.45, am_liam: -0.45 } },
  { id: "mx_knight", name: "Knight", label: "Knight · British", gender: "male", accent: "british", tone: "Deep, steady", tags: ["rugged", "formal"], castable: false, mix: { bm_lewis: 0.55, am_onyx: 0.45 } },
  { id: "mx_old_soldier", name: "Old Soldier", label: "Old Soldier · British", gender: "male", accent: "british", tone: "Deep, hoarse", tags: ["rugged"], castable: false, mix: { bm_lewis: 0.6, am_adam: 0.4 } },
  { id: "mx_lord", name: "Lord", label: "Lord · British", gender: "male", accent: "british", tone: "Low, noble", tags: ["refined", "formal"], castable: false, mix: { bm_george: 0.55, am_onyx: 0.45 } },
  { id: "mx_bard", name: "Bard", label: "Bard · British", gender: "male", accent: "british", tone: "Smooth, expressive", tags: ["theatrical"], castable: false, mix: { bm_daniel: 0.5, bm_fable: 0.5 } },
  { id: "mx_shield_maiden", name: "Shield Maiden", label: "Shield Maiden · American", gender: "female", accent: "american", tone: "Low, strong", tags: ["rugged"], castable: false, mix: { af_sarah: 0.7, am_onyx: 0.3 } },
  { id: "mx_landlady", name: "Landlady", label: "Landlady · American", gender: "female", accent: "american", tone: "Low, easy", tags: ["warm"], castable: false, mix: { af_river: 0.5, af_alloy: 0.5 } },
  { id: "mx_matriarch", name: "Matriarch", label: "Matriarch · British", gender: "female", accent: "british", tone: "Low, stately", tags: ["refined", "formal"], castable: false, mix: { bf_isabella: 0.6, af_river: 0.4 } },
  { id: "mx_crone", name: "Crone", label: "Crone · British", gender: "female", accent: "british", tone: "Hoarse, aged", tags: ["gentle"], castable: false, mix: { bf_emma: 0.6, af_nicole: 0.4 } },
] as const
export type MixedVoiceId = (typeof MIXED_VOICES)[number]["id"]

export const mixedVoice = (id: unknown) => MIXED_VOICES.find((v) => v.id === id)

/** The voices a mix is made of. */
export const mixSources = (v: (typeof MIXED_VOICES)[number]) => [...new Set([...Object.keys(v.mix), ...("manner" in v ? Object.keys(v.manner) : [])])]

/** Every Kokoro voice file the app needs: its own voices, and those only heard in a mix. */
export const VOICE_FILES: readonly string[] = [...new Set<string>([...KOKORO_VOICE_IDS, ...MIXED_VOICES.flatMap(mixSources)])]

/** The voices a player may give their hero. */
export const HERO_VOICES: readonly VoiceEntry[] = [...CASTABLE_VOICES, ...MIXED_VOICES]

const VOICE_MAP = new Map<string, VoiceEntry>([...KOKORO_VOICES, ...MIXED_VOICES].map((v) => [v.id, v]))
const KOKORO_IDS = new Set<string>(KOKORO_VOICE_IDS)

export function isKokoroVoice(value: unknown): value is KokoroVoiceId {
  return typeof value === "string" && KOKORO_IDS.has(value)
}

// A Kokoro voice altered after it has spoken (altered.ts), for someone who should not sound like a person in the next
// room. Never given to anyone by itself: a sheet names one in `voice`.
export const ALTERED_VOICES = [
  { id: "fx_masked", label: "Masked", base: "am_onyx" },
  { id: "fx_whisper", label: "Whisper", base: "af_nicole" },
] as const satisfies readonly { id: string; label: string; base: KokoroVoiceId }[]
export type AlteredVoiceId = (typeof ALTERED_VOICES)[number]["id"]

export const alteredVoice = (id: unknown) => ALTERED_VOICES.find((v) => v.id === id)

/** Any voice a character can speak in. */
export type VoiceId = KokoroVoiceId | MixedVoiceId | AlteredVoiceId
export const VOICE_IDS: readonly VoiceId[] = [...KOKORO_VOICE_IDS, ...MIXED_VOICES.map((v) => v.id), ...ALTERED_VOICES.map((v) => v.id)]
export const isVoice = (value: unknown): value is VoiceId => typeof value === "string" && (VOICE_IDS as readonly string[]).includes(value)

/** A voice that sounds like a person, Kokoro's own or a mixed one. An altered voice has no entry. */
export function voiceById(id: string | undefined): VoiceEntry | undefined {
  return id ? VOICE_MAP.get(id) : undefined
}

export const voiceLabel = (id: VoiceId) => (voiceById(id) ?? alteredVoice(id))?.label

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
}

/**
 * Resolves a deterministic voice for a speaking character:
 * 1. Explicit authored or player-chosen `explicitVoice` if valid.
 * 2. Deterministic hash-selected Kokoro voice from the gender- and accent-matched pool (excluding `narratorVoice`),
 *    preferring archetype-fitting tones.
 *
 * Independent of who else is in the scene or party so a character keeps the same voice across turns and adventures.
 */
export function voiceForCharacter(input: VoiceForCharacterInput): VoiceId {
  if (isVoice(input.explicitVoice)) return input.explicitVoice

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
      return preferred[hash % preferred.length].id
    }
  }

  return pool[hash % pool.length].id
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
 * Resolves each character's own deterministic voice for a cast.
 * Every character is resolved independently so their voice never shifts when other characters enter or leave a scene or adventure.
 */
export function assignCastVoices(characters: readonly CastVoiceCharacter[], narratorVoice?: KokoroVoiceId): Map<string, VoiceId> {
  const assigned = new Map<string, VoiceId>()
  for (const c of characters) {
    if (assigned.has(c.id)) continue
    assigned.set(
      c.id,
      voiceForCharacter({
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
      })
    )
  }
  return assigned
}
