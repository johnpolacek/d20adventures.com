import type { AbilityId, ConditionId, DamageTypeId } from "@d20/srd"
import type { Check } from "./check"
import type { ConditionEntry } from "./condition-entry"
import type { TurnEffect } from "./turn-effect"

/**
 * Pure, Convex-safe encodings and readers for persistent SRD 5.2.1 monster combat effects stored in `turnEffects`
 * (keeping existing saves and Convex validators untouched).
 *
 * Encodings used as `TurnEffect.id`:
 * - `hp-max-mod:<delta>` — Hit Point maximum decrease (e.g. `hp-max-mod:-10`), restored on Long Rest.
 * - `hp-max-mod-locked:<delta>` — Hit Point maximum decrease that does NOT restore on Long Rest while Poisoned (Death Dog, Otyugh).
 * - `immune-24h:<slug>` — 24-hour immunity to a specific monster's ability (`by` = monster id).
 * - `infernal-wound:<dice>:<dc>:<rounds>` — Bearded Devil / Horned Devil bleeding wound; loses `<dice>` HP at round end, closes on spell heal, DC `<dc>` Medicine action, or after `<rounds>` rounds.
 * - `stage2:<ability>:<dc>:<finalCond>:<stage1Cond>:<extra>` — Two-stage save (Cockatrice, Gorgon, Basilisk, Medusa, Brass/Silver Dragons).
 * - `repeat-save:<ability>:<dc>:<conds>:<rounds>:<dmgSpec>:<flags>` — End-of-turn repeating save (Chuul, Doppelganger, Quasit, Vrock, Pit Fiend, Gold Dragon, Harpy, Sphinx, Djinni).
 * - `swallowed:<dmgSpec>:<regurgDmg>:<regurgDc>:<escapeFeet>:<flags>` — Creature swallowed inside `by`.
 * - `engulfed:<dmgSpec>:<escapeDc>:<flags>` — Creature engulfed/whelmed/vortexed inside `by`.
 * - `smothered:<dice>:<type>` — Creature smothered by Animated Rug of Smothering (`by`).
 * - `damage-transfer:<kind>` — Attacker (`by`) halves damage taken and transfers the same amount to this target (Cloaker Attach, Rug of Smothering).
 * - `darkmantle-attach:<covered>` — Darkmantle (`by`) attached to target (`covered` = `"1"` if Blinded+suffocating).
 * - `lycanthrope-curse:<form>` — Cursed Humanoid that becomes `<form>` with 10 HP if dropped to 0 HP.
 * - `death-dog-poison:<dc>:<dice>` — Death Dog Poisoned (HP max locked on Long Rest, subsequent failures drain `<dice>`).
 * - `otyugh-poison:<dc>:<dice>` — Otyugh Poisoned (Long Rest CON save or HP max reduced by `<dice>`).
 * - `break-on-damage:<cond>` — Condition (`unconscious` or `frightened`) that ends early whenever the bearer takes damage.
 * - `slowing-breath` — Copper Dragon Slowing Breath (no Reactions, Speed halved, Action or Bonus Action only).
 * - `fetid-cloud` — Dretch Fetid Cloud (no Reactions, Action or Bonus Action only while Poisoned).
 * - `weakening-breath:<sides>` — Gold Dragon Weakening Breath (STR D20 Disadvantage, `-1d<sides>` damage).
 * - `speed-minus:<feet>` — Speed reduced by `<feet>` (Steam Mephit `-10`).
 * - `cacophony` — Swarm of Ravens Cacophony (Disadvantage on ability checks & attack rolls while Deafened).
 * - `war-cry-adv` — Frost Giant War Cry (Advantage on attack rolls until start of giant's next turn).
 * - `destructible-restrain:<ac>:<hp>:<name>` — Web Strand / Spider Web / Entangling Rope restraint.
 * - `shape-shift:<form>:<size>` — Active monster Shape-Shift form.
 * - `ethereal` — On the Ethereal Plane (Phase Spider, Nightmare).
 * - `ignited-illumination` — Magmin ablaze (10 ft Bright + 10 ft Dim light).
 * - `possessed` / `possessing:<targetId>` — Ghost Possession link.
 * - `rust-ac:<penalty>` / `rust-weapon:<penalty>` — Rust Monster Antennae cumulative corrosion penalty.
 * - `darkness-aura:<radius>` — Darkmantle 15-ft magical darkness Emanation (Concentration).
 * - `whirlwind-zone:<dc>:<radius>:<dice>:<type>` — Djinni movable whirlwind Cylinder (Concentration).
 * - `luring-song:<dc>` — Harpy active Concentration song.
 */

const PERSISTENT_PREFIXES = [
  "hp-max-mod:",
  "hp-max-mod-locked:",
  "immune-24h:",
  "infernal-wound:",
  "stage2:",
  "repeat-save:",
  "swallowed:",
  "engulfed:",
  "smothered:",
  "damage-transfer:",
  "darkmantle-attach:",
  "lycanthrope-curse:",
  "death-dog-poison:",
  "otyugh-poison:",
  "break-on-damage:",
  "weakening-breath:",
  "destructible-restrain:",
  "shape-shift:",
  "ethereal",
  "ignited-illumination",
  "possessed",
  "possessing:",
  "rust-ac:",
  "rust-weapon:",
  "darkness-aura:",
  "whirlwind-zone:",
  "luring-song:",
  "no-healing-while-poisoned",
] as const

/** Whether a `turnEffects` entry persists across round starts (managed by its own duration, save, escape, or rest). */
export function isPersistentMonsterEffect(id: string): boolean {
  return PERSISTENT_PREFIXES.some((prefix) => id === prefix || id.startsWith(prefix))
}

/** Add or replace a turnEffect matching a predicate. */
export function upsertTurnEffect<T extends { turnEffects?: readonly TurnEffect[] }>(
  character: T,
  effect: TurnEffect,
  replace: (existing: TurnEffect) => boolean = (existing) => existing.id === effect.id && existing.by === effect.by
): T {
  const kept = (character.turnEffects ?? []).filter((existing) => !replace(existing))
  return { ...character, turnEffects: [...kept, effect] }
}

/** Remove turnEffects matching a predicate, cleaning up the property when empty. */
export function removeTurnEffects<T extends { turnEffects?: readonly TurnEffect[] }>(
  character: T,
  predicate: (effect: TurnEffect) => boolean
): T {
  if (!character.turnEffects?.some(predicate)) return character
  const left = character.turnEffects.filter((effect) => !predicate(effect))
  const { turnEffects: _, ...rest } = character
  return (left.length ? { ...rest, turnEffects: left } : rest) as T
}

/** Total Hit Point maximum delta (negative number) from monster max-HP reductions (`hp-max-mod:` and `hp-max-mod-locked:`). */
export function hpMaxDeltaFromEffects(character: { turnEffects?: readonly { id: string }[] }): number {
  let delta = 0
  for (const effect of character.turnEffects ?? []) {
    if (effect.id.startsWith("hp-max-mod:")) {
      const n = Number(effect.id.slice("hp-max-mod:".length))
      if (Number.isFinite(n)) delta += n
    } else if (effect.id.startsWith("hp-max-mod-locked:")) {
      const n = Number(effect.id.slice("hp-max-mod-locked:".length))
      if (Number.isFinite(n)) delta += n
    }
  }
  return delta
}

/** Apply an incremental Hit Point maximum reduction (e.g. Vampire Bite, Wight Life Drain, Death Dog, Otyugh). */
export function addMaxHpReduction<T extends { turnEffects?: readonly TurnEffect[] }>(
  character: T,
  amount: number,
  options: { by: string; locked?: boolean }
): T {
  const drop = Math.max(0, Math.round(amount))
  if (drop === 0) return character
  const prefix = options.locked ? "hp-max-mod-locked:" : "hp-max-mod:"
  const existing = (character.turnEffects ?? []).find((e) => e.id.startsWith(prefix))
  const prev = existing ? Number(existing.id.slice(prefix.length)) : 0
  const next = (Number.isFinite(prev) ? prev : 0) - drop
  return upsertTurnEffect(character, { id: `${prefix}${next}`, by: options.by, turns: 2 }, (e) => e.id.startsWith(prefix))
}

/** Rust Monster cumulative AC penalty (negative number). */
export function rustAcPenalty(character: { turnEffects?: readonly { id: string }[] }): number {
  let delta = 0
  for (const effect of character.turnEffects ?? []) {
    if (effect.id.startsWith("rust-ac:")) {
      const n = Number(effect.id.slice("rust-ac:".length))
      if (Number.isFinite(n)) delta += n
    }
  }
  return delta
}

/** Rust Monster cumulative weapon attack penalty (negative number). */
export function rustWeaponPenalty(character: { turnEffects?: readonly { id: string }[] }): number {
  let delta = 0
  for (const effect of character.turnEffects ?? []) {
    if (effect.id.startsWith("rust-weapon:")) {
      const n = Number(effect.id.slice("rust-weapon:".length))
      if (Number.isFinite(n)) delta += n
    }
  }
  return delta
}

/** Whether the character has 24-hour immunity to `by`'s ability `slug`. */
export function hasImmune24h(character: { turnEffects?: readonly TurnEffect[] }, by: string, slug: string): boolean {
  return !!character.turnEffects?.some((e) => e.id === `immune-24h:${slug}` && e.by === by)
}

/** Grant 24-hour immunity to `by`'s ability `slug`. */
export function withImmune24h<T extends { turnEffects?: readonly TurnEffect[] }>(character: T, by: string, slug: string): T {
  return upsertTurnEffect(character, { id: `immune-24h:${slug}`, by, turns: 2 })
}

/** Whether healing is currently blocked on the character (Bearded/Bone Devil, Pit Fiend poison). */
export function isHealingBlocked(character: { turnEffects?: readonly TurnEffect[]; conditions?: readonly ConditionEntry[] }): boolean {
  if (character.turnEffects?.some((e) => e.id === "no-healing")) return true
  if (character.turnEffects?.some((e) => e.id === "no-healing-while-poisoned") && character.conditions?.some((c) => c.id === "poisoned")) return true
  return false
}

/** Whether Reactions are blocked by a monster effect (Copper Dragon Slowing Breath, Dretch Fetid Cloud). */
export function reactionsBlockedByMonsterEffect(character: { turnEffects?: readonly TurnEffect[]; conditions?: readonly ConditionEntry[] }): boolean {
  if (character.turnEffects?.some((e) => e.id === "slowing-breath")) return true
  if (character.turnEffects?.some((e) => e.id === "fetid-cloud") && character.conditions?.some((c) => c.id === "poisoned")) return true
  return false
}

/** Whether a character has an active Infernal Wound. */
export function infernalWoundOf(character: { turnEffects?: readonly TurnEffect[] }): { dice: string; dc: number; rounds: number; by: string } | undefined {
  const entry = character.turnEffects?.find((e) => e.id.startsWith("infernal-wound:"))
  if (!entry) return undefined
  const [, dice, dcStr, roundsStr] = entry.id.split(":")
  if (!dice || !dcStr) return undefined
  return { dice, dc: Number(dcStr), rounds: Number(roundsStr ?? "10"), by: entry.by }
}

/** Close any active Infernal Wound (e.g. when healed by a spell or stanched via Medicine). */
export function closeInfernalWound<T extends { turnEffects?: readonly TurnEffect[] }>(character: T): T {
  return removeTurnEffects(character, (e) => e.id.startsWith("infernal-wound:"))
}

/** Check if a character is currently cursed with lycanthropy, returning the monster stat block id (e.g. `"werewolf"`). */
export function lycanthropeCurseOf(character: { turnEffects?: readonly TurnEffect[] }): string | undefined {
  const entry = character.turnEffects?.find((e) => e.id.startsWith("lycanthrope-curse:"))
  return entry ? entry.id.slice("lycanthrope-curse:".length) : undefined
}

/** Whether a character is currently swallowed by someone, returning parsed swallow details. */
export type SwallowedInfo = {
  by: string
  damage: { dice: string; type: DamageTypeId }[]
  regurgDmg: number
  regurgDc: number
  escapeFeet: number
  blinded: boolean
  noTeleport: boolean
  disgorgeAfterOne: boolean
}

export function encodeDamageSpec(parts: readonly { dice: string; type: DamageTypeId }[]): string {
  return parts.map((p) => `${p.dice}@${p.type}`).join("~")
}

export function decodeDamageSpec(spec: string): { dice: string; type: DamageTypeId }[] {
  if (!spec || spec === "-") return []
  return spec.split("~").flatMap((chunk) => {
    const [dice, type] = chunk.split("@")
    return dice && type ? [{ dice, type: type as DamageTypeId }] : []
  })
}

export function encodeSwallowed(info: Omit<SwallowedInfo, "by">): string {
  const flags = [info.blinded ? "B" : "", info.noTeleport ? "T" : "", info.disgorgeAfterOne ? "1" : ""].join("")
  return `swallowed:${encodeDamageSpec(info.damage)}:${info.regurgDmg}:${info.regurgDc}:${info.escapeFeet}:${flags}`
}

export function swallowedOf(character: { turnEffects?: readonly TurnEffect[] }): SwallowedInfo | undefined {
  const entry = character.turnEffects?.find((e) => e.id.startsWith("swallowed:"))
  if (!entry) return undefined
  const [, dmgSpec, regurgDmg, regurgDc, escapeFeet, flags = ""] = entry.id.split(":")
  return {
    by: entry.by,
    damage: decodeDamageSpec(dmgSpec ?? ""),
    regurgDmg: Number(regurgDmg ?? "0"),
    regurgDc: Number(regurgDc ?? "0"),
    escapeFeet: Number(escapeFeet ?? "5"),
    blinded: flags.includes("B"),
    noTeleport: flags.includes("T"),
    disgorgeAfterOne: flags.includes("1"),
  }
}

/** All creatures currently swallowed by `swallowerId`. */
export function swallowedBy<T extends { id?: string; turnEffects?: readonly TurnEffect[] }>(swallowerId: string, present: readonly T[]): T[] {
  return present.filter((c) => swallowedOf(c)?.by === swallowerId)
}

/** Parsed engulf/whelm/vortex info. */
export type EngulfedInfo = {
  by: string
  damage: { dice: string; type: DamageTypeId }[]
  escapeDc: number
  noVerbal: boolean
  suffocating: boolean
  blinded: boolean
}

export function encodeEngulfed(info: Omit<EngulfedInfo, "by">): string {
  const flags = [info.noVerbal ? "V" : "", info.suffocating ? "S" : "", info.blinded ? "B" : ""].join("")
  return `engulfed:${encodeDamageSpec(info.damage)}:${info.escapeDc}:${flags}`
}

export function engulfedOf(character: { turnEffects?: readonly TurnEffect[] }): EngulfedInfo | undefined {
  const entry = character.turnEffects?.find((e) => e.id.startsWith("engulfed:"))
  if (!entry) return undefined
  const [, dmgSpec, escapeDc, flags = ""] = entry.id.split(":")
  return {
    by: entry.by,
    damage: decodeDamageSpec(dmgSpec ?? ""),
    escapeDc: Number(escapeDc ?? "12"),
    noVerbal: flags.includes("V"),
    suffocating: flags.includes("S"),
    blinded: flags.includes("B"),
  }
}

/** Parsed stage-2 save info (Petrifying Gaze/Breath/Bite, Sleep Breath, Paralyzing Breath). */
export type Stage2Info = {
  by: string
  ability: AbilityId
  dc: number
  finalCondition: ConditionId
  stage1Condition: ConditionId
  /** Extra flags: "D" = ends on damage, "R" = stage 2 repeats save end of each turn (1 min), "24H" = 24h petrified. */
  flags: string
}

export function encodeStage2(info: Omit<Stage2Info, "by">): string {
  return `stage2:${info.ability}:${info.dc}:${info.finalCondition}:${info.stage1Condition}:${info.flags}`
}

export function stage2EffectsOf(character: { turnEffects?: readonly TurnEffect[] }): Stage2Info[] {
  return (character.turnEffects ?? []).flatMap((e): Stage2Info[] => {
    if (!e.id.startsWith("stage2:")) return []
    const [, ability, dc, finalCondition, stage1Condition, flags = ""] = e.id.split(":")
    if (!ability || !dc || !finalCondition || !stage1Condition) return []
    return [{ by: e.by, ability: ability as AbilityId, dc: Number(dc), finalCondition: finalCondition as ConditionId, stage1Condition: stage1Condition as ConditionId, flags }]
  })
}

/** Parsed repeating-save info. */
export type RepeatSaveInfo = {
  id: string
  by: string
  ability: AbilityId
  dc: number
  conditions: ConditionId[]
  rounds: number
  damage: { dice: string; type: DamageTypeId }[]
  /** Flags: "D" = ends on damage, "H" = blocks healing while active, "W<n>" = weakening breath die sides. */
  flags: string
}

export function encodeRepeatSave(info: Omit<RepeatSaveInfo, "id" | "by">): string {
  const conds = info.conditions.length ? info.conditions.join(",") : "-"
  const dmg = info.damage.length ? encodeDamageSpec(info.damage) : "-"
  return `repeat-save:${info.ability}:${info.dc}:${conds}:${info.rounds}:${dmg}:${info.flags}`
}

export function repeatSaveEffectsOf(character: { turnEffects?: readonly TurnEffect[] }): RepeatSaveInfo[] {
  return (character.turnEffects ?? []).flatMap((e): RepeatSaveInfo[] => {
    if (!e.id.startsWith("repeat-save:")) return []
    const [, ability, dc, conds, rounds, dmg, flags = ""] = e.id.split(":")
    if (!ability || !dc) return []
    return [
      {
        id: e.id,
        by: e.by,
        ability: ability as AbilityId,
        dc: Number(dc),
        conditions: conds && conds !== "-" ? (conds.split(",") as ConditionId[]) : [],
        rounds: Number(rounds ?? "10"),
        damage: decodeDamageSpec(dmg ?? "-"),
        flags,
      },
    ]
  })
}

/** Damage reduction die sides from Gold Dragon Weakening Breath, if any. */
export function weakeningDamageDieSides(character: { turnEffects?: readonly TurnEffect[] }): number {
  let maxSides = 0
  for (const e of character.turnEffects ?? []) {
    if (e.id.startsWith("weakening-breath:")) {
      const n = Number(e.id.slice("weakening-breath:".length))
      if (Number.isFinite(n)) maxSides = Math.max(maxSides, n)
    }
  }
  return maxSides
}

/** Attack roll modes from monster turnEffects (War Cry Advantage, Weakening Breath STR Disadvantage, Cacophony Disadvantage, Darkmantle Attach Advantage). */
export function attackModesFromMonsterEffects(
  attacker: { id?: string; turnEffects?: readonly TurnEffect[]; conditions?: readonly ConditionEntry[] },
  target: { id?: string; turnEffects?: readonly TurnEffect[] },
  attackAbility?: AbilityId
): { mode: "advantage" | "disadvantage"; from: string }[] {
  const modes: { mode: "advantage" | "disadvantage"; from: string }[] = []
  if (attacker.turnEffects?.some((e) => e.id === "war-cry-adv")) modes.push({ mode: "advantage", from: "War Cry" })
  if (attackAbility === "str" && weakeningDamageDieSides(attacker) > 0) modes.push({ mode: "disadvantage", from: "Weakening Breath" })
  if (attacker.turnEffects?.some((e) => e.id === "cacophony") && attacker.conditions?.some((c) => c.id === "deafened")) {
    modes.push({ mode: "disadvantage", from: "Cacophony" })
  }
  if (attacker.id && target.turnEffects?.some((e) => e.id.startsWith("darkmantle-attach:") && e.by === attacker.id)) {
    modes.push({ mode: "advantage", from: "Darkmantle Crush" })
  }
  return modes
}

/** Check/save modes from monster turnEffects (Weakening Breath STR D20 Disadvantage, Cacophony ability check Disadvantage). */
export function checkModesFromMonsterEffects(
  character: { turnEffects?: readonly TurnEffect[]; conditions?: readonly ConditionEntry[] },
  check: Check
): { mode: "advantage" | "disadvantage"; from: string }[] {
  const modes: { mode: "advantage" | "disadvantage"; from: string }[] = []
  const isStr =
    (check.kind === "ability" && check.ability === "str") ||
    (check.kind === "save" && check.ability === "str") ||
    (check.kind === "skill" && check.skill === "athletics")
  if (isStr && weakeningDamageDieSides(character) > 0) modes.push({ mode: "disadvantage", from: "Weakening Breath" })
  if (check.kind !== "save" && character.turnEffects?.some((e) => e.id === "cacophony") && character.conditions?.some((c) => c.id === "deafened")) {
    modes.push({ mode: "disadvantage", from: "Cacophony" })
  }
  return modes
}

/** Movement modifiers from monster turnEffects (Slowing Breath halves speed, Steam Mephit -10 ft, Darkmantle attached Speed 0). */
export function movementFromMonsterEffects(
  character: { id?: string; turnEffects?: readonly TurnEffect[] },
  present?: readonly { turnEffects?: readonly TurnEffect[] }[]
): { halved: boolean; reduced: number } {
  const halved = !!character.turnEffects?.some((e) => e.id === "slowing-breath")
  let reduced = 0
  for (const e of character.turnEffects ?? []) {
    if (e.id.startsWith("speed-minus:")) {
      const n = Number(e.id.slice("speed-minus:".length))
      if (Number.isFinite(n)) reduced = Math.max(reduced, n)
    }
  }
  if (character.id && present?.some((other) => other.turnEffects?.some((e) => e.id.startsWith("darkmantle-attach:") && e.by === character.id))) {
    reduced = 9999
  }
  return { halved, reduced }
}

/** Find a creature bound to `holderId` via damage-transfer (Cloaker Attach or Animated Rug of Smothering). */
export function damageTransferTargetId(holderId: string, present: readonly { id?: string; turnEffects?: readonly TurnEffect[] }[]): string | undefined {
  return present.find((other) => other.turnEffects?.some((e) => e.id.startsWith("damage-transfer:") && e.by === holderId))?.id
}

/** Human-readable label for a monster turnEffect, for UI and prompts. */
export function monsterEffectWord(effect: TurnEffect): string | undefined {
  const id = effect.id
  if (id.startsWith("hp-max-mod:") || id.startsWith("hp-max-mod-locked:")) {
    const val = Number(id.slice(id.indexOf(":") + 1))
    return Number.isFinite(val) && val !== 0 ? `Max HP ${val}` : undefined
  }
  if (id.startsWith("infernal-wound:")) return "Infernal Wound"
  if (id.startsWith("swallowed:")) return "Swallowed"
  if (id.startsWith("engulfed:")) return "Engulfed"
  if (id.startsWith("smothered:")) return "Smothered"
  if (id.startsWith("darkmantle-attach:")) return id.endsWith(":1") ? "Covered by Darkmantle" : "Darkmantle Attached"
  if (id.startsWith("lycanthrope-curse:")) return `Cursed (${id.slice("lycanthrope-curse:".length)})`
  if (id === "slowing-breath") return "Slowed by Breath"
  if (id === "fetid-cloud") return "Nauseated (Fetid Cloud)"
  if (id.startsWith("weakening-breath:")) return `Weakened (-1d${id.slice("weakening-breath:".length)} damage)`
  if (id.startsWith("speed-minus:")) return `Speed -${id.slice("speed-minus:".length)} ft`
  if (id === "cacophony") return "Cacophony"
  if (id === "war-cry-adv") return "War Cry (Advantage)"
  if (id.startsWith("destructible-restrain:")) return `Restrained (${id.split(":")[3] ?? "Web"})`
  if (id.startsWith("shape-shift:")) return `Shape-Shifted (${id.split(":")[1]})`
  if (id === "ethereal") return "Ethereal Plane"
  if (id === "ignited-illumination") return "Ablaze"
  if (id === "possessed") return "Possessed"
  if (id.startsWith("rust-ac:")) return `Corroded Armor (${id.slice("rust-ac:".length)} AC)`
  if (id.startsWith("rust-weapon:")) return `Corroded Weapon (${id.slice("rust-weapon:".length)} atk)`
  if (id.startsWith("darkness-aura:")) return "Darkness Aura"
  if (id.startsWith("whirlwind-zone:")) return "Whirlwind"
  if (id.startsWith("luring-song:")) return "Luring Song"
  return undefined
}
