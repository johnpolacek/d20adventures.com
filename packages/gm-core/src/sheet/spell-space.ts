import type { Spell } from "@d20/srd/schema/spells"
import { classMoreTargets, classSpellRange } from "./class-rules"
import { floorInPlay } from "./floor-areas"
import { areEnemies } from "./sides"
import { type AreaOfEffect, BASE_REACH, between, type Cover, caughtIn, coverBetween, distance, type Floor, moveToward, type Placed, type Point, placedOf, solidAt, type Standing, spaceOf, stopShortFor, TOLERANCE, within } from "./space"
import { areaOfSpell, spellRule } from "./spell-rules"

type Here = Standing & { id: string }

/** A spell as space lets it be cast: who it falls on, the cover each has, or why it cannot be cast at all. */
export type CastInSpace = {
  targets: string[]
  /** The cover each target has from where the spell comes: it adds to Armor Class against a spell attack and to a Dexterity save. */
  cover: Record<string, "half" | "three-quarters">
  /** Whether an area was measured: the spell then takes everyone in it, however many. */
  measured: boolean
  /** Centre of the cast for playback, independent of any lasting floor effect. */
  aim?: Point
  /** Why no one can be cast on, for the story: "Out Of Range". */
  problem?: { name: string; text: string }
  /** Where a spell whose area stays on the floor is put (./spell-rules `stays`): its point, and a wall's other end. */
  at?: Point
  to?: Point
}

/**
 * Who a spell falls on, by where everyone stands. A spell with a range in feet reaches no farther, a touch needs the
 * caster within 5 feet, and neither passes total cover. A spell with an area takes everyone in it. A cone, cube or
 * line of the caster's own starts at the edge of their space and points at the first one named, turned as far as it
 * takes to catch the others named with them (`aimedAtMost`). An area at a range is centred on the first one named, or
 * moved off them as far as it takes to catch the others named (`centredOnMost`), and reaches friend and foe alike: one
 * that picks its creatures (Sleep) takes those named among them. What stands in total cover from where the area starts
 * is not caught. `named` are the ids the game master read, the aim first. A caster with no position is not measured, and the named stand.
 *
 * Burning Hands, a 15-foot cone, aimed at a Bandit 10 feet off, catches the Bandit and the ally standing beside him.
 */
/** What falls where a spell would that is no spell: a stat block's breath, by its name and where it reaches (./stat-block-actions). */
export type Aimed = { name: string; range: Spell["range"]; attack?: undefined; saveAbility?: string }

const FEET_IN_A_MILE = 5280

/** How far a range reaches in feet: a range in feet, or in miles at 5,280 feet each. None for a range not measured so (Sight, Unlimited). */
export const rangeFeet = (range: Spell["range"]): number | undefined =>
  range.distance === undefined ? undefined : range.kind === "feet" ? range.distance : range.kind === "miles" ? range.distance * FEET_IN_A_MILE : undefined

// A range in words: "60 feet", "1 mile".
const rangeWords = (range: Spell["range"], feet: number): string =>
  range.kind === "miles" && range.distance !== undefined ? `${range.distance} mile${range.distance === 1 ? "" : "s"}` : `${feet} feet`

// How far of the way round to another one named the aim is tried.
const AIMS = [0.25, 0.5, 0.75, 1]

/**
 * Where a cone, cube or line points when several are named: at the first, or turned toward another of them where that
 * catches more of those named, the first still among them, and no friend the straight aim would spare. The Forest Drake
 * breathed on Thalbern and Poppen, a few steps apart, and pointed at Thalbern alone it missed Poppen by half a foot.
 */
function aimedAtMost<T extends Placed & { id: string }>(area: AreaOfEffect, from: Placed, first: T, named: readonly T[], others: readonly T[], friend: (other: T) => boolean): Point {
  const rest = named.filter((other) => other.id !== first.id && others.includes(other))
  if (!rest.length) return first.at
  const angle = (at: Point) => Math.atan2(at.y - from.at.y, at.x - from.at.x)
  const straight = angle(first.at)
  const far = between(from.at, first.at)
  const catches = (toward: Point) => {
    const caught = caughtIn(area, from.at, toward, others, spaceOf(from.size))
    return { toward, first: caught.includes(first), named: caught.filter((other) => named.includes(other)).length, friends: caught.filter((other) => friend(other) && !named.includes(other)) }
  }
  const plain = catches(first.at)
  const turned = rest.flatMap((other) => {
    const turn = Math.atan2(Math.sin(angle(other.at) - straight), Math.cos(angle(other.at) - straight))
    return AIMS.map((share) => ({ ...first.at, x: from.at.x + Math.cos(straight + turn * share) * far, y: from.at.y + Math.sin(straight + turn * share) * far })).map(catches)
  })
  return turned.reduce((best, aim) => (aim.first && aim.named > best.named && aim.friends.every((other) => plain.friends.includes(other)) ? aim : best), plain).toward
}

/**
 * Where an area at a range is centred when several are named: on the first, or off them where that catches more of
 * those named, the first still among them, and no friend the first centre would spare. `catches` is who a centre takes,
 * none where the spell cannot be put there. Lyra's Fireball at two Bandits 30 feet apart goes between them.
 *
 * Tried: on each of them, between each two, amid them all, and for a round area the two spots a radius from each two,
 * since a circle that takes as many as it can may always be moved until two of them are on its edge.
 */
function centredOnMost<T extends Placed & { id: string }>(area: AreaOfEffect, named: readonly T[], catches: (centre: Point) => readonly T[] | undefined, friend: (other: T) => boolean, range?: { from: Point; reach: number }): Point {
  const [first] = named
  if (named.length < 2) return first.at
  const weigh = (centre: Point) => {
    const caught = catches(centre)
    if (!caught?.some((other) => other.id === first.id)) return undefined
    const wanted = caught.filter((other) => named.some((one) => one.id === other.id)).length
    return { centre, named: wanted, friends: caught.filter((other) => friend(other) && !named.some((one) => one.id === other.id)).map((other) => other.id), off: between(centre, first.at) }
  }
  const plain = weigh(first.at)
  if (!plain) return first.at
  const mean = (points: readonly Point[]): Point => ({ ...first.at, x: points.reduce((sum, at) => sum + at.x, 0) / points.length, y: points.reduce((sum, at) => sum + at.y, 0) / points.length })
  const pairs = named.flatMap((one, index) => named.slice(index + 1).map((two) => [one.at, two.at] as const))
  const spots = [
    ...named.map((other) => other.at),
    mean(named.map((other) => other.at)),
    ...pairs.flatMap(([a, b]) => {
      const middle = mean([a, b])
      const half = between(a, b) / 2
      const radius = area.size - 0.01
      if (area.shape === "cube" || half === 0 || half > radius) return [middle]
      const out = Math.sqrt(radius ** 2 - half ** 2) / (half * 2)
      const across = { x: (b.y - a.y) * out, y: -(b.x - a.x) * out }
      return [middle, { ...middle, x: middle.x + across.x, y: middle.y + across.y }, { ...middle, x: middle.x - across.x, y: middle.y - across.y }]
    }),
  ]
  // One past the spell's range is drawn back to it, and may still reach those beyond.
  const drawn = (spot: Point): Point => {
    const far = range ? between(range.from, spot) : 0
    return range && far > range.reach ? { ...spot, x: range.from.x + ((spot.x - range.from.x) * range.reach) / far, y: range.from.y + ((spot.y - range.from.y) * range.reach) / far } : spot
  }
  return spots
    .flatMap((spot) => weigh(drawn(spot)) ?? [])
    .filter((spot) => spot.named > plain.named && spot.friends.every((id) => plain.friends.includes(id)))
    .reduce((best, spot) => (spot.named - best.named || best.friends.length - spot.friends.length || best.off - spot.off) > 0 ? spot : best, plain).centre
}

export function castInSpace(args: { spell: Spell | Aimed; caster: Here; everyone: readonly Here[]; named: readonly string[]; floor: Floor; again?: boolean; aimAt?: Point }): CastInSpace {
  const { spell, caster } = args
  // A wall that stands on the floor in play is among its solid things (./floor-areas: Wall of Force).
  const floor = floorInPlay(args.floor, args.everyone)
  // A spell's own rules on its shape (./spell-rules): Meteor Swarm's four Spheres, Chain Lightning's leaps.
  const rule = "level" in spell ? spellRule(spell.id) : undefined
  const stays = rule?.stays
  // A spell whose area stands on the floor is used again from where it stands (Moonbeam's move, Call Lightning's cloud),
  // as far as its use again reaches.
  const held = args.again && stays && "level" in spell ? caster.spellEffects?.find((effect) => effect.spell === spell.id && effect.by === caster.id && effect.at)?.at : undefined
  const from = held ? { at: held, size: "Tiny" as const } : placedOf(caster)
  if (!from) return { targets: [...args.named], cover: {}, measured: false }
  const again = held ? rule?.again?.reach : undefined
  const placed = args.everyone.flatMap((other) => {
    const at = placedOf(other)
    return at ? [{ id: other.id, name: other.name ?? "them", type: other.type, ...at }] : []
  })
  const others = placed.filter((other) => other.id !== caster.id)
  // Whose side each is on is read from the character: Astrid, an NPC who fights beside the heroes, is no foe of theirs.
  const foes = new Set(args.everyone.filter((other) => areEnemies(other, caster)).map((other) => other.id))
  const friend = (other: { id: string }) => !foes.has(other.id)
  const named = args.named.flatMap((id) => placed.find((other) => other.id === id) ?? [])
  const range = spell.range
  const cover: CastInSpace["cover"] = {}
  const usesCover = "level" in spell ? spell.attack || spell.saves?.some((save) => save.ability === "dex") : spell.saveAbility === "dex"
  // Cover from where the spell comes to each it falls on. Total cover keeps them out of it.
  const reached = (origin: Placed, found: readonly (typeof placed)[number][], spread: "space" | "point" = "space") =>
    found.filter((target) => {
      if (target.id === caster.id) return true
      const inTheWay = placed.filter((other) => other.id !== target.id && other.id !== caster.id)
      const had: Cover = coverBetween(floor.solids, origin, target, inTheWay, spread)
      if (had === "total") return false
      if (usesCover && had !== "none") cover[target.id] = had
      return true
    })
  const none = (name: string, text: string): CastInSpace => ({ targets: [], cover: {}, measured: true, problem: { name, text } })
  const who = caster.name ?? "The caster"
  const notCast = "level" in spell ? " The spell is not cast." : ""
  const area = "level" in spell ? areaOfSpell(spell) : range.area

  // A wall stands across the line from its caster to the one named, through them or just before them (./spell-rules
  // `wall`), as long as it is, and takes everyone whose space it cuts.
  const wall = stays?.wall
  if (wall && "level" in spell) {
    const aimPoint = args.aimAt
    const aim = aimPoint ? undefined : named.find((other) => other.id !== caster.id) ?? others.filter((other) => foes.has(other.id)).sort((a, b) => between(from.at, a.at) - between(from.at, b.at))[0]
    const targetAt = aimPoint ?? aim?.at
    if (!targetAt) return none("No One In The Way", `${who} has no one to put ${spell.name} before.`)
    const reach = rule?.range?.(caster) ?? rangeFeet(range)
    const farFromCaster = aimPoint ? between(from.at, aimPoint) : aim ? distance(from, aim) : 0
    if (reach !== undefined && (aimPoint ? farFromCaster > reach + TOLERANCE : aim && !within(from, aim, reach)))
      return none("Out Of Range", `${who} is ${Math.round(farFromCaster)} feet from ${aim ? aim.name : "the aimed point"}, out of ${spell.name}'s range of ${rangeWords(range, reach)}.${notCast}`)
    if (aimPoint && (solidAt(floor.solids, aimPoint) || coverBetween(floor.solids, from, { at: aimPoint, size: "Tiny" }) === "total"))
      return none("Total Cover", `${who} has no clear line to the aimed point: something solid stands between them.${notCast}`)
    const gap = between(from.at, targetAt)
    if (gap === 0) return none("No One In The Way", `${who} has no one to put ${spell.name} before.`)
    // Just before them is clear of their space by half a foot; an aimed floor point places the wall right there.
    const centre = aimPoint ? aimPoint : wall.across === "through" ? targetAt : moveToward(targetAt, from.at, Math.min(spaceOf(aim?.size) / 2 + wall.thickness / 2 + 0.5, gap / 2)).at
    const half = wall.length / 2
    // Across the line, its ends in the order that puts the side away from its caster where ../floor-areas `wallSide` is above 0.
    const across = { x: (targetAt.y - from.at.y) / gap, y: -(targetAt.x - from.at.x) / gap }
    const at = { x: centre.x - across.x * half, y: centre.y - across.y * half }
    const to = { x: centre.x + across.x * half, y: centre.y + across.y * half }
    const cut = placed.filter((other) => {
      const along = Math.max(-half, Math.min(half, (other.at.x - centre.x) * across.x + (other.at.y - centre.y) * across.y))
      return between({ x: centre.x + across.x * along, y: centre.y + across.y * along }, other.at) < wall.thickness / 2 + spaceOf(other.size) / 2
    })
    return { targets: cut.map((other) => other.id), cover: {}, measured: true, at, to }
  }

  if (area) {
    // The caster's own area: around them, or from them toward an aimed point or the one named. With neither it points at the nearest enemy (./sides).
    if (range.kind === "self") {
      const aimAt = args.aimAt
      const aim = aimAt ? undefined : named.find((other) => other.id !== caster.id) ?? others.filter((other) => foes.has(other.id)).sort((a, b) => between(from.at, a.at) - between(from.at, b.at))[0]
      const directed = area.shape === "cone" || area.shape === "cube" || area.shape === "line"
      const toward = aimAt ?? (directed && aim ? aimedAtMost(area, from, aim, named, others, friend) : aim?.at)
      if (directed && !toward) return none("No One In The Way", `${who} has no one to aim ${spell.name} at.`)
      const caught = caughtIn(area, from.at, toward ?? from.at, others, spaceOf(from.size))
      // An aura of the caster's own that takes "you and each creature you choose" (Pass without Trace) takes the caster and those named in it.
      if (area.selective && area.shape === "emanation") {
        const chosen = caught.filter((other) => args.named.includes(other.id))
        return { targets: [caster.id, ...reached(from, chosen, "point").map((target) => target.id)], cover, measured: true }
      }
      return { targets: reached(from, caught, "point").map((target) => target.id), cover, measured: true, ...(directed && toward ? { aim: toward } : {}) }
    }
    // An area at a range, centred on an explicitly aimed point on the floor, or on the one named (or each of the first
    // named where the spell makes several, ./spell-rules `areas`). A centre out of range or past total cover makes no
    // area. One caught by two is taken once.
    const reach = again ?? rule?.range?.(caster) ?? rangeFeet(range)
    const caughtAt = (centre: Point) =>
      placed.filter((other) =>
        area.shape === "cube"
          ? Math.abs(other.at.x - centre.x) <= area.size / 2 + 1e-9 && Math.abs(other.at.y - centre.y) <= area.size / 2 + 1e-9
          : between(centre, other.at) <= area.size + 1e-9
      )
    if (args.aimAt) {
      const centre = args.aimAt
      const dist = between(from.at, centre)
      if (reach !== undefined && dist > reach + TOLERANCE)
        return none("Out Of Range", `${who} is ${Math.round(dist)} feet from the aimed point, out of ${spell.name}'s range of ${rangeWords(range, reach)}.${notCast}`)
      if (solidAt(floor.solids, centre) || (dist > 0.1 && coverBetween(floor.solids, from, { at: centre, size: "Tiny" }) === "total"))
        return none("Total Cover", `${who} has no clear line to the aimed point: something solid stands between them.${notCast}`)
      const inside = caughtAt(centre)
      const chosen = area.selective && args.named.length ? inside.filter((other) => args.named.includes(other.id)) : inside
      const hit = reached({ at: centre, size: "Tiny" }, chosen, "point").map((target) => target.id)
      const put = stays ? { at: stays.overhead && !held ? from.at : centre } : {}
      return { targets: hit, cover, measured: true, aim: centre, ...put }
    }
    // One that harms and saves no one (Fog Cloud, Darkness, Silence) may be put where the caster stands when no one is
    // named: Lyra "casts Fog Cloud to fill the cabin" was refused for naming no one. One that harms or saves still needs
    // someone to aim at, so a Fireball is never dropped on its own caster.
    const harmless = "level" in spell && !spell.damage?.length && !spell.saves?.length && !spell.conditions?.length
    const centred = named.length ? named : harmless ? placed.filter((other) => other.id === caster.id) : []
    const [aim] = centred
    if (!aim) return none("No One In The Way", `${who} has no one to aim ${spell.name} at.`)
    const centres = centred.slice(0, rule?.areas ?? 1)
    const inRange = centres.filter((centre) => reach === undefined || within(from, centre, reach))
    if (!inRange.length)
      return none("Out Of Range", `${who} is ${Math.round(distance(from, aim))} feet from ${aim.name}, out of ${spell.name}'s range of ${rangeWords(range, reach ?? 0)}.${notCast}`)
    const clear = inRange.filter((centre) => centre.id === caster.id || coverBetween(floor.solids, from, { at: centre.at, size: "Tiny" }) !== "total")
    if (!clear.length) return none("Total Cover", `${who} has no clear line to ${inRange[0].name}: something solid stands between them.${notCast}`)
    const takes = (centre: Point) => (area.selective ? caughtAt(centre).filter((other) => args.named.includes(other.id)) : caughtAt(centre))
    // One area at several named goes where it takes the most of them. Several areas are centred on each in turn.
    const sees = (centre: Point) => !solidAt(floor.solids, centre) && (between(from.at, centre) <= 0.1 || coverBetween(floor.solids, from, { at: centre, size: "Tiny" }) !== "total")
    const open = (centre: Point) =>
      (reach === undefined || between(from.at, centre) <= reach + TOLERANCE) && sees(centre)
        ? takes(centre).filter((other) => other.id === caster.id || coverBetween(floor.solids, { at: centre, size: "Tiny" }, other, [], "point") !== "total")
        : undefined
    const spots = (rule?.areas ?? 1) > 1 || clear[0].id !== aim.id ? clear.map((centre) => centre.at) : [centredOnMost(area, centred, open, friend, reach === undefined ? undefined : { from: from.at, reach })]
    const taken = new Set<string>()
    for (const spot of spots) for (const target of reached({ at: spot, size: "Tiny" }, takes(spot), "point")) taken.add(target.id)
    // One that stays on the floor stands where it is put, or over its caster (Call Lightning's cloud), and used again it
    // moves to where it is put now.
    const put = stays ? { at: stays.overhead && !held ? from.at : spots[0] } : {}
    return { targets: [...taken], cover, measured: true, aim: spots[0], ...put }
  }

  // A spell on those named: each within its range, or the caster's touch, and not behind total cover. A melee spell
  // attack with a range of Self (Vampiric Touch, "one creature within reach") reaches as a touch does.
  const touch = range.kind === "touch" || (range.kind === "self" && spell.attack === "melee")
  if (!touch && rangeFeet(range) === undefined) return { targets: [...args.named], cover: {}, measured: false }
  // A class feature may lengthen the caster's own spell (Eldritch Spear), and so may the spell's own words (./spell-rules
  // `range`: Spare the Dying's at levels 5, 11 and 17).
  const limit = touch ? BASE_REACH : (again ?? ("level" in spell ? (classSpellRange(caster, spell) ?? rule?.range?.(caster)) : undefined) ?? rangeFeet(range) ?? 0)
  // Those after the first may need to stand near the first (./spell-rules `nearFirst`: Chain Lightning's 30 feet), and so
  // may those a class feature adds (./class-rules `moreTargets`: Words of Creation's 10 feet).
  const leap = rule?.nearFirst ?? ("level" in spell ? classMoreTargets(caster, spell)?.within : undefined)
  // Any named target that has no floor position (unplaced) cannot be measured for range/cover on the floor,
  // so pass it through untouched (matching `!from` on line 58) instead of dropping it and crashing spell attacks.
  const unplacedNamed = args.named.filter((id) => !placed.some((other) => other.id === id))
  const near = named.filter((target, index) => (target.id === caster.id || within(from, target, limit)) && (leap === undefined || index === 0 || within(named[0], target, leap)))
  if (named.length && !near.length && !unplacedNamed.length) {
    const [first] = named
    const what = touch ? "Reach" : "Range"
    return none(
      `Out Of ${what}`,
      `${who} is ${Math.round(distance(from, first))} feet from ${first.name}, out of ${spell.name}'s ${touch ? "touch" : `range of ${rangeWords(range, limit)}`}.${notCast}`
    )
  }
  const clear = reached(from, near)
  if (near.length && !clear.length && !unplacedNamed.length) return none("Total Cover", `${who} has no clear line to ${near[0].name}: something solid stands between them.${notCast}`)
  const finalTargets = [...clear.map((target) => target.id), ...unplacedNamed]
  // One put in a space beside the one named, on its caster's side (Flaming Sphere), or at an explicitly aimed floor point.
  if (stays?.beside && args.aimAt) {
    const dist = between(from.at, args.aimAt)
    if (dist > limit + TOLERANCE)
      return none("Out Of Range", `${who} is ${Math.round(dist)} feet from the aimed point, out of ${spell.name}'s range of ${rangeWords(range, limit)}.${notCast}`)
    if (solidAt(floor.solids, args.aimAt) || (dist > 0.1 && coverBetween(floor.solids, from, { at: args.aimAt, size: "Tiny" }) === "total"))
      return none("Total Cover", `${who} has no clear line to the aimed point: something solid stands between them.${notCast}`)
    return { targets: finalTargets, cover, measured: false, at: args.aimAt }
  }
  const beside = stays?.beside ? besideOf(from, clear[0] ?? others.filter((other) => foes.has(other.id)).sort((a, b) => between(from.at, a.at) - between(from.at, b.at))[0]) : undefined
  return { targets: finalTargets, cover, measured: false, ...(beside ? { at: beside } : {}) }
}

// The point beside one named, a space short of them on the way from where the spell comes: a step from it when no one is.
function besideOf(from: Placed, to: Placed | undefined): Point {
  if (!to) return { x: from.at.x + BASE_REACH, y: from.at.y }
  const short = stopShortFor("Medium", to.size)
  return between(from.at, to.at) <= short ? { ...from.at } : moveToward(to.at, from.at, short).at
}
