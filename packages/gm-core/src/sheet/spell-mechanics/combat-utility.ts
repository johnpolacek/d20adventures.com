import type { DamageTypeId } from "@d20/srd"
import { spellById } from "@d20/srd/spells"
import { withoutCondition } from "../conditions"
import { withHealing } from "../death"
import { floorAreas, shovedTo } from "../floor-areas"
import { sameSide } from "../sides"
import { between, type Point, spaceOf, sizeOf } from "../space"
import { endConcentration, spellEnded, withSpellEffect } from "../spell-effects"
import type { CastContext, SpellRules } from "../spell-rules"
import type { Castee } from "../spells"
import { creatureTypeOf } from "./enchantments"

/**
 * Remaining SRD 5.2.1 level 0–3 combat & battlefield spells (T1):
 * Resistance, Goodberry, Dragon's Breath, Calm Emotions, Blink, Gust of Wind, and Glyph of Warding.
 */

const RESISTANCE_TYPES: readonly DamageTypeId[] = [
  "acid",
  "bludgeoning",
  "cold",
  "fire",
  "lightning",
  "necrotic",
  "piercing",
  "poison",
  "radiant",
  "slashing",
  "thunder",
]

/**
 * Resistance (SRD 5.2.1, p. 160): Cantrip, Action, Touch, Concentration up to 1 minute.
 * Choose one of the 11 damage types; once per turn when the target takes damage of that type, reduce total damage by 1d4.
 */
export const resistance: SpellRules = {
  spells: ["resistance"],
  choice: { values: RESISTANCE_TYPES, field: "damageType", words: "the damage type Resistance reduces by 1d4 once per turn" },
  held: {
    reduceDamage: (effect, types) => (effect.choice && types.includes(effect.choice as DamageTypeId) ? { dice: "1d4", oncePerTurn: true } : undefined),
  },
}

/**
 * Goodberry (SRD 5.2.1, p. 134): Level 1, Action, Self, 24 hours, no Concentration.
 * Creates 10 infused berries held on the caster (`amount: 10`). Eating one berry as a Bonus Action (`castAgain`) restores
 * 1 Hit Point and decrements the remaining count; uneaten berries vanish after a Long Rest (24 hours).
 */
export const goodberry: SpellRules = {
  spells: ["goodberry"],
  held: {
    byCaster: true,
    amount: () => 10,
    rested: (effect, long) => (long ? undefined : effect),
  },
  again: { takes: "bonus-action", onlyLater: true },
  cast: (cast) => {
    cast.facts.push(`${cast.caster.name} conjures 10 magical Goodberries (Bonus Action to eat one and regain 1 hit point).`)
  },
  usedAgain: (cast) => {
    const holder = cast.find(cast.caster.id)
    const held = holder?.spellEffects?.find((effect) => effect.spell === "goodberry" && effect.by === cast.caster.id)
    if (!holder || !held) return
    const left = held.amount ?? 10
    if (left <= 0) return
    const recipientId = cast.targets[0] ?? holder.id
    const recipient = cast.find(recipientId)
    if (!recipient || recipient.dead) return
    const healed = withHealing(recipient, 1)
    cast.put(healed)
    const afterHolder = cast.find(holder.id) ?? holder
    const nextLeft = left - 1
    const updatedEffects = (afterHolder.spellEffects ?? []).flatMap((effect) => {
      if (effect.spell !== "goodberry" || effect.by !== holder.id) return [effect]
      return nextLeft > 0 ? [{ ...effect, amount: nextLeft }] : []
    })
    const { spellEffects: _, ...holderRest } = afterHolder
    cast.put((updatedEffects.length ? { ...holderRest, spellEffects: updatedEffects } : holderRest) as Castee)
    cast.harm.push({ target: recipient.id, kind: "healing", dice: [], bonus: 1, amount: 1 })
    cast.facts.push(
      `${recipient.name} eats a Goodberry and regains 1 hit point (${nextLeft} ${nextLeft === 1 ? "berry" : "berries"} remaining). ${cast.standing(cast.find(recipient.id) ?? healed)}`.trim()
    )
  },
}

/**
 * Dragon's Breath (SRD 5.2.1, p. 125): Level 2, Bonus Action, Touch, Concentration up to 1 minute.
 * Touch one willing creature and choose Acid, Cold, Fire, Lightning, or Poison. On its turns, the touched creature
 * (or the caster if cast on self) can take a Magic action (`castAgain`) to exhale a 15-foot Cone dealing 3d6 (+1d6 per
 * slot level above 2) damage of the chosen type on a failed Dexterity save vs the caster's DC, or half on a success.
 */
export const dragonsBreath: SpellRules = {
  spells: ["dragons-breath"],
  choice: { values: ["acid", "cold", "fire", "lightning", "poison"], field: "damageType", words: "the damage type of Dragon's Breath" },
  savedAtCast: (_, again) => again,
  held: { amount: (slot) => slot },
  again: { takes: "action", byBearer: true },
}

/**
 * Calm Emotions (SRD 5.2.1, p. 113): Level 2, Action, 60 ft (20-ft Sphere), Concentration up to 1 minute.
 * Humanoids only. Choose:
 * - "suppress": Immunity to Charmed and Frightened while held (suppressing/ending existing Charmed & Frightened); willing
 *   allies accept without a save.
 * - "indifferent": Unwilling Hostile Humanoids that fail the Charisma save become Indifferent toward the caster's side
 *   until they take damage or the spell ends.
 */
export const calmEmotions: SpellRules = {
  spells: ["calm-emotions"],
  takes: (target) => (creatureTypeOf(target) === "humanoid" ? undefined : `${target.name} is not a Humanoid`),
  choice: {
    values: ["suppress", "indifferent"],
    field: "spellChoice",
    words: "whether Calm Emotions suppresses Charmed and Frightened or makes Hostile Humanoids Indifferent",
  },
  applies: () => true,
  savedAtCast: () => false,
  settles: (cast, target) => {
    const mode = cast.choice === "indifferent" ? "indifferent" : "suppress"
    const willing = mode === "suppress" && sameSide(cast.caster, target)
    if (!willing) {
      const saved = cast.save(target, "cha", {})
      if (saved.success) {
        cast.facts.push(`${target.name} succeeds on the Charisma save against Calm Emotions and is unaffected.`)
        return true
      }
    }
    let next = withSpellEffect(target, { spell: cast.spell.id, by: cast.caster.id, choice: mode })
    if (mode === "suppress") {
      for (const cond of ["charmed", "frightened"] as const) {
        const freed = withoutCondition(next, cond)
        if (freed.ended) {
          next = freed.character
          cast.conditions.push({ target: target.id, condition: cond, ends: true })
        }
      }
      cast.put(next)
      cast.facts.push(`${target.name} is calmed by Calm Emotions: Charmed and Frightened are suppressed and blocked while it holds.`)
    } else {
      cast.put(next)
      cast.facts.push(`${target.name} fails the Charisma save against Calm Emotions and becomes Indifferent until damaged or the spell ends.`)
    }
    return true
  },
  held: {
    placed: true,
    shutsOut: (condition, _spell, effect) => effect?.choice === "suppress" && (condition === "charmed" || condition === "frightened"),
  },
  damaged: ({ bearer }) => {
    const effect = bearer.spellEffects?.find((entry) => entry.spell === "calm-emotions" && entry.choice === "indifferent")
    if (!effect) return undefined
    return {
      bearer: spellEnded(bearer, (id) => id === "calm-emotions"),
      facts: [`${bearer.name ?? "They"} took damage, ending Calm Emotions' indifference.`],
    }
  },
}

/**
 * Blink (SRD 5.2.1, p. 111): Level 3, Action, Self, 1 minute, no Concentration.
 * At the end of each of your turns (handled in round end), roll 1d6: on 4–6 you vanish into the Ethereal Plane
 * (`away: true`, untargetable until the start of your next turn, when `spellEffectsAtRoundStart` clears `away`).
 */
export const blink: SpellRules = {
  spells: ["blink"],
  held: { byCaster: true, returnsAtTurnStart: true },
  round: (round, was) => {
    const effect = was.spellEffects?.find((entry) => entry.spell === "blink" && entry.by === was.id)
    if (!effect || effect.away || was.dead) return
    const now = round.find(was.id)
    if (!now || now.dead) return
    const die = round.roll(6)
    if (die >= 4) {
      const spellEffects = (now.spellEffects ?? []).map((entry) => (entry.spell === "blink" && entry.by === was.id ? { ...entry, away: true as const } : entry))
      round.put({ ...now, spellEffects })
      round.tell(was.id, "Blink", `${was.name} rolls ${die} on 1d6 for Blink and vanishes into the Ethereal Plane until the start of their next turn.`)
    } else {
      round.tell(was.id, "Blink", `${was.name} rolls ${die} on 1d6 for Blink and remains on the Material Plane.`)
    }
  },
}

const GAS_SPELLS = new Set(["fog-cloud", "stinking-cloud", "cloudkill", "incendiary-cloud"])

function disperseGasAreas(cast: CastContext): void {
  for (const area of floorAreas(cast.everyone())) {
    if (!GAS_SPELLS.has(area.spell.id)) continue
    const holder = cast.find(area.by)
    if (!holder) continue
    if (holder.concentration?.spell === area.spell.id) {
      const ended = endConcentration(cast.everyone(), holder.id)
      for (const updated of ended.characters) cast.put(updated)
    } else {
      cast.put(spellEnded(holder, (id) => id === area.spell.id))
    }
    cast.facts.push(`${cast.caster.name}'s Gust of Wind disperses ${area.spell.name}.`)
  }
}

/**
 * Gust of Wind (SRD 5.2.1, p. 136): Level 2, Action, Self (60x10 Line), Concentration up to 1 minute.
 * Creatures in the Line on cast or ending their turn in it make a Strength save or are pushed 15 feet away along the Line.
 * The Line counts as rough ground (`rough: 2`), disperses gas/vapor areas, and can be redirected as a Bonus Action (`again`).
 */
export const gustOfWind: SpellRules = {
  spells: ["gust-of-wind"],
  savedAtCast: (save, again) => !again && !save.timing,
  held: { byCaster: true },
  again: { takes: "bonus-action" },
  failedSave: (cast, target) => {
    const placed = (id: string) => cast.find(id) as (Castee & { position?: Point }) | undefined
    const from = placed(cast.caster.id)?.position
    const now = placed(target.id)
    const at = now?.position
    if (!from || !now || !at || now.dead) return
    cast.put({ ...now, position: shovedTo(cast.floor, cast.everyone(), at, from, 15) } as Castee)
    cast.facts.push(`${now.name} is pushed 15 feet away by ${cast.caster.name}'s Gust of Wind.`)
  },
  cast: (cast) => {
    disperseGasAreas(cast)
  },
  usedAgain: (cast) => {
    disperseGasAreas(cast)
    cast.facts.push(`${cast.caster.name} redirects Gust of Wind as a Bonus Action.`)
  },
  stays: {
    rough: 2,
    when: ["end"],
    touches: ({ round, area, creature }) => {
      if (creature.id === area.by || creature.dead) return
      const caster = round.holds(area.spell, area.by)
      if (!caster) return
      const thrown = round.save(creature, "str", caster, area.spell)
      if (thrown.success) {
        round.tell(creature.id, area.spell.name, `${round.verdict(creature, thrown, area.spell, caster)} and holds their ground.`)
        return
      }
      const now = round.find(creature.id)
      const from = (round.find(caster.id) as (Castee & { position?: Point }) | undefined)?.position ?? area.at
      if (now?.position) {
        const pushedAt = shovedTo(undefined, round.everyone(), now.position, from, 15)
        round.put({ ...now, position: pushedAt })
      }
      round.tell(creature.id, area.spell.name, `${round.verdict(creature, thrown, area.spell, caster)} and is pushed 15 feet away by the wind.`)
    },
  },
}

const GLYPH_TYPES: readonly DamageTypeId[] = ["acid", "cold", "fire", "lightning", "thunder"]

/**
 * Glyph of Warding (SRD 5.2.1, p. 133): Level 3, 1 hour, Touch, Until dispelled or triggered, 200 GP diamond dust (consumed).
 * Explosive Rune: inscribed on a surface (10-ft diameter trigger zone); when a foe enters it, erupts in a 20-foot-radius
 * Sphere dealing 5d8 (+1d8 per slot above 3) Acid/Cold/Fire/Lightning/Thunder damage on a failed Dexterity save (half on
 * success), ending the glyph. Spell Glyph storage and custom passwords/triggers stay told.
 */
export const glyphOfWarding: SpellRules = {
  spells: ["glyph-of-warding"],
  choice: {
    values: [...GLYPH_TYPES, "spell-glyph"] as const,
    field: "damageType",
    words: "Glyph of Warding mode: Explosive Rune damage type (acid, cold, fire, lightning, thunder) or spell-glyph",
  },
  savedAtCast: () => false,
  held: { byCaster: true, amount: (slot) => slot, rested: (effect) => effect },
  stays: {
    area: () => ({ shape: "sphere", size: 5 }),
    when: ["enter"],
    touches: ({ round, area, creature }) => {
      if (creature.id === area.by || creature.dead) return
      const caster = round.find(area.by)
      if (!caster) return
      if (sameSide(caster, creature)) return
      const spell = spellById.get("glyph-of-warding") ?? area.spell
      const mode = area.effect.choice ?? "fire"
      // Remove the glyph as soon as it triggers.
      round.put(spellEnded(caster, (id) => id === "glyph-of-warding"))
      if (mode === "spell-glyph" || mode.startsWith("spell-glyph:")) {
        const storedId = mode.includes(":") ? mode.slice("spell-glyph:".length) : undefined
        const storedName = storedId ? (spellById.get(storedId)?.name ?? storedId) : `level ${area.slot} stored spell`
        round.tell(
          creature.id,
          spell.name,
          `${creature.name} triggers ${caster.name}'s Glyph of Warding (Spell Glyph: ${storedName}), unleashing the stored spell at ${creature.name} for its full duration!`
        )
        return
      }
      const damageType = mode as DamageTypeId
      const extraDice = Math.max(0, area.slot - 3)
      const dice = `${5 + extraDice}d8`
      round.tell(creature.id, spell.name, `${creature.name} triggers ${caster.name}'s Glyph of Warding (Explosive Rune, 20-foot Sphere)!`)
      // Erupt in a 20-foot-radius Sphere centered on the glyph.
      for (const other of round.everyone()) {
        if (other.dead || !other.position) continue
        const gap = Math.max(0, between(area.at, other.position) - Math.max(0, spaceOf(sizeOf(other)) - 5) / 2)
        if (gap > 20.5) continue
        const thrown = round.save(other, "dex", caster, spell)
        const dealt = round.hurt(other.id, dice, damageType, (taken) => (thrown.success ? Math.floor(taken / 2) : taken))
        round.tell(
          other.id,
          spell.name,
          `${round.verdict(other, thrown, spell, caster)} and takes ${dealt} ${damageType} damage.${round.standing(other.id)}`
        )
      }
    },
  },
}

export const combatUtilitySpells: readonly SpellRules[] = [resistance, goodberry, dragonsBreath, calmEmotions, blink, gustOfWind, glyphOfWarding]
