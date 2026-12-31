import type { AbilityId, ConditionId, DamageTypeId, Size } from "@d20/srd"
import type { Monster, MonsterFeature } from "@d20/srd/schema/monsters"
import { isDead } from "../utils/turn-actors"
import { damageTaken, defensesOf } from "./attack"
import { hasCondition, withCondition } from "./conditions"
import { afterHarm, type DeathRules, withDamage, withHealing } from "./death"
import { adjustSaveDcForDifficulty } from "./difficulty"
import { takeMove, takeTeleport } from "./moves"
import type { EncounterFloor } from "./placement"
import { sameSide } from "./sides"
import { between, type Point, sizeOf, speedOf, within } from "./space"
import { endConcentration, withSpellEffect } from "./spell-effects"
import { type Castee, rollSave } from "./spells"
import { readBlockAction, useBlockAction } from "./stat-block-actions"
import type { SpellEffect, TurnEffect } from "./turn-effect"

/**
 * The 19 SRD 5.2.1 Legendary Action options that go beyond plain attack/spell/standard save actions:
 * - Aboleth: Psychic Drain (Consume Memories + 1d10 heal if Charmed/Grappled creature present)
 * - Adult & Ancient Black Dragon: Cloud of Insects (DEX save, Poison + Concentration Disadvantage)
 * - Adult & Ancient Brass Dragon: Scorching Sands (DEX save, Fire + Speed halved)
 * - Adult & Ancient Copper Dragon: Giggling Magic (CHA save, Psychic + -1d6/-1d8 on checks & attacks)
 * - Adult & Ancient Gold Dragon: Banish (CHA save, Force + Incapacitated + demiplane `away: true`)
 * - Adult & Ancient Green Dragon: Noxious Miasma (CON save, 20/30-ft Sphere Poison + -2 AC)
 * - Adult & Ancient White Dragon: Freezing Burst (CON save, 30-ft Sphere Cold + Speed 0)
 * - Kraken: Toxic Ink (CON save, 15-ft Emanation underwater, Blinded + Poisoned, then moves Speed)
 * - Lich: Deathly Teleport (teleport up to 60 ft + 2d10 Necrotic to creatures within 10 ft of origin)
 * - Sphinx of Lore & Sphinx of Valor: Weight of Years (CON save, 1 Exhaustion level)
 * - Tarrasque: World-Shaking Movement (moves Speed, 60-ft Emanation breaks Concentration + Medium or smaller Prone)
 * - Unicorn: Shimmering Shield (self or ally within 60 ft gains 3d6 THP + +2 AC)
 */

export type LegendaryRider =
  | { kind: "conc-disadvantage" }
  | { kind: "speed-halved" }
  | { kind: "speed-zero" }
  | { kind: "d20-minus"; sides: number }
  | { kind: "ac-mod"; delta: number }
  | { kind: "banish" }
  | { kind: "exhaustion" }
  | { kind: "conditions"; conditions: ConditionId[] }

export type LegendarySpecial =
  | {
      kind: "psychic-drain"
      actionName: string
      healDice: string
    }
  | {
      kind: "save-rider"
      ability: AbilityId
      dc: number
      range?: number
      area?: { shape: "sphere" | "emanation"; size: number }
      damage?: { dice: string; type: DamageTypeId }
      rider: LegendaryRider
      underwaterOnly?: true
      moveAfter?: true
    }
  | {
      kind: "deathly-teleport"
      teleportFeet: number
      radius: number
      damage: { dice: string; type: DamageTypeId }
    }
  | {
      kind: "world-shaking"
      radius: number
    }
  | {
      kind: "shimmering-shield"
      range: number
      thpDice: string
      acBonus: number
    }

const SMALL_OR_MEDIUM: readonly Size[] = ["Tiny", "Small", "Medium"]

const parseDiceTotal = (diceExpr: string, roll: (sides: number) => number): number => {
  const m = /^(\d+)d(\d+)$/.exec(diceExpr.trim())
  if (!m) return 0
  return Array.from({ length: Number(m[1]) }, () => roll(Number(m[2]))).reduce((sum, die) => sum + die, 0)
}

/** Parse one of the 19 specialized SRD 5.2.1 Legendary Action options from its feature text and typed fields. */
export function readLegendarySpecial(monster: Monster, feature: MonsterFeature, stripped: string): LegendarySpecial | undefined {
  // 1. Aboleth — Psychic Drain: "If the aboleth has at least one creature Charmed or Grappled, it uses Consume Memories and regains 5 (1d10) Hit Points."
  const drain = /^If the [a-z ]+ has at least one creature Charmed or Grappled, it uses ([A-Z][\w' -]+) and regains \d+ \((\d+d\d+)\) Hit Points\.$/.exec(stripped)
  if (drain && (monster.actions ?? []).some((action) => action.name === drain[1])) {
    return { kind: "psychic-drain", actionName: drain[1], healDice: drain[2] }
  }

  // 2. Lich — Deathly Teleport
  const dt = /^The [a-z ]+ teleports up to (\d+) feet to an unoccupied space it can see, and each creature within (\d+) feet of the space it left takes \d+ \((\d+d\d+)\) ([A-Za-z]+) damage\.$/.exec(stripped)
  if (dt) {
    return {
      kind: "deathly-teleport",
      teleportFeet: Number(dt[1]),
      radius: Number(dt[2]),
      damage: { dice: dt[3], type: dt[4].toLowerCase() as DamageTypeId },
    }
  }

  // 3. Tarrasque — World-Shaking Movement
  const quake = /^The [a-z ]+ moves up to its Speed\. At the end of this movement, the [a-z ]+ creates an instantaneous shock wave in a (\d+)-foot Emanation originating from itself\. Creatures in that area lose Concentration and, if Medium or smaller, have the Prone condition\.$/.exec(stripped)
  if (quake) {
    return { kind: "world-shaking", radius: Number(quake[1]) }
  }

  // 4. Unicorn — Shimmering Shield
  const shield = /^The [a-z ]+ targets itself or one creature it can see within (\d+) feet of itself\. The target gains \d+ \((\d+d\d+)\) Temporary Hit Points, and its AC increases by (\d+) until the end of the [a-z ’']+ next turn\.$/.exec(stripped)
  if (shield) {
    return {
      kind: "shimmering-shield",
      range: Number(shield[1]),
      thpDice: shield[2],
      acBonus: Number(shield[3]),
    }
  }

  // 5. Save-based Legendary Actions with special riders (Dragons, Kraken, Sphinxes)
  const save = feature.saves?.[0]
  if (!save || typeof save.dc !== "number") return undefined
  const failure = save.failure ?? ""
  const dmg = feature.damage?.[0]
  const damage = dmg?.dice && dmg.type ? { dice: dmg.dice, type: dmg.type as DamageTypeId } : undefined
  const rangeMatch = /within (\d+) feet/.exec(save.targets ?? "")
  const range = rangeMatch ? Number(rangeMatch[1]) : undefined
  const area: { shape: "sphere" | "emanation"; size: number } | undefined =
    feature.area && (feature.area.shape === "sphere" || feature.area.shape === "emanation")
      ? { shape: feature.area.shape, size: feature.area.size }
      : undefined

  let rider: LegendaryRider | undefined
  let underwaterOnly: true | undefined
  let moveAfter: true | undefined

  if (/Disadvantage on saving throws to maintain Concentration/i.test(failure)) {
    rider = { kind: "conc-disadvantage" }
  } else if (/Speed is halved until the end of its next turn/i.test(failure)) {
    rider = { kind: "speed-halved" }
  } else if (/Speed is 0 until the end of the target[’']s next turn/i.test(failure)) {
    rider = { kind: "speed-zero" }
  } else if (/subtracts the number rolled from the D20 Test/i.test(failure)) {
    const dieMatch = /rolls 1d(\d+)/i.exec(failure)
    if (dieMatch) rider = { kind: "d20-minus", sides: Number(dieMatch[1]) }
  } else if (/takes a [−-](\d+) penalty to AC/i.test(failure)) {
    const penMatch = /takes a [−-](\d+) penalty to AC/i.exec(failure)
    if (penMatch) rider = { kind: "ac-mod", delta: -Number(penMatch[1]) }
  } else if (/transported to a harmless demiplane/i.test(failure)) {
    rider = { kind: "banish" }
  } else if (/gains 1 Exhaustion level/i.test(failure)) {
    rider = { kind: "exhaustion" }
  } else if (/Blinded and Poisoned conditions/i.test(failure) && /moves up to its Speed/i.test(failure)) {
    rider = { kind: "conditions", conditions: ["blinded", "poisoned"] }
    if (/while it is underwater/i.test(save.targets ?? "")) underwaterOnly = true
    moveAfter = true
  }

  if (!rider) return undefined
  return {
    kind: "save-rider",
    ability: save.ability,
    dc: save.dc,
    ...(range !== undefined ? { range } : {}),
    ...(area ? { area } : {}),
    ...(damage ? { damage } : {}),
    rider,
    ...(underwaterOnly ? { underwaterOnly } : {}),
    ...(moveAfter ? { moveAfter } : {}),
  }
}

export type SpecialLegend = Castee & {
  position?: Point
  turnEffects?: readonly TurnEffect[]
  spellEffects?: readonly SpellEffect[]
  concentration?: { spell: string }
  temporaryHitPoints?: number
}

const addTurnEffect = <T extends SpecialLegend>(character: T, id: string, by: string): T => ({
  ...character,
  turnEffects: [...(character.turnEffects ?? []).filter((effect) => effect.id !== id), { id, by, turns: 2 }],
})

/** Whether one is within so many feet of the space another stands in. True where either has no place on a floor. */
const caughtBy = (legend: SpecialLegend, enemy: SpecialLegend, feet: number): boolean =>
  !legend.position || !enemy.position || within({ at: legend.position, size: sizeOf(legend) }, { at: enemy.position, size: sizeOf(enemy) }, feet)

/**
 * Where one teleports to get clear: of the floor's named places and staged spots, the one it can see and stand on that
 * is farthest from its nearest enemy, or as far toward it as the teleport goes. A room is known by its spots alone where
 * it has no walls, so the way is always toward one of them. Malakor went 60 feet straight back from Orin, twice over,
 * and stood 180 feet outside his own throne room.
 */
function clearSpot<T extends SpecialLegend>(legend: T, characters: readonly T[], enemies: readonly T[], floor: EncounterFloor, feet: number) {
  const others = characters.filter((other) => other.id !== legend.id)
  const nearest = (at: Point) => Math.min(...enemies.flatMap((enemy) => (enemy.position ? [between(at, enemy.position)] : [])))
  return [...floor.places, ...floor.cast, ...floor.party]
    .map((spot) => spot.at)
    .concat(floor.spare)
    .flatMap((at) => takeTeleport({ floor, mover: legend, others, ask: { at }, feet, sees: true }) ?? [])
    .reduce<ReturnType<typeof takeTeleport>>((best, spot) => (!best || nearest(spot.at) > nearest(best.at) ? spot : best), undefined)
}

/** Whether a special Legendary Action option is currently eligible to fire. */
export function specialCanFire<T extends SpecialLegend>(args: {
  legend: T
  special: LegendarySpecial
  characters: readonly T[]
  enemies: readonly T[]
  underwater?: boolean
}): boolean {
  const { legend, special, characters, enemies, underwater } = args
  if (special.kind === "shimmering-shield") {
    return characters.some((other) => !isDead(other) && sameSide(other, legend))
  }
  if (!enemies.length) return false
  if (special.kind === "psychic-drain") {
    return enemies.some((enemy) => hasCondition(enemy, "charmed") || hasCondition(enemy, "grappled"))
  }
  // Kept for when someone has come close enough to be caught by it.
  if (special.kind === "deathly-teleport") return enemies.some((enemy) => caughtBy(legend, enemy, special.radius))
  if (special.kind === "save-rider") {
    if (special.underwaterOnly && underwater === false) return false
    const maxDist = special.range ?? special.area?.size
    if (!maxDist || !legend.position) return true
    return enemies.some((enemy) => !enemy.position || within({ at: legend.position!, size: sizeOf(legend) }, { at: enemy.position, size: sizeOf(enemy) }, maxDist))
  }
  return true
}

/** Execute one of the 19 specialized SRD 5.2.1 Legendary Actions deterministically. */
export function executeLegendarySpecial<T extends SpecialLegend>(args: {
  characters: readonly T[]
  legendId: string
  optionName: string
  special: LegendarySpecial
  monster: Monster
  enemies: readonly T[]
  floor?: EncounterFloor
  d20: () => number
  roll: (sides: number) => number
  rules?: DeathRules
}): { characters: T[]; targetId?: string; teleported?: true; moved?: number; facts: string[] } {
  let characters = [...args.characters]
  const find = (id: string) => characters.find((character) => character.id === id) as T
  const put = (after: T) => {
    characters = characters.map((character) => (character.id === after.id ? after : character))
  }
  const legend = find(args.legendId)
  const facts: string[] = []
  const { special } = args

  // 1. Aboleth — Psychic Drain (Consume Memories save + damage, then regain 1d10 HP)
  if (special.kind === "psychic-drain") {
    const ref = (args.monster.actions ?? []).find((action) => action.name === special.actionName)
    const parsed = ref ? readBlockAction(ref) : undefined
    const target = args.enemies.find((enemy) => hasCondition(enemy, "charmed") || hasCondition(enemy, "grappled")) ?? args.enemies[0]
    if (parsed && !("unread" in parsed) && target) {
      const res = useBlockAction({
        characters: characters as unknown as Parameters<typeof useBlockAction>[0]["characters"],
        actorId: legend.id,
        action: parsed.id,
        actionData: parsed,
        targets: [target.id],
        floor: args.floor,
        d20: args.d20,
        roll: args.roll,
        rules: args.rules,
      })
      characters = res.characters as unknown as T[]
      facts.push(...res.facts)
    } else if (ref && target) {
      const saveDef = ref.saves?.[0]
      const dmgDef = ref.damage?.[0]
      if (saveDef && typeof saveDef.dc === "number" && dmgDef?.dice && dmgDef.type) {
        const live = find(target.id)
        const dc = adjustSaveDcForDifficulty(saveDef.dc, legend)
        const save = rollSave({ target: live, ability: saveDef.ability, dc, d20: args.d20, roll: args.roll, characters })
        const raw = parseDiceTotal(dmgDef.dice, args.roll)
        const rolled = save.success ? (saveDef.halfOnSuccess ? Math.floor(raw / 2) : 0) : raw
        const taken = rolled > 0 ? damageTaken({ parts: [{ type: dmgDef.type as DamageTypeId, dice: [rolled], bonus: 0, total: rolled }], total: rolled }, defensesOf(live)) : 0
        if (taken > 0) put(afterHarm(withDamage(live, taken, { rules: args.rules, types: [dmgDef.type as DamageTypeId] }).character))
        facts.push(
          `${legend.name} uses ${ref.name}: ${live.name} ${save.success ? "succeeds on" : "fails"} the DC ${dc} ${saveDef.ability.toUpperCase()} save (${save.total}) and takes ${taken} ${dmgDef.type} damage.`
        )
      }
    }
    const heal = parseDiceTotal(special.healDice, args.roll)
    if (heal > 0) {
      const healed = withHealing(find(legend.id), heal)
      put(healed)
      facts.push(`${legend.name} regains ${heal} Hit Points.`)
    }
    return { characters, ...(target ? { targetId: target.id } : {}), facts }
  }

  // 2. Lich — Deathly Teleport
  if (special.kind === "deathly-teleport") {
    const origin = legend.position
    let moved = 0
    const step = origin && args.floor ? clearSpot(legend, characters, args.enemies, args.floor, special.teleportFeet) : undefined
    if (step) {
      put({ ...find(legend.id), position: step.at })
      moved = step.feet
    }
    facts.push(`${legend.name} teleports${moved > 0 ? ` ${moved} feet` : ""} in a burst of necrotic energy.`)
    const caught = args.enemies.filter((enemy) => caughtBy(legend, enemy, special.radius))
    const raw = parseDiceTotal(special.damage.dice, args.roll)
    for (const enemy of caught) {
      const live = find(enemy.id)
      const taken = damageTaken({ parts: [{ type: special.damage.type, dice: [raw], bonus: 0, total: raw }], total: raw }, defensesOf(live))
      const hurt = taken > 0 ? afterHarm(withDamage(live, taken, { rules: args.rules, types: [special.damage.type] }).character) : live
      put(hurt)
      facts.push(`${live.name} takes ${taken} ${special.damage.type} damage.`)
    }
    return { characters, teleported: true, ...(moved > 0 ? { moved } : {}), facts }
  }

  // 3. Tarrasque — World-Shaking Movement
  if (special.kind === "world-shaking") {
    let moved = 0
    const goal = args.enemies.find((enemy) => enemy.position)
    if (args.floor && legend.position && goal?.position) {
      const step = takeMove({
        floor: args.floor,
        mover: find(legend.id) as Parameters<typeof takeMove>[0]["mover"],
        others: characters.filter((other) => other.id !== legend.id) as Parameters<typeof takeMove>[0]["others"],
        ask: { to: goal.id, feet: speedOf(legend) ?? 40 },
      })
      if (step) {
        put({ ...find(legend.id), position: step.at })
        moved = step.feet
      }
    }
    const center = find(legend.id).position
    const caught = characters.filter(
      (other) => other.id !== legend.id && !isDead(other) && (!center || !other.position || within({ at: center, size: sizeOf(legend) }, { at: other.position, size: sizeOf(other) }, special.radius))
    )
    facts.push(`${legend.name} surges forward${moved > 0 ? ` ${moved} feet` : ""} and unleashes a ${special.radius}-foot shock wave.`)
    for (const victim of caught) {
      let current = find(victim.id)
      const lostConc = Boolean(current.concentration)
      if (lostConc) {
        const ended = endConcentration(characters, current.id)
        characters = ended.characters as unknown as T[]
        current = find(victim.id)
      }
      let proned = false
      if (SMALL_OR_MEDIUM.includes(sizeOf(current))) {
        const given = withCondition(current, { id: "prone", span: "turn" }, { acted: !!current.isComplete, present: characters })
        current = given.character
        put(current)
        proned = given.given
      }
      if (lostConc || proned) {
        const parts: string[] = []
        if (lostConc) parts.push("loses Concentration")
        if (proned) parts.push("is knocked Prone")
        facts.push(`${current.name} ${parts.join(" and ")}.`)
      }
    }
    return { characters, ...(moved > 0 ? { moved } : {}), facts }
  }

  // 4. Unicorn — Shimmering Shield
  if (special.kind === "shimmering-shield") {
    const allies = characters.filter(
      (other) =>
        !isDead(other) &&
        sameSide(other, legend) &&
        (!legend.position || !other.position || within({ at: legend.position, size: sizeOf(legend) }, { at: other.position, size: sizeOf(other) }, special.range))
    )
    const target = allies.sort((a, b) => (a.hitPoints ?? 999) - (b.hitPoints ?? 999))[0] ?? legend
    const thp = parseDiceTotal(special.thpDice, args.roll)
    const current = find(target.id)
    const nextThp = Math.max(current.temporaryHitPoints ?? 0, thp)
    put(addTurnEffect({ ...current, temporaryHitPoints: nextThp }, `ac-mod:${special.acBonus}`, legend.id))
    facts.push(`${legend.name} wraps ${target.name} in a Shimmering Shield: +${thp} Temporary Hit Points and +${special.acBonus} AC until the end of ${legend.name}'s next turn.`)
    return { characters, targetId: target.id, facts }
  }

  // 5. Save-based Legendary Actions with riders (Dragons, Kraken, Sphinxes)
  const inRange = args.enemies.filter((enemy) => {
    const maxDist = special.range ?? special.area?.size
    if (!maxDist || !legend.position || !enemy.position) return true
    return within({ at: legend.position, size: sizeOf(legend) }, { at: enemy.position, size: sizeOf(enemy) }, maxDist)
  })
  const targets = special.area ? inRange : inRange.slice(0, 1)
  const rawDamage = special.damage ? parseDiceTotal(special.damage.dice, args.roll) : 0

  const specialDc = adjustSaveDcForDifficulty(special.dc, legend)
  for (const enemy of targets) {
    const live = find(enemy.id)
    const save = rollSave({
      target: live,
      ability: special.ability,
      dc: specialDc,
      d20: args.d20,
      roll: args.roll,
      characters,
    })
    if (save.success) {
      facts.push(`${live.name} succeeds on the DC ${specialDc} ${special.ability.toUpperCase()} save (${save.total}).`)
      continue
    }
    let after = live
    let taken = 0
    if (special.damage && rawDamage > 0) {
      taken = damageTaken({ parts: [{ type: special.damage.type, dice: [rawDamage], bonus: 0, total: rawDamage }], total: rawDamage }, defensesOf(after))
      if (taken > 0) after = afterHarm(withDamage(after, taken, { rules: args.rules, types: [special.damage.type] }).character)
    }
    let riderNote = ""
    switch (special.rider.kind) {
      case "conc-disadvantage":
        after = addTurnEffect(after, "conc-disadvantage", legend.id)
        riderNote = " and has Disadvantage on Concentration saves"
        break
      case "speed-halved":
        after = addTurnEffect(after, "speed-halved", legend.id)
        riderNote = " and its Speed is halved"
        break
      case "speed-zero":
        after = addTurnEffect(after, "speed-zero", legend.id)
        riderNote = " and its Speed becomes 0"
        break
      case "d20-minus":
        after = addTurnEffect(after, `d20-minus:${special.rider.sides}`, legend.id)
        riderNote = ` and subtracts 1d${special.rider.sides} from attack rolls and ability checks`
        break
      case "ac-mod":
        after = addTurnEffect(after, `ac-mod:${special.rider.delta}`, legend.id)
        riderNote = ` and takes a ${special.rider.delta} penalty to AC`
        break
      case "banish": {
        const inc = withCondition(after, { id: "incapacitated", span: "turn", source: legend.id }, { acted: !!after.isComplete, present: characters })
        after = withSpellEffect(inc.character, { spell: "banishment", by: legend.id, turns: 1, away: true })
        riderNote = ", is Incapacitated, and is banished to a harmless demiplane until the start of the dragon's next turn"
        break
      }
      case "exhaustion": {
        const exh = withCondition(after, { id: "exhaustion", source: legend.id }, { acted: !!after.isComplete, present: characters })
        after = exh.character
        riderNote = " and gains 1 level of Exhaustion"
        break
      }
      case "conditions": {
        const applied: string[] = []
        for (const cond of special.rider.conditions) {
          const res = withCondition(after, { id: cond, span: "turn", source: legend.id }, { acted: !!after.isComplete, present: characters })
          after = res.character
          if (res.given) applied.push(cond)
        }
        if (applied.length) riderNote = ` and is ${applied.join(" and ")}`
        break
      }
    }
    put(after)
    const dmgWords = special.damage ? ` takes ${taken} ${special.damage.type} damage` : ""
    facts.push(`${live.name} fails the DC ${specialDc} ${special.ability.toUpperCase()} save (${save.total})${dmgWords}${riderNote}.`)
  }

  let moved: number | undefined
  if (special.moveAfter && args.floor && legend.position) {
    const foe = targets[0] ?? args.enemies[0]
    if (foe?.position) {
      const step = takeMove({
        floor: args.floor,
        mover: find(legend.id) as Parameters<typeof takeMove>[0]["mover"],
        others: characters.filter((other) => other.id !== legend.id) as Parameters<typeof takeMove>[0]["others"],
        ask: { away: foe.id, feet: speedOf(legend) ?? 60 },
      })
      if (step) {
        put({ ...find(legend.id), position: step.at })
        moved = step.feet
        facts.push(`${legend.name} moves ${moved} feet away.`)
      }
    }
  }

  return { characters, ...(targets[0] ? { targetId: targets[0].id } : {}), ...(moved ? { moved } : {}), facts }
}
