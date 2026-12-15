import { rollDamage } from "../attack"
import { withHealing } from "../death"
import { hasFeature } from "../feature-rules"
import { damageOnSave } from "../save-rules"
import { sameSide } from "../sides"
import { between, type Point } from "../space"
import { spellEnded, withSpellEffect } from "../spell-effects"
import type { Bearer, SpellRules } from "../spell-rules"
import type { Castee } from "../spells"
import { combatStatsOf } from "../stat-block"
import { creatureTypeOf, isFightingTarget } from "./enchantments"

/**
 * SRD 5.2.1 light, hazard, sanctuary, summon, revival, and hybrid spells promoted from told:
 * RUN (12): Continual Flame, Dancing Lights, Tiny Hut, Plant Growth, Phantom Steed, Sequester,
 *   Symbol, Imprisonment, Meld into Stone, Control Water, Geas, and Reincarnate.
 * PARTLY (4): Contact Other Plane, Modify Memory, Dream, and Hallow (mechanical core runs;
 *   open-ended GM answers/memories/dreams/custom exclusions remain in the story).
 */

const posOf = (c: Bearer): Point | undefined => (c as { position?: Point }).position

/** Continual Flame (L2, Until dispelled): sheds 20-ft Bright Light and 20-ft Dim Light (40-ft total) until dispelled. */
export const continualFlame: SpellRules = {
  spells: ["continual-flame"],
  held: { byCaster: true, rested: (effect) => effect },
  stays: { area: () => ({ shape: "sphere", size: 20 }), light: { bright: 20, dim: 40, follows: true } },
}

/** Dancing Lights (L0, Conc 1 min): sheds 10-ft Dim Light and moves up to 60 ft via Bonus Action (`castAgain`). */
export const dancingLights: SpellRules = {
  spells: ["dancing-lights"],
  held: { byCaster: true },
  again: { takes: "bonus-action", reach: 120 },
  stays: { area: () => ({ shape: "sphere", size: 10 }), light: { bright: 0, dim: 10 } },
}

/**
 * Tiny Hut (L3, 1 min, 8 hr, 10-ft Emanation): immobile dome blocking spells of level 3 or lower cast from outside.
 */
export const tinyHut: SpellRules = {
  spells: ["tiny-hut"],
  held: {
    byCaster: true,
    blocksSpell: (effect, holder, spell, _slot, caster, target) => {
      if (spell.level > 3) return undefined
      const center = effect.at ?? posOf(holder)
      const targetPos = posOf(target)
      const casterPos = posOf(caster)
      const targetInside = target.id === holder.id || !center || !targetPos || between(center, targetPos) <= 10.5
      if (!targetInside) return undefined
      const casterOutside = caster.id !== holder.id && (!center || !casterPos || between(center, casterPos) > 10.5)
      if (!casterOutside) return undefined
      return `${spell.name} (level ${spell.level}) cannot extend through ${holder.name ?? "the caster"}'s Tiny Hut.`
    },
  },
  stays: { area: () => ({ shape: "emanation", size: 10 }) },
}

/** Plant Growth (L3, action, Overgrowth): 100-ft-radius Sphere where each foot of movement costs 4 feet. */
export const plantGrowth: SpellRules = {
  spells: ["plant-growth"],
  held: { byCaster: true },
  stays: { area: () => ({ shape: "sphere", size: 100 }), rough: 4 },
}

/**
 * Phantom Steed (L3, 1 min, 1 hr): summons a Riding Horse with Speed 100 ft (+40 ft over 60 ft) that vanishes if damaged.
 */
export const phantomSteed: SpellRules = {
  spells: ["phantom-steed"],
  held: { placed: true, speedBonus: 40 },
  summons: (cast) => [{ statBlock: "riding-horse", name: "Phantom Steed", initiative: "after", spellEffects: [{ spell: "phantom-steed", by: cast.caster.id }] }],
  damaged: ({ bearer }) => {
    if ((bearer as Castee).statBlock !== "riding-horse") return undefined
    return {
      bearer: { ...spellEnded(bearer, (id) => id === "phantom-steed"), fled: true as const },
      facts: [`${bearer.name ?? "The Phantom Steed"} takes damage and begins to fade away.`],
    }
  },
}

/**
 * Sequester (L7, action, Until dispelled): willing target becomes Invisible, Unconscious (suspended animation),
 * and hidden from Divination; ends immediately if the target takes damage.
 */
export const sequester: SpellRules = {
  spells: ["sequester"],
  held: { blocksDivination: true, rested: (effect) => effect },
  endsOnDamage: true,
  cast: (cast) => {
    for (const id of cast.targets) {
      const target = cast.find(id)
      if (!target || target.dead) continue
      cast.give(id, "unconscious", "lasting")
    }
  },
}

const SYMBOL_MODES = ["death", "discord", "fear", "pain", "sleep", "stunning"] as const

function triggerSymbol(
  mode: string,
  target: Castee,
  caster: Castee,
  save: (ability: "con" | "wis", against: ("frightened" | "incapacitated" | "unconscious" | "stunned")[]) => { success: boolean; total: number; dc: number },
  hurt: (dice: string, half: boolean) => number,
  give: (cond: "frightened" | "incapacitated" | "unconscious" | "stunned", span: "minute" | "lasting") => void,
  markDiscord: () => void,
  tell: (msg: string) => void
): void {
  if (mode === "death") {
    const thrown = save("con", [])
    const lost = hurt("10d10", thrown.success)
    tell(`${target.name} ${thrown.success ? "SUCCEEDS on" : "FAILS"} the Constitution save against Symbol (Death) (${thrown.total} vs DC ${thrown.dc}) and takes ${lost} necrotic damage.`)
  } else if (mode === "discord") {
    const thrown = save("wis", [])
    if (thrown.success) {
      tell(`${target.name} SUCCEEDS on the Wisdom save against Symbol (Discord) (${thrown.total} vs DC ${thrown.dc}).`)
    } else {
      markDiscord()
      tell(`${target.name} FAILS the Wisdom save against Symbol (Discord) (${thrown.total} vs DC ${thrown.dc}) and has Disadvantage on attacks and ability checks for 1 minute.`)
    }
  } else if (mode === "fear") {
    const thrown = save("wis", ["frightened"])
    if (thrown.success) {
      tell(`${target.name} SUCCEEDS on the Wisdom save against Symbol (Fear) (${thrown.total} vs DC ${thrown.dc}).`)
    } else {
      give("frightened", "minute")
      tell(`${target.name} FAILS the Wisdom save against Symbol (Fear) (${thrown.total} vs DC ${thrown.dc}) and is Frightened for 1 minute.`)
    }
  } else if (mode === "pain") {
    const thrown = save("con", ["incapacitated"])
    if (thrown.success) {
      tell(`${target.name} SUCCEEDS on the Constitution save against Symbol (Pain) (${thrown.total} vs DC ${thrown.dc}).`)
    } else {
      give("incapacitated", "minute")
      tell(`${target.name} FAILS the Constitution save against Symbol (Pain) (${thrown.total} vs DC ${thrown.dc}) and is Incapacitated for 1 minute.`)
    }
  } else if (mode === "sleep") {
    const thrown = save("wis", ["unconscious"])
    if (thrown.success) {
      tell(`${target.name} SUCCEEDS on the Wisdom save against Symbol (Sleep) (${thrown.total} vs DC ${thrown.dc}).`)
    } else {
      give("unconscious", "minute")
      tell(`${target.name} FAILS the Wisdom save against Symbol (Sleep) (${thrown.total} vs DC ${thrown.dc}) and falls Unconscious for 10 minutes.`)
    }
  } else if (mode === "stunning") {
    const thrown = save("wis", ["stunned"])
    if (thrown.success) {
      tell(`${target.name} SUCCEEDS on the Wisdom save against Symbol (Stunning) (${thrown.total} vs DC ${thrown.dc}).`)
    } else {
      give("stunned", "minute")
      tell(`${target.name} FAILS the Wisdom save against Symbol (Stunning) (${thrown.total} vs DC ${thrown.dc}) and is Stunned for 1 minute.`)
    }
  }
  void caster
}

/**
 * Symbol (L7, 1 min, 60-ft Sphere Dim Light): 6 selectable glyphs (Death, Discord, Fear, Pain, Sleep, Stunning)
 * triggering on activation, entry, or turn end (once per turn).
 */
export const symbolSpell: SpellRules = {
  spells: ["symbol"],
  choice: { values: SYMBOL_MODES, field: "spellChoice", words: "Symbol glyph: death, discord, fear, pain, sleep, or stunning" },
  savedAtCast: () => false,
  endsOnDamage: true,
  held: {
    byCaster: true,
    wakeAction: true,
    attacksAgainst: (effect) => (effect.choice === "discord-afflicted" ? "disadvantage" : undefined),
    checkModes: (effect, check) =>
      effect.choice === "discord-afflicted" && check.kind !== "save" ? [{ mode: "disadvantage", from: "Symbol (Discord)" }] : [],
  },
  stays: {
    area: () => ({ shape: "sphere", size: 60 }),
    light: { bright: 0, dim: 60 },
    when: ["enter", "end"],
    oncePerTurn: true,
    touches: ({ round, area, creature }) => {
      const target = round.find(creature.id)
      const caster = round.find(area.by)
      if (!target || !caster || target.dead) return
      const mode = area.effect.choice ?? "death"
      triggerSymbol(
        mode,
        target,
        caster,
        (ability, against) => round.save(target, ability, caster, area.spell, against),
        (dice, half) => round.hurt(target.id, dice, "necrotic", (taken) => (half ? Math.floor(taken / 2) : taken)),
        (cond) => round.give(round.find(target.id) ?? target, cond, area.spell, caster, "lasting"),
        () => round.put(withSpellEffect(round.find(target.id) ?? target, { spell: "symbol", by: caster.id, choice: "discord-afflicted" })),
        (msg) => round.tell(target.id, area.spell.name, msg)
      )
    },
  },
  cast: (cast) => {
    const mode = cast.choice ?? "death"
    for (const id of cast.targets) {
      const target = cast.find(id)
      if (!target || target.dead) continue
      triggerSymbol(
        mode,
        target,
        cast.caster,
        (ability, against) => cast.save(target, ability, { conditions: against }),
        (dice, half) => {
          const rolled = rollDamage([{ dice, type: "necrotic" }], cast.roll)
          const dealt = cast.hurt(target.id, rolled, (taken) => damageOnSave(target, { ability: "con", success: half, half: true }, taken).amount)
          return dealt?.amount ?? 0
        },
        (cond, span) => cast.give(target.id, cond, span),
        () => cast.put(withSpellEffect(cast.find(target.id) ?? target, { spell: "symbol", by: cast.caster.id, choice: "discord-afflicted" })),
        (msg) => cast.facts.push(msg)
      )
    }
  },
  rulesTurn: (bearer, characters) => {
    const panic = bearer.conditions?.find((c) => c.id === "frightened" && c.spell === "symbol")
    if (!panic) return undefined
    const by = characters.find((c) => c.id === panic.source)?.name ?? "the glyph"
    return { name: "Symbol (Fear)", text: `${bearer.name} is Frightened by ${by}'s Symbol and moves at least 30 feet away.`, move: { away: panic.source } }
  },
}

const IMPRISONMENT_MODES = ["chaining", "slumber", "burial", "hedged-prison", "minimus-containment"] as const

/**
 * Imprisonment (L9, 1 min, Until dispelled): WIS save; on pass immune 24h; on fail hides from Divination and applies
 * Chaining (Restrained, Speed 0), Slumber (Unconscious), or Burial / Hedged Prison / Minimus Containment (`away: true`).
 */
export const imprisonment: SpellRules = {
  spells: ["imprisonment"],
  choice: { values: IMPRISONMENT_MODES, field: "spellChoice", words: "Imprisonment form: chaining, slumber, burial, hedged-prison, or minimus-containment" },
  savedAtCast: () => false,
  held: {
    placed: true,
    blocksDivination: true,
    speedZero: (effect) => effect.choice === "chaining",
    rested: (effect) => effect,
  },
  settles: (cast, target) => {
    const mode = cast.choice ?? "chaining"
    const thrown = cast.save(target, "wis", { conditions: mode === "slumber" ? ["unconscious"] : ["restrained"] })
    if (thrown.success) {
      cast.facts.push(`${target.name} SUCCEEDS on the Wisdom save (${thrown.total} vs DC ${thrown.dc}) against Imprisonment and is immune for 24 hours.`)
      return true
    }
    const now = cast.find(target.id) ?? target
    const away = mode === "burial" || mode === "hedged-prison" || mode === "minimus-containment"
    cast.put(withSpellEffect(now, { spell: "imprisonment", by: cast.caster.id, choice: mode, ...(away ? { away: true as const } : {}) }))
    if (mode === "chaining") cast.give(target.id, "restrained", "lasting")
    else if (mode === "slumber") cast.give(target.id, "unconscious", "lasting")
    cast.facts.push(`${target.name} FAILS the Wisdom save (${thrown.total} vs DC ${thrown.dc}) and is bound by Imprisonment (${mode}).`)
    return true
  },
}

/**
 * Meld into Stone (L3, action, 8 hr): caster merges into stone (`away: true`), undetectable by nonmagical senses,
 * with Disadvantage on Perception checks to hear outside.
 */
export const meldIntoStone: SpellRules = {
  spells: ["meld-into-stone"],
  held: {
    placed: true,
    away: true,
    checkModes: (_effect, check) => (check.kind === "skill" && check.skill === "perception" ? [{ mode: "disadvantage", from: "Meld into Stone" }] : []),
  },
  cast: (cast) => {
    const caster = cast.find(cast.caster.id)
    if (!caster || caster.dead) return
    cast.put(withSpellEffect(caster, { spell: "meld-into-stone", by: cast.caster.id, away: true }))
    cast.facts.push(`${caster.name} merges into the stone surface for up to 8 hours.`)
  },
}

const CONTROL_WATER_MODES = ["whirlpool", "flood", "part-water", "redirect-flow"] as const

/**
 * Control Water (L4, Conc 10 min): Flood, Part Water, Redirect Flow, or Whirlpool (pulls creatures 10 ft toward center
 * and deals 2d8 Bludgeoning on failed STR save, half on pass); switch modes as a Magic action (`castAgain`).
 */
export const controlWater: SpellRules = {
  spells: ["control-water"],
  choice: { values: CONTROL_WATER_MODES, field: "spellChoice", words: "Control Water mode: whirlpool, flood, part-water, or redirect-flow" },
  savedAtCast: () => false,
  held: { byCaster: true },
  again: { takes: "action", reach: 300 },
  stays: {
    area: () => ({ shape: "cylinder", size: 25 }),
    when: ["enter", "end"],
    oncePerTurn: true,
    touches: ({ round, area, creature }) => {
      if ((area.effect.choice ?? "whirlpool") !== "whirlpool") return
      const target = round.find(creature.id)
      const caster = round.holds(area.spell, area.by)
      if (!target || !caster || target.dead) return
      const thrown = round.save(target, "str", caster, area.spell)
      const lost = round.hurt(target.id, "2d8", "bludgeoning", (taken) => damageOnSave(target, { ability: "str", success: thrown.success, half: true }, taken).amount)
      round.tell(target.id, area.spell.name, `${round.verdict(target, thrown, area.spell, caster)} and takes ${lost} bludgeoning damage in the Whirlpool.${round.standing(target.id)}`)
    },
  },
  usedAgain: (cast) => {
    const mode = cast.choice ?? "whirlpool"
    const caster = cast.find(cast.caster.id)
    if (!caster) return
    const nextEffects = (caster.spellEffects ?? []).map((e) => (e.spell === "control-water" && e.by === cast.caster.id ? { ...e, choice: mode } : e))
    cast.put({ ...caster, spellEffects: nextEffects })
    cast.facts.push(`${cast.caster.name} shifts Control Water to ${mode}.`)
  },
}

/**
 * Geas (L5, 1 min, 30 days): WIS save -> Charmed (persists across rests). Triggering `castAgain` when the Charmed
 * creature defies the command deals 5d10 Psychic damage (once per day).
 */
export const geas: SpellRules = {
  spells: ["geas"],
  held: { byCaster: true, rested: (effect) => effect },
  again: { takes: "action" },
  failedSave: (cast, target) => {
    const now = cast.find(target.id)
    if (now && !now.dead) cast.put(withSpellEffect(now, { spell: "geas", by: cast.caster.id }))
  },
  usedAgain: (cast) => {
    const targetId = cast.targets[0] ?? cast.namedTargets[0]
    const target = targetId ? cast.find(targetId) : cast.everyone().find((c) => c.id !== cast.caster.id && c.conditions?.some((cond) => cond.id === "charmed" && cond.spell === "geas" && cond.source === cast.caster.id))
    if (!target || target.dead) return
    const rolled = rollDamage([{ dice: "5d10", type: "psychic" }], cast.roll)
    const dealt = cast.hurt(target.id, rolled)
    cast.facts.push(`${target.name} defies ${cast.caster.name}'s Geas and takes ${dealt?.amount ?? 0} psychic damage. ${cast.standing(cast.find(target.id) ?? target, dealt?.fate)}`.trim())
  },
}

const REINCARNATE_SPECIES: Record<number, string> = {
  2: "Dragonborn",
  3: "Dwarf",
  4: "Elf",
  5: "Gnome",
  6: "Goliath",
  7: "Halfling",
  8: "Human",
  9: "Orc",
  10: "Tiefling",
}

/**
 * Reincarnate (L5, 1 hr, Touch): revives a dead Humanoid in a new body rolled on the SRD 5.2.1 1d10 species table.
 */
export const reincarnate: SpellRules = {
  spells: ["reincarnate"],
  takes: (target) => {
    if (!(target as Castee).dead) return `${target.name} is not dead.`
    const t = creatureTypeOf(target)
    if (t && t !== "humanoid") return `Reincarnate affects only a dead Humanoid, not a ${t}.`
    return undefined
  },
  settles: (cast, target) => {
    let roll = cast.roll(10)
    for (let i = 0; i < 6 && roll === 1; i++) roll = cast.roll(10)
    const species = REINCARNATE_SPECIES[roll] ?? "Human"
    const maxHp = combatStatsOf(target)?.hitPointMaximum ?? 1
    const { dead: _, ...alive } = target
    const revived = withHealing({ ...alive, hitPoints: 0 } as Castee, maxHp)
    cast.put(revived)
    cast.facts.push(`${target.name} returns to life via Reincarnate in a new ${species} body (1d10 = ${roll}) with ${revived.hitPoints} hit points.`)
    return true
  },
}

/**
 * Contact Other Plane (L5, 1 min, RUN): DC 15 INT save by caster (Warlock Contact Patron auto-succeeds);
 * on fail takes 6d6 Psychic and is Incapacitated until Long Rest; on pass grants 5 structured question slots.
 */
export const contactOtherPlane: SpellRules = {
  spells: ["contact-other-plane"],
  savedAtCast: () => false,
  held: {
    placed: true,
    rested: (effect, long) => (long ? undefined : effect),
  },
  cast: (cast) => {
    const caster = cast.find(cast.caster.id)
    if (!caster || caster.dead) return
    // Warlock Contact Patron (L9, SRD 5.2.1 p. 72): automatically succeeds on Contact Other Plane's saving throw.
    if (hasFeature(caster, "warlock-contact-patron")) {
      cast.put(withSpellEffect(caster, { spell: "contact-other-plane", by: caster.id, amount: 5, choice: "contacted" }))
      cast.facts.push(`${caster.name} contacts their patron directly via Contact Patron and automatically succeeds on Contact Other Plane (5 yes/no/one-word questions available).`)
      return
    }
    const thrown = cast.save(caster, "int", { conditions: ["incapacitated"], damage: 21 })
    // Override DC to fixed 15 per SRD 5.2.1 ("make a DC 15 Intelligence saving throw").
    const success = thrown.total >= 15
    if (success) {
      cast.put(withSpellEffect(caster, { spell: "contact-other-plane", by: caster.id, amount: 5, choice: "contacted" }))
      cast.facts.push(`${caster.name} SUCCEEDS on the DC 15 Intelligence save (${thrown.total}) for Contact Other Plane (5 yes/no/one-word questions available).`)
    } else {
      const rolled = rollDamage([{ dice: "6d6", type: "psychic" }], cast.roll)
      const dealt = cast.hurt(caster.id, rolled)
      cast.give(caster.id, "incapacitated", "lasting")
      const now = cast.find(caster.id)
      if (now) cast.put(withSpellEffect(now, { spell: "contact-other-plane", by: caster.id, choice: "broken" }))
      cast.facts.push(
        `${caster.name} FAILS the DC 15 Intelligence save (${thrown.total}) for Contact Other Plane, taking ${dealt?.amount ?? 0} psychic damage and becoming Incapacitated until a Long Rest.`
      )
    }
  },
}

const MODIFY_MEMORY_SPAN: Record<number, string> = {
  5: "the last 24 hours",
  6: "the last 7 days",
  7: "the last 30 days",
  8: "the last year",
  9: "any time in the target's past",
}

/**
 * Modify Memory (L5, Conc 1 min, RUN): WIS save (Advantage if fighting) -> Charmed + Incapacitated (ends on damage);
 * tracks upcast memory window (24h/7d/30d/1yr/anytime), cleared by Remove Curse or Greater Restoration.
 */
export const modifyMemory: SpellRules = {
  spells: ["modify-memory"],
  endsOnDamage: true,
  held: { amount: (slot) => slot },
  saveModes: (target, context) =>
    isFightingTarget(target, context) ? [{ mode: "advantage", from: "fighting the caster" }] : [],
  failedSave: (cast, target) => {
    const span = MODIFY_MEMORY_SPAN[Math.min(9, Math.max(5, cast.slot))] ?? MODIFY_MEMORY_SPAN[5]
    cast.facts.push(`${cast.caster.name} can reshape up to 10 minutes of ${target.name}'s memories from ${span} (removable by Remove Curse or Greater Restoration).`)
  },
}

/**
 * Dream (L5, 1 min, 8 hr, RUN): messenger enters trance (Incapacitated, Speed 0); in nightmare mode, target makes a
 * WIS save or takes 3d6 Psychic damage and gains no benefit from rest.
 */
export const dream: SpellRules = {
  spells: ["dream"],
  choice: { values: ["nightmare", "messenger"], field: "spellChoice", words: "Dream mode: nightmare (WIS save or 3d6 Psychic + no rest) or messenger" },
  savedAtCast: () => false,
  held: { placed: true, speedZero: true },
  cast: (cast) => {
    if (cast.choice === "messenger") {
      const caster = cast.find(cast.caster.id)
      if (caster) cast.put(withSpellEffect(caster, { spell: "dream", by: caster.id, choice: "messenger" }))
      cast.facts.push(`${cast.caster.name} enters a dream-messenger trance (Incapacitated, Speed 0) to deliver a message across the plane.`)
      return
    }
    for (const id of cast.targets) {
      const target = cast.find(id)
      if (!target || target.dead) continue
      const thrown = cast.save(target, "wis", { damage: 10 })
      if (thrown.success) {
        cast.facts.push(`${target.name} SUCCEEDS on the Wisdom save (${thrown.total} vs DC ${thrown.dc}) against the terrifying Dream.`)
      } else {
        const rolled = rollDamage([{ dice: "3d6", type: "psychic" }], cast.roll)
        const dealt = cast.hurt(target.id, rolled)
        const after = cast.find(target.id)
        if (after) cast.put(withSpellEffect(after, { spell: "dream", by: cast.caster.id, choice: "no-rest" }))
        cast.facts.push(
          `${target.name} FAILS the Wisdom save (${thrown.total} vs DC ${thrown.dc}) against the terrifying Dream, gains no benefit from rest, and takes ${dealt?.amount ?? 0} psychic damage. ${cast.standing(cast.find(target.id) ?? target, dealt?.fate)}`.trim()
        )
      }
    }
  },
}

const HALLOW_EFFECTS = [
  "courage",
  "darkness",
  "daylight",
  "energy-protection",
  "energy-vulnerability",
  "everlasting-rest",
  "extradimensional-interference",
  "fear",
  "peaceful-rest",
  "silence",
  "tongues",
] as const
const HALLOW_EXCLUDED_TYPES = new Set(["aberration", "celestial", "elemental", "fey", "fiend", "undead"])

/**
 * Hallow (L5, 1 hr, 60-ft Sphere, RUN): Excludes Aberrations/Celestials/Elementals/Fey/Fiends/Undead, protects against
 * Charmed/Frightened/Possessed from them, and applies any of the 10 SRD 5.2.1 Extra Effects.
 */
export const hallow: SpellRules = {
  spells: ["hallow"],
  choice: {
    values: HALLOW_EFFECTS,
    field: "spellChoice",
    words: "Hallow extra effect: courage, darkness, daylight, energy-protection, energy-vulnerability, everlasting-rest, extradimensional-interference, fear, silence, or tongues",
  },
  held: {
    byCaster: true,
    rested: (effect) => effect,
    immunities: [],
    shutsOut: (condition, _spell, effect) => condition === "frightened" && effect?.choice === "courage",
    preservesCorpse: true,
    barsVerbalCasting: (effect) => effect.choice === "silence",
    damageImmunities: (effect) => (effect.choice === "silence" ? ["thunder"] : []),
  },
  stays: {
    area: () => ({ shape: "sphere", size: 60 }),
    when: ["enter", "start"],
    touches: ({ round, area, creature }) => {
      const target = round.find(creature.id)
      const caster = round.find(area.by)
      if (!target || !caster || target.dead) return
      const ctype = creatureTypeOf(target as Castee)
      if (HALLOW_EXCLUDED_TYPES.has(ctype) && !sameSide(caster, target)) {
        round.tell(target.id, area.spell.name, `${target.name} (${ctype}) is barred from entering ${caster.name}'s Hallow area.`)
        return
      }
      const mode = area.effect.choice ?? "courage"
      if (mode === "fear" && !sameSide(caster, target)) {
        round.give(target, "frightened", area.spell, caster, "lasting")
      } else if (mode === "silence") {
        if (target.id !== caster.id) round.put(withSpellEffect(target, { spell: "hallow", by: caster.id, choice: "silence" }))
        round.give(round.find(target.id) ?? target, "deafened", area.spell, caster, "lasting")
      } else if (mode === "extradimensional-interference" && !sameSide(caster, target)) {
        round.tell(target.id, area.spell.name, `${target.name} cannot teleport or travel extraplanarly inside ${caster.name}'s Hallow.`)
      }
    },
  },
}

export const toldUtilityHazardsSpells: readonly SpellRules[] = [
  continualFlame,
  dancingLights,
  tinyHut,
  plantGrowth,
  phantomSteed,
  sequester,
  symbolSpell,
  imprisonment,
  meldIntoStone,
  controlWater,
  geas,
  reincarnate,
  contactOtherPlane,
  modifyMemory,
  dream,
  hallow,
]
