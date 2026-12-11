import type { DamageTypeId } from "@d20/srd"
import type { WorldStateEffects } from "../story/world-state"
import { isDead } from "../utils/turn-actors"
import { damageTaken, defensesOf, rollDamage } from "./attack"
import { withCondition } from "./conditions"
import { afterHarm, type DeathRules, withDamage } from "./death"
import { ignite } from "./environmental-hazards"
import type { ConditionChange, Harm } from "./harm"
import {
  type EncounterHazards,
  type HazardRuntimeState,
  hazardKey,
  normalizeHazardState,
  type PropBlast,
  type PropDef,
  type PropState,
  propStateOf,
} from "./hazards-state"
import { between, type Floor, type Point } from "./space"
import { type Castee, rollSave } from "./spells"
import { addSurface } from "./surface-reactions"
import { consumeOilBonus } from "./throwing"
import type { TurnEffect } from "./turn-effect"

/**
 * SRD 5.2.1 Destructible Props (Objects, p. 186):
 * - Smash doors & chests: object AC/HP, immune to Poison & Psychic, optional Damage Threshold. Reaching 0 HP smashes
 *   the prop open, breaks any linked lock, reveals linked hotspots, and sets declared flags (chests remain lootable).
 * - Detonate barrels: Fire damage triggers immediate detonation (or hitting 0 HP), dealing area Fire damage on a DEX
 *   save (half on success), igniting Burning on failure, and chain-detonating adjacent barrels within the blast radius.
 * - Drop braziers: smashing or cutting a hanging brazier drops it onto creatures below (DEX save for Fire damage,
 *   Burning, and Prone on failure).
 */

export const OBJECT_BASE_IMMUNITIES: readonly DamageTypeId[] = ["poison", "psychic"]

const DEFAULT_STATS: Record<PropDef["kind"], { armorClass: number; maxHp: number }> = {
  door: { armorClass: 15, maxHp: 18 },
  chest: { armorClass: 15, maxHp: 15 },
  lever: { armorClass: 17, maxHp: 10 },
  book: { armorClass: 11, maxHp: 4 },
  barrel: { armorClass: 15, maxHp: 10 },
  brazier: { armorClass: 19, maxHp: 12 },
}

const DEFAULT_BARREL_BLAST: PropBlast = {
  radius: 15,
  save: "dex",
  dc: 12,
  dice: "3d6",
  type: "fire",
  halfOnSuccess: true,
  ignites: true,
}

const DEFAULT_BRAZIER_BLAST: PropBlast = {
  radius: 10,
  save: "dex",
  dc: 13,
  dice: "2d6",
  type: "fire",
  halfOnSuccess: true,
  ignites: true,
  proneOnFail: true,
}

export type PropCombatStats = {
  armorClass: number
  maxHp: number
  damageThreshold: number
  immunities: DamageTypeId[]
  vulnerabilities: DamageTypeId[]
  blast?: PropBlast
}

export type DestructibleActor = Castee & {
  position?: Point
  turnEffects?: readonly TurnEffect[]
  temporaryHitPoints?: number
  deathSaves?: { successes: number; failures: number }
  stable?: true
}

/** Resolve SRD 5.2.1 object combat statistics for a prop (defaults by kind, always immune to Poison & Psychic). */
export function propCombatStats(prop: PropDef): PropCombatStats {
  const defaults = DEFAULT_STATS[prop.kind]
  const immunities = [...new Set<DamageTypeId>([...OBJECT_BASE_IMMUNITIES, ...((prop.immunities ?? []) as DamageTypeId[])])]
  const nonExplosiveBarrel = prop.kind === "barrel" && (prop.contents === "water" || prop.contents === "acid")
  const vulnerabilities = [
    ...new Set<DamageTypeId>([
      ...(prop.kind === "barrel" && !nonExplosiveBarrel && !prop.vulnerabilities ? (["fire"] as DamageTypeId[]) : []),
      ...((prop.vulnerabilities ?? []) as DamageTypeId[]),
    ]),
  ]
  const blast =
    prop.blast ??
    (prop.kind === "barrel" && !nonExplosiveBarrel ? DEFAULT_BARREL_BLAST : prop.kind === "brazier" ? DEFAULT_BRAZIER_BLAST : undefined)
  return {
    armorClass: prop.armorClass ?? defaults.armorClass,
    maxHp: prop.hitPoints ?? defaults.maxHp,
    damageThreshold: prop.damageThreshold ?? 0,
    immunities,
    vulnerabilities,
    ...(blast ? { blast } : {}),
  }
}

export type PropDamageResult<T extends DestructibleActor = DestructibleActor> = {
  characters: T[]
  state: HazardRuntimeState
  damaged: boolean
  taken: number
  hpRemaining: number
  destroyed: boolean
  alreadyDestroyed?: boolean
  chainDetonated: string[]
  harm: Harm[]
  conditions: ConditionChange[]
  worldEffects?: WorldStateEffects
  facts: string[]
}

function writeProp(state: HazardRuntimeState, encounterId: string, propId: string, nextProp: PropState): HazardRuntimeState {
  return {
    ...state,
    props: {
      ...(state.props ?? {}),
      [hazardKey(encounterId, propId)]: nextProp,
    },
  }
}

function resolveBlast<T extends DestructibleActor>(args: {
  encounterId: string
  encounter: EncounterHazards
  prop: PropDef
  blast: PropBlast
  characters: readonly T[]
  state: HazardRuntimeState
  actorId?: string
  floor?: Floor
  d20: () => number
  roll: (sides: number) => number
  rules?: DeathRules
  visited: Set<string>
}): {
  characters: T[]
  state: HazardRuntimeState
  chainDetonated: string[]
  harm: Harm[]
  conditions: ConditionChange[]
  facts: string[]
} {
  let characters = [...args.characters]
  let state = args.state
  const chainDetonated: string[] = []
  const harm: Harm[] = []
  const conditions: ConditionChange[] = []
  const facts: string[] = []

  const origin = args.prop.position
  const caught = characters.filter((character) => {
    if (isDead(character)) return false
    if (!origin || !character.position) return true
    return between(origin, character.position) <= args.blast.radius + 0.5
  })

  const dmgType = args.blast.type as DamageTypeId
  const rolled = rollDamage([{ dice: args.blast.dice, type: dmgType }], args.roll)
  const [part] = rolled.parts

  for (const victim of caught) {
    let live = characters.find((c) => c.id === victim.id)!
    const save = rollSave({
      target: live,
      ability: args.blast.save,
      dc: args.blast.dc,
      d20: args.d20,
      roll: args.roll,
      characters,
      magical: false,
    })
    let oilBonus = 0
    if (dmgType === "fire") {
      const oil = consumeOilBonus(live)
      live = oil.character
      oilBonus = oil.bonus
    }
    const baseTotal = rolled.total + oilBonus
    const afterSave = save.success ? (args.blast.halfOnSuccess !== false ? Math.floor(baseTotal / 2) : 0) : baseTotal
    const taken =
      afterSave > 0
        ? damageTaken({ parts: [{ type: dmgType, dice: part?.dice ?? [], sides: part?.sides, bonus: oilBonus, total: afterSave }], total: afterSave }, defensesOf(live))
        : 0
    if (taken > 0) {
      live = afterHarm(withDamage(live, taken, { rules: args.rules, types: [dmgType] }).character)
      harm.push({
        target: live.id,
        kind: "damage",
        dice: part?.dice ?? [],
        sides: part?.sides,
        bonus: oilBonus,
        type: dmgType,
        amount: taken,
      })
    }
    const extras: string[] = []
    if (!save.success && args.blast.ignites) {
      const lit = ignite(live, args.actorId ?? args.prop.id, args.floor)
      live = lit.character
      if (lit.ignited) extras.push("starts Burning")
    }
    if (!save.success && args.blast.proneOnFail) {
      const proned = withCondition(live, { id: "prone", span: "turn" }, { present: characters })
      live = proned.character
      if (proned.given) {
        conditions.push({ target: live.id, condition: "prone" })
        extras.push("is knocked Prone")
      }
    }
    characters = characters.map((c) => (c.id === live.id ? live : c))
    const extraText = extras.length ? ` and ${extras.join(" and ")}` : ""
    facts.push(
      `${live.name} ${save.success ? "succeeds on" : "fails"} the DC ${args.blast.dc} ${args.blast.save.toUpperCase()} save (${save.total}) against ${args.prop.label} and takes ${taken} ${dmgType} damage${extraText}.`
    )
  }

  // Chain detonation: any intact flammable/explosive barrel within the blast radius detonates too!
  if (origin) {
    for (const other of args.encounter.props ?? []) {
      if (
        other.id === args.prop.id ||
        other.kind !== "barrel" ||
        other.contents === "water" ||
        other.contents === "acid" ||
        args.visited.has(other.id) ||
        !other.position
      ) {
        continue
      }
      const otherState = propStateOf(state, args.encounterId, other)
      if (otherState.destroyed) continue
      if (between(origin, other.position) > args.blast.radius + 0.5) continue
      args.visited.add(other.id)
      chainDetonated.push(other.id)
      state = writeProp(state, args.encounterId, other.id, { ...otherState, hp: 0, destroyed: true, open: true, locked: false })
      facts.push(`The blast ignites ${other.label}, triggering a chain detonation!`)
      const otherStats = propCombatStats(other)
      if (otherStats.blast) {
        const sub = resolveBlast({
          encounterId: args.encounterId,
          encounter: args.encounter,
          prop: other,
          blast: otherStats.blast,
          characters,
          state,
          actorId: args.actorId,
          floor: args.floor,
          d20: args.d20,
          roll: args.roll,
          rules: args.rules,
          visited: args.visited,
        })
        characters = sub.characters
        state = sub.state
        chainDetonated.push(...sub.chainDetonated)
        harm.push(...sub.harm)
        conditions.push(...sub.conditions)
        facts.push(...sub.facts)
      }
    }
  }

  return { characters, state, chainDetonated, harm, conditions, facts }
}

/**
 * Apply damage to an authored prop (door, chest, barrel, brazier, etc.).
 * Enforces SRD object immunities (Poison, Psychic), Damage Threshold, vulnerabilities, smashing doors/chests open
 * (breaking linked locks & revealing hotspots), and barrel/brazier blasts with chain detonations.
 */
export function damageProp<T extends DestructibleActor>(args: {
  encounterId: string
  encounter: EncounterHazards
  state?: Partial<HazardRuntimeState>
  propId: string
  damage: number
  damageType: DamageTypeId
  characters: readonly T[]
  actorId?: string
  floor?: Floor
  d20: () => number
  roll: (sides: number) => number
  rules?: DeathRules
}): PropDamageResult<T> {
  let state = normalizeHazardState(args.state)
  let characters = [...args.characters]
  const prop = args.encounter.props?.find((p) => p.id === args.propId)
  if (!prop) {
    return { characters, state, damaged: false, taken: 0, hpRemaining: 0, destroyed: false, chainDetonated: [], harm: [], conditions: [], facts: ["No such prop exists here."] }
  }
  const st = propStateOf(state, args.encounterId, prop)
  if (st.destroyed) {
    return {
      characters,
      state,
      damaged: false,
      taken: 0,
      hpRemaining: 0,
      destroyed: true,
      alreadyDestroyed: true,
      chainDetonated: [],
      harm: [],
      conditions: [],
      facts: [`${prop.label} has already been destroyed.`],
    }
  }

  const stats = propCombatStats(prop)
  const currentHp = st.hp ?? stats.maxHp

  // SRD Objects are always immune to Poison and Psychic (plus any custom immunities).
  if (stats.immunities.includes(args.damageType)) {
    return {
      characters,
      state,
      damaged: false,
      taken: 0,
      hpRemaining: currentHp,
      destroyed: false,
      chainDetonated: [],
      harm: [],
      conditions: [],
      facts: `${prop.label} is an object and is immune to ${args.damageType} damage.`.split("\n"),
    }
  }

  const mult = stats.vulnerabilities.includes(args.damageType) ? 2 : 1
  const scaled = Math.max(0, Math.floor(args.damage * mult))
  // Damage Threshold (SRD 5.2.1): if total damage is below the threshold, the object takes 0 damage.
  if (stats.damageThreshold > 0 && scaled < stats.damageThreshold) {
    return {
      characters,
      state,
      damaged: false,
      taken: 0,
      hpRemaining: currentHp,
      destroyed: false,
      chainDetonated: [],
      harm: [],
      conditions: [],
      facts: [`The blow (${scaled} ${args.damageType}) fails to overcome ${prop.label}'s Damage Threshold of ${stats.damageThreshold}.`],
    }
  }

  // Fire striking an explosive/oil barrel detonates it immediately!
  const nonExplosiveBarrel = prop.kind === "barrel" && (prop.contents === "water" || prop.contents === "acid")
  const instantDetonate = prop.kind === "barrel" && !nonExplosiveBarrel && args.damageType === "fire" && scaled > 0
  const oilSpillOnly = prop.kind === "barrel" && prop.contents === "oil" && args.damageType !== "fire"
  const nextHp = instantDetonate ? 0 : Math.max(0, currentHp - scaled)
  const destroyed = nextHp === 0
  const facts: string[] = []
  const harm: Harm[] = []
  const conditions: ConditionChange[] = []
  const chainDetonated: string[] = []
  let worldEffects: WorldStateEffects | undefined

  if (!destroyed) {
    state = writeProp(state, args.encounterId, prop.id, { ...st, hp: nextHp, destroyed: false })
    facts.push(`${prop.label} takes ${scaled} ${args.damageType} damage (${nextHp} of ${stats.maxHp} HP remaining).`)
    return { characters, state, damaged: scaled > 0, taken: scaled, hpRemaining: nextHp, destroyed: false, chainDetonated, harm, conditions, facts }
  }

  // Destroyed! Update prop state, break linked lock, set flag, and trigger any blast or surface spill.
  state = writeProp(state, args.encounterId, prop.id, { ...st, hp: 0, destroyed: true, open: true, locked: false })
  if (prop.lockId) {
    state = { ...state, locks: { ...state.locks, [hazardKey(args.encounterId, prop.lockId)]: "broken" } }
  }
  if (prop.setsFlag) {
    worldEffects = { setFlags: { [prop.setsFlag]: true } }
  }

  if (oilSpillOnly) {
    facts.push(`${prop.label} bursts open, spilling a slick of flammable oil across the floor!`)
  } else if (prop.kind === "barrel" && prop.contents === "water") {
    facts.push(`${prop.label} shatters, flooding the floor with water!`)
  } else if (prop.kind === "barrel" && prop.contents === "acid") {
    facts.push(`${prop.label} ruptures, spilling a caustic pool of acid!`)
  } else if (prop.kind === "barrel") {
    facts.push(`${prop.label} explodes in a fiery blast!`)
  } else if (prop.kind === "brazier") {
    facts.push(`${prop.label} crashes down in a shower of burning coals!`)
  } else if (prop.kind === "door") {
    facts.push(`${prop.label} is smashed open!`)
  } else if (prop.kind === "chest") {
    facts.push(`${prop.label} is smashed open, exposing its contents!`)
  } else {
    facts.push(`${prop.label} is destroyed!`)
  }

  if (stats.blast && !oilSpillOnly) {
    const visited = new Set<string>([prop.id])
    const blasted = resolveBlast({
      encounterId: args.encounterId,
      encounter: args.encounter,
      prop,
      blast: stats.blast,
      characters,
      state,
      actorId: args.actorId,
      floor: args.floor,
      d20: args.d20,
      roll: args.roll,
      rules: args.rules,
      visited,
    })
    characters = blasted.characters
    state = blasted.state
    chainDetonated.push(...blasted.chainDetonated)
    harm.push(...blasted.harm)
    conditions.push(...blasted.conditions)
    facts.push(...blasted.facts)
  }

  // Spill ground surface and resolve any immediate elemental chain reactions (oil -> brazier/hearth, brazier -> oil, water -> fire).
  if (prop.position && (prop.kind === "barrel" || prop.kind === "brazier")) {
    const radius = prop.spillRadius ?? (prop.kind === "brazier" ? (stats.blast?.radius ?? 10) : 10)
    const spill =
      oilSpillOnly
        ? { kind: "oil" as const, label: `oil slick from ${prop.label}`, roundsLeft: undefined, intense: false }
        : prop.kind === "barrel" && prop.contents === "water"
          ? { kind: "water" as const, label: `water from ${prop.label}`, roundsLeft: 5, intense: false }
          : prop.kind === "barrel" && prop.contents === "acid"
            ? { kind: "acid" as const, label: `acid pool from ${prop.label}`, roundsLeft: 3, intense: false }
            : prop.kind === "brazier"
              ? { kind: "fire" as const, label: `burning coals from ${prop.label}`, roundsLeft: 3, intense: false }
              : { kind: "fire" as const, label: `burning wreckage from ${prop.label}`, roundsLeft: 2, intense: true }
    const spilled = addSurface({
      encounterId: args.encounterId,
      kind: spill.kind,
      shape: { kind: "circle", x: prop.position.x, y: prop.position.y, radius },
      label: spill.label,
      source: "prop",
      ...(spill.roundsLeft !== undefined ? { roundsLeft: spill.roundsLeft } : {}),
      intense: spill.intense,
      by: args.actorId ?? prop.id,
      characters,
      floor: args.floor,
      state,
      d20: args.d20,
      roll: args.roll,
      rules: args.rules,
    })
    characters = spilled.characters
    state = spilled.state
    harm.push(...spilled.harm)
    conditions.push(...spilled.conditions)
    facts.push(...spilled.facts)
  }

  return {
    characters,
    state,
    damaged: true,
    taken: scaled,
    hpRemaining: 0,
    destroyed: true,
    chainDetonated,
    harm,
    conditions,
    ...(worldEffects ? { worldEffects } : {}),
    facts,
  }
}

/** Make an attack roll against a destructible prop's Armor Class, applying `damageProp` on a hit. */
export function attackProp<T extends DestructibleActor>(args: {
  encounterId: string
  encounter: EncounterHazards
  state?: Partial<HazardRuntimeState>
  propId: string
  attackBonus: number
  damage: number
  damageType: DamageTypeId
  characters: readonly T[]
  actorId?: string
  floor?: Floor
  d20: () => number
  roll: (sides: number) => number
  rules?: DeathRules
}): PropDamageResult<T> & { hit: boolean; attackTotal: number; armorClass: number } {
  const prop = args.encounter.props?.find((p) => p.id === args.propId)
  const state = normalizeHazardState(args.state)
  if (!prop) {
    return {
      characters: [...args.characters],
      state,
      hit: false,
      attackTotal: 0,
      armorClass: 10,
      damaged: false,
      taken: 0,
      hpRemaining: 0,
      destroyed: false,
      chainDetonated: [],
      harm: [],
      conditions: [],
      facts: ["No such prop exists here."],
    }
  }
  const stats = propCombatStats(prop)
  const die = args.d20()
  const attackTotal = die + args.attackBonus
  const critical = die === 20
  const hit = critical || (die !== 1 && attackTotal >= stats.armorClass)
  if (!hit) {
    const st = propStateOf(state, args.encounterId, prop)
    return {
      characters: [...args.characters],
      state,
      hit: false,
      attackTotal,
      armorClass: stats.armorClass,
      damaged: false,
      taken: 0,
      hpRemaining: st.hp ?? stats.maxHp,
      destroyed: st.destroyed,
      chainDetonated: [],
      harm: [],
      conditions: [],
      facts: [`The attack misses ${prop.label} (${attackTotal} against AC ${stats.armorClass}).`],
    }
  }
  const res = damageProp({ ...args, damage: critical ? args.damage * 2 : args.damage })
  return { ...res, hit: true, attackTotal, armorClass: stats.armorClass }
}

/** Drop a hanging brazier directly (e.g., cutting its chain or shooting its rope) onto creatures beneath it. */
export function dropBrazier<T extends DestructibleActor>(args: {
  encounterId: string
  encounter: EncounterHazards
  state?: Partial<HazardRuntimeState>
  propId: string
  characters: readonly T[]
  actorId?: string
  floor?: Floor
  d20: () => number
  roll: (sides: number) => number
  rules?: DeathRules
}): PropDamageResult<T> {
  const prop = args.encounter.props?.find((p) => p.id === args.propId)
  if (!prop || prop.kind !== "brazier") {
    return {
      characters: [...args.characters],
      state: normalizeHazardState(args.state),
      damaged: false,
      taken: 0,
      hpRemaining: 0,
      destroyed: false,
      chainDetonated: [],
      harm: [],
      conditions: [],
      facts: ["There is no hanging brazier to drop."],
    }
  }
  const stats = propCombatStats(prop)
  return damageProp({
    ...args,
    damage: stats.maxHp + stats.damageThreshold,
    damageType: "bludgeoning",
  })
}
