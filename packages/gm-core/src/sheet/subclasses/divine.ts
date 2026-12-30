import type { AbilityId, DamageTypeId } from "@d20/srd"
import { equipmentById } from "@d20/srd/equipment"
import { z } from "zod"
import { hasFled, isDead } from "../../utils/turn-actors"
import { attacksOf, defensesOf, resolveAttack, rollDamage, UNARMED_STRIKE } from "../attack"
import type { Roller } from "../check"
import { type CastChoice, type ClassRules, type Featured, type SaveRule, withTurnEffect } from "../class-rules"
import { withCondition } from "../conditions"
import { withDamage, withHealing } from "../death"
import { deriveSheet } from "../derive"
import { hasFeature, usedThisTurn, usesLeft, withFeatureUsed } from "../feature-rules"
import type { Harm } from "../harm"
import { hitPointsOf } from "../hit-points"
import { classLevelOf } from "../multiclass"
import { failureCosts, withSaveAnswered } from "../save-rules"
import type { Sheet } from "../sheet"
import { areEnemies } from "../sides"
import { shovedTo } from "../floor-areas"
import { feetBetween } from "../space"
import { withSpellEffect } from "../spell-effects"
import { type Castee, rollSave, slotsLeft, spellcastingOf, spellLabel } from "../spells"
import type { SpellEffect, TurnEffect } from "../turn-effect"

/**
 * Deterministic L3–L20 mechanics for the 8 divine & half-caster house subclasses:
 * - Paladin: Oath of Vigilance, Oath of the Wilds
 * - Ranger: Duskwarden, Packwarden
 * - Cleric: Storm Domain, Shadow Domain
 * - Druid: Circle of Wildfang, Circle of Aether
 */

// ── Feature IDs ──────────────────────────────────────────────────────────────
const PALADIN_CD = "paladin-channel-divinity"
const VOW_OF_PURSUIT = "oath-of-vigilance-vow-of-pursuit"
const RELENTLESS_PURSUER = "oath-of-vigilance-relentless-pursuer"
const SOUL_OF_RECKONING = "oath-of-vigilance-soul-of-reckoning"
const AVENGING_RADIANCE = "oath-of-vigilance-avenging-radiance"

const NATURES_SNARE = "oath-of-the-wilds-natures-snare"
const AURA_OF_WARDING = "oath-of-the-wilds-aura-of-warding"
const UNDYING_SENTINEL = "oath-of-the-wilds-undying-sentinel"
const ELDER_CHAMPION = "oath-of-the-wilds-elder-champion"

const DUSK_AMBUSHER = "duskwarden-dusk-ambusher"
const UMBRAL_SIGHT = "duskwarden-umbral-sight"
const IRON_MIND = "duskwarden-iron-mind"
const STALKERS_FLURRY = "duskwarden-stalkers-flurry"
const SHADOWY_DODGE = "duskwarden-shadowy-dodge"

const PRIMAL_BOND = "packwarden-primal-bond"
const COORDINATED_TRAINING = "packwarden-coordinated-training"
const BESTIAL_FURY = "packwarden-bestial-fury"
const SHARED_VIGOR = "packwarden-shared-vigor"

const CLERIC_CD = "cleric-channel-divinity"
const WRATH_OF_STORM = "storm-domain-wrath-of-the-storm"
const DESTRUCTIVE_WRATH = "storm-domain-destructive-wrath"
const THUNDERBOLT_STRIKE = "storm-domain-thunderbolt-strike"
const STORMBORN = "storm-domain-stormborn"

const BLESSING_VEIL = "shadow-domain-blessing-of-the-veil"
const INVOKE_MIRAGE = "shadow-domain-invoke-mirage"
const CLOAK_SHADOWS = "shadow-domain-cloak-of-shadows"
const MASTER_ILLUSIONS = "shadow-domain-master-of-illusions"

const WILD_SHAPE = "druid-wild-shape"
const COMBAT_WILD_SHAPE = "circle-of-wildfang-combat-wild-shape"
const PRIMAL_STRIKES = "circle-of-wildfang-primal-strikes"
const MOONLIGHT_STEP = "circle-of-wildfang-moonlight-step"
const LUNAR_FORM = "circle-of-wildfang-lunar-form"

const STAR_MAP = "circle-of-aether-star-map"
const STARRY_FORM = "circle-of-aether-starry-form"
const COSMIC_OMEN = "circle-of-aether-cosmic-omen"
const TWINKLING = "circle-of-aether-twinkling-constellations"
const FULL_OF_STARS = "circle-of-aether-full-of-stars"

// ── Shared helpers ───────────────────────────────────────────────────────────
const addTurnEffect = <T extends object>(character: T, id: string, by: string): T =>
  withTurnEffect(character as T & { turnEffects?: readonly TurnEffect[] }, id, by) as T

const withTempHp = <T extends { tempHitPoints?: number }>(character: T, amount: number): T => ({
  ...character,
  tempHitPoints: Math.max(character.tempHitPoints ?? 0, Math.max(0, amount)),
})

const modOf = (character: Roller, ability: AbilityId): number => (character.sheet ? deriveSheet(character.sheet).abilityModifiers[ability] : 0)

const hasLasting = (character: { id?: string; spellEffects?: readonly SpellEffect[] }, spell: string, by?: string): boolean =>
  !!character.spellEffects?.some((e) => e.spell === spell && (by ? e.by === by : !character.id || e.by === character.id))

const spellDcOf = (character: Roller, fallbackAbility: AbilityId): number =>
  spellcastingOf(character)?.saveDc ?? (8 + (character.sheet ? deriveSheet(character.sheet).proficiencyBonus : 2) + modOf(character, fallbackAbility))

function damageShare(target: Roller | undefined, type: DamageTypeId): number {
  if (!target) return 1
  const d = defensesOf(target)
  if (d.immunities?.includes(type)) return 0
  return (d.resistances?.includes(type) ? 0.5 : 1) * (d.vulnerabilities?.includes(type) ? 2 : 1)
}

const isMeleeWeapon = (attackId: string): boolean => {
  const weapon = equipmentById.get(attackId)
  return weapon?.kind === "weapon" && weapon.attackType === "melee"
}

const isWeaponAttack = (attackId: string): boolean => equipmentById.get(attackId)?.kind === "weapon"

function spendLevel5Slot<T extends { spellSlots?: readonly number[] }>(character: T): T {
  const slots = [...(character.spellSlots ?? [])]
  while (slots.length < 5) slots.push(0)
  slots[4] = (slots[4] ?? 0) + 1
  return { ...character, spellSlots: slots }
}

const hasLevel5Slot = (character: Pick<Featured, "sheet" | "spellSlots">): number | undefined => ((slotsLeft(character)[4] ?? 0) > 0 ? 5 : undefined)

// ── 1. PALADIN: Oath of Vigilance & Oath of the Wilds ────────────────────────

export const paladinSubclasses: ClassRules = {
  class: "paladin",
  auras: [
    {
      feature: AURA_OF_WARDING,
      conditionImmunities: () => ["poisoned"],
    },
  ],
  speed: (character) => (hasFeature(character, AVENGING_RADIANCE) && hasLasting(character as { id?: string; spellEffects?: readonly SpellEffect[] }, AVENGING_RADIANCE) ? 60 : undefined),
  sunlightAura: (character) =>
    hasFeature(character, AVENGING_RADIANCE) && hasLasting(character as { id?: string; spellEffects?: readonly SpellEffect[] }, AVENGING_RADIANCE)
      ? { bright: 30, dim: 60 }
      : undefined,
  attackModes: ({ attacker, target }) =>
    hasFeature(attacker, VOW_OF_PURSUIT) && hasLasting(target, VOW_OF_PURSUIT, attacker.id) ? [{ mode: "advantage", from: "Vow of Pursuit" }] : [],
  bonusActions: [
    {
      id: VOW_OF_PURSUIT,
      feature: PALADIN_CD,
      name: "Vow of Pursuit",
      spends: true,
      targeted: true,
      offer: (character) => hasFeature(character, VOW_OF_PURSUIT) && usesLeft(character, PALADIN_CD) > 0,
      use: ({ characters, actor, target }) => {
        const foe = characters.find((c) => c.id === target && areEnemies(actor, c) && !isDead(c))
        if (!foe) return { characters }
        const after = characters.map((c) => {
          if (c.id === actor.id) return withFeatureUsed(c, PALADIN_CD)
          if (c.id === foe.id) return withSpellEffect(c, { spell: VOW_OF_PURSUIT, by: actor.id, turns: 10 })
          return c
        })
        return {
          characters: after,
          use: {
            feature: PALADIN_CD,
            name: "Vow of Pursuit",
            target: foe.id,
            fact: `${actor.name} swears a Vow of Pursuit against ${foe.name}: Advantage on attack rolls against them for 1 minute.`,
          },
        }
      },
    },
    {
      id: AVENGING_RADIANCE,
      feature: AVENGING_RADIANCE,
      buys: hasLevel5Slot,
      use: ({ characters, actor, action }) => {
        const paid = action.slot ? spendLevel5Slot(actor) : withFeatureUsed(actor, AVENGING_RADIANCE)
        const radiant = withSpellEffect(paid, { spell: AVENGING_RADIANCE, by: actor.id, turns: 100 })
        return {
          characters: characters.map((c) => (c.id === actor.id ? radiant : c)),
          use: {
            feature: AVENGING_RADIANCE,
            name: action.name,
            fact: `${actor.name} activates Avenging Radiance: 60-ft Fly Speed, 30-ft bright sunlight, and terrifying aura for 10 minutes.`,
          },
        }
      },
    },
    {
      id: NATURES_SNARE,
      feature: PALADIN_CD,
      name: "Nature's Snare",
      spends: true,
      targeted: true,
      offer: (character) => hasFeature(character, NATURES_SNARE) && usesLeft(character, PALADIN_CD) > 0,
      use: ({ characters, actor, target, roll }) => {
        const foe = characters.find((c) => c.id === target && areEnemies(actor, c) && !isDead(c))
        if (!foe) return { characters }
        const dc = spellDcOf(actor, "cha")
        const d20 = () => roll(20)
        const thrown = rollSave({
          target: foe as unknown as Castee,
          ability: "str",
          dc,
          d20,
          roll,
          characters: characters as unknown as Castee[],
          against: ["restrained"],
          stakes: { conditions: ["restrained"] },
        })
        const answered = withSaveAnswered(characters, foe.id, thrown, thrown, foe.name)
        const after = answered.characters.map((c) => {
          if (c.id === actor.id) return withFeatureUsed(c, PALADIN_CD)
          if (c.id === foe.id && !thrown.success) return withCondition(c, { id: "restrained", source: actor.id, span: "minute", feature: NATURES_SNARE }).character
          return c
        })
        return {
          characters: after,
          use: {
            feature: PALADIN_CD,
            name: "Nature's Snare",
            target: foe.id,
            fact: thrown.success
              ? `${foe.name} breaks free of ${actor.name}'s Nature's Snare (saved DC ${dc}).`
              : `${actor.name}'s Nature's Snare Restrains ${foe.name} in spectral vines (failed DC ${dc}).`,
          },
        }
      },
    },
    {
      id: ELDER_CHAMPION,
      feature: ELDER_CHAMPION,
      buys: hasLevel5Slot,
      use: ({ characters, actor, action }) => {
        const paid = action.slot ? spendLevel5Slot(actor) : withFeatureUsed(actor, ELDER_CHAMPION)
        const elder = withSpellEffect(paid, { spell: ELDER_CHAMPION, by: actor.id, turns: 10 })
        return {
          characters: characters.map((c) => (c.id === actor.id ? elder : c)),
          use: {
            feature: ELDER_CHAMPION,
            name: action.name,
            fact: `${actor.name} invokes Elder Champion: 10 HP regeneration each turn and Bonus Action Paladin spells for 1 minute.`,
          },
        }
      },
    },
  ],
  bonusCasts: [
    {
      id: ELDER_CHAMPION,
      takes: (character, spell) =>
        hasFeature(character, ELDER_CHAMPION) &&
        hasLasting(character, ELDER_CHAMPION) &&
        spell.classes.includes("paladin") &&
        spell.castingTime.unit === "action",
      words: "Elder Champion",
      note: "Elder Champion: you can cast Paladin spells with a casting time of an action as a Bonus Action.",
      pay: (character) => ({ character, fact: `${character.name ?? "The Paladin"} casts with Elder Champion's swiftness.` }),
    },
  ],
  hits: [
    {
      id: SOUL_OF_RECKONING,
      damage: ({ attacker, target, turnOf }) => {
        if (!hasFeature(attacker, SOUL_OF_RECKONING) || !target || !attacker.id) return undefined
        if (!hasLasting(target as { id?: string; spellEffects?: readonly SpellEffect[] }, VOW_OF_PURSUIT, attacker.id)) return undefined
        if (usedThisTurn(attacker, "soul-of-reckoning", turnOf)) return undefined
        return { name: "Soul of Reckoning", damage: { dice: "1d8", type: "radiant" }, once: "soul-of-reckoning" }
      },
    },
    {
      id: RELENTLESS_PURSUER,
      after: ({ attacker, target, attack }) => {
        if (!hasFeature(attacker, RELENTLESS_PURSUER) || !isMeleeWeapon(attack.id)) return undefined
        return {
          target: withTurnEffect(target, "pursued-slow", attacker.id ?? ""),
          rider: { id: RELENTLESS_PURSUER, effect: "slowed", took: true },
          conditions: [],
        }
      },
      words: (attacker, target) => ` ${attacker}'s Relentless Pursuer slows ${target} by 15 feet.`,
    },
  ],
  reactions: [
    {
      id: SOUL_OF_RECKONING,
      name: "Soul of Reckoning",
      has: (character) => hasFeature(character, SOUL_OF_RECKONING),
      strikesBack: ({ target, attacker }) => {
        if (!hasFeature(target, SOUL_OF_RECKONING)) return undefined
        if (!hasLasting(attacker as { id?: string; spellEffects?: readonly SpellEffect[] }, VOW_OF_PURSUIT, target.id)) return undefined
        return attacksOf(target).find((a) => isMeleeWeapon(a.id))?.id ?? UNARMED_STRIKE
      },
    },
  ],
  downed: ({ was, now }) => {
    if (!now.sheet || !hasFeature(now, UNDYING_SENTINEL) || usesLeft(now, UNDYING_SENTINEL) < 1) return undefined
    const lvl = classLevelOf(now.sheet, "paladin")
    const restored = Math.max(1, 3 * lvl)
    const standing = withFeatureUsed(withHealing({ ...now, hitPoints: 1 } as typeof now & { type: string }, restored - 1), UNDYING_SENTINEL) as typeof now
    return {
      character: standing,
      name: "Undying Sentinel",
      text: `${was.name ?? "The Paladin"} defies death with Undying Sentinel, dropping to 1 HP and regaining ${restored - 1} Hit Points (now ${standing.hitPoints}).`,
    }
  },
  roundStart: (character, round) => {
    if (!character.sheet || isDead(character) || hasFled(character)) return { character }
    if (hasFeature(character, ELDER_CHAMPION) && hasLasting(character as { id?: string; spellEffects?: readonly SpellEffect[] }, ELDER_CHAMPION)) {
      const hp = hitPointsOf(character as Featured)
      if (hp && hp.current >= 1 && hp.current < hp.maximum) {
        const healed = withHealing(character as typeof character & { type: string }, 10) as typeof character
        return {
          character: healed,
          told: { name: "Elder Champion", text: `${character.name ?? "The Paladin"} regains 10 Hit Points from Elder Champion.` },
        }
      }
    }
    if (round && hasFeature(character, AVENGING_RADIANCE) && hasLasting(character as { id?: string; spellEffects?: readonly SpellEffect[] }, AVENGING_RADIANCE)) {
      // Avenging Radiance: mention active sunlight & fear aura (individual enemy saves run on enemies' turns).
      return {
        character,
        told: { name: "Avenging Radiance", text: `${character.name ?? "The Paladin"}'s Avenging Radiance blazes in bright sunlight (30 ft).` },
      }
    }
    return { character }
  },
  turnEffects: [
    { id: "soul-of-reckoning", span: 1 },
    { id: "pursued-slow", span: 2, words: () => "Relentless Pursuer", slowsBy: 15 },
  ],
}

// ── 2. RANGER: Duskwarden & Packwarden ───────────────────────────────────────

export const rangerSubclasses: ClassRules = {
  class: "ranger",
  checkModes: (character, check) => {
    const modes = []
    if (hasFeature(character, UMBRAL_SIGHT) && check.kind === "skill" && check.skill === "stealth") {
      modes.push({ mode: "advantage" as const, from: "Umbral Sight" })
    }
    if (hasFeature(character, IRON_MIND) && check.kind === "save" && check.ability === "wis") {
      modes.push({ mode: "advantage" as const, from: "Iron Mind" })
    }
    if (hasFeature(character, PRIMAL_BOND) && check.kind === "skill" && (check.skill === "animal-handling" || check.skill === "survival")) {
      modes.push({ mode: "advantage" as const, from: "Primal Bond" })
    }
    return modes
  },
  initiative: (character) => {
    if (!hasFeature(character, DUSK_AMBUSHER)) return character
    const id = (character as { id?: string }).id ?? "ranger"
    return addTurnEffect(character, "dusk-ambush", id)
  },
  hits: [
    {
      id: DUSK_AMBUSHER,
      damage: ({ attacker, attack, turnOf }) => {
        if (!hasFeature(attacker, DUSK_AMBUSHER) || !isWeaponAttack(attack.id)) return undefined
        if (!attacker.turnEffects?.some((e) => e.id === "dusk-ambush")) return undefined
        if (usedThisTurn(attacker, "dusk-ambush-hit", turnOf)) return undefined
        const dice = hasFeature(attacker, STALKERS_FLURRY) ? "2d8" : "1d8"
        return { name: "Dusk Ambusher", damage: { dice, type: "psychic" }, once: "dusk-ambush-hit" }
      },
    },
  ],
  attackRescues: [
    {
      feature: STALKERS_FLURRY,
      name: "Stalker's Flurry",
      rescue: ({ attacker, roll, d20 }) => {
        if (!hasFeature(attacker, STALKERS_FLURRY)) return undefined
        if (usedThisTurn(attacker, "stalkers-flurry", attacker.id)) return undefined
        return resolveAttack({ dice: [d20()], bonus: roll.bonus, armorClass: roll.armorClass, mode: "normal" })
      },
      spend: (attacker, turnOf) => addTurnEffect(attacker, "stalkers-flurry", turnOf ?? attacker.id ?? ""),
      words: (name, first, now) => `${name} immediately rerolls the miss (${first.total}): ${now.total} against AC ${now.armorClass} (${now.hit ? "a hit" : "still a miss"}).`,
    },
  ],
  bonusActions: [
    {
      id: PRIMAL_BOND,
      feature: PRIMAL_BOND,
      targeted: true,
      moveBonus: (character) => (hasFeature(character, COORDINATED_TRAINING) ? 10 : 0),
      use: ({ characters, actor, target, action, roll }) => {
        const foe = characters.find((c) => c.id === target && areEnemies(actor, c) && !isDead(c))
        if (!foe) return { characters }
        const wis = Math.max(1, modOf(actor, "wis"))
        const strikes = hasFeature(actor, BESTIAL_FURY) ? 2 : 1
        const type: DamageTypeId = hasFeature(actor, COORDINATED_TRAINING) ? "force" : "piercing"
        const marked = hasFeature(actor, BESTIAL_FURY) && hasLasting(foe as { id?: string; spellEffects?: readonly SpellEffect[] }, "hunters-mark", actor.id)
        const bonus = strikes * (2 + wis)
        const rolled = rollDamage(
          [{ dice: `${strikes}d8 + ${bonus}`, type }, ...(marked ? [{ dice: "1d6", type: "force" as const }] : [])],
          roll
        )
        const immune = defensesOf(foe).immunities?.includes(type)
        const resists = defensesOf(foe).resistances?.includes(type)
        const taken = immune ? 0 : resists ? Math.floor(rolled.total / 2) : rolled.total
        let updatedFoe = withDamage(foe, taken, { types: [type] }).character
        let proneNote = ""
        if (hasFeature(actor, COORDINATED_TRAINING) && !isDead(updatedFoe)) {
          const dc = spellDcOf(actor, "wis")
          const d20 = () => roll(20)
          const thrown = rollSave({
            target: updatedFoe as unknown as Castee,
            ability: "str",
            dc,
            d20,
            roll,
            characters: characters as unknown as Castee[],
            against: ["prone"],
            stakes: { conditions: ["prone"] },
            magical: false,
          })
          if (!thrown.success) {
            updatedFoe = withCondition(updatedFoe, { id: "prone" }).character
            proneNote = ` and knocks ${foe.name} Prone (failed DC ${dc})`
          }
        }
        const harm: Harm[] = [{ target: foe.id, kind: "damage", dice: rolled.parts[0].dice, sides: 8, bonus: strikes * (2 + wis), amount: taken, type }]
        return {
          characters: characters.map((c) => (c.id === foe.id ? updatedFoe : c)),
          use: {
            feature: PRIMAL_BOND,
            name: action.name,
            target: foe.id,
            harm,
            fact: `${actor.name}'s Primal Companion strikes ${foe.name} for ${taken} ${type} damage${proneNote}.`,
          },
        }
      },
    },
  ],
  spellCast: ({ caster, spell, item, characters }) => {
    if (item || !caster.sheet || !hasFeature(caster, SHARED_VIGOR) || !spell.classes.includes("ranger")) return undefined
    if (spell.range.kind !== "self" && !spell.healing) return undefined
    const temp = classLevelOf(caster.sheet, "ranger") + Math.max(1, modOf(caster, "wis"))
    const bolstered = withTempHp(caster as typeof caster & { tempHitPoints?: number }, temp)
    return {
      characters: characters.map((c) => (c.id === caster.id ? bolstered : c)),
      facts: [`${caster.name}'s Shared Vigor grants ${temp} Temporary Hit Points.`],
    }
  },
  reactions: [
    {
      id: SHADOWY_DODGE,
      name: "Shadowy Dodge",
      has: (character) => hasFeature(character, SHADOWY_DODGE),
      onDamage: ({ target, taken, hit, ask }) => {
        if (!hasFeature(target, SHADOWY_DODGE) || taken <= 0) return undefined
        if (!ask(true, `${target.name} can sidestep with Shadowy Dodge against ${hit}.`)) return undefined
        const halved = Math.floor(taken / 2)
        return {
          taken: halved,
          reaction: {
            by: target.id,
            id: SHADOWY_DODGE,
            name: "Shadowy Dodge",
            text: `${target.name} slips through dusk with Shadowy Dodge, halving the damage to ${halved}.`,
          },
        }
      },
    },
    {
      id: SHARED_VIGOR,
      name: "Shared Vigor",
      has: (character) => hasFeature(character, SHARED_VIGOR),
      onDamage: ({ target, taken, hit, ask }) => {
        if (!hasFeature(target, SHARED_VIGOR) || usesLeft(target, SHARED_VIGOR) < 1 || taken <= 0) return undefined
        if (!ask(true, `${target.name} can share the blow with their companion (Shared Vigor) against ${hit}.`)) return undefined
        const halved = Math.floor(taken / 2)
        return {
          taken: halved,
          reaction: {
            by: target.id,
            id: SHARED_VIGOR,
            name: "Shared Vigor",
            text: `${target.name} shares the impact through Shared Vigor, halving the damage to ${halved}.`,
          },
          answer: ({ characters }) => ({
            characters: characters.map((c) => (c.id === target.id ? withFeatureUsed(c, SHARED_VIGOR) : c)),
          }),
        }
      },
    },
  ],
  turnEffects: [
    { id: "dusk-ambush", span: 1, words: () => "Dusk Ambusher", extraHalfSpeed: true },
    { id: "dusk-ambush-hit", span: 1 },
    { id: "stalkers-flurry", span: 1 },
  ],
}

// ── 3. CLERIC: Storm Domain & Shadow Domain ──────────────────────────────────

const STORM_TYPES: readonly DamageTypeId[] = ["lightning", "thunder"]

const stormSpell = (spell: { damage?: readonly { types: readonly DamageTypeId[] }[] }): boolean =>
  !!spell.damage?.some((d) => d.types.some((t) => STORM_TYPES.includes(t)))

const destructiveWrathChoice: CastChoice = {
  fits: (caster, { spell }) =>
    hasFeature(caster, DESTRUCTIVE_WRATH) && usesLeft(caster, CLERIC_CD) > 0 && stormSpell(spell) && spellLabel(spell) !== "told",
  around: ({ input, resolve }) => {
    const caster = input.characters.find((c) => c.id === input.casterId)
    if (!caster) return resolve(input)
    const marked = input.characters.map((c) =>
      c.id === caster.id ? addTurnEffect(withFeatureUsed(c as typeof c & { featureUses?: Record<string, number> }, CLERIC_CD), DESTRUCTIVE_WRATH, caster.id) : c
    )
    const cast = resolve({ ...input, characters: marked })
    const cleaned = cast.characters.map((c) => {
      if (c.id !== caster.id) return c
      const effects = ((c as { turnEffects?: readonly TurnEffect[] }).turnEffects ?? []).filter((e) => e.id !== DESTRUCTIVE_WRATH)
      const { turnEffects: _, ...rest } = c as typeof c & { turnEffects?: readonly TurnEffect[] }
      return (effects.length ? { ...rest, turnEffects: effects } : rest) as typeof c
    })
    return {
      ...cast,
      characters: cleaned,
      facts: [`${caster.name} channels Destructive Wrath: Lightning and Thunder dice deal maximum damage!`, ...cast.facts],
    }
  },
}

export const clericSubclasses: ClassRules = {
  class: "cleric",
  checkModes: (character, check) =>
    hasFeature(character, BLESSING_VEIL) && check.kind === "skill" && check.skill === "stealth" ? [{ mode: "advantage", from: "Blessing of the Veil" }] : [],
  speed: (character) => (hasFeature(character, STORMBORN) && character.sheet ? deriveSheet(character.sheet).speed : undefined),
  ignoresResistance: (character) => (hasFeature(character, STORMBORN) ? STORM_TYPES : []),
  choices: [
    {
      key: "destructiveWrath",
      rides: "cast",
      offer: (character) => (hasFeature(character, DESTRUCTIVE_WRATH) && usesLeft(character, CLERIC_CD) > 0 ? true : undefined),
      prompt: () =>
        `   - DESTRUCTIVE WRATH: with "cast" of a Lightning or Thunder spell, "destructiveWrath" is true when the player channels Channel Divinity to maximize the spell's damage dice. Leave it out otherwise.\n`,
      field: () => z.boolean().optional().describe("True when using Destructive Wrath (Channel Divinity) to maximize Lightning/Thunder spell damage"),
      cast: destructiveWrathChoice,
    },
  ],
  spellDamageMost: ({ caster, spell }) =>
    hasFeature(caster, DESTRUCTIVE_WRATH) &&
    stormSpell(spell) &&
    !!(caster as { turnEffects?: readonly TurnEffect[] }).turnEffects?.some((e) => e.id === DESTRUCTIVE_WRATH),
  spellDamageRolled: ({ caster, spell, rolled, first }) => {
    if (!first || !hasFeature(caster, THUNDERBOLT_STRIKE) || !stormSpell(spell)) return undefined
    const [part, ...rest] = rolled.parts
    if (!part || !STORM_TYPES.includes(part.type)) return undefined
    const bonus = Math.max(1, modOf(caster, "wis"))
    const total = part.total + bonus
    return {
      rolled: { parts: [{ ...part, bonus: part.bonus + bonus, total }, ...rest], total: rolled.total + bonus },
      fact: `Thunderbolt Strike adds +${bonus} ${part.type} damage.`,
    }
  },
  spellHit: ({ caster, spell, target, floor, everyone = [] }) => {
    if (!hasFeature(caster, THUNDERBOLT_STRIKE)) return undefined
    const dealsLightning = spell.damage?.some((d) => d.types.includes("lightning"))
    if (!dealsLightning || !caster.position || !target.position) return undefined
    const to = shovedTo(floor, everyone, target.position, caster.position, 10)
    return { name: "Thunderbolt Strike", to }
  },
  attackModes: ({ attacker, target }) => {
    if (!hasFeature(attacker, INVOKE_MIRAGE) || !hasLasting(attacker as { id?: string; spellEffects?: readonly SpellEffect[] }, INVOKE_MIRAGE)) return []
    const dist = feetBetween(attacker as Featured & { position?: { x: number; y: number } }, target as Featured & { position?: { x: number; y: number } })
    return dist === undefined || dist <= 10 ? [{ mode: "advantage", from: "Invoke Mirage" }] : []
  },
  spellAttackModes: (character) =>
    hasFeature(character, INVOKE_MIRAGE) && hasLasting(character, INVOKE_MIRAGE) ? [{ mode: "advantage", from: "Invoke Mirage" }] : [],
  moreTargets: (caster, spell) =>
    hasFeature(caster, MASTER_ILLUSIONS) && (spell.school === "enchantment" || spell.school === "illusion") ? { count: 1, within: 10 } : undefined,
  bonusActions: [
    {
      id: INVOKE_MIRAGE,
      feature: CLERIC_CD,
      name: "Invoke Mirage",
      spends: true,
      offer: (character) => hasFeature(character, INVOKE_MIRAGE) && usesLeft(character, CLERIC_CD) > 0,
      use: ({ characters, actor }) => {
        const miraged = withSpellEffect(withFeatureUsed(actor, CLERIC_CD), { spell: INVOKE_MIRAGE, by: actor.id, turns: 10 })
        return {
          characters: characters.map((c) => (c.id === actor.id ? miraged : c)),
          use: {
            feature: CLERIC_CD,
            name: "Invoke Mirage",
            fact: `${actor.name} invokes an illusory mirage (Advantage on attacks within 10 ft for 1 minute).`,
          },
        }
      },
    },
    {
      id: CLOAK_SHADOWS,
      feature: CLERIC_CD,
      name: "Cloak of Shadows",
      spends: true,
      offer: (character) => hasFeature(character, CLOAK_SHADOWS) && usesLeft(character, CLERIC_CD) > 0,
      use: ({ characters, actor }) => {
        const invisible = withCondition(withFeatureUsed(actor, CLERIC_CD), { id: "invisible", source: actor.id, span: "turn", feature: CLOAK_SHADOWS }).character
        return {
          characters: characters.map((c) => (c.id === actor.id ? invisible : c)),
          use: {
            feature: CLERIC_CD,
            name: "Cloak of Shadows",
            fact: `${actor.name} vanishes beneath Cloak of Shadows (Invisible until the end of their next turn).`,
          },
        }
      },
    },
  ],
  reactions: [
    {
      id: WRATH_OF_STORM,
      name: "Wrath of the Storm",
      has: (character) => hasFeature(character, WRATH_OF_STORM),
      onDamage: ({ target, attacker, taken, hit, ask }) => {
        if (!hasFeature(target, WRATH_OF_STORM) || usesLeft(target, WRATH_OF_STORM) < 1 || taken <= 0) return undefined
        const dist = feetBetween(target as Featured & { position?: { x: number; y: number } }, attacker as Featured & { position?: { x: number; y: number } })
        if (dist !== undefined && dist > 5) return undefined
        if (!ask(true, `${target.name} can rebuke ${attacker.name} with Wrath of the Storm after ${hit}.`)) return undefined
        return {
          taken,
          reaction: {
            by: target.id,
            id: WRATH_OF_STORM,
            name: "Wrath of the Storm",
            text: `${target.name} unleashes Wrath of the Storm against ${attacker.name}!`,
          },
          answer: ({ characters, roll }) => {
            const dc = spellDcOf(target, "wis")
            const d20 = () => roll(20)
            const rolled = rollDamage([{ dice: "2d8", type: "lightning" }], roll)
            const foe = characters.find((c) => c.id === attacker.id) ?? attacker
            const thrown = rollSave({
              target: foe as unknown as Castee,
              ability: "dex",
              dc,
              d20,
              roll,
              characters: characters as unknown as Castee[],
              stakes: { damage: rolled.total },
            })
            const raw = thrown.success ? Math.floor(rolled.total / 2) : rolled.total
            const ignore = hasFeature(target, STORMBORN)
            const immune = defensesOf(foe).immunities?.includes("lightning")
            const resists = !ignore && defensesOf(foe).resistances?.includes("lightning")
            const dealt = immune ? 0 : resists ? Math.floor(raw / 2) : raw
            const updatedFoe = withDamage(foe, dealt, { types: ["lightning"] }).character
            return {
              characters: characters.map((c) => {
                if (c.id === target.id) return withFeatureUsed(c, WRATH_OF_STORM)
                if (c.id === attacker.id) return updatedFoe
                return c
              }),
              reaction: {
                by: target.id,
                id: WRATH_OF_STORM,
                name: "Wrath of the Storm",
                text: `${attacker.name} takes ${dealt} Lightning damage from Wrath of the Storm (${thrown.success ? "saved" : "failed"} DC ${dc}).`,
              },
            }
          },
        }
      },
    },
    {
      id: MASTER_ILLUSIONS,
      name: "Master of Illusions",
      has: (character) => hasFeature(character, MASTER_ILLUSIONS),
      onDamage: ({ target, taken, hit, ask }) => {
        if (!hasFeature(target, MASTER_ILLUSIONS) || !hasLasting(target as { id?: string; spellEffects?: readonly SpellEffect[] }, INVOKE_MIRAGE) || taken <= 0) return undefined
        if (!ask(true, `${target.name} can slip behind their mirage (Master of Illusions) against ${hit}.`)) return undefined
        const halved = Math.floor(taken / 2)
        return {
          taken: halved,
          reaction: {
            by: target.id,
            id: MASTER_ILLUSIONS,
            name: "Master of Illusions",
            text: `${target.name} deflects the blow into their mirage, halving the damage to ${halved}.`,
          },
        }
      },
    },
  ],
  turnEffects: [{ id: DESTRUCTIVE_WRATH, span: 1 }],
}

// ── 4. DRUID: Circle of Wildfang & Circle of Aether ──────────────────────────

const inStarryForm = (character: { id?: string; spellEffects?: readonly SpellEffect[] }): boolean => hasLasting(character, STARRY_FORM)

const cosmicOmenSave: SaveRule = ({ character, result, stakes, roll }) => {
  if (!character.sheet || !hasFeature(character, COSMIC_OMEN) || usesLeft(character, COSMIC_OMEN) < 1) return undefined
  if (!failureCosts(character, stakes) || result.dc - result.total > 6 || !roll) return undefined
  const bonus = roll(6)
  const total = result.total + bonus
  return {
    result: { ...result, total, success: total >= result.dc, adds: [...(result.adds ?? []), { from: "Cosmic Omen", amount: bonus }] },
    feature: COSMIC_OMEN,
    name: "Cosmic Omen",
  }
}

export const druidSubclasses: ClassRules = {
  class: "druid",
  resistances: (character) =>
    hasFeature(character, FULL_OF_STARS) && inStarryForm(character as { id?: string; spellEffects?: readonly SpellEffect[] })
      ? ["bludgeoning", "piercing", "slashing"]
      : [],
  speed: (character) => {
    if (!hasFeature(character, TWINKLING) || !inStarryForm(character as { id?: string; spellEffects?: readonly SpellEffect[] })) return undefined
    return Math.max(20, character.sheet ? deriveSheet(character.sheet).speed : 20)
  },
  checkModes: (character, check) => {
    if (hasFeature(character, LUNAR_FORM) && character.shape && check.kind === "save" && (check.ability === "wis" || check.ability === "con")) {
      return [{ mode: "advantage", from: "Lunar Form" }]
    }
    return []
  },
  concentrationModes: (character) => {
    if (hasFeature(character, PRIMAL_STRIKES)) return [{ mode: "advantage", from: "Primal Strikes" }]
    if (hasFeature(character, STARRY_FORM) && inStarryForm(character as { id?: string; spellEffects?: readonly SpellEffect[] })) {
      return [{ mode: "advantage", from: "Starry Form" }]
    }
    return []
  },
  d20Floor: (character, check) =>
    check.kind === "save" && check.ability === "con" && hasFeature(character, STARRY_FORM) && inStarryForm(character as { id?: string; spellEffects?: readonly SpellEffect[] })
      ? 10
      : undefined,
  spellsGiven: (character) =>
    hasFeature(character, STAR_MAP) && usesLeft(character, STAR_MAP) > 0
      ? [{ feature: STAR_MAP, name: "Star Map", spells: ["guiding-bolt"], first: true }]
      : [],
  spellHealing: ({ caster, spell }) => {
    if (!spell.healing || !hasFeature(caster, STARRY_FORM) || !inStarryForm(caster as { id?: string; spellEffects?: readonly SpellEffect[] })) return undefined
    const base = hasFeature(caster, TWINKLING) ? 9 : 4
    return { bonus: base + Math.max(1, modOf(caster, "wis")) }
  },
  bonusActions: [
    {
      id: "wildfang-bolster",
      feature: COMBAT_WILD_SHAPE,
      name: "Combat Wild Shape (Bolster)",
      offer: (character) => hasFeature(character, COMBAT_WILD_SHAPE) && !!character.shape,
      use: ({ characters, actor }) => {
        const temp = 3 * (actor.sheet ? classLevelOf(actor.sheet, "druid") : 3)
        const bolstered = withTempHp(actor, temp)
        return {
          characters: characters.map((c) => (c.id === actor.id ? bolstered : c)),
          use: {
            feature: COMBAT_WILD_SHAPE,
            name: "Combat Wild Shape",
            fact: `${actor.name} bolsters their Wild Shape with ${temp} Temporary Hit Points.`,
          },
        }
      },
    },
    {
      id: "wildfang-mend",
      feature: WILD_SHAPE,
      name: "Combat Wild Shape (Mend)",
      spends: true,
      offer: (character) => hasFeature(character, COMBAT_WILD_SHAPE) && usesLeft(character, WILD_SHAPE) > 0,
      use: ({ characters, actor, roll }) => {
        const wis = Math.max(1, modOf(actor, "wis"))
        const rolled = roll(8)
        const amount = rolled + wis
        const healed = withFeatureUsed(withHealing(actor, amount), WILD_SHAPE)
        return {
          characters: characters.map((c) => (c.id === actor.id ? healed : c)),
          use: {
            feature: WILD_SHAPE,
            name: "Combat Wild Shape (Mend)",
            harm: [{ target: actor.id, kind: "healing", dice: [rolled], sides: 8, bonus: wis, amount }],
            fact: `${actor.name} spends a Wild Shape use to regain ${amount} Hit Points.`,
          },
        }
      },
    },
    {
      id: MOONLIGHT_STEP,
      feature: MOONLIGHT_STEP,
      moveBonus: () => 30,
      disengages: () => true,
      attackModes: [{ mode: "advantage", from: "Moonlight Step" }],
      offer: (character) => hasFeature(character, MOONLIGHT_STEP) && usesLeft(character, MOONLIGHT_STEP) > 0,
      use: ({ characters, actor, action }) => {
        const stepped = addTurnEffect(withFeatureUsed(actor, MOONLIGHT_STEP), "moonlight-step", actor.id)
        return {
          characters: characters.map((c) => (c.id === actor.id ? stepped : c)),
          use: {
            feature: MOONLIGHT_STEP,
            name: action.name,
            fact: `${actor.name} teleports 30 ft through silver mist with Moonlight Step (Advantage on next attack).`,
          },
        }
      },
    },
    {
      id: STARRY_FORM,
      feature: WILD_SHAPE,
      name: "Starry Form",
      spends: true,
      offer: (character) => hasFeature(character, STARRY_FORM) && usesLeft(character, WILD_SHAPE) > 0,
      use: ({ characters, actor }) => {
        const starry = withSpellEffect(withFeatureUsed(actor, WILD_SHAPE), { spell: STARRY_FORM, by: actor.id, turns: 100 })
        return {
          characters: characters.map((c) => (c.id === actor.id ? starry : c)),
          use: {
            feature: WILD_SHAPE,
            name: "Starry Form",
            fact: `${actor.name} assumes a luminous Starry Form for 10 minutes.`,
          },
        }
      },
    },
    {
      id: "aether-luminous-arrow",
      feature: STARRY_FORM,
      name: "Starry Form: Luminous Arrow",
      targeted: true,
      offer: (character) => hasFeature(character, STARRY_FORM) && inStarryForm(character as { id?: string; spellEffects?: readonly SpellEffect[] }),
      use: ({ characters, actor, target, roll }) => {
        const foe = characters.find((c) => c.id === target && areEnemies(actor, c) && !isDead(c))
        if (!foe) return { characters }
        const wis = Math.max(1, modOf(actor, "wis"))
        const diceCount = hasFeature(actor, TWINKLING) ? 2 : 1
        const rolled = rollDamage([{ dice: `${diceCount}d8 + ${wis}`, type: "radiant" }], roll)
        const immune = defensesOf(foe).immunities?.includes("radiant")
        const resists = defensesOf(foe).resistances?.includes("radiant")
        const taken = immune ? 0 : resists ? Math.floor(rolled.total / 2) : rolled.total
        const updatedFoe = withDamage(foe, taken, { types: ["radiant"] }).character
        return {
          characters: characters.map((c) => (c.id === foe.id ? updatedFoe : c)),
          use: {
            feature: STARRY_FORM,
            name: "Luminous Arrow",
            target: foe.id,
            harm: [{ target: foe.id, kind: "damage", dice: rolled.parts[0].dice, sides: 8, bonus: wis, amount: taken, type: "radiant" }],
            fact: `${actor.name} looses a Luminous Arrow at ${foe.name} for ${taken} Radiant damage.`,
          },
        }
      },
    },
  ],
  hits: [
    {
      id: PRIMAL_STRIKES,
      retype: ({ attacker, attack, weapon, target }) => {
        if (!hasFeature(attacker, PRIMAL_STRIKES) || attack.kind === "ranged") return undefined
        const base = weapon?.damage.type ?? "bludgeoning"
        return damageShare(target, "radiant") > damageShare(target, base) ? "radiant" : undefined
      },
      damage: ({ attacker, attack, turnOf }) => {
        if (!hasFeature(attacker, PRIMAL_STRIKES) || attack.kind === "ranged") return undefined
        if (usedThisTurn(attacker, "primal-strikes", turnOf)) return undefined
        const dice = hasFeature(attacker, LUNAR_FORM) ? "2d10" : "1d6"
        return { name: "Primal Strikes", damage: { dice, type: "radiant" }, once: "primal-strikes" }
      },
    },
  ],
  checks: [
    ({ character, check, result, roll }) => {
      if (check.kind === "save" || result.success || !hasFeature(character, COSMIC_OMEN) || usesLeft(character, COSMIC_OMEN) < 1) return undefined
      if (result.dc - result.total > 6) return undefined
      const bonus = roll(6)
      const total = result.total + bonus
      return {
        result: { ...result, total, success: total >= result.dc, adds: [...(result.adds ?? []), { from: "Cosmic Omen", amount: bonus }] },
        after: (spender) => withFeatureUsed(spender, COSMIC_OMEN),
      }
    },
  ],
  saves: [cosmicOmenSave],
  turnEffects: [
    { id: "primal-strikes", span: 1 },
    {
      id: "moonlight-step",
      span: 1,
      words: () => "Moonlight Step",
      attacking: () => [{ mode: "advantage", from: "Moonlight Step" }],
    },
  ],
}

export const divineSubclassRules: readonly ClassRules[] = [paladinSubclasses, rangerSubclasses, clericSubclasses, druidSubclasses]
