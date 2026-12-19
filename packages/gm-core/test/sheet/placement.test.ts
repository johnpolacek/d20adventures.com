import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { type EncounterFloor, type FloorPlanInMetres, floorFromMetres, placeCharacters, sameFloor, standingWords } from "../../src/sheet/placement"
import { FEET_PER_METRE, inWater } from "../../src/sheet/space"

// Every expected value below was worked out by hand, not copied from the function's output.

const close = (actual: number | undefined, expected: number) => assert.ok(actual !== undefined && Math.abs(actual - expected) < 1e-6, `${actual} is not ${expected}`)

test("a stage's floor plan is read in feet", () => {
  // 2 metres is 6.56168 feet. The stage's z is the floor's y. A solid with no height stays a wall to the ceiling.
  const floor = floorFromMetres({
    solids: [
      { kind: "rect", x: 2, z: -1, hw: 1, hd: 0.5, ry: 0.3, height: 1 },
      { kind: "circle", x: 0, z: 4, r: 0.5 },
    ],
    doors: [
      [
        { x: 1, z: 0 },
        { x: 3, z: 0 },
      ],
    ],
    places: [{ id: "gangway", label: "the gangway", x: 10, z: 0 }],
    cast: [{ id: "reinhard", name: "Reinhard", x: 2, z: 2 }],
    party: [{ id: "lyra", x: 0, z: 0 }],
    spare: [{ x: 1, z: 1 }],
  })
  const [crate, pillar] = floor.solids
  assert.ok(crate.kind === "rect" && pillar.kind === "circle")
  close(crate.x, 2 * FEET_PER_METRE)
  close(crate.y, -FEET_PER_METRE)
  close(crate.halfWidth, FEET_PER_METRE)
  close(crate.top, FEET_PER_METRE)
  assert.equal(crate.turn, 0.3)
  close(pillar.radius, 0.5 * FEET_PER_METRE)
  assert.equal(pillar.top, undefined)
  close(floor.doors[0][1].x, 3 * FEET_PER_METRE)
  close(floor.places[0].at.x, 10 * FEET_PER_METRE)
  assert.deepEqual([floor.cast[0].id, floor.party[0].id, floor.spare.length], ["reinhard", "lyra", 1])
})

test("an encounter places its characters from the floor", () => {
  const at = (x: number, y: number) => ({ x, y })
  // The staging holds Reinhard by id and the two premade heroes by first name. The party stands at Lyra's and
  // Poppen's spots, with one spare spot.
  const floor: EncounterFloor = {
    solids: [],
    doors: [],
    places: [],
    cast: [
      { id: "npcs-1", name: "Reinhard", at: at(20, 0) },
      { id: "lyra", name: "Lyra Silvanus", at: at(0, 0) },
      { id: "poppen", name: "Poppen Quickfoot", at: at(0, 10) },
    ],
    party: [
      { id: "lyra", at: at(0, 0) },
      { id: "poppen", at: at(0, 10) },
    ],
    spare: [at(-10, 0)],
  }
  type Placed = { id: string; name: string; type: string; position?: { x: number; y: number } }
  const hero = (id: string, name: string): Placed => ({ id, name, type: "pc" })
  const npc = (id: string, name: string): Placed => ({ id, name, type: "npc" })
  const where = (characters: { id: string; position?: { x: number; y: number } }[]) => Object.fromEntries(characters.map((c) => [c.id, c.position]))
  // The authored party: each premade on their own spot, whatever the order. Reinhard where he is staged. Silas is not
  // in the staging and has no position.
  assert.deepEqual(where(placeCharacters([hero("2", "Poppen Quickfoot"), hero("1", "Lyra Silvanus"), npc("npcs-1", "Reinhard"), npc("npcs-2", "Silas")], floor)), {
    "1": at(0, 0),
    "2": at(0, 10),
    "npcs-1": at(20, 0),
    "npcs-2": undefined,
  })
  // Thalbern is not staged here: Lyra keeps her spot, Thalbern takes Poppen's free one, and Branka the spare one.
  // Yeva is one more than the floor holds, and stands a space from the first of the party and off everyone else.
  const crowd = placeCharacters([hero("3", "Thalbern"), hero("1", "Lyra Silvanus"), hero("4", "Branka Stoneveil"), hero("5", "Yeva Softstep")], floor)
  assert.deepEqual(where(crowd.slice(0, 3)), { "3": at(0, 10), "1": at(0, 0), "4": at(-10, 0) })
  const yeva = crowd[3].position
  assert.ok(yeva)
  close(Math.hypot(yeva.x, yeva.y), 5)
  for (const other of crowd.slice(0, 3)) assert.ok(Math.hypot(yeva.x - (other.position?.x ?? 0), yeva.y - (other.position?.y ?? 0)) >= 5 - 1e-6)
  // Going on into an encounter on the same set. The last one staged Lyra at (0, 2) and Poppen at (0, 12), and this
  // one at (0, 0) and (0, 10), each within a space: the scene goes on, and both stay where they stood, Lyra at the
  // door she walked to. Reinhard was staged at (40, 0) and is now at (20, 0): the story has moved him.
  const went = {
    staged: new Map([
      ["1", at(0, 2)],
      ["2", at(0, 12)],
      ["npcs-1", at(40, 0)],
    ]),
    standing: new Map([
      ["1", at(12, 3)],
      ["2", at(-8, 30)],
      ["npcs-1", at(44, 6)],
    ]),
  }
  const cast = [hero("1", "Lyra Silvanus"), hero("2", "Poppen Quickfoot"), npc("npcs-1", "Reinhard")]
  assert.deepEqual(where(placeCharacters(cast, floor, went)), { "1": at(12, 3), "2": at(-8, 30), "npcs-1": at(20, 0) })
  // Had the last one staged Poppen at (30, 30), the party has been moved, and both heroes take their new spots.
  const moved = { ...went, staged: new Map([...went.staged, ["2", at(30, 30)]]) }
  assert.deepEqual(where(placeCharacters(cast, floor, moved)), { "1": at(0, 0), "2": at(0, 10), "npcs-1": at(20, 0) })
  // On another set no one's old position is kept.
  assert.equal(placeCharacters([{ ...npc("npcs-2", "Silas"), position: at(3, 3) }], floor)[0].position, undefined)
})

test("the game master is told where everyone stands, in feet", () => {
  // Lyra is on the crate's spot. Reinhard is 3 and 4 feet off it, 5 feet away. Poppen is 30 feet east of Lyra, 20 feet
  // short of the gangway at 50: √(27² + 4²) is 27.3 from Reinhard. Silas has no position, and the dead are left out.
  const floor: EncounterFloor = {
    solids: [],
    doors: [],
    places: [
      { id: "crate", label: "the crate", at: { x: 0, y: 0 } },
      { id: "gangway", label: "the gangway", at: { x: 50, y: 0 } },
    ],
    cast: [],
    party: [],
    spare: [],
    where: "The riverboat's lamplit saloon.",
  }
  const stands = (name: string, x: number, y: number, extra: object = {}) => ({ name, type: "npc", position: { x, y }, ...extra })
  assert.equal(
    standingWords([stands("Lyra", 0, 0), stands("Reinhard", 3, 4), stands("Poppen", 30, 0), { name: "Silas", type: "npc" }, stands("Aelar", 1, 1, { dead: true as const })], floor),
    [
      "The riverboat's lamplit saloon.",
      "Named places: the crate, the gangway.",
      "Where everyone stands, and how many feet each of the others is from them. One marked out of sight has something solid wholly between the two: neither can see the other, nor shoot or cast at them:",
      "- Lyra, at the crate: Reinhard 5, Poppen 30.",
      "- Reinhard, at the crate: Lyra 5, Poppen 27.",
      "- Poppen, 20 feet from the gangway: Lyra 30, Reinhard 27.",
    ].join("\n")
  )
  assert.equal(standingWords([{ name: "Silas", type: "npc" }], floor), undefined)
  // A wall to the ceiling between Lyra and Poppen, at x = 15: each is out of sight of the other. Reinhard, at (3, 4),
  // sees Lyra, and the wall stands between him and Poppen too.
  const walled = { ...floor, solids: [{ kind: "rect" as const, x: 15, y: 0, halfWidth: 0.5, halfDepth: 10, turn: 0 }] }
  const lines = (standingWords([stands("Lyra", 0, 0), stands("Reinhard", 3, 4), stands("Poppen", 30, 0)], walled) ?? "").split("\n").slice(-3)
  assert.deepEqual(lines, [
    "- Lyra, at the crate: Reinhard 5, Poppen 30 (out of sight).",
    "- Reinhard, at the crate: Lyra 5, Poppen 27 (out of sight).",
    "- Poppen, 20 feet from the gangway: Lyra 30 (out of sight), Reinhard 27 (out of sight).",
  ])
})

test("battle-on-the-boat -> overboard shares the pier floor and preserves bank positions while moving displaced boat heroes ashore", () => {
  const plan = (path: string) => JSON.parse(readFileSync(new URL(`../../../stage/src/plans/${path}`, import.meta.url), "utf8"))
  const battle = floorFromMetres({ ...plan("sets/realm-of-myr-mordava-river-pier.json"), ...plan("encounters/battle-on-the-boat.json") } as FloorPlanInMetres)
  const overboard = floorFromMetres({ ...plan("sets/realm-of-myr-mordava-river-pier-empty.json"), ...plan("encounters/overboard.json") } as FloorPlanInMetres)
  assert.equal(sameFloor(battle, overboard), true)
  const lyra = { id: "1749159962941", name: "Lyra Silvanus", type: "pc" }
  const poppen = { id: "1749307435667", name: "Poppen Quickfoot", type: "pc" }
  const thalbern = { id: "thalbern", name: "Thalbern", type: "pc" }
  const battleStaged = placeCharacters([lyra, poppen, thalbern], battle)
  const stagedMap = new Map(battleStaged.flatMap((c) => (c.position ? [[c.id, c.position] as const] : [])))
  const poppenOnBank = { x: -2.4 * FEET_PER_METRE, y: 9.2 * FEET_PER_METRE }
  const thalbernOnPier = { x: 0.9 * FEET_PER_METRE, y: 7.8 * FEET_PER_METRE }
  const lyraOnDeck = { x: 4.4 * FEET_PER_METRE, y: 4.0 * FEET_PER_METRE }
  const standing = new Map([
    [lyra.id, lyraOnDeck],
    [poppen.id, poppenOnBank],
    [thalbern.id, thalbernOnPier],
  ])
  const placed = placeCharacters([lyra, poppen, thalbern], overboard, { staged: stagedMap, standing })
  const byId = Object.fromEntries(placed.map((c) => [c.id, c.position]))
  // Lyra was aboard the departed tug and washes ashore at her staged spot in the reeds.
  close(byId[lyra.id]?.x, -0.9 * FEET_PER_METRE)
  close(byId[lyra.id]?.y, 5.6 * FEET_PER_METRE)
  // Poppen and Thalbern stood on dry land (bank/gangway) and keep their actual positions instead of teleporting back to hides.
  assert.deepEqual(byId[poppen.id], poppenOnBank)
  assert.deepEqual(byId[thalbern.id], thalbernOnPier)
  // If Poppen and Thalbern had boarded the departed tug (now water), they land in the open on the pier/bank rather than teleporting back into Turn-1 hiding bushes.
  const boatStanding = new Map([
    [lyra.id, lyraOnDeck],
    [poppen.id, { x: 4.75 * FEET_PER_METRE, y: 3.82 * FEET_PER_METRE }],
    [thalbern.id, { x: 7.56 * FEET_PER_METRE, y: -0.97 * FEET_PER_METRE }],
  ])
  const placedFromBoat = placeCharacters([lyra, poppen, thalbern], overboard, { staged: stagedMap, standing: boatStanding })
  const poppenReseated = placedFromBoat.find((c) => c.id === poppen.id)?.position
  const thalbernReseated = placedFromBoat.find((c) => c.id === thalbern.id)?.position
  assert.ok(poppenReseated && !inWater(overboard.water, poppenReseated))
  assert.ok(thalbernReseated && !inWater(overboard.water, thalbernReseated))
  // Poppen lands at the open pierEnd (2.85 m, 5.6 m) instead of back in the treeline bushes (-5 m, 4.3 m).
  close(poppenReseated.x, 2.85 * FEET_PER_METRE)
  close(poppenReseated.y, 5.6 * FEET_PER_METRE)
  // Thalbern also lands on dry open ground instead of teleporting back to his Turn-1 stern thicket (-1.4 m, -6.4 m).
  assert.ok(Math.hypot(thalbernReseated.x - -1.4 * FEET_PER_METRE, thalbernReseated.y - -6.4 * FEET_PER_METRE) > 10)
})

test("raised rooftop cast preserve elevation z in feet and standingWords reports them aloft above melee reach", () => {
  const plan = (path: string) => JSON.parse(readFileSync(new URL(`../../../stage/src/plans/${path}`, import.meta.url), "utf8"))
  const ambush = floorFromMetres({ ...plan("sets/realm-of-myr-kordavos-ambush-lanes.json"), ...plan("encounters/the-ambush.json") } as FloorPlanInMetres)
  const placed = placeCharacters(
    [
      { id: "branka-stoneveil", name: "Branka Stoneveil", type: "pc" },
      { id: "milos-radan", name: "Milos Radan", type: "pc" },
      { id: "liora", name: "Cowled Assassin", type: "npc" },
    ],
    ambush
  )
  const liora = placed.find((c) => c.id === "liora")
  const milos = placed.find((c) => c.id === "milos-radan")
  assert.ok(liora?.position && milos?.position)
  close(liora.position.z, 12 * FEET_PER_METRE)
  assert.equal(milos.position.z, undefined)
  const words = standingWords(placed, ambush)
  assert.ok(words)
  assert.match(words, /Cowled Assassin, 39 feet up, above the door with the arrow in it:/)
  assert.match(words, /Cowled Assassin 4[0-9]/)
})

test("a dead hero takes no spot on a new floor, while a living casualty can still be reached", () => {
  const at = { x: 2, y: 0 }
  const hero = { id: "a", name: "A", type: "pc", position: at, hitPoints: 0 }
  const floor = { party: [{ id: "b", at }], cast: [], places: [], solids: [], spare: [], doors: [] }
  const [dead, down] = placeCharacters([{ ...hero, dead: true }, { ...hero, id: "b" }], floor)
  assert.equal(dead.position, undefined)
  assert.deepEqual(down.position, at)
})
