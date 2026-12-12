import type { AbilityId, DamageTypeId } from "@d20/srd"
import { classById } from "@d20/srd/classes"
import { equipmentById } from "@d20/srd/equipment"
import { z } from "zod"
import { isDead, isIncapacitated } from "../../utils/turn-actors"
import { defensesOf, resolveAttack } from "../attack"
import { resolveCheck, type Roller } from "../check"
import { type ClassRules, type Featured, type SaveRule, withTurnEffect } from "../class-rules"
import { withCondition } from "../conditions"
import { withDamage, withHealing } from "../death"
import { deriveSheet } from "../derive"
import { hasFeature, usedThisTurn, usesLeft, withFeatureUsed } from "../feature-rules"
import { classLevelOf } from "../multiclass"
import { canReact, withReaction } from "../reactions"
import { failureCosts, withSaveAnswered } from "../save-rules"
import type { Sheet } from "../sheet"
import { areEnemies, sameSide } from "../sides"
import { feetBetween } from "../space"
import { withSpellEffect } from "../spell-effects"
import { type Castee, rollSave, spellcastingOf } from "../spells"
import type { SpellEffect, TurnEffect } from "../turn-effect"

/**
 * Deterministic L3–L20 mechanics for the 8 arcane & full-caster house subclasses:
 * - Bard: College of Valor, College of Whispers
 * - Sorcerer: Chaos Sorcery, Tempest Sorcery
 * - Warlock: Archfey Patron, Duskblade Patron
 * - Wizard: Abjurer, Diviner
 */

// ── Feature IDs ──────────────────────────────────────────────────────────────
const BARDIC_INSPIRATION = "bard-bardic-inspiration"
const COMBAT_INSPIRATION = "college-of-valor-combat-inspiration"
const BATTLE_MAGIC = "college-of-valor-battle-magic"

const PSYCHIC_BLADES = "college-of-whispers-psychic-blades"
const WORDS_OF_TERROR = "college-of-whispers-words-of-terror"
const MANTLE_SHADOWS = "college-of-whispers-mantle-of-shadows"
const SHADOW_LORE = "college-of-whispers-shadow-lore"

const FONT_OF_MAGIC = "sorcerer-font-of-magic"
const TIDES_OF_CHAOS = "chaos-sorcery-tides-of-chaos"
const BEND_LUCK = "chaos-sorcery-bend-luck"
const CONTROLLED_CHAOS = "chaos-sorcery-controlled-chaos"
const SPELL_BOMBARDMENT = "chaos-sorcery-spell-bombardment"

const TEMPESTUOUS_MAGIC = "tempest-sorcery-tempestuous-magic"
const HEART_OF_STORM = "tempest-sorcery-heart-of-the-storm"
const STORMS_FURY = "tempest-sorcery-storms-fury"
const WIND_SOUL = "tempest-sorcery-wind-soul"

const STEPS_OF_FEY = "archfey-patron-steps-of-the-fey"
const MISTY_ESCAPE = "archfey-patron-misty-escape"
const BEGUILING_DEFENSES = "archfey-patron-beguiling-defenses"
const BEWITCHING_MAGIC = "archfey-patron-bewitching-magic"

const HEXED_WARRIOR = "duskblade-patron-hexed-warrior"
const DUSKBLADE_CURSE = "duskblade-patron-duskblade-curse"
const UMBRAL_AEGIS = "duskblade-patron-umbral-aegis"
const ARMOR_OF_HEXES = "duskblade-patron-armor-of-hexes"
const MASTER_OF_HEXES = "duskblade-patron-master-of-hexes"

const ARCANE_WARD = "abjurer-arcane-ward"
const PROJECTED_WARD = "abjurer-projected-ward"
const SPELL_BREAKER = "abjurer-spell-breaker"
const SPELL_RESISTANCE = "abjurer-spell-resistance"

const PORTENT = "diviner-portent"
const EXPERT_DIVINATION = "diviner-expert-divination"
const THIRD_EYE = "diviner-third-eye"
const GREATER_PORTENT = "diviner-greater-portent"

// ── Shared helpers ───────────────────────────────────────────────────────────
const addTurnEffect = <T extends object>(character: T, id: string, by: string): T =>
  withTurnEffect(character as T & { turnEffects?: readonly TurnEffect[] }, id, by) as T

const withTempHp = <T extends { tempHitPoints?: number }>(character: T, amount: number): T => ({
  ...character,
  tempHitPoints: Math.max(character.tempHitPoints ?? 0, Math.max(0, amount)),
})

const modOf = (character: Roller, ability: AbilityId): number => (character.sheet ? deriveSheet(character.sheet).abilityModifiers[ability] : 0)
const pbOf = (character: Roller): number => (character.sheet ? deriveSheet(character.sheet).proficiencyBonus : 2)

const hasLasting = (character: { id?: string; spellEffects?: readonly SpellEffect[] }, spell: string, by?: string): boolean =>
  !!character.spellEffects?.some((e) => e.spell === spell && (by ? e.by === by : !character.id || e.by === character.id))

const spellDcOf = (character: Roller, fallbackAbility: AbilityId): number =>
  spellcastingOf(character)?.saveDc ?? (8 + pbOf(character) + modOf(character, fallbackAbility))

const isWeaponAttack = (attackId: string): boolean => equipmentById.get(attackId)?.kind === "weapon"

const bardicDieOf = (sheet: Sheet | undefined): number => {
  if (!sheet) return 6
  const lvl = classLevelOf(sheet, "bard")
  return (classById.get("bard")?.levels[Math.max(0, lvl - 1)]?.bardicDie ?? 6) as number
}

function restoreOneUse<T extends { featureUses?: Record<string, number> }>(character: T, featureId: string): T {
  const used = character.featureUses?.[featureId] ?? 0
  if (used <= 0) return character
  return { ...character, featureUses: { ...character.featureUses, [featureId]: used - 1 } }
}

const STORM_TYPES: readonly DamageTypeId[] = ["lightning", "thunder"]

// ── 1. BARD: College of Valor & College of Whispers ──────────────────────────

export const bardSubclasses: ClassRules = {
  class: "bard",
  checkModes: (character, check) => {
    const modes = []
    if (hasFeature(character, WORDS_OF_TERROR) && check.kind === "skill" && check.skill === "deception") {
      modes.push({ mode: "advantage" as const, from: "Words of Terror" })
    }
    if (
      hasFeature(character, MANTLE_SHADOWS) &&
      hasLasting(character as { id?: string; spellEffects?: readonly SpellEffect[] }, MANTLE_SHADOWS) &&
      check.kind === "skill" &&
      (check.skill === "stealth" || check.skill === "intimidation")
    ) {
      modes.push({ mode: "advantage" as const, from: "Mantle of Shadows" })
    }
    return modes
  },
  choices: [
    {
      key: "psychicBlades",
      rides: "attack",
      offer: (character) => (hasFeature(character, PSYCHIC_BLADES) && usesLeft(character, BARDIC_INSPIRATION) > 0 ? true : undefined),
      prompt: () => `   - PSYCHIC BLADES: on a weapon hit, "psychicBlades" is true to spend 1 Bardic Inspiration for extra Psychic damage.\n`,
      field: () => z.boolean().optional().describe("True to spend Bardic Inspiration on Psychic Blades damage"),
    },
  ],
  bonusActions: [
    {
      id: "valor-combat-inspiration",
      feature: BARDIC_INSPIRATION,
      name: "Combat Inspiration",
      spends: true,
      targeted: true,
      offer: (character) => hasFeature(character, COMBAT_INSPIRATION) && usesLeft(character, BARDIC_INSPIRATION) > 0,
      use: ({ characters, actor, target }) => {
        const ally = characters.find((c) => c.id === target && c.id !== actor.id && sameSide(c, actor) && !isDead(c))
        if (!ally) return { characters }
        const die = bardicDieOf(actor.sheet)
        const after = characters.map((c) => {
          if (c.id === actor.id) return withFeatureUsed(c, BARDIC_INSPIRATION)
          if (c.id === ally.id) return addTurnEffect({ ...c, inspiration: { die, by: actor.id } }, "combat-inspired", actor.id)
          return c
        })
        return {
          characters: after,
          use: {
            feature: BARDIC_INSPIRATION,
            name: "Combat Inspiration",
            target: ally.id,
            fact: `${actor.name} inspires ${ally.name} with Combat Inspiration (d${die} for damage or defense).`,
          },
        }
      },
    },
    {
      id: MANTLE_SHADOWS,
      feature: MANTLE_SHADOWS,
      offer: (character) => hasFeature(character, MANTLE_SHADOWS) && usesLeft(character, MANTLE_SHADOWS) > 0,
      use: ({ characters, actor, action }) => {
        const temp = 2 * (actor.sheet ? classLevelOf(actor.sheet, "bard") : 6)
        const cloaked = withSpellEffect(withTempHp(withFeatureUsed(actor, MANTLE_SHADOWS), temp), { spell: MANTLE_SHADOWS, by: actor.id, turns: 10 })
        return {
          characters: characters.map((c) => (c.id === actor.id ? cloaked : c)),
          use: {
            feature: MANTLE_SHADOWS,
            name: action.name,
            fact: `${actor.name} wraps themselves in Mantle of Shadows: +${temp} Temporary Hit Points and Advantage on Stealth and Intimidation.`,
          },
        }
      },
    },
    {
      id: SHADOW_LORE,
      feature: SHADOW_LORE,
      targeted: true,
      offer: (character) => hasFeature(character, SHADOW_LORE) && usesLeft(character, SHADOW_LORE) > 0,
      use: ({ characters, actor, target, action, roll }) => {
        const foe = characters.find((c) => c.id === target && areEnemies(actor, c) && !isDead(c))
        if (!foe) return { characters }
        const dc = spellDcOf(actor, "cha")
        const d20 = () => roll(20)
        const thrown = rollSave({
          target: foe as unknown as Castee,
          ability: "wis",
          dc,
          d20,
          roll,
          characters: characters as unknown as Castee[],
          against: ["frightened"],
          stakes: { conditions: ["frightened"] },
        })
        const answered = withSaveAnswered(characters, foe.id, thrown, thrown, foe.name)
        const after = answered.characters.map((c) => {
          if (c.id === actor.id) return withFeatureUsed(c, SHADOW_LORE)
          if (c.id === foe.id && !thrown.success) return withCondition(c, { id: "frightened", source: actor.id, span: "minute", feature: SHADOW_LORE }).character
          return c
        })
        return {
          characters: after,
          use: {
            feature: SHADOW_LORE,
            name: action.name,
            target: foe.id,
            fact: thrown.success
              ? `${foe.name} resists ${actor.name}'s Shadow Lore (saved DC ${dc}).`
              : `${actor.name}'s Shadow Lore Frightens ${foe.name} for 1 minute (failed DC ${dc}).`,
          },
        }
      },
    },
  ],
  hits: [
    {
      id: COMBAT_INSPIRATION,
      damage: ({ attacker, attack, weapon, turnOf }) => {
        if (!isWeaponAttack(attack.id)) return undefined
        const inspired = (attacker as { inspiration?: { die: number; by: string } }).inspiration
        if (!inspired || !attacker.turnEffects?.some((e) => e.id === "combat-inspired")) return undefined
        if (usedThisTurn(attacker, "combat-inspired-used", turnOf)) return undefined
        return { name: "Combat Inspiration", damage: { dice: `1d${inspired.die}`, type: weapon?.damage.type ?? "slashing" }, once: "combat-inspired-used" }
      },
    },
    {
      id: BATTLE_MAGIC,
      damage: ({ attacker, attack, weapon, turnOf }) => {
        if (!hasFeature(attacker, BATTLE_MAGIC) || !isWeaponAttack(attack.id)) return undefined
        if (!attacker.turnEffects?.some((e) => e.id === "battle-magic") || usedThisTurn(attacker, "battle-magic-used", turnOf)) return undefined
        return { name: "Battle Magic", damage: { amount: Math.max(1, modOf(attacker, "cha")), type: weapon?.damage.type ?? "slashing" }, once: "battle-magic-used" }
      },
    },
    {
      id: PSYCHIC_BLADES,
      damage: ({ attacker, attack, choices, turnOf }) => {
        if (!attacker.sheet || !hasFeature(attacker, PSYCHIC_BLADES) || !isWeaponAttack(attack.id)) return undefined
        if (!choices?.psychicBlades || usesLeft(attacker, BARDIC_INSPIRATION) < 1 || usedThisTurn(attacker, "psychic-blades", turnOf)) return undefined
        const lvl = classLevelOf(attacker.sheet, "bard")
        const dice = lvl >= 15 ? "8d6" : lvl >= 10 ? "5d6" : lvl >= 5 ? "3d6" : "2d6"
        return { name: "Psychic Blades", damage: { dice, type: "psychic" }, once: "psychic-blades" }
      },
      landed: ({ characters, attackerId, added }) =>
        added.includes("Psychic Blades") ? characters.map((c) => (c.id === attackerId ? withFeatureUsed(c, BARDIC_INSPIRATION) : c)) : characters,
    },
  ],
  reactions: [
    {
      id: COMBAT_INSPIRATION,
      name: "Combat Inspiration",
      has: (character) => hasFeature(character, COMBAT_INSPIRATION),
      onDamage: ({ target, taken, hit, ask, roll }) => {
        if (taken <= 0) return undefined
        const die = target.inspiration?.die ?? (hasFeature(target, COMBAT_INSPIRATION) && usesLeft(target, BARDIC_INSPIRATION) > 0 ? bardicDieOf(target.sheet) : undefined)
        if (!die) return undefined
        if (!ask(true, `${target.name} can turn aside ${hit} with Combat Inspiration.`)) return undefined
        const reduction = roll(die) + Math.max(1, modOf(target, "cha"))
        const afterTaken = Math.max(0, taken - reduction)
        const hadHeldDie = !!target.inspiration
        return {
          taken: afterTaken,
          reaction: {
            by: target.id,
            id: COMBAT_INSPIRATION,
            name: "Combat Inspiration",
            text: `${target.name} invokes Combat Inspiration, reducing damage by ${taken - afterTaken} (to ${afterTaken}).`,
          },
          answer: ({ characters }) => ({
            characters: characters.map((c) => {
              if (c.id !== target.id) return c
              if (hadHeldDie) {
                const { inspiration: _, ...rest } = c
                return rest as typeof c
              }
              return withFeatureUsed(c, BARDIC_INSPIRATION)
            }),
          }),
        }
      },
    },
  ],
  spellCast: ({ caster, spell, item, characters }) => {
    if (item || !hasFeature(caster, BATTLE_MAGIC) || !spell.classes.includes("bard") || spell.castingTime.unit !== "action") return undefined
    const ready = addTurnEffect(caster, "battle-magic", caster.id)
    return {
      characters: characters.map((c) => (c.id === caster.id ? ready : c)),
      facts: [`${caster.name}'s Battle Magic empowers their next weapon strike.`],
    }
  },
  turnEffects: [
    { id: "combat-inspired", span: 2, words: () => "Combat Inspiration" },
    { id: "combat-inspired-used", span: 1 },
    { id: "psychic-blades", span: 1 },
    { id: "battle-magic-used", span: 1 },
    {
      id: "battle-magic",
      span: 2,
      words: () => "Battle Magic",
      attacking: (_effect, _bearer, _target, attack) => (attack && isWeaponAttack(attack.id) ? [{ mode: "advantage", from: "Battle Magic" }] : []),
    },
  ],
}

// ── 2. SORCERER: Chaos Sorcery & Tempest Sorcery ─────────────────────────────

const chaosSaves: SaveRule = ({ character, result, stakes, d20, roll }) => {
  if (!character.sheet || !failureCosts(character, stakes)) return undefined
  if (hasFeature(character, TIDES_OF_CHAOS) && usesLeft(character, TIDES_OF_CHAOS) > 0) {
    const dice = Array.from({ length: result.mode === "normal" ? 1 : 2 }, () => d20())
    const rerolled = resolveCheck({ dice, bonus: result.bonus, dc: result.dc, mode: result.mode, adds: result.adds })
    return { result: rerolled, feature: TIDES_OF_CHAOS, name: "Tides of Chaos" }
  }
  if (hasFeature(character, BEND_LUCK) && usesLeft(character, FONT_OF_MAGIC) > 0 && result.dc - result.total <= 4 && roll) {
    const bonus = roll(4)
    const total = result.total + bonus
    return {
      result: { ...result, total, success: total >= result.dc, adds: [...(result.adds ?? []), { from: "Bend Luck", amount: bonus }] },
      feature: FONT_OF_MAGIC,
      name: "Bend Luck",
    }
  }
  return undefined
}

export const sorcererSubclasses: ClassRules = {
  class: "sorcerer",
  speed: (character) => (hasFeature(character, WIND_SOUL) ? 60 : undefined),
  ignoresResistance: (character) => (hasFeature(character, WIND_SOUL) ? STORM_TYPES : []),
  saves: [chaosSaves],
  checks: [
    ({ character, check, result, roll }) => {
      if (check.kind === "save" || result.success) return undefined
      if (hasFeature(character, TIDES_OF_CHAOS) && usesLeft(character, TIDES_OF_CHAOS) > 0) {
        const rerolled = resolveCheck({ dice: [roll(20)], bonus: result.bonus, dc: result.dc, mode: "normal", adds: result.adds })
        return { result: rerolled, after: (spender) => withFeatureUsed(spender, TIDES_OF_CHAOS) }
      }
      if (hasFeature(character, BEND_LUCK) && usesLeft(character, FONT_OF_MAGIC) > 0 && result.dc - result.total <= 4) {
        const bonus = roll(4)
        const total = result.total + bonus
        return {
          result: { ...result, total, success: total >= result.dc, adds: [...(result.adds ?? []), { from: "Bend Luck", amount: bonus }] },
          after: (spender) => withFeatureUsed(spender, FONT_OF_MAGIC),
        }
      }
      return undefined
    },
  ],
  attackRescues: [
    {
      feature: TIDES_OF_CHAOS,
      name: "Tides of Chaos",
      rescue: ({ attacker, roll, d20 }) => {
        if (!hasFeature(attacker, TIDES_OF_CHAOS) || usesLeft(attacker, TIDES_OF_CHAOS) < 1) return undefined
        return resolveAttack({ dice: [d20()], bonus: roll.bonus, armorClass: roll.armorClass, mode: "normal" })
      },
      spend: (attacker) => withFeatureUsed(attacker, TIDES_OF_CHAOS),
      words: (name, first, now) => `${name} bends fate on the miss (${first.total}): ${now.total} against AC ${now.armorClass} (${now.hit ? "a hit" : "still a miss"}).`,
    },
  ],
  reactions: [
    {
      id: BEND_LUCK,
      name: "Bend Luck",
      has: (character) => hasFeature(character, BEND_LUCK),
      onAttackRoll: ({ characters, attacker, rolled, hit, roll, ask }) => {
        if (!rolled.roll.hit || rolled.roll.natural === 20) return undefined
        const margin = rolled.roll.total - rolled.roll.armorClass
        if (margin >= 4) return undefined
        const sorcerer = characters.find(
          (c) =>
            c.id !== attacker.id &&
            hasFeature(c, BEND_LUCK) &&
            usesLeft(c, FONT_OF_MAGIC) > 0 &&
            areEnemies(c, attacker) &&
            canReact(c) &&
            !isDead(c) &&
            !isIncapacitated(c) &&
            (feetBetween(c as Featured & { position?: { x: number; y: number } }, attacker as Featured & { position?: { x: number; y: number } }) ?? 0) <= 30
        )
        if (!sorcerer) return undefined
        if (!ask(sorcerer.id, true, `${sorcerer.name} can spend 1 Sorcery Point on Bend Luck against ${hit}.`)) return undefined
        const penalty = roll(4)
        const total = rolled.roll.total - penalty
        const stillHits = total >= rolled.roll.armorClass
        return {
          characters: characters.map((c) => (c.id === sorcerer.id ? withReaction(withFeatureUsed(c, FONT_OF_MAGIC)) : c)),
          rolled: { ...rolled, roll: { ...rolled.roll, total, hit: stillHits, critical: stillHits && rolled.roll.critical } },
          reaction: {
            by: sorcerer.id,
            id: BEND_LUCK,
            name: "Bend Luck",
            text: `${sorcerer.name} twists probability with Bend Luck (−${penalty}, total ${total}): ${stillHits ? "still hits" : "turns the hit into a miss"}!`,
          },
        }
      },
    },
    {
      id: STORMS_FURY,
      name: "Storm's Fury",
      has: (character) => hasFeature(character, STORMS_FURY),
      onDamage: ({ target, attacker, taken, hit, ask }) => {
        if (!target.sheet || !hasFeature(target, STORMS_FURY) || usesLeft(target, STORMS_FURY) < 1 || taken <= 0) return undefined
        const dist = feetBetween(target as Featured & { position?: { x: number; y: number } }, attacker as Featured & { position?: { x: number; y: number } })
        if (dist !== undefined && dist > 5) return undefined
        if (!ask(true, `${target.name} can lash back at ${attacker.name} with Storm's Fury after ${hit}.`)) return undefined
        const dmg = classLevelOf(target.sheet, "sorcerer")
        return {
          taken,
          reaction: {
            by: target.id,
            id: STORMS_FURY,
            name: "Storm's Fury",
            text: `${target.name} answers with Storm's Fury, shocking ${attacker.name}!`,
          },
          answer: ({ characters }) => {
            const foe = characters.find((c) => c.id === attacker.id) ?? attacker
            const ignore = hasFeature(target, WIND_SOUL)
            const immune = defensesOf(foe).immunities?.includes("lightning")
            const resists = !ignore && defensesOf(foe).resistances?.includes("lightning")
            const dealt = immune ? 0 : resists ? Math.floor(dmg / 2) : dmg
            const hurt = withDamage(foe, dealt, { types: ["lightning"] }).character
            return {
              characters: characters.map((c) => {
                if (c.id === target.id) return withFeatureUsed(c, STORMS_FURY)
                if (c.id === attacker.id) return hurt
                return c
              }),
              reaction: {
                by: target.id,
                id: STORMS_FURY,
                name: "Storm's Fury",
                text: `${attacker.name} takes ${dealt} Lightning damage from Storm's Fury.`,
              },
            }
          },
        }
      },
    },
  ],
  spellDamageRolled: ({ caster, spell, rolled, first, roll }) => {
    let parts = rolled.parts.map((part) => ({ ...part, dice: [...part.dice] }))
    const notes: string[] = []

    // Controlled Chaos: reroll any 1s on a Sorcerer spell's damage dice once
    if (hasFeature(caster, CONTROLLED_CHAOS) && spell.classes.includes("sorcerer")) {
      let rerolledCount = 0
      parts = parts.map((part) => {
        if (!part.sides || !part.dice.length) return part
        const sides = part.sides
        let delta = 0
        const nextDice = part.dice.map((die) => {
          if (die !== 1) return die
          rerolledCount++
          const fresh = roll(sides)
          delta += fresh - die
          return fresh
        })
        return delta !== 0 ? { ...part, dice: nextDice, total: part.total + delta } : part
      })
      if (rerolledCount > 0) notes.push(`Controlled Chaos rerolls ${rerolledCount} die${rerolledCount === 1 ? "" : "s"} of 1`)
    }

    // Spell Bombardment: on first roll, if any die rolled its max value, add 1 extra die of that size
    if (first && hasFeature(caster, SPELL_BOMBARDMENT) && spell.classes.includes("sorcerer")) {
      const idx = parts.findIndex((p) => p.sides && p.dice.some((d) => d === p.sides))
      if (idx >= 0) {
        const part = parts[idx]
        const extra = roll(part.sides!)
        parts[idx] = { ...part, dice: [...part.dice, extra], total: part.total + extra }
        notes.push(`Spell Bombardment surges for +${extra} (${part.type})`)
      }
    }

    // Wind Soul: +CHA modifier on first damage roll of Lightning or Thunder spell
    if (first && hasFeature(caster, WIND_SOUL) && parts[0] && STORM_TYPES.includes(parts[0].type)) {
      const bonus = Math.max(1, modOf(caster, "cha"))
      parts[0] = { ...parts[0], bonus: parts[0].bonus + bonus, total: parts[0].total + bonus }
      notes.push(`Wind Soul adds +${bonus} ${parts[0].type}`)
    }

    if (!notes.length) return undefined
    const total = parts.reduce((sum, p) => sum + p.total, 0)
    return { rolled: { parts, total }, fact: `${notes.join("; ")}.` }
  },
  spellCast: ({ caster, spell, slot, item, characters }) => {
    if (item || !caster.sheet || !slot || slot < 1) return undefined
    let nextChars = [...characters]
    const facts: string[] = []

    // Tides of Chaos recharges when casting a leveled Sorcerer spell
    if (hasFeature(caster, TIDES_OF_CHAOS) && spell.classes.includes("sorcerer") && ((caster as { featureUses?: Record<string, number> }).featureUses?.[TIDES_OF_CHAOS] ?? 0) > 0) {
      nextChars = nextChars.map((c) => (c.id === caster.id ? restoreOneUse(c as typeof c & { featureUses?: Record<string, number> }, TIDES_OF_CHAOS) : c))
      facts.push(`${caster.name}'s Tides of Chaos surges back!`)
    }

    // Tempestuous Magic: disengage + extra movement after leveled Sorcerer spell
    if (hasFeature(caster, TEMPESTUOUS_MAGIC) && spell.classes.includes("sorcerer")) {
      nextChars = nextChars.map((c) => (c.id === caster.id ? addTurnEffect(c, "tempestuous-magic", caster.id) : c))
      facts.push(`${caster.name} rides swirling winds (Tempestuous Magic: no Opportunity Attacks).`)
    }

    // Heart of the Storm: deal half Sorcerer level Lightning to enemies within 10 ft when casting Lightning/Thunder spell
    const dealsStorm = !!spell.damage?.some((d) => d.types.some((t) => STORM_TYPES.includes(t)))
    if (hasFeature(caster, HEART_OF_STORM) && dealsStorm) {
      const dmg = Math.max(1, Math.floor(classLevelOf(caster.sheet, "sorcerer") / 2))
      const hitNames: string[] = []
      const ignore = hasFeature(caster, WIND_SOUL)
      nextChars = nextChars.map((c) => {
        if (c.id === caster.id || !areEnemies(caster, c) || isDead(c)) return c
        const dist = feetBetween(caster as Featured & { position?: { x: number; y: number } }, c as Featured & { position?: { x: number; y: number } })
        if (dist !== undefined && dist > 10) return c
        const immune = defensesOf(c).immunities?.includes("lightning")
        const resists = !ignore && defensesOf(c).resistances?.includes("lightning")
        const taken = immune ? 0 : resists ? Math.floor(dmg / 2) : dmg
        hitNames.push(`${c.name} (${taken})`)
        return withDamage(c, taken, { types: ["lightning"] }).character
      })
      if (hitNames.length) facts.push(`Heart of the Storm shocks nearby foes for Lightning damage: ${hitNames.join(", ")}.`)
    }

    return facts.length ? { characters: nextChars, facts } : undefined
  },
  turnEffects: [{ id: "tempestuous-magic", span: 1, words: () => "Tempestuous Magic", disengages: true, extraHalfSpeed: true }],
}

// ── 3. WARLOCK: Archfey Patron & Duskblade Patron ────────────────────────────

export const warlockSubclasses: ClassRules = {
  class: "warlock",
  conditionImmunities: (character) => (hasFeature(character, BEGUILING_DEFENSES) ? ["charmed"] : []),
  checkModes: (character, check) =>
    hasFeature(character, BEGUILING_DEFENSES) && check.kind === "save" && check.ability === "wis"
      ? [{ mode: "advantage", from: "Beguiling Defenses" }]
      : [],
  spellsGiven: (character) =>
    hasFeature(character, STEPS_OF_FEY) && usesLeft(character, STEPS_OF_FEY) > 0
      ? [{ feature: STEPS_OF_FEY, name: "Steps of the Fey", spells: ["misty-step"], first: true }]
      : [],
  attack: (character, attack) => {
    if (!character.sheet || !hasFeature(character, HEXED_WARRIOR)) return attack
    const weapon = equipmentById.get(attack.id)
    if (weapon?.kind !== "weapon" || weapon.attackType !== "melee") return attack
    const mods = deriveSheet(character.sheet).abilityModifiers
    const finesse = (weapon.properties ?? []).includes("finesse")
    const base = finesse ? Math.max(mods.str, mods.dex) : mods.str
    const diff = mods.cha - base
    if (diff <= 0) return attack
    const [first, ...rest] = attack.damage
    const bump = (dice?: string): string | undefined => {
      if (!dice) return dice
      const m = /^(\d+d\d+)(?: ([+-]) (\d+))?$/.exec(dice)
      if (!m) return dice
      const cur = m[3] ? (m[2] === "-" ? -Number(m[3]) : Number(m[3])) : 0
      const next = cur + diff
      return next === 0 ? m[1] : `${m[1]} ${next > 0 ? "+" : "-"} ${Math.abs(next)}`
    }
    return {
      ...attack,
      bonus: attack.bonus + diff,
      damage: first ? [{ ...first, ...(first.dice ? { dice: bump(first.dice) } : { amount: (first.amount ?? 0) + diff }) }, ...rest] : attack.damage,
    }
  },
  bonusActions: [
    {
      id: DUSKBLADE_CURSE,
      feature: DUSKBLADE_CURSE,
      targeted: true,
      offer: (character) => hasFeature(character, DUSKBLADE_CURSE) && usesLeft(character, DUSKBLADE_CURSE) > 0,
      use: ({ characters, actor, target, action }) => {
        const foe = characters.find((c) => c.id === target && areEnemies(actor, c) && !isDead(c))
        if (!foe) return { characters }
        const after = characters.map((c) => {
          if (c.id === actor.id) return withFeatureUsed(c, DUSKBLADE_CURSE)
          if (c.id === foe.id) return withSpellEffect(c, { spell: DUSKBLADE_CURSE, by: actor.id, turns: 10 })
          return c
        })
        return {
          characters: after,
          use: {
            feature: DUSKBLADE_CURSE,
            name: action.name,
            target: foe.id,
            fact: `${actor.name} lays Duskblade's Curse upon ${foe.name} (+PB damage, 19–20 crit, heal on fell).`,
          },
        }
      },
    },
  ],
  hits: [
    {
      id: DUSKBLADE_CURSE,
      damage: ({ attacker, target, weapon }) => {
        if (!hasFeature(attacker, DUSKBLADE_CURSE) || !target || !attacker.id) return undefined
        if (!hasLasting(target as { id?: string; spellEffects?: readonly SpellEffect[] }, DUSKBLADE_CURSE, attacker.id)) return undefined
        return { name: "Duskblade's Curse", damage: { amount: pbOf(attacker), type: weapon?.damage.type ?? "slashing" } }
      },
    },
  ],
  spellHit: ({ caster, target }) => {
    if (!hasFeature(caster, DUSKBLADE_CURSE)) return undefined
    if (!hasLasting(target as { id?: string; spellEffects?: readonly SpellEffect[] }, DUSKBLADE_CURSE, caster.id)) return undefined
    return { name: "Duskblade's Curse", bonus: pbOf(caster) }
  },
  felled: ({ character, felled }) => {
    if (!character.sheet || !hasFeature(character, DUSKBLADE_CURSE)) return undefined
    if (!hasLasting(felled as { id?: string; spellEffects?: readonly SpellEffect[] }, DUSKBLADE_CURSE, character.id)) return undefined
    const amount = classLevelOf(character.sheet, "warlock") + Math.max(1, modOf(character, "cha"))
    let next = withHealing(character as typeof character & { type: string }, amount) as typeof character
    const parts = [`regains ${amount} Hit Points`]
    if (hasFeature(character, UMBRAL_AEGIS)) {
      next = withTempHp(next, amount)
      parts.push(`gains ${amount} Temporary Hit Points (Umbral Aegis)`)
    }
    if (hasFeature(character, MASTER_OF_HEXES)) {
      next = restoreOneUse(next as typeof next & { featureUses?: Record<string, number> }, DUSKBLADE_CURSE) as typeof next
      parts.push("reclaims Duskblade's Curse (Master of Hexes)")
    }
    return {
      character: next,
      name: "Duskblade's Curse",
      text: `${character.name ?? "The Warlock"} reaps ${felled.name ?? "the cursed foe"}: ${parts.join(", ")}.`,
    }
  },
  reactions: [
    {
      id: MISTY_ESCAPE,
      name: "Misty Escape",
      has: (character) => hasFeature(character, MISTY_ESCAPE),
      onDamage: ({ target, taken, hit, ask }) => {
        if (!hasFeature(target, MISTY_ESCAPE) || usesLeft(target, MISTY_ESCAPE) < 1 || taken <= 0) return undefined
        if (!ask(true, `${target.name} can vanish with Misty Escape against ${hit}.`)) return undefined
        const halved = Math.floor(taken / 2)
        return {
          taken: halved,
          reaction: {
            by: target.id,
            id: MISTY_ESCAPE,
            name: "Misty Escape",
            text: `${target.name} vanishes in silver mist (Misty Escape), halving damage to ${halved} and turning Invisible.`,
          },
          answer: ({ characters }) => ({
            characters: characters.map((c) =>
              c.id === target.id ? withCondition(withFeatureUsed(c, MISTY_ESCAPE), { id: "invisible", source: target.id, span: "turn", feature: MISTY_ESCAPE }).character : c
            ),
          }),
        }
      },
    },
    {
      id: ARMOR_OF_HEXES,
      name: "Armor of Hexes",
      has: (character) => hasFeature(character, ARMOR_OF_HEXES),
      onAttackRoll: ({ characters, attacker, rolled, hit, roll, ask }) => {
        if (!rolled.roll.hit) return undefined
        const warlock = characters.find(
          (c) =>
            hasFeature(c, ARMOR_OF_HEXES) &&
            hasLasting(attacker as { id?: string; spellEffects?: readonly SpellEffect[] }, DUSKBLADE_CURSE, c.id) &&
            canReact(c) &&
            !isDead(c) &&
            !isIncapacitated(c)
        )
        if (!warlock) return undefined
        if (!ask(warlock.id, true, `${warlock.name} can invoke Armor of Hexes against ${attacker.name}'s ${hit}.`)) return undefined
        const d6 = roll(6)
        const missed = d6 >= 4
        return {
          characters: characters.map((c) => (c.id === warlock.id ? withReaction(c) : c)),
          rolled: missed ? { ...rolled, roll: { ...rolled.roll, hit: false, critical: false } } : rolled,
          reaction: {
            by: warlock.id,
            id: ARMOR_OF_HEXES,
            name: "Armor of Hexes",
            text: `${warlock.name} invokes Armor of Hexes (rolled ${d6} on d6): ${missed ? "the cursed attack misses!" : "the blow still lands."}`,
          },
        }
      },
    },
  ],
  spellCast: ({ caster, spell, slot, item, characters, roll }) => {
    if (item || !caster.sheet) return undefined
    let nextChars = [...characters]
    const facts: string[] = []
    if (hasFeature(caster, STEPS_OF_FEY) && spell.id === "misty-step") {
      const temp = roll(10)
      nextChars = nextChars.map((c) => (c.id === caster.id ? withTempHp(c as typeof c & { tempHitPoints?: number }, temp) : c))
      facts.push(`${caster.name}'s Steps of the Fey grants ${temp} Temporary Hit Points.`)
    }
    if (hasFeature(caster, BEWITCHING_MAGIC) && slot && slot >= 1 && (spell.school === "enchantment" || spell.school === "illusion")) {
      const temp = classLevelOf(caster.sheet, "warlock") + Math.max(1, modOf(caster, "cha"))
      nextChars = nextChars.map((c) =>
        c.id === caster.id ? withTempHp(restoreOneUse(c as typeof c & { featureUses?: Record<string, number> }, STEPS_OF_FEY), temp) : c
      )
      facts.push(`${caster.name}'s Bewitching Magic restores a use of Steps of the Fey and grants ${temp} Temporary Hit Points.`)
    }
    return facts.length ? { characters: nextChars, facts } : undefined
  },
}

// ── 4. WIZARD: Abjurer & Diviner ─────────────────────────────────────────────

const PORTENT_HIGH = 18
const PORTENT_LOW = 2

const portentSave: SaveRule = ({ character, result, stakes }) => {
  if (!character.sheet || !hasFeature(character, PORTENT) || usesLeft(character, PORTENT) < 1) return undefined
  if (!failureCosts(character, stakes)) return undefined
  const kept = (result.adds ?? []).reduce((sum, add) => sum + add.amount, 0)
  if (PORTENT_HIGH + result.bonus + kept < result.dc) return undefined
  const foretold = resolveCheck({ dice: [PORTENT_HIGH], bonus: result.bonus, dc: result.dc, mode: "normal", adds: result.adds })
  return { result: foretold, feature: PORTENT, name: "Portent" }
}

export const wizardSubclasses: ClassRules = {
  class: "wizard",
  initiativeAdvantage: (character) => hasFeature(character, GREATER_PORTENT),
  concentrationModes: (character) => (hasFeature(character, SPELL_BREAKER) ? [{ mode: "advantage", from: "Spell Breaker" }] : []),
  checkModes: (character, check) => {
    const modes = []
    if (hasFeature(character, SPELL_RESISTANCE) && check.kind === "save" && (check.ability === "int" || check.ability === "wis" || check.ability === "cha")) {
      modes.push({ mode: "advantage" as const, from: "Spell Resistance" })
    }
    if (hasFeature(character, THIRD_EYE) && check.kind === "skill" && (check.skill === "perception" || check.skill === "investigation")) {
      modes.push({ mode: "advantage" as const, from: "Third Eye" })
    }
    return modes
  },
  sees: (character, other) => {
    if (!hasFeature(character, THIRD_EYE) || character.id === other.id) return undefined
    const d = defensesOf(other)
    const bits = [
      d.resistances?.length ? `Resists: ${d.resistances.join(", ")}` : "",
      d.immunities?.length ? `Immune: ${d.immunities.join(", ")}` : "",
      d.vulnerabilities?.length ? `Vulnerable: ${d.vulnerabilities.join(", ")}` : "",
    ].filter(Boolean)
    return bits.length ? `Third Eye (${bits.join("; ")})` : "Third Eye (no special damage defenses)"
  },
  saves: [portentSave],
  checks: [
    ({ character, check, result }) => {
      if (check.kind === "save" || result.success || !hasFeature(character, PORTENT) || usesLeft(character, PORTENT) < 1) return undefined
      const kept = (result.adds ?? []).reduce((sum, add) => sum + add.amount, 0)
      if (PORTENT_HIGH + result.bonus + kept < result.dc) return undefined
      const foretold = resolveCheck({ dice: [PORTENT_HIGH], bonus: result.bonus, dc: result.dc, mode: "normal", adds: result.adds })
      return { result: foretold, after: (spender) => withFeatureUsed(spender, PORTENT) }
    },
  ],
  attackRescues: [
    {
      feature: PORTENT,
      name: "Portent",
      rescue: ({ attacker, roll, extra }) => {
        if (!hasFeature(attacker, PORTENT) || usesLeft(attacker, PORTENT) < 1) return undefined
        if (PORTENT_HIGH + roll.bonus + extra < roll.armorClass) return undefined
        return resolveAttack({ dice: [PORTENT_HIGH], bonus: roll.bonus, armorClass: roll.armorClass, mode: "normal" })
      },
      spend: (attacker) => withFeatureUsed(attacker, PORTENT),
      words: (name, first, now) => `${name} overwrites the miss (${first.total}) with a foretold ${PORTENT_HIGH}: ${now.total} against AC ${now.armorClass} (a hit!).`,
    },
  ],
  reactions: [
    {
      id: PROJECTED_WARD,
      name: "Projected Ward",
      has: (character) => hasFeature(character, PROJECTED_WARD),
      onAnyDamage: ({ characters, target, taken, hit, ask }) => {
        if (taken <= 0) return undefined
        const abjurer = characters.find(
          (c) =>
            c.id !== target.id &&
            hasFeature(c, PROJECTED_WARD) &&
            (c.tempHitPoints ?? 0) > 0 &&
            sameSide(c, target) &&
            canReact(c) &&
            !isDead(c) &&
            !isIncapacitated(c) &&
            (feetBetween(c as Featured & { position?: { x: number; y: number } }, target as Featured & { position?: { x: number; y: number } }) ?? 0) <= 30
        )
        if (!abjurer) return undefined
        if (!ask(abjurer.id, true, `${abjurer.name} can project their Arcane Ward to shield ${target.name} from ${hit}.`)) return undefined
        const ward = abjurer.tempHitPoints ?? 0
        const absorbed = Math.min(taken, ward)
        const afterTaken = taken - absorbed
        return {
          characters: characters.map((c) => (c.id === abjurer.id ? withReaction({ ...c, tempHitPoints: ward - absorbed }) : c)),
          taken: afterTaken,
          reaction: {
            by: abjurer.id,
            id: PROJECTED_WARD,
            name: "Projected Ward",
            text: `${abjurer.name} projects their Arcane Ward, absorbing ${absorbed} damage for ${target.name} (${afterTaken} taken).`,
          },
        }
      },
    },
    {
      id: PORTENT,
      name: "Portent",
      has: (character) => hasFeature(character, PORTENT),
      onAttackRoll: ({ characters, attacker, rolled, hit, ask }) => {
        if (!rolled.roll.hit) return undefined
        const foretoldTotal = PORTENT_LOW + rolled.roll.bonus
        if (foretoldTotal >= rolled.roll.armorClass) return undefined
        const diviner = characters.find(
          (c) =>
            c.id !== attacker.id &&
            hasFeature(c, PORTENT) &&
            usesLeft(c, PORTENT) > 0 &&
            areEnemies(c, attacker) &&
            canReact(c) &&
            !isDead(c) &&
            !isIncapacitated(c) &&
            (feetBetween(c as Featured & { position?: { x: number; y: number } }, attacker as Featured & { position?: { x: number; y: number } }) ?? 0) <= 60
        )
        if (!diviner) return undefined
        if (!ask(diviner.id, true, `${diviner.name} can spend Portent to turn ${attacker.name}'s ${hit} into a miss.`)) return undefined
        return {
          characters: characters.map((c) => (c.id === diviner.id ? withReaction(withFeatureUsed(c, PORTENT)) : c)),
          rolled: { ...rolled, roll: { ...rolled.roll, dice: [PORTENT_LOW], natural: PORTENT_LOW, total: foretoldTotal, hit: false, critical: false } },
          reaction: {
            by: diviner.id,
            id: PORTENT,
            name: "Portent",
            text: `${diviner.name} calls upon Portent (foretold ${PORTENT_LOW}): ${attacker.name}'s attack misses (${foretoldTotal} vs AC ${rolled.roll.armorClass})!`,
          },
        }
      },
    },
  ],
  spellCast: ({ caster, spell, slot, item, characters }) => {
    if (item || !caster.sheet || !slot || slot < 1) return undefined
    let nextChars = [...characters]
    const facts: string[] = []

    // Arcane Ward: casting a leveled Abjuration spell weaves or recharges Temp HP ward up to 2× Wizard level + INT
    if (hasFeature(caster, ARCANE_WARD) && spell.school === "abjuration") {
      const maxWard = 2 * classLevelOf(caster.sheet, "wizard") + Math.max(1, modOf(caster, "int"))
      const cur = (caster as { tempHitPoints?: number }).tempHitPoints ?? 0
      const nextWard = cur === 0 ? maxWard : Math.min(maxWard, cur + 2 * slot)
      nextChars = nextChars.map((c) => (c.id === caster.id ? { ...c, tempHitPoints: nextWard } : c))
      facts.push(`${caster.name}'s Arcane Ward holds ${nextWard} Temporary Hit Points.`)
    }

    // Expert Divination: casting a Divination spell with a level 2+ slot recovers one expended lower-level slot (up to level 5)
    if (hasFeature(caster, EXPERT_DIVINATION) && spell.school === "divination" && slot >= 2) {
      const spent = (caster as { spellSlots?: readonly number[] }).spellSlots ?? []
      const maxRecover = Math.min(slot - 1, 5)
      let recoveredLevel = 0
      for (let lvl = maxRecover; lvl >= 1; lvl--) {
        if ((spent[lvl - 1] ?? 0) > 0) {
          recoveredLevel = lvl
          break
        }
      }
      if (recoveredLevel > 0) {
        const updatedSlots = [...spent]
        updatedSlots[recoveredLevel - 1] = Math.max(0, updatedSlots[recoveredLevel - 1] - 1)
        nextChars = nextChars.map((c) => (c.id === caster.id ? { ...c, spellSlots: updatedSlots } : c))
        facts.push(`${caster.name}'s Expert Divination restores one expended level ${recoveredLevel} spell slot.`)
      }
    }

    return facts.length ? { characters: nextChars, facts } : undefined
  },
}

export const arcaneSubclassRules: readonly ClassRules[] = [bardSubclasses, sorcererSubclasses, warlockSubclasses, wizardSubclasses]
