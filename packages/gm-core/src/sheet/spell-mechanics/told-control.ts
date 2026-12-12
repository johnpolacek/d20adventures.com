import { spellById } from "@d20/srd/spells"
import { isDead, isDown } from "../../utils/turn-actors"
import { withoutCondition } from "../conditions"
import { floorAreas, inFloorArea } from "../floor-areas"
import { sameSide } from "../sides"
import { canSee, type SightCreature } from "../sight"
import { between, type Point, sizeOf } from "../space"
import { endConcentration, spellEnded, withSpellEffect } from "../spell-effects"
import type { SpellRules } from "../spell-rules"
import type { Castee } from "../spells"

/**
 * SRD 5.2.1 combat control spells promoted from told to RUN:
 * Confusion, Compulsion, Eyebite, Irresistible Dance, Silence, Zone of Truth, and Levitate.
 */

const COMPASS = ["north", "east", "south", "west"] as const

/**
 * Confusion (L4): 10-ft Sphere WIS save; on fail no Reactions, end-of-turn WIS save to end, and 1d10 each round
 * sets the target's behavior (`choice`: 1 = random walk, 2-6 = stand still, 7-8 = melee attack nearest, 9-10 = normal).
 */
export const confusion: SpellRules = {
  spells: ["confusion"],
  held: { noReactions: true },
  round: (round, was) => {
    const effect = was.spellEffects?.find((e) => e.spell === "confusion")
    const spell = spellById.get("confusion")
    const caster = spell && effect ? round.holds(spell, effect.by) : undefined
    const target = round.find(was.id)
    if (!effect || !spell || !caster || !target || target.dead || isDown(target)) return
    const roll = round.roll(10)
    const dir = roll === 1 ? COMPASS[(round.roll(4) - 1) % 4] : undefined
    const behavior = roll === 1 ? `wander-${dir}` : roll <= 6 ? "dazed" : roll <= 8 ? "lash-out" : "normal"
    round.put(withSpellEffect(target, { ...effect, choice: behavior }))
    round.tell(target.id, spell.name, `${target.name} rolls ${roll} on Confusion: ${behavior === "normal" ? "acts normally" : behavior}.`)
  },
  rulesTurn: (bearer) => {
    const effect = bearer.spellEffects?.find((e) => e.spell === "confusion")
    if (!effect?.choice || effect.choice === "normal") return undefined
    if (effect.choice.startsWith("wander-")) {
      const dir = effect.choice.slice("wander-".length)
      return { name: "Confusion", text: `${bearer.name} is Confused: they take no action and spend all their movement wandering ${dir}.` }
    }
    if (effect.choice === "dazed") {
      return { name: "Confusion", text: `${bearer.name} is Confused: they neither move nor take any action this turn.` }
    }
    return { name: "Confusion", text: `${bearer.name} is Confused: they do not move and lash out with one melee attack at a random creature within reach.` }
  },
}

/**
 * Compulsion (L4): WIS save -> Charmed. Caster can take a Bonus Action (`again`) to name a horizontal direction
 * (`north`/`east`/`south`/`west`); Charmed targets spend their movement going that way and repeat the WIS save.
 */
export const compulsion: SpellRules = {
  spells: ["compulsion"],
  choice: { values: COMPASS, field: "spellChoice", words: "the direction Compulsion forces Charmed targets to move" },
  held: { byCaster: true },
  again: { takes: "bonus-action" },
  usedAgain: (cast) => {
    const dir = cast.choice ?? "north"
    for (const other of cast.everyone()) {
      if (other.dead || !other.conditions?.some((c) => c.id === "charmed" && c.spell === "compulsion" && c.source === cast.caster.id)) continue
      cast.put(withSpellEffect(other, { spell: "compulsion", by: cast.caster.id, turns: 2, choice: dir }))
      cast.facts.push(`${cast.caster.name}'s Compulsion drives ${other.name} to move ${dir} on their next turn.`)
    }
  },
  round: (round, was) => {
    const effect = was.spellEffects?.find((e) => e.spell === "compulsion" && e.by !== was.id)
    const spell = spellById.get("compulsion")
    const caster = spell && effect ? round.holds(spell, effect.by) : undefined
    const target = round.find(was.id)
    if (!effect || !spell || !caster || !target || target.dead || isDown(target)) return
    const thrown = round.save(target, "wis", caster, spell, ["charmed"])
    round.tell(target.id, spell.name, `${round.verdict(target, thrown, spell, caster)}${thrown.success ? ", and Compulsion ends on them" : ""}.`)
    if (thrown.success) {
      round.put(spellEnded(target, (id) => id === "compulsion"))
      round.conditions.push({ target: target.id, condition: "charmed", ends: true })
    }
  },
  rulesTurn: (bearer) => {
    const effect = bearer.spellEffects?.find((e) => e.spell === "compulsion" && e.by !== bearer.id)
    if (!effect?.choice) return undefined
    return { name: "Compulsion", text: `${bearer.name} is compelled to use all their movement moving ${effect.choice} by the safest route.` }
  },
}

const EYEBITE_MODES = ["asleep", "panicked", "sickened"] as const

/**
 * Eyebite (L6): Concentration 1 min; on cast and as a Magic action (`again`) on later turns, target 1 creature within
 * 60 ft (not one that already passed this casting) for WIS save or Asleep (Unconscious, ends on damage/wake), Panicked
 * (Frightened + forced Dash flight, ends at >=60 ft unseen), or Sickened (Poisoned).
 */
export const eyebite: SpellRules = {
  spells: ["eyebite"],
  choice: { values: EYEBITE_MODES, field: "spellChoice", words: "Eyebite's effect: asleep, panicked, or sickened" },
  savedAtCast: () => false,
  held: { byCaster: true, wakeAction: true },
  again: { takes: "action", reach: 60 },
  endsOnDamage: true,
  cast: (cast) => applyEyebite(cast),
  usedAgain: (cast) => applyEyebite(cast),
  round: (round, was) => {
    const panic = was.conditions?.find((c) => c.id === "frightened" && c.spell === "eyebite")
    if (!panic || !panic.source) return
    const target = round.find(was.id)
    const caster = round.find(panic.source)
    if (!target || !caster || !target.position || !caster.position) return
    if (between(target.position, caster.position) >= 60 && !canSee(target as SightCreature, caster as SightCreature, round.everyone() as readonly SightCreature[])) {
      round.put(spellEnded(target, (id) => id === "eyebite"))
      round.conditions.push({ target: target.id, condition: "frightened", ends: true })
      round.tell(target.id, "Eyebite", `${target.name} is at least 60 feet away and out of sight; Eyebite's Panicked effect ends.`)
    }
  },
  rulesTurn: (bearer, characters) => {
    const panic = bearer.conditions?.find((c) => c.id === "frightened" && c.spell === "eyebite")
    if (!panic) return undefined
    const by = characters.find((other) => other.id === panic.source)?.name ?? "the caster"
    return { name: "Eyebite (Panicked)", text: `${bearer.name} is Panicked by ${by}'s Eyebite and takes the Dash action to flee.`, move: { away: panic.source }, dash: true }
  },
}

function applyEyebite(cast: Parameters<NonNullable<SpellRules["cast"]>>[0]): void {
  const targetId = cast.namedTargets[0] ?? cast.targets[0]
  const target = targetId ? cast.find(targetId) : undefined
  if (!target || target.dead || target.id === cast.caster.id) return
  if (target.spellEffects?.some((e) => e.spell === "eyebite" && e.by === cast.caster.id && e.choice === "immune")) {
    cast.facts.push(`${target.name} already succeeded against this casting of Eyebite and cannot be targeted again.`)
    return
  }
  const mode = cast.choice === "panicked" || cast.choice === "sickened" ? cast.choice : "asleep"
  const cond = mode === "asleep" ? "unconscious" : mode === "panicked" ? "frightened" : "poisoned"
  const thrown = cast.save(target, "wis", { conditions: [cond] })
  if (thrown.success) {
    const now = cast.find(target.id) ?? target
    cast.put(withSpellEffect(now, { spell: "eyebite", by: cast.caster.id, choice: "immune" }))
    cast.facts.push(`${target.name} SUCCEEDS on the Wisdom save against Eyebite (${thrown.total} against DC ${thrown.dc}) and is immune to this casting.`)
    return
  }
  cast.give(target.id, cond, "minute")
  cast.facts.push(`${target.name} FAILS the Wisdom save against Eyebite (${thrown.total} against DC ${thrown.dc}) and is ${mode}.`)
}

/**
 * Irresistible Dance (L6): WIS save; on pass dances in place until end of next turn (Speed 0);
 * on fail Charmed, Speed 0, Disadvantage on DEX saves & attacks, Advantage on attacks against it;
 * target may repeat WIS save as an action (or via end-of-turn helper).
 */
export const irresistibleDance: SpellRules = {
  spells: ["irresistible-dance"],
  passedSave: (cast, target) => {
    const now = cast.find(target.id)
    if (!now || now.dead) return
    cast.put(withSpellEffect(now, { spell: "irresistible-dance", by: cast.caster.id, turns: 1 + (now.isComplete ? 1 : 0), choice: "brief" }))
    cast.facts.push(`${now.name} succeeds on the save against Irresistible Dance, yet dances in place until the end of their next turn (Speed 0).`)
  },
  held: {
    speedZero: true,
    attacked: (effect) => (effect.choice === "brief" ? undefined : "advantage"),
    attacksAgainst: (effect) => (effect.choice === "brief" ? undefined : "disadvantage"),
    checkModes: (effect, check) => (effect.choice !== "brief" && check.kind === "save" && check.ability === "dex" ? [{ mode: "disadvantage", from: "Irresistible Dance" }] : []),
  },
}

/**
 * Silence (L2): 20-ft-radius Sphere; creatures inside are Deafened, immune to Thunder damage,
 * and cannot cast spells with a Verbal component.
 */
export const silence: SpellRules = {
  spells: ["silence"],
  held: {
    byCaster: true,
    damageImmunities: (effect) => (effect.choice === "silenced" ? ["thunder"] : []),
    barsVerbalCasting: (effect) => effect.choice === "silenced",
  },
  stays: {
    area: () => ({ shape: "sphere", size: 20 }),
    when: ["enter", "start"],
    touches: ({ round, area, creature }) => {
      const target = round.find(creature.id)
      const caster = round.holds(area.spell, area.by)
      if (!target || !caster || target.dead) return
      round.put(withSpellEffect(target, { spell: "silence", by: area.by, choice: "silenced" }))
      if (!target.conditions?.some((c) => c.id === "deafened" && c.spell === "silence")) {
        round.give(round.find(target.id) ?? target, "deafened", area.spell, caster, "lasting")
      }
    },
  },
  cast: (cast) => {
    const area = floorAreas(cast.everyone()).find((a) => a.spell.id === "silence" && a.by === cast.caster.id)
    const caught = area
      ? cast.everyone().filter((c) => !c.dead && (c as Castee & { position?: Point }).position && inFloorArea(area, (c as Castee & { position?: Point }).position as Point, sizeOf(c)))
      : cast.targets.flatMap((id) => cast.find(id) ?? [])
    for (const target of caught) {
      if (target.id === cast.caster.id && area) {
        // Caster can be inside their own Silence too; keep `at` on their effect while marking `choice: "silenced"`.
        const cur = cast.find(target.id) ?? target
        const nextEffects = (cur.spellEffects ?? []).map((e) => (e.spell === "silence" && e.by === cast.caster.id ? { ...e, choice: "silenced" } : e))
        cast.put({ ...cur, spellEffects: nextEffects })
      } else {
        cast.put(withSpellEffect(cast.find(target.id) ?? target, { spell: "silence", by: cast.caster.id, choice: "silenced" }))
      }
      cast.give(target.id, "deafened", "lasting")
    }
  },
  round: (round, was) => {
    const effect = was.spellEffects?.find((e) => e.spell === "silence" && e.choice === "silenced")
    if (!effect) return
    const area = floorAreas(round.everyone()).find((a) => a.spell.id === "silence" && a.by === effect.by)
    const target = round.find(was.id)
    if (!target) return
    if (area && target.position && !inFloorArea(area, target.position, sizeOf(target))) {
      const cleaned = withoutCondition(target, "deafened").character
      if (target.id === effect.by) {
        const effects = (cleaned.spellEffects ?? []).map((e) => (e.spell === "silence" && e.by === effect.by ? { ...e, choice: undefined } : e))
        round.put({ ...cleaned, spellEffects: effects })
      } else {
        round.put(spellEnded(cleaned, (id) => id === "silence"))
      }
    }
  },
}

/**
 * Zone of Truth (L2): 15-ft-radius Sphere (no Concentration, 10 min). Creatures entering or starting their turn inside
 * make a Charisma save; on a failure they cannot speak a deliberate lie while inside (tracked as `choice: "truthful"`).
 */
export const zoneOfTruth: SpellRules = {
  spells: ["zone-of-truth"],
  savedAtCast: () => false,
  held: { byCaster: true },
  stays: {
    area: () => ({ shape: "sphere", size: 15 }),
    when: ["enter", "start"],
    touches: ({ round, area, creature }) => {
      const target = round.find(creature.id)
      const caster = round.find(area.by)
      if (!target || !caster || target.dead) return
      if (target.spellEffects?.some((e) => e.spell === "zone-of-truth" && e.by === area.by && e.choice === "truthful")) return
      const thrown = round.save(target, "cha", caster, area.spell)
      if (thrown.success) {
        round.tell(target.id, area.spell.name, `${round.verdict(target, thrown, area.spell, caster)} and may speak freely (${caster.name} knows they succeeded).`)
      } else {
        if (target.id === area.by) {
          const nextEffects = (target.spellEffects ?? []).map((e) => (e.spell === "zone-of-truth" && e.by === area.by ? { ...e, choice: "truthful" } : e))
          round.put({ ...target, spellEffects: nextEffects })
        } else {
          round.put(withSpellEffect(target, { spell: "zone-of-truth", by: area.by, choice: "truthful" }))
        }
        round.tell(target.id, area.spell.name, `${round.verdict(target, thrown, area.spell, caster)} and cannot speak a deliberate lie while inside (${caster.name} knows they failed).`)
      }
    },
  },
}

/**
 * Levitate (L2): willing auto-fail or unwilling CON save. Target rises 20 ft vertically (`z = 20`), hovers with
 * Speed 0 (cannot walk in midair), can be moved +/-20 ft vertically via `castAgain`, and floats gently to `z = 0` on end.
 */
export const levitate: SpellRules = {
  spells: ["levitate"],
  choice: { values: ["up", "down"], field: "spellChoice", words: "whether to lift or lower the Levitate target" },
  savedAtCast: () => false,
  held: { placed: true, hover: true, speedZero: (effect) => effect.choice === "lifted" },
  again: { takes: "action", reach: 60 },
  settles: (cast, target) => {
    const willing = sameSide(cast.caster, target)
    if (!willing) {
      const thrown = cast.save(target, "con", {})
      if (thrown.success) {
        cast.facts.push(`${target.name} SUCCEEDS on the Constitution save against Levitate (${thrown.total} against DC ${thrown.dc}) and stays grounded.`)
        return true
      }
    }
    const now = (cast.find(target.id) ?? target) as Castee & { position?: Point }
    const lifted: Castee & { position?: Point } = {
      ...withSpellEffect(now, { spell: "levitate", by: cast.caster.id, amount: cast.slot, choice: "lifted" }),
      ...(now.position ? { position: { x: now.position.x, y: now.position.y, z: (now.position.z ?? 0) + 20 } } : {}),
    }
    cast.put(lifted)
    if (target.id !== cast.caster.id) {
      const casterNow = cast.find(cast.caster.id)
      if (casterNow) cast.put(withSpellEffect(casterNow, { spell: "levitate", by: cast.caster.id, amount: cast.slot }))
    }
    cast.facts.push(`${target.name} rises 20 feet into the air under ${cast.caster.name}'s Levitate.`)
    return true
  },
  usedAgain: (cast) => {
    const targetId = cast.targets[0]
    const target = (
      targetId ? cast.find(targetId) : cast.everyone().find((c) => c.spellEffects?.some((e) => e.spell === "levitate" && e.by === cast.caster.id && e.choice === "lifted"))
    ) as (Castee & { position?: Point }) | undefined
    if (!target || target.dead) return
    const z = Math.max(0, (target.position?.z ?? 20) + (cast.choice === "down" ? -20 : 20))
    const nextPos = target.position ? (z > 0 ? { x: target.position.x, y: target.position.y, z } : { x: target.position.x, y: target.position.y }) : undefined
    cast.put({ ...target, ...(nextPos ? { position: nextPos } : {}) })
    cast.facts.push(`${cast.caster.name} adjusts ${target.name}'s Levitate altitude to ${z} feet.`)
  },
  ended: (bearer, casterId) => {
    const held = bearer.spellEffects?.find((e) => e.spell === "levitate" && e.by === casterId && e.choice === "lifted")
    if (!held) return bearer
    const pos = (bearer as { position?: Point }).position
    return pos && (pos.z ?? 0) > 0 ? ({ ...bearer, position: { x: pos.x, y: pos.y } } as typeof bearer) : bearer
  },
}

export const toldControlSpells: readonly SpellRules[] = [confusion, compulsion, eyebite, irresistibleDance, silence, zoneOfTruth, levitate]
