import type { AbilityId, ConditionId, Size } from "@d20/srd"
import { isDead } from "../utils/turn-actors"
import { UNARMED_STRIKE } from "./attack"
import { blockOf } from "./blocks"
import { type Check, checkBonus, type Roller } from "./check"
import type { ConditionEntry } from "./condition-entry"
import { conditionName, saveFailedBy, withCondition } from "./conditions"
import { afterHarm } from "./death"
import { hullAt, RAIL, type Vessel } from "./drift"
import { type Faller, shoveConsequences } from "./falling"
import { shovedTo } from "./floor-areas"
import type { ConditionChange, Harm } from "./harm"
import { heldWith, strengthAndProficiency } from "./hit-riders"
import { legendaryResistanceWords, withLegendaryResistanceSpent } from "./legendary-resistance"
import { rescueWords, withRescueSpent } from "./save-rules"
import { shapeOf } from "./shape"
import { dropAt, type Floor, inWater, type Point, pointInPolygon, sizeOf, solidAt, solidWallBetween, spaceOf, walkOver } from "./space"
import { type Cast, type Castee, rollSave, type SaveRoll } from "./spells"

/**
 * The Grapple and the Shove of an Unarmed Strike, the options that take the place of its damage (SRD 5.2.1, Unarmed
 * Strike). No attack roll is made. The target makes a Strength or Dexterity saving throw, its choice, against 8 plus
 * the striker's Strength modifier and Proficiency Bonus (./hit-riders `strengthAndProficiency`). On a failure a Grapple
 * gives the Grappled condition, held by the striker's Unarmed Strike with the same number as its escape DC
 * (./hit-riders `escapeFrom`), and a Shove either pushes the target 5 feet away or gives it the Prone condition. Either
 * works only on a target no more than one size larger than the striker, and a Grapple only while a hand is free.
 *
 * They are used as the turn's action, as a stat block's action that is a save is (`RequiredFeature`), under these ids.
 * A hero or a humanoid NPC may use them. A creature whose stat block grapples with its own attack does as that says.
 */
export const HOLD_IDS = ["unarmed-grapple", "unarmed-shove-push", "unarmed-shove-prone"] as const
export type HoldId = (typeof HOLD_IDS)[number]
export const isHold = (id: string | undefined): id is HoldId => HOLD_IDS.some((hold) => hold === id)

// A creature grapples with a hand each, and holds one creature with it.
const HANDS = 2
export const PUSH_FEET = 5
const SIZES: readonly Size[] = ["Tiny", "Small", "Medium", "Large", "Huge", "Gargantuan"]

type Holding = Castee & { position?: { x: number; y: number }; isComplete?: boolean }

const NAMES: Record<HoldId, string> = { "unarmed-grapple": "Grapple", "unarmed-shove-push": "Shove", "unarmed-shove-prone": "Shove" }
const ABILITY_NAMES: Partial<Record<AbilityId, string>> = { str: "Strength", dex: "Dexterity" }

/** Whether a creature can use an Unarmed Strike's options: a hero not in a Beast's shape, or an NPC whose stat block is a humanoid's. */
export function canHold(character: Roller): boolean {
  if (shapeOf(character)) return false
  if (character.sheet) return true
  return character.type === "npc" && blockOf(character)?.type === "humanoid"
}

/** Why one cannot take hold of or shove another, or none: more than one size larger, or no hand free for a Grapple. */
export function holdBarred(
  id: HoldId,
  actor: Roller & { id?: string },
  target: Roller,
  present: readonly { id?: string; conditions?: readonly ConditionEntry[] }[]
): string | undefined {
  if (SIZES.indexOf(sizeOf(target)) > SIZES.indexOf(sizeOf(actor)) + 1) return "is more than one size larger"
  if (id === "unarmed-grapple" && heldWith(actor.id ?? "", UNARMED_STRIKE, present).length >= HANDS) return "has no hand free to grab with"
  return undefined
}

/** The save a target makes, since it chooses: the better of its Strength and Dexterity, one not failed outright first. */
export function bestSave(target: Roller): AbilityId {
  const abilities: AbilityId[] = ["str", "dex"]
  const open = abilities.filter((ability) => !saveFailedBy(target, { kind: "save", ability }))
  const bonus = (ability: AbilityId) => checkBonus(target, { kind: "save", ability } satisfies Check)
  return (open.length ? open : abilities).reduce((best, ability) => (bonus(ability) > bonus(best) ? ability : best))
}

// How far past an opening a creature shoved through it may come down, in feet.
const PAST_OPENING = 5

const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

// Where one put out past `beyond`, going on from `near`, comes down in the water, or none where there is no water there.
function splashAt(floor: Floor, near: Point, beyond: Point): Point | undefined {
  const across = far(near, beyond)
  if (across === 0) return undefined
  const steps = Array.from({ length: PAST_OPENING * 2 + 1 }, (_, step) => step / 2)
    .map((past) => ({ x: beyond.x + ((beyond.x - near.x) * past) / across, y: beyond.y + ((beyond.y - near.y) * past) / across }))
    .filter((point) => !solidAt(floor.solids, point))
  return steps.find((point) => inWater(floor.water, point)) ?? steps.find((point) => dropAt(floor.drops, point)?.water)
}

// How far round toward the rail a shover may stand and still put someone over it, as a cosine: a side deck is so narrow
// that they stand fore or aft of each other on it. A window takes one on its far side.
const BESIDE = -0.25

type WayOut = { at: Point; way: string; feet: number; toward: Point; beside?: true }

/**
 * Every way a shove could put one who stands here out into the water, the nearest first: an open window the adventure
 * marks (./traversal-types `shoveThrough`), or the low rail of a boat's open deck where it says so (./space
 * `shoveOver`). Either is within 5 feet of their space, with nothing solid between and water beyond.
 */
export function waysOut(floor: (Floor & { vessel?: Vessel }) | undefined, target: { position?: Point; size?: Size }): WayOut[] {
  const from = target.position
  if (!floor || !from) return []
  const reach = PUSH_FEET + spaceOf(target.size) / 2
  const windows = (floor.links ?? []).flatMap((link): WayOut[] => {
    if (!link.shoveThrough || (link.state !== "open" && link.state !== "broken")) return []
    const [near, beyond] = far(from, link.to) <= far(from, link.from) ? [link.to, link.from] : [link.from, link.to]
    const sill = { x: (near.x + beyond.x) / 2, y: (near.y + beyond.y) / 2 }
    const feet = far(from, sill)
    if (feet > reach || walkOver(floor.solids, from, near, far(from, near)).blocked) return []
    const at = splashAt(floor, near, beyond)
    return at ? [{ at, way: `out through ${link.label}, ${link.shoveThrough}`, feet, toward: sill }] : []
  })
  const over = (): WayOut[] => {
    const { vessel, shoveOver } = floor
    if (!vessel || !shoveOver || !pointInPolygon(vessel.outline, from)) return []
    const { edge, feet } = hullAt(vessel, from)
    if (feet > reach) return []
    // The rail stands on the boat's edge, so a wall short of it is a cabin's, and keeps in whoever is inside.
    const inboard = Math.max(0, 1 - RAIL / feet)
    if (solidWallBetween(floor.solids, from, { x: from.x + (edge.x - from.x) * inboard, y: from.y + (edge.y - from.y) * inboard })) return []
    const at = splashAt(floor, from, edge)
    return at ? [{ at, way: shoveOver, feet, toward: edge, beside: true }] : []
  }
  return [...windows, ...over()].sort((a, b) => a.feet - b.feet)
}

/** The way out a shove puts its target through, and where in the water they come down: one the shover is not on the side of. */
export function shovedOut(floor: Parameters<typeof waysOut>[0], target: { position?: Point; size?: Size }, shover: Point): WayOut | undefined {
  const from = target.position
  if (!from) return undefined
  return waysOut(floor, target).find(({ toward, feet, beside }) => {
    const away = far(from, shover)
    if (!away || !feet) return false
    const turned = ((from.x - shover.x) * (toward.x - from.x) + (from.y - shover.y) * (toward.y - from.y)) / (away * feet)
    return beside ? turned > BESIDE : turned > 0
  })
}

/**
 * Use the Grapple or Shove of an Unarmed Strike on the one target named, whom the read has found within 5 feet.
 * Everyone comes back as they left, with the save as it fell and what happened in words, in the shape a cast takes, so
 * it is told by the same path. `problem` says why nothing happened.
 *
 * Thalbern (Strength +3, Proficiency Bonus +2) grapples a bandit: DC 13. The bandit's better save is Dexterity +1, and
 * a 9 makes 10, so it fails and has the Grappled condition from Thalbern.
 */
export function resolveHold<T extends Holding>(args: {
  characters: readonly T[]
  actorId: string
  feature: { id: string; targets: string[] }
  d20: () => number
  roll: (sides: number) => number
  floor?: Floor
}): Cast<T> & { problem?: string; name: string } {
  let characters = [...args.characters]
  const id = args.feature.id
  const name = isHold(id) ? NAMES[id] : "Grapple"
  const actor = characters.find((character) => character.id === args.actorId)
  const none = (problem: string) => ({ characters, targets: [], saves: [], harm: [], conditions: [], facts: [], problem, name })
  if (!actor || !isHold(id) || !canHold(actor)) return none(`${actor?.name ?? "This character"} cannot do that.`)
  const find = (who: string) => characters.find((character) => character.id === who)
  const put = (after: T) => {
    characters = characters.map((character) => (character.id === after.id ? after : character))
  }
  const target = args.feature.targets.map(find).find((found) => found && found.id !== actor.id && !isDead(found))
  if (!target) return none(`${actor.name}'s ${name} catches no one.`)
  const barred = holdBarred(id, actor, target, characters)
  if (barred) return none(`${actor.name} ${barred}, and the ${name} is not made on ${target.name}.`)
  const condition: ConditionId = id === "unarmed-grapple" ? "grappled" : "prone"
  const pushes = id === "unarmed-shove-push"
  const dc = 8 + strengthAndProficiency(actor)
  const ability = bestSave(target)
  const harm: Harm[] = []
  const conditions: ConditionChange[] = []
  const facts: string[] = []
  // A Legendary creature may choose to succeed, judged on the condition at stake. A push is not worth a use.
  const thrown: SaveRoll = rollSave({
    target,
    ability,
    dc,
    d20: args.d20,
    roll: args.roll,
    characters,
    against: pushes ? [] : [condition],
    ...(pushes ? {} : { stakes: { conditions: [condition] } }),
    magical: false,
  })
  const done = (): Cast<T> & { name: string } => ({ characters, targets: [target.id], saves: [thrown], harm, conditions, facts, name })
  if (thrown.legendary) {
    const spent = withLegendaryResistanceSpent(target)
    put(spent)
    facts.push(legendaryResistanceWords(target.name, spent))
  }
  if (thrown.rescued) {
    put(withRescueSpent(find(thrown.rescued.by ?? target.id) ?? target, thrown.rescued))
    facts.push(rescueWords(target.name, thrown.rescued, thrown))
  }
  const verdict = `${target.name} ${thrown.success ? "SUCCEEDS on" : "FAILS"} the ${ABILITY_NAMES[ability]} saving throw against ${actor.name}'s ${name} (${thrown.total} against DC ${dc})`
  if (thrown.success) {
    facts.push(`${verdict}, and is not ${pushes ? "pushed" : id === "unarmed-grapple" ? "Grappled" : "knocked Prone"}.`)
    return done()
  }
  const now = find(target.id) as T
  if (pushes) {
    if (!now.position || !actor.position) {
      facts.push(`${verdict}, and is pushed 5 feet away.`)
      return done()
    }
    const from = now.position
    const out = shovedOut(args.floor, { position: from, size: sizeOf(target) }, actor.position)
    const at = out?.at ?? shovedTo(args.floor, characters, from, actor.position, PUSH_FEET)
    const feet = Math.round(Math.hypot(at.x - from.x, at.y - from.y))
    put({ ...now, position: at })
    if (out) facts.push(`${verdict}, and is pushed ${out.way}.`)
    else facts.push(`${verdict}, and is pushed ${feet === 0 ? "no distance, for something stands in the way" : `${feet} feet`} away.`)
    if (feet > 0 && args.floor && (args.floor.drops?.length || args.floor.water?.length)) {
      const consequence = shoveConsequences({
        characters: characters as unknown as Faller[],
        targetId: target.id,
        from,
        to: at,
        floor: args.floor,
        roll: args.roll,
        d20: args.d20,
      })
      characters = consequence.characters as unknown as T[]
      harm.push(...consequence.harm)
      conditions.push(...consequence.conditions)
      facts.push(...consequence.facts)
    }
    return done()
  }
  // A grapple lasts until something ends it. Prone lasts until its bearer's turn begins, and takes no span.
  const given = withCondition(now, { id: condition, source: actor.id, span: "lasting", ...(id === "unarmed-grapple" ? { attack: UNARMED_STRIKE } : {}) }, { acted: !!now.isComplete, present: characters })
  if (!given.given) {
    facts.push(`${verdict}, but cannot be ${conditionName(condition)} and is not.`)
    return done()
  }
  put(afterHarm(given.character))
  conditions.push({ target: target.id, condition })
  facts.push(`${verdict}, and is now ${conditionName(condition)}${id === "unarmed-grapple" ? ` by ${actor.name} (escape DC ${dc})` : ""}.`)
  return done()
}

/** The options of an Unarmed Strike as the read's menu words them for the game master. */
export const HOLD_LINES: Record<HoldId, string> = {
  "unarmed-grapple": "they grab hold of someone within reach with a free hand",
  "unarmed-shove-push": "they shove someone within reach 5 feet away",
  "unarmed-shove-prone": "they shove someone within reach to the ground",
}
