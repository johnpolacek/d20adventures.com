import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { heroMove } from "../../src/services/hero-move"
import { misplaced } from "../../src/sheet/misplaced"
import { takeMove } from "../../src/sheet/moves"
import { type EncounterFloor, type FloorPlanInMetres, floorFromMetres } from "../../src/sheet/placement"
import type { Sheet } from "../../src/sheet/sheet"
import { between, FEET_PER_METRE, type Point, type Solid } from "../../src/sheet/space"
import { sameSpace, standable } from "../../src/sheet/stand-spot"
import type { StoryBeat } from "../../src/story/beats"
import type { TurnCharacter } from "../../src/types/adventure"

const sheet = (JSON.parse(readFileSync(new URL("../../../../content/settings/realm-of-myr/adventures/covert-cargo/characters/1749159962941.json", import.meta.url), "utf8")) as { sheet: Sheet }).sheet
const hero = (id: string, position: Point, more: object = {}) =>
  ({ id, name: id[0].toUpperCase() + id.slice(1), type: "pc", userId: "me", sheet, hitPoints: 10, healthPercent: 100, isComplete: false, position, ...more }) as unknown as TurnCharacter
const wall = (x: number, y: number, halfWidth: number, halfDepth: number): Solid => ({ kind: "rect", x, y, halfWidth, halfDepth, turn: 0 })
// A yard, with a hut 12 feet square at (30, 0) whose doorway faces west.
const yard = (more: Partial<EncounterFloor> = {}): EncounterFloor => ({
  solids: [wall(30, -6.5, 7, 0.5), wall(30, 6.5, 7, 0.5), wall(36.5, 0, 0.5, 7), wall(23.5, -4.25, 0.5, 2.25), wall(23.5, 4.25, 0.5, 2.25)],
  doors: [[{ x: 25, y: 0 }, { x: 22, y: 0 }]],
  places: [],
  cast: [],
  party: [],
  spare: [],
  ...more,
})

type Set = { characters: TurnCharacter[]; to: Point; floor?: EncounterFloor; fight?: false; mode?: "exploration" | "combat"; story?: StoryBeat[] }
// The first of the characters walks to a point, and the rest do as they do.
function walk({ characters, to, floor = yard(), mode = "exploration", story = [], ...over }: Set) {
  const [lead, ...others] = characters
  const move = takeMove({ floor, mover: lead as Parameters<typeof takeMove>[0]["mover"], others: others as Parameters<typeof takeMove>[0]["others"], ask: { at: to } })
  assert.ok(move)
  const went = heroMove({ characters, moverId: lead.id, move, floor, by: { step: "reply", character: lead.id }, turn: { mode, characters, story } as never, fight: "fight" in over ? over.fight : false })
  const moved = went.beats.flatMap((beat) => (beat.kind === "move" ? [beat] : []))
  return { at: (id: string) => went.characters.find((character) => character.id === id)?.position as Point, followers: moved.slice(1).map((beat) => beat.character).sort(), moved }
}

test("companions who stand with a hero come along behind, and the engine has them there", () => {
  const { at, followers, moved } = walk({ characters: [hero("thalbern", { x: 0, y: 0 }), hero("poppen", { x: -4, y: 2 }), hero("lyra", { x: -3, y: -4 })], to: { x: 0, y: 25 } })
  assert.deepEqual(followers, ["lyra", "poppen"])
  assert.equal(moved[0].character, "thalbern")
  for (const id of followers) {
    const off = between(at(id), at("thalbern"))
    assert.ok(off >= 3.5 && off <= 10, `${id} is ${off} feet off`)
    assert.ok(at(id).y < 25, `${id} is behind`)
    // The walk drawn starts where they stood and ends where the engine has them.
    const path = moved.find((beat) => beat.character === id)!.path
    assert.ok(between(path[0], id === "poppen" ? { x: -4, y: 2 } : { x: -3, y: -4 }) < 0.1 && between(path.at(-1)!, at(id)) < 0.1)
  }
  assert.ok(between(at("poppen"), at("lyra")) >= 3.4)
})

test("Thalbern walks up the bank, and Lyra stays in the tug's cabin", () => {
  const plan = (path: string) => JSON.parse(readFileSync(new URL(`../../../stage/src/plans/${path}`, import.meta.url), "utf8"))
  const floor = floorFromMetres({ ...plan("sets/realm-of-myr-mordava-river-pier.json"), ...plan("encounters/the-transaction.json") } as FloorPlanInMetres)
  const metres = (x: number, z: number): Point => ({ x: x * FEET_PER_METRE, y: z * FEET_PER_METRE })
  const cabin = metres(4.84, 1.2)
  const { at, followers } = walk({ floor, characters: [hero("thalbern", metres(-0.6, 5.5)), hero("lyra", cabin), hero("poppen", metres(-1.6, 6))], to: metres(-1.27, 9.4) })
  assert.deepEqual(followers, ["poppen"])
  assert.deepEqual(at("lyra"), cabin)
  assert.ok(standable(floor, at("poppen")) && sameSpace(floor, at("thalbern"), at("poppen")))
})

test("the party goes in at a door after its hero, and stands inside with them", () => {
  const floor = yard()
  const { at, followers } = walk({ characters: [hero("thalbern", { x: 12, y: 0 }), hero("lyra", { x: 8, y: 2 })], to: { x: 31, y: 0 } })
  assert.deepEqual(followers, ["lyra"])
  assert.ok(sameSpace(floor, at("thalbern"), at("lyra")), JSON.stringify(at("lyra")))
})

test("one not free to go, or not there, stays where they are", () => {
  const lead = hero("thalbern", { x: 0, y: 0 })
  const by = { x: -4, y: 2 }
  const own: StoryBeat = { kind: "move", by: { step: "reply", character: "poppen" }, character: "poppen", path: [{ x: 9, y: 9 }, by] }
  const stays: [string, Partial<Set>][] = [
    ["another player's hero", { characters: [lead, hero("poppen", by, { userId: "them" })] }],
    ["hidden", { characters: [lead, hero("poppen", by, { conditions: [{ id: "invisible", source: "hide", hidden: 14 }] })] }],
    ["down", { characters: [lead, hero("poppen", by, { hitPoints: 0, healthPercent: 0 })] }],
    ["held", { characters: [lead, hero("poppen", by, { conditions: [{ id: "grappled", source: "reinhard" }] }), { id: "reinhard", name: "Reinhard", type: "npc", hitPoints: 10, healthPercent: 100, position: { x: -8, y: 4 } } as TurnCharacter] }],
    ["with a roll to make", { characters: [lead, hero("poppen", by, { rollRequired: { rollType: "Stealth" } })] }],
    ["far off", { characters: [lead, hero("poppen", { x: -20, y: 0 })] }],
    ["gone somewhere of their own this round", { characters: [lead, hero("poppen", by)], story: [own] }],
    ["in a seat", { characters: [lead, hero("poppen", by)], floor: yard({ cast: [{ id: "poppen", at: by, seated: true }] }) }],
    ["in a fight", { characters: [lead, hero("poppen", by)], mode: "combat" }],
    ["where a fight is on", { characters: [lead, hero("poppen", by)], fight: undefined }],
    ["for a few steps", { characters: [lead, hero("poppen", by)], to: { x: 0, y: 6 } }],
    ["when a companion the game plays goes off", { characters: [hero("thalbern", { x: 0, y: 0 }, { controlledBy: "ai" }), hero("poppen", by)] }],
  ]
  for (const [why, more] of stays) {
    const { at, followers } = walk({ to: { x: 0, y: 25 }, ...more } as Set)
    assert.deepEqual(followers, [], why)
    assert.deepEqual(at("poppen"), more.characters![1].position, why)
  }
  const ai = walk({ characters: [lead, hero("poppen", by, { userId: "host", controlledBy: "ai" })], to: { x: 0, y: 25 } })
  assert.deepEqual(ai.followers, ["poppen"])
})

const stairHall = () => {
  const plan = (path: string) => JSON.parse(readFileSync(new URL(`../../../stage/src/plans/${path}`, import.meta.url), "utf8"))
  return floorFromMetres({ ...plan("sets/realm-of-myr-blackthorn-stair-hall.json"), ...plan("encounters/through-the-halls.json") } as FloorPlanInMetres)
}

test("the party climbs the mansion stair behind its hero, and each stands on the upper floor in a spot of their own", () => {
  const floor = stairHall()
  const party = [hero("ilya", { x: 5.9, y: -17 }), hero("cassia", { x: 2, y: -15 }), hero("yeva", { x: 9, y: -14 })]
  const [lead, ...others] = party
  const move = takeMove({ floor, mover: lead as Parameters<typeof takeMove>[0]["mover"], others: others as Parameters<typeof takeMove>[0]["others"], ask: { constraint: { viaLinkId: "27", routeIntent: "explicit" } }, extra: 500 })
  assert.ok(move)
  const went = heroMove({ characters: party, moverId: "ilya", move, floor, by: { step: "reply", character: "ilya" }, turn: { mode: "exploration", characters: party, story: [] } as never, fight: false })
  for (const { id, position } of went.characters) assert.equal(Math.round(position?.z ?? 0), 14, `${id} is up the stair`)
  assert.equal(went.beats.flatMap((beat) => (beat.kind === "move" ? [beat.path.at(-1)?.z] : [])).every((z) => Math.round(z ?? 0) === 14), true)
  assert.deepEqual(misplaced({ floor, characters: went.characters }), [])
})

test("heroes of different players who climb the same stair do not end on each other's feet", () => {
  const floor = stairHall()
  let party = [hero("ilya", { x: 5.9, y: -17 }, { userId: "a" }), hero("cassia", { x: 2, y: -15 }, { userId: "b" }), hero("yeva", { x: 9, y: -14 }, { userId: "c" })]
  const climb = (id: string, extra: number) =>
    takeMove({ floor, mover: party.find((one) => one.id === id) as Parameters<typeof takeMove>[0]["mover"], others: party.filter((one) => one.id !== id) as Parameters<typeof takeMove>[0]["others"], ask: { constraint: { viaLinkId: "27", routeIntent: "explicit" } }, extra })
  for (const { id } of party) {
    const move = climb(id, 500)
    assert.ok(move)
    party = heroMove({ characters: party, moverId: id, move, floor, by: { step: "reply", character: id }, turn: { mode: "exploration", characters: party, story: [] } as never, fight: false }).characters
  }
  assert.deepEqual(misplaced({ floor, characters: party }), [])
  assert.ok(party.every((one, index) => party.slice(index + 1).every((other) => between(one.position as Point, other.position as Point) >= 3.5)))
  // From the head of the stair one walks down it again.
  const down = takeMove({ floor, mover: party[0] as Parameters<typeof takeMove>[0]["mover"], others: party.slice(1) as Parameters<typeof takeMove>[0]["others"], ask: { to: "hall" }, extra: 500 })
  assert.ok(down && !down.at.z && down.path.length >= 2)
  // Where someone stands at its foot, one who comes down goes on a step from it.
  const foot = floor.connectors!.find((one) => one.id === "27")!.from
  const beside = takeMove({ floor, mover: party[1] as Parameters<typeof takeMove>[0]["mover"], others: [party[0], { ...party[2], position: foot }] as Parameters<typeof takeMove>[0]["others"], ask: { constraint: { viaLinkId: "27", routeIntent: "explicit" } }, extra: 500 })
  assert.ok(beside && !beside.at.z && between(beside.at, foot) >= 3.5 && standable(floor, beside.at))
})
