import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import type { InScene } from "../../src/sheet/attack-roll"
import { aboard, type Vessel } from "../../src/sheet/drift"
import { floorFromMetres, type FloorPlanInMetres } from "../../src/sheet/placement"
import { resolveHold, shovedOut } from "../../src/sheet/holds"
import { moveWithReactions } from "../../src/sheet/reactions"
import { type Floor, inWater, type Point } from "../../src/sheet/space"
import { throwOverboard } from "../../src/sheet/throw-overboard"
import { effectiveFloor } from "../../src/sheet/traversal"
import { encounterTraversalRuleSchema } from "../../src/sheet/traversal-types"

// Reinhard means to put Lyra over the side of Covert Cargo's tug. He shoves her out if he can get to the far side of her,
// and otherwise takes hold of her or strikes her down, whichever gets her over sooner.

const read = (path: string) => JSON.parse(readFileSync(new URL(`../../../../${path}`, import.meta.url), "utf8"))
const OVER = "over the low rail and into the river"
const LYRA = "1749159962941"
const REINHARD = "npcs-1749163978757"
const THALBERN = "thalbern"

const raw = floorFromMetres({
  ...read("packages/stage/src/plans/sets/realm-of-myr-mordava-river-pier.json"),
  ...read("packages/stage/src/plans/encounters/battle-on-the-boat.json"),
} as FloorPlanInMetres)
const windows = encounterTraversalRuleSchema.parse({ matchKind: "window", shoveThrough: OVER })
const floorWith = (encounter: object) => effectiveFloor(raw, { encounter: { traversal: [windows], waterRecovery: true as const, ...encounter } })
const tug = floorWith({ shoveOver: OVER })
const shut = { ...tug, links: tug.links?.map((link) => ({ ...link, state: "closed" as const })) }
const vessel = (raw as unknown as { vessel: Vessel }).vessel

const sheet = (folder: string, id: string) => read(`content/settings/realm-of-myr/${folder}/${id}.json`)
const someone = (folder: string, id: string, type: "pc" | "npc", position: Point, more: object = {}) =>
  ({ ...sheet(folder, id), id, type, ...(type === "npc" ? { role: "enemy" } : {}), position, ...more }) as InScene
const lyra = (position: Point, more?: object) => someone("adventures/covert-cargo/characters", LYRA, "pc", position, more)
const thalbern = (position: Point, more?: object) => someone("adventures/covert-cargo/characters", THALBERN, "pc", position, more)
const reinhard = (position: Point, more?: object) => someone("npcs", REINHARD, "npc", position, more)
const held = (by: string) => ({ conditions: [{ id: "grappled", source: by, span: "lasting", attack: "unarmed-strike" }] })

const planned = (characters: InScene[], floor: Floor = tug) =>
  throwOverboard({ npc: characters.find((c) => c.id === REINHARD)!, target: characters.find((c) => c.id === LYRA)!, present: characters, floor: floor as never })
/** The turn played out as the game plays it, with every save thrown as `face`. */
function played(characters: InScene[], face = 2) {
  const plan = planned(characters)
  assert.ok(plan, "he has a plan")
  const d20 = () => face
  const roll = () => 1
  const walked = plan.reading.move
    ? moveWithReactions({ characters: characters as never[], moverId: REINHARD, path: plan.reading.move.path, floor: tug, fight: false, ask: () => false, d20, roll } as never).characters
    : characters
  const after = plan.reading.feature ? resolveHold({ characters: walked as never[], actorId: REINHARD, feature: plan.reading.feature.feature, d20, roll, floor: tug }) : undefined
  const now = (id: string) => ((after?.characters ?? walked) as InScene[]).find((c) => c.id === id)!
  return { plan, facts: after?.facts ?? [], lyra: now(LYRA), reinhard: now(REINHARD) }
}
const wet = (who: InScene) => inWater(tug.water, who.position!) && !!who.position

test("out on the deck a shove goes over the low rail, and not through the cabin wall", () => {
  // The side deck to port, the foredeck to starboard, and the bow.
  for (const [at, shover] of [
    [{ x: 9, y: -2 }, { x: 9, y: 3 }],
    [{ x: 21, y: 17 }, { x: 16.5, y: 15 }],
    [{ x: 17, y: 21 }, { x: 17, y: 16 }],
  ]) {
    const out = shovedOut(tug, { position: at }, shover)
    assert.ok(out, `from ${JSON.stringify(at)}`)
    assert.equal(out.way, OVER)
    assert.ok(inWater(tug.water, out.at))
  }
  // A hero may do the same to him.
  const thrown = resolveHold({
    characters: [thalbern({ x: 16.5, y: 15 }), reinhard({ x: 21, y: 17 })] as never[],
    actorId: THALBERN,
    feature: { id: "unarmed-shove-push", targets: [REINHARD] },
    d20: () => 2,
    roll: () => 1,
    floor: tug,
  })
  assert.match(thrown.facts[0], /^Reinhard FAILS .* and is pushed over the low rail and into the river\.$/)
  // From the rail's side of her, he pushes her inboard.
  assert.equal(shovedOut(tug, { position: { x: 21, y: 17 } }, { x: 23, y: 18 }), undefined)
  // With the windows shut, the cabin wall keeps in whoever is inside.
  assert.equal(shovedOut(shut, { position: { x: 12.5, y: -2 } }, { x: 17, y: -2 }), undefined)
  // A scene that does not say so has a rail that holds.
  assert.equal(shovedOut(floorWith({}), { position: { x: 21, y: 17 } }, { x: 16.5, y: 15 }), undefined)
})

test("he steps round her to the side he can shove her out from, in one turn", () => {
  // As the scene opens, and as it stood in a played game: he was between her and the window, and only pushed her inboard.
  for (const [from, at] of [
    [{ x: 20.34, y: -1.15 }, { x: 15.91, y: 2.46 }],
    [{ x: 11.5, y: -9 }, { x: 15, y: -9 }],
    [{ x: 21.5, y: 17.5 }, { x: 19, y: 17 }],
  ]) {
    const turn = played([reinhard(from), lyra(at)])
    assert.equal(turn.plan.how, "shove")
    assert.ok(turn.plan.reading.move, `${JSON.stringify(from)}: he steps round`)
    assert.match(turn.facts[0], /FAILS .* and is pushed (out through|over the low rail)/)
    assert.ok(wet(turn.lyra), `${JSON.stringify(from)}: she is in the river`)
    assert.ok(aboard(vessel, turn.reinhard.position!), "and he is not")
  }
  // A save keeps her aboard.
  assert.ok(!wet(played([reinhard({ x: 20.34, y: -1.15 }), lyra({ x: 15.91, y: 2.46 })], 19).lyra))
})

test("where he stands on the right side of her already, he does not move", () => {
  const plan = planned([reinhard({ x: 17, y: -5.5 }), lyra({ x: 13, y: -5.5 })])
  assert.equal(plan?.how, "shove")
  assert.equal(plan?.reading.move, undefined)
})

// He has no steps left to go round her with, and he is on the window's side of her.
const SPENT = { movementUsed: 30 }
const SILL = { x: 11.5, y: -9 }
const ABEAM = { x: 15, y: -9 }
const BY = { x: 11.5, y: -4.5 }

test("kept from the right side of her, he strikes if that puts her over sooner than a grip would", () => {
  const plan = planned([reinhard(SILL, SPENT), lyra(ABEAM)])
  assert.equal(plan?.how, "strike", "6 hit points go in a blow or two")
  assert.ok(plan?.reading.roll && "attack" in plan.reading.roll)
  assert.equal(plan.reading.roll.attack.target, LYRA)
  // One who can take many blows is quicker seized than beaten down.
  const seasoned = { sheet: { ...lyra(ABEAM).sheet, level: 5 } }
  const grips = planned([reinhard(SILL, SPENT), lyra(ABEAM, seasoned)])
  assert.equal(grips?.how, "grab")
  assert.equal(grips?.reading.feature?.feature.id, "unarmed-grapple")
  // So is Lyra with Thalbern's grip on him, which holds him where he is and spoils his blows at anyone else.
  assert.equal(planned([reinhard(SILL, held(THALBERN)), lyra(ABEAM), thalbern(BY)])?.how, "grab")
})

test("with hold of her, he hauls her round and shoves in the same turn", () => {
  const turn = played([reinhard(SILL), lyra(ABEAM, held(REINHARD))])
  assert.equal(turn.plan.how, "shove")
  assert.ok(turn.plan.reading.move, "he moves with her")
  assert.ok(wet(turn.lyra))
})

test("one who is down is heaved over with no save that helps her", () => {
  const turn = played([reinhard({ x: 20.34, y: -1.15 }), lyra({ x: 15.91, y: 2.46 }, { hitPoints: 0, conditions: [{ id: "unconscious" }] })], 20)
  assert.equal(turn.plan.how, "shove")
  assert.match(turn.plan.summary, /heaves/)
  assert.ok(wet(turn.lyra))
})

test("he has no such plan where it is not his to make, and chooses for himself", () => {
  const from = { x: 20.34, y: -1.15 }
  const at = { x: 15.91, y: 2.46 }
  // Charmed by her.
  assert.equal(planned([reinhard(from, { conditions: [{ id: "charmed", source: LYRA }] }), lyra(at)]), undefined)
  // Hidden from him.
  assert.equal(planned([reinhard(from), lyra(at, { conditions: [{ id: "invisible", dc: 15 }] })]), undefined)
  // Over the side already.
  assert.equal(planned([reinhard(from), lyra({ x: 4, y: 2 })]), undefined)
  // Bloodied, he may run instead.
  assert.equal(planned([reinhard(from, { hitPoints: 10 }), lyra(at)]), undefined)
  // Too far off to lay a hand on this turn.
  assert.equal(planned([reinhard({ x: 17, y: 5 }), lyra({ x: 17, y: -27 })]), undefined)
})

test("off the boat, he shoves or heaves her from the gangway into the river, where 5 feet takes her there", () => {
  // As it stood in a played game: she was down on the gangway, and he left her for someone he could not know of.
  const turn = played([reinhard({ x: 6.68, y: 20.34 }), lyra({ x: 3.81, y: 24.7 }, { hitPoints: 0, conditions: [{ id: "unconscious" }] })], 20)
  assert.equal(turn.plan.how, "shove")
  assert.ok(wet(turn.lyra), "she is in the river")
  assert.ok(!wet(turn.reinhard), "and he is not")
  assert.ok(wet(played([reinhard({ x: 6.68, y: 20.34 }), lyra({ x: 3.81, y: 24.7 })]).lyra), "on her feet, she saves or goes in")
  // Too far up the bank for that, he takes hold of her or strikes at her.
  assert.notEqual(planned([reinhard({ x: -12, y: 62 }), lyra({ x: -15.1, y: 65.6 })])?.how, "shove")
})
