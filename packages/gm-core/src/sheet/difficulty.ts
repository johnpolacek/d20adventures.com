import type { Monster } from "@d20/srd/schema/monsters"
import { z } from "zod"
import { isDead, isDown } from "../utils/turn-actors"
import { type Sided, sideOf } from "./sides"

/**
 * Difficulty Modes and Honour Mode rules, as pure functions with zero regex.
 *
 * Four modes:
 * - **Story:** Player-friendly tuning. Heroes never die (three failed Death Saves or massive damage leave them
 *   Stable at 0 HP), foes start at 75% HP (min 1), foes take -2 to attack rolls and spell/ability save DCs,
 *   hazards/traps are -2 DC, and Short Rests restore an extra 25% of maximum HP (min 1) before Hit Point Dice.
 * - **Balanced (default):** Exact unmodified SRD 5.2.1 baseline. Zero behavior change when unset.
 * - **Tactician:** Tougher fights. Foes start at +30% HP, gain +2 to attack rolls and spell/ability save DCs,
 *   hazards/traps are +2 DC, and foes use aggressive tactical focus.
 * - **Honour:** Tactician combat tuning PLUS single-save lock (no manual reload or turn rewind while unbroken),
 *   player death enforced, and Boss Legendary Actions (1–2 deterministic Legendary Actions + 1 Legendary
 *   Resistance granted to boss/major foes that lack them). A full party wipe sets `honour.failed = true`,
 *   letting the player continue in Dishonoured mode without deleting the story.
 */

export const DIFFICULTY_MODES = ["story", "balanced", "tactician", "honour"] as const
export const difficultyModeSchema = z.enum(DIFFICULTY_MODES)
export type DifficultyMode = z.infer<typeof difficultyModeSchema>

export const DEFAULT_DIFFICULTY: DifficultyMode = "balanced"

/** Permanent Honour Mode tracking on a save/adventure. Once failed, Honour cannot be reclaimed on that run. */
export const honourStateSchema = z.object({
  failed: z.boolean().optional(),
  failedAt: z.number().optional(),
  failedEncounterId: z.string().optional(),
  failedTurnOrder: z.number().int().min(1).optional(),
})
export type HonourState = z.infer<typeof honourStateSchema>

export type DifficultyProfile = {
  mode: DifficultyMode
  label: string
  shortLabel: string
  summary: string
  details: readonly string[]
  /** Multiplier applied to foe hit point maximum (0.75 Story, 1 Balanced, 1.3 Tactician/Honour). */
  foeHpMultiplier: number
  /** Flat modifier applied to foe weapon and spell attack rolls (-2 Story, 0 Balanced, +2 Tactician/Honour). */
  foeAttackDelta: number
  /** Flat modifier applied to foe spell and ability save DCs (-2 Story, 0 Balanced, +2 Tactician/Honour). */
  foeSaveDcDelta: number
  /** Flat modifier applied to trap, lock, and environmental hazard DCs (-2 Story, 0 Balanced, +2 Tactician/Honour). */
  hazardDcDelta: number
  /** Override for adventure `playerDeath`: false in Story, true in Honour, undefined in Balanced/Tactician. */
  playerDeathOverride?: boolean
  /** Extra fraction of maximum HP restored on a Short Rest before spending Hit Point Dice (0.25 Story, 0 otherwise). */
  shortRestBonusHpFraction: number
  /** When true, foes focus fire on wounded, concentrating, and vulnerable heroes. */
  aggressiveFocus: boolean
  /** Single-save lock: disallows manual reload/rewind while Honour Mode is unbroken. */
  singleSave: boolean
  /** Grants deterministic Legendary Actions and Legendary Resistance to Honour bosses that lack them. */
  bossLegendaryActions: boolean
}

export const DIFFICULTY_PROFILES: Readonly<Record<DifficultyMode, DifficultyProfile>> = {
  story: {
    mode: "story",
    label: "Story",
    shortLabel: "Story",
    summary: "Forgiving fights, heroes stabilize instead of dying, and extra Short Rest recovery.",
    details: [
      "Heroes never die at 0 HP — three failed Death Saves leave them Stable",
      "Foes start at 75% HP (minimum 1)",
      "Foes take -2 to attack rolls and save DCs; traps and hazards are -2 DC",
      "Short Rests restore an extra 25% of maximum HP before Hit Point Dice",
    ],
    foeHpMultiplier: 0.75,
    foeAttackDelta: -2,
    foeSaveDcDelta: -2,
    hazardDcDelta: -2,
    playerDeathOverride: false,
    shortRestBonusHpFraction: 0.25,
    aggressiveFocus: false,
    singleSave: false,
    bossLegendaryActions: false,
  },
  balanced: {
    mode: "balanced",
    label: "Balanced",
    shortLabel: "Balanced",
    summary: "Standard SRD 5.2.1 rules with no combat modifiers.",
    details: [
      "Unmodified SRD 5.2.1 stat blocks, hit points, attacks, and save DCs",
      "Standard Death Saving Throws and Short/Long Rest rules",
      "Manual save slots and turn rewind available at any time",
    ],
    foeHpMultiplier: 1,
    foeAttackDelta: 0,
    foeSaveDcDelta: 0,
    hazardDcDelta: 0,
    playerDeathOverride: undefined,
    shortRestBonusHpFraction: 0,
    aggressiveFocus: false,
    singleSave: false,
    bossLegendaryActions: false,
  },
  tactician: {
    mode: "tactician",
    label: "Tactician",
    shortLabel: "Tactician",
    summary: "Tougher fights: +30% foe HP, +2 foe attacks & save DCs, and smarter focus.",
    details: [
      "Foes start at +30% HP",
      "Foes gain +2 to attack rolls and spell/ability save DCs",
      "Traps and environmental hazards are +2 DC harder",
      "Foes aggressively focus wounded and concentrating heroes",
    ],
    foeHpMultiplier: 1.3,
    foeAttackDelta: 2,
    foeSaveDcDelta: 2,
    hazardDcDelta: 2,
    playerDeathOverride: undefined,
    shortRestBonusHpFraction: 0,
    aggressiveFocus: true,
    singleSave: false,
    bossLegendaryActions: false,
  },
  honour: {
    mode: "honour",
    label: "Honour",
    shortLabel: "Honour",
    summary: "Single save, Tactician combat, and Boss Legendary Actions. A party wipe ends Honour.",
    details: [
      "Single save only — no reloading earlier turns or manual save slots",
      "All Tactician combat tuning (+30% foe HP, +2 attacks & save DCs, +2 hazard DCs)",
      "Boss and major foes gain 1–2 Legendary Actions and 1 Legendary Resistance",
      "A full party wipe permanently marks the run Dishonoured (you may still continue)",
    ],
    foeHpMultiplier: 1.3,
    foeAttackDelta: 2,
    foeSaveDcDelta: 2,
    hazardDcDelta: 2,
    playerDeathOverride: true,
    shortRestBonusHpFraction: 0,
    aggressiveFocus: true,
    singleSave: true,
    bossLegendaryActions: true,
  },
}

/** Normalized difficulty mode, defaulting to `"balanced"`. */
export function difficultyOf(mode?: DifficultyMode | null): DifficultyMode {
  return mode && mode in DIFFICULTY_PROFILES ? mode : DEFAULT_DIFFICULTY
}

/** Full rules profile for a difficulty mode (default `"balanced"`). */
export function difficultyProfile(mode?: DifficultyMode | null): DifficultyProfile {
  return DIFFICULTY_PROFILES[difficultyOf(mode)]
}

/** Human-facing label for badges and cards; Honour runs that wiped display as "Dishonoured". */
export function difficultyDisplayLabel(mode?: DifficultyMode | null, honour?: HonourState | null): string {
  const resolved = difficultyOf(mode)
  if (resolved === "honour" && honour?.failed) return "Dishonoured"
  return DIFFICULTY_PROFILES[resolved].label
}

/** Whether a character is a hostile NPC affected by foe difficulty scaling (never heroes, party allies, or bystanders). */
export function isFoeForDifficulty(character: Sided | undefined): boolean {
  return !!character && character.type === "npc" && sideOf(character) === "foe"
}

/** Resolve the effective difficulty carried on a character or passed explicitly. Explicit mode wins when given. */
export function effectiveDifficultyOf(character?: { difficulty?: DifficultyMode }, explicit?: DifficultyMode | null): DifficultyMode {
  return difficultyOf(explicit ?? character?.difficulty)
}

/** Scale a foe's base hit point maximum for `mode`. Balanced returns `baseMaximum` unmodified; positive values stay >= 1. */
export function scaleFoeHitPointMaximum(baseMaximum: number, mode?: DifficultyMode | null): number {
  const profile = difficultyProfile(mode)
  if (profile.foeHpMultiplier === 1 || baseMaximum <= 0) return Math.max(0, Math.round(baseMaximum))
  return Math.max(1, Math.round(baseMaximum * profile.foeHpMultiplier))
}

/** Effective hit point maximum for `character` given its SRD/sheet `baseMaximum`. Only hostile NPCs scale. */
export function effectiveHitPointMaximum(character: Sided & { difficulty?: DifficultyMode }, baseMaximum: number, mode?: DifficultyMode | null): number {
  if (!isFoeForDifficulty(character)) return baseMaximum
  return scaleFoeHitPointMaximum(baseMaximum, effectiveDifficultyOf(character, mode))
}

/** Flat attack bonus modifier applied to `character` from difficulty (-2 Story, 0 Balanced, +2 Tactician/Honour for foes). */
export function foeAttackModifier(character: Sided & { difficulty?: DifficultyMode }, mode?: DifficultyMode | null): number {
  if (!isFoeForDifficulty(character)) return 0
  return difficultyProfile(effectiveDifficultyOf(character, mode)).foeAttackDelta
}

/** Named stat part for transparent roll breakdowns / examine cards, or undefined when unmodified. */
export function foeAttackModifierPart(character: Sided & { difficulty?: DifficultyMode }, mode?: DifficultyMode | null): { from: string; value: number } | undefined {
  const resolved = effectiveDifficultyOf(character, mode)
  const value = foeAttackModifier(character, resolved)
  if (value === 0) return undefined
  return { from: `${DIFFICULTY_PROFILES[resolved].label} difficulty`, value }
}

/** Flat save DC modifier applied to spells and abilities originating from `character`. */
export function foeSaveDcModifier(character: Sided & { difficulty?: DifficultyMode } | undefined, mode?: DifficultyMode | null): number {
  if (!character || !isFoeForDifficulty(character)) return 0
  return difficultyProfile(effectiveDifficultyOf(character, mode)).foeSaveDcDelta
}

/** Named stat part for transparent save DC breakdowns, or undefined when unmodified. */
export function foeSaveDcModifierPart(character: Sided & { difficulty?: DifficultyMode } | undefined, mode?: DifficultyMode | null): { from: string; value: number } | undefined {
  if (!character) return undefined
  const resolved = effectiveDifficultyOf(character, mode)
  const value = foeSaveDcModifier(character, resolved)
  if (value === 0) return undefined
  return { from: `${DIFFICULTY_PROFILES[resolved].label} difficulty`, value }
}

/** Adjust a saving throw DC originating from `source` according to difficulty (clamped to at least DC 1). */
export function adjustSaveDcForDifficulty(dc: number, source: (Sided & { difficulty?: DifficultyMode }) | undefined, mode?: DifficultyMode | null): number {
  const delta = foeSaveDcModifier(source, mode)
  return delta === 0 ? dc : Math.max(1, dc + delta)
}

/** Adjust an environmental hazard, trap, or lock DC according to difficulty (clamped to at least DC 1). */
export function adjustHazardDcForDifficulty(dc: number, mode?: DifficultyMode | null): number {
  const delta = difficultyProfile(mode).hazardDcDelta
  return delta === 0 ? dc : Math.max(1, dc + delta)
}

/** Resolve DeathRules (`playerDeath`) by layering difficulty overrides over the adventure's own `playerDeath` setting. */
export function resolveDeathRules(adventurePlayerDeath: boolean | undefined, mode?: DifficultyMode | null): { playerDeath?: boolean } {
  const override = difficultyProfile(mode).playerDeathOverride
  if (override !== undefined) return { playerDeath: override }
  return { playerDeath: adventurePlayerDeath }
}

/** Extra hit points restored on a Short Rest before spending Hit Point Dice (Story: 25% of max HP, min 1; others: 0). */
export function shortRestDifficultyBonusHp(maxHp: number, mode?: DifficultyMode | null): number {
  const fraction = difficultyProfile(mode).shortRestBonusHpFraction
  if (fraction <= 0 || maxHp <= 0) return 0
  return Math.max(1, Math.round(maxHp * fraction))
}

/** Whether single-save enforcement is currently active (Honour Mode and not yet wiped/Dishonoured). */
export function isSingleSaveLocked(mode?: DifficultyMode | null, honour?: HonourState | null): boolean {
  return difficultyProfile(mode).singleSave && !honour?.failed
}

/**
 * Whether every player character in the party is down or dead (total party wipe).
 * Returns false if there are no PCs in the list.
 */
export function isPartyWiped(
  characters: readonly {
    type?: string
    hitPoints?: number
    healthPercent?: number
    dead?: true
  }[]
): boolean {
  const pcs = characters.filter((character) => character.type === "pc")
  if (pcs.length === 0) return false
  return pcs.every((pc) => isDead(pc) || isDown(pc))
}

/**
 * Record permanent Honour Mode failure when a party wipe occurs.
 * Returns the updated `HonourState` if Honour Mode just failed, or the existing state unchanged.
 */
export function recordHonourWipe(
  mode: DifficultyMode | undefined | null,
  honour: HonourState | undefined,
  context: { encounterId?: string; turnOrder?: number; now?: number } = {}
): HonourState | undefined {
  if (difficultyOf(mode) !== "honour") return honour
  if (honour?.failed) return honour
  return {
    failed: true,
    failedAt: context.now ?? Date.now(),
    ...(context.encounterId ? { failedEncounterId: context.encounterId } : {}),
    ...(context.turnOrder !== undefined ? { failedTurnOrder: context.turnOrder } : {}),
  }
}

/** Zero-regex action id matching `./attack.ts` `actionId` ("Tree Club" -> "tree-club"). */
function toActionId(name: string): string {
  const lower = name.toLowerCase()
  let out = ""
  let sep = false
  for (let i = 0; i < lower.length; i++) {
    const code = lower.charCodeAt(i)
    const alnum = (code >= 97 && code <= 122) || (code >= 48 && code <= 57)
    if (alnum) {
      if (sep && out.length > 0) out += "-"
      out += lower[i]
      sep = false
    } else {
      sep = true
    }
  }
  return out
}

/** Deterministic Honour Mode legendary upgrade for a boss/major foe lacking native Legendary features. */
export type HonourLegendaryOption = {
  name: string
  attacks: string[]
  move?: { kind: "walk"; disengaged?: true }
}

export type HonourBossGrant = {
  /** Legendary Action uses per round (1 for CR < 5, 2 for CR >= 5). 0 if monster has no usable attacks or already has native Legendary Actions. */
  legendaryActionUses: number
  /** Deterministic Legendary Action options derived from the monster's own SRD attacks. */
  legendaryOptions: HonourLegendaryOption[]
  /** Legendary Resistance uses per day (1 if the monster does not already have Legendary Resistance). */
  legendaryResistanceUses: number
}

/** Minimum CR for any hostile NPC to automatically qualify as an Honour Mode major foe. */
export const HONOUR_BOSS_MIN_CR = 3
/** Minimum CR (or HP) for the strongest foe in a final/boss encounter to qualify as an Honour Mode boss. */
export const HONOUR_FINAL_BOSS_MIN_CR = 1
export const HONOUR_FINAL_BOSS_MIN_HP = 22

export type BossCandidate = Sided & {
  id: string
  sheet?: unknown
  statBlock?: string
  honourBoss?: true
  difficulty?: DifficultyMode
}

/**
 * Deterministically select which hostile NPCs in an encounter receive Honour Mode boss upgrades.
 * - Any foe already marked `honourBoss: true`.
 * - Any foe whose SRD stat block has CR >= 3 (major threat).
 * - In a final encounter (`isFinalEncounter: true`), if no foe met CR >= 3, the single strongest foe
 *   (highest CR, then highest average HP, then lowest id for determinism) with CR >= 1 or average HP >= 22.
 * Returns an empty set outside Honour Mode.
 */
export function selectHonourBossIds(
  characters: readonly BossCandidate[],
  blockLookup: (statBlock: string) => Monster | undefined,
  options: { difficulty?: DifficultyMode | null; isFinalEncounter?: boolean } = {}
): Set<string> {
  if (!difficultyProfile(options.difficulty).bossLegendaryActions) return new Set()
  const foes = characters.filter((character) => isFoeForDifficulty(character) && !character.sheet && !!character.statBlock)
  const chosen = new Set<string>()
  for (const foe of foes) {
    if (foe.honourBoss) {
      chosen.add(foe.id)
      continue
    }
    const monster = foe.statBlock ? blockLookup(foe.statBlock) : undefined
    if (monster && monster.cr >= HONOUR_BOSS_MIN_CR) chosen.add(foe.id)
  }
  if (chosen.size === 0 && options.isFinalEncounter) {
    let best: { id: string; cr: number; hp: number } | undefined
    for (const foe of foes) {
      const monster = foe.statBlock ? blockLookup(foe.statBlock) : undefined
      if (!monster) continue
      if (monster.cr < HONOUR_FINAL_BOSS_MIN_CR && monster.hp.average < HONOUR_FINAL_BOSS_MIN_HP) continue
      if (
        !best ||
        monster.cr > best.cr ||
        (monster.cr === best.cr && monster.hp.average > best.hp) ||
        (monster.cr === best.cr && monster.hp.average === best.hp && foe.id < best.id)
      ) {
        best = { id: foe.id, cr: monster.cr, hp: monster.hp.average }
      }
    }
    if (best) chosen.add(best.id)
  }
  return chosen
}

/**
 * Build deterministic Honour Mode Legendary Actions (1–2 uses/round) and Legendary Resistance (1/day)
 * for a boss monster that does not already have them in its SRD stat block.
 */
export function honourBossGrantFor(monster: Monster): HonourBossGrant {
  const hasNativeActions = Boolean(monster.legendaryActions)
  const hasNativeResistance = Boolean(monster.traits?.some((trait) => trait.name === "Legendary Resistance"))
  const attackActions = (monster.actions ?? []).filter((action) => Boolean(action.attack))
  const allAttackIds = attackActions.map((action) => toActionId(action.name))
  const meleeAttackIds = attackActions.filter((action) => action.attack?.kind !== "ranged").map((action) => toActionId(action.name))

  const legendaryOptions: HonourLegendaryOption[] = []
  if (!hasNativeActions && allAttackIds.length > 0) {
    legendaryOptions.push({
      name: "Honour Strike",
      attacks: allAttackIds,
    })
    if (meleeAttackIds.length > 0) {
      legendaryOptions.push({
        name: "Relentless Advance",
        attacks: meleeAttackIds,
        move: { kind: "walk", disengaged: true },
      })
    }
  }

  const legendaryActionUses = !hasNativeActions && legendaryOptions.length > 0 ? (monster.cr >= 5 ? 2 : 1) : 0
  const legendaryResistanceUses = hasNativeResistance ? 0 : 1

  return {
    legendaryActionUses,
    legendaryOptions,
    legendaryResistanceUses,
  }
}

/**
 * Transparent, human-readable lines describing active difficulty modifiers on a character for examine cards.
 * Empty on Balanced or for unaffected characters.
 */
export function difficultyExamineLines(
  character: Sided & { difficulty?: DifficultyMode; honourBoss?: true },
  options: { difficulty?: DifficultyMode | null; monster?: Monster } = {}
): string[] {
  const mode = effectiveDifficultyOf(character, options.difficulty)
  const profile = difficultyProfile(mode)
  const lines: string[] = []
  if (isFoeForDifficulty(character)) {
    const parts: string[] = []
    if (profile.foeHpMultiplier !== 1) {
      const pct = Math.round((profile.foeHpMultiplier - 1) * 100)
      parts.push(`${pct > 0 ? `+${pct}%` : `${Math.round(profile.foeHpMultiplier * 100)}%`} HP`)
    }
    if (profile.foeAttackDelta !== 0) parts.push(`${profile.foeAttackDelta > 0 ? "+" : ""}${profile.foeAttackDelta} attacks`)
    if (profile.foeSaveDcDelta !== 0) parts.push(`${profile.foeSaveDcDelta > 0 ? "+" : ""}${profile.foeSaveDcDelta} save DCs`)
    if (parts.length > 0) lines.push(`${profile.label} difficulty: ${parts.join(", ")}.`)
    if (profile.bossLegendaryActions && character.honourBoss && options.monster) {
      const grant = honourBossGrantFor(options.monster)
      const bossParts: string[] = []
      if (grant.legendaryActionUses > 0) bossParts.push(`${grant.legendaryActionUses} Legendary ${grant.legendaryActionUses === 1 ? "Action" : "Actions"}/round`)
      if (grant.legendaryResistanceUses > 0) bossParts.push(`${grant.legendaryResistanceUses} Legendary Resistance/day`)
      if (bossParts.length > 0) lines.push(`Honour Boss: ${bossParts.join(", ")}.`)
    }
  } else if (character.type === "pc" && mode === "story") {
    lines.push("Story difficulty: heroes stabilize instead of dying; Short Rests restore +25% max HP.")
  }
  return lines
}

/** Tactical prompt note added for the GM on Tactician and Honour modes, or empty string on Story/Balanced. */
export function difficultyTacticalNote(mode?: DifficultyMode | null): string {
  const profile = difficultyProfile(mode)
  if (!profile.aggressiveFocus) return ""
  return `${profile.label} difficulty: hostile foes fight smartly—focusing fire on wounded, spell-concentrating, or exposed heroes, using cover and positioning, and pressing tactical advantages.`
}
