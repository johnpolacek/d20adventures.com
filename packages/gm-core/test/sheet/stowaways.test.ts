import assert from "node:assert/strict"
import { test } from "node:test"
import type { EncounterFloor } from "../../src/sheet/placement"
import { cameBack, ridingOn, stowawayBeats, stowedOn } from "../../src/sheet/stowaways"
import { type StoryScene, cleanStory } from "../../src/story/clean"
import type { TurnCharacter } from "../../src/types/adventure"
import { companyOf, isApart } from "../../src/utils/turn-actors"

// A hero left hidden aboard a boat as the others are left ashore (plans/judged-encounters-gaps.md, gap 5).

const ring = (x0: number, y0: number, x1: number, y1: number) => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }]
const hull = ring(10, -10, 20, 20)
const river = ring(0, -200, 60, 200)
const floor = { solids: [], doors: [], water: [river, hull], drops: [], places: [{ id: "bank", label: "the bank", at: { x: -20, y: 0 } }], cast: [], party: [], spare: [], vessel: { name: "the tug", outline: hull, water: [river], down: { x: 0, y: 1 }, out: { x: 1, y: 0 } } } as unknown as EncounterFloor
const pc = (id: string, x?: number, over: object = {}) => ({ id, name: `${id[0].toUpperCase()}${id.slice(1)} Surname`, type: "pc", hitPoints: 8, ...(x === undefined ? {} : { position: { x, y: 0 } }), ...over }) as unknown as TurnCharacter
const hid = { conditions: [{ id: "invisible", dc: 17 }] }
const bank = { stowaways: { flag: "rides", opens: "{hero} keeps still.", ashore: "bank" }, judge: { questions: [{ id: "offBoat", ask: "Has {hero} left?", from: "x", eachRider: true as const }], ways: [] } }
const quay = { lands: { unseen: "{hero} slips off.", seen: "{hero} is seen." } }
const ids = (set: Iterable<string>) => [...set]

test("a hero with no place on the ground the others stand on is apart from them, and a dead one is only gone", () => {
  const party = [pc("lyra", -5), pc("poppen"), pc("thalbern", -6)]
  assert.deepEqual(party.map((c) => isApart(c, party)), [false, true, false])
  assert.deepEqual(companyOf(party[0], party).map((c) => c.id), ["lyra", "thalbern"])
  assert.deepEqual(companyOf(party[1], party).map((c) => c.id), ["poppen"])
  const unplaced = [pc("lyra"), pc("poppen")]
  assert.ok(!unplaced.some((c) => isApart(c, unplaced)), "a scene with no floor")
  const lost = [pc("lyra", -5), pc("poppen", undefined, { dead: true })]
  assert.ok(!isApart(lost[1], lost))
})

test("the boat takes those who hide aboard, and nobody seen, ashore, down or in the water", () => {
  const taken = (c: TurnCharacter) => stowedOn(floor, [c]).length === 1
  assert.ok(taken(pc("poppen", 15, hid)))
  assert.ok(!taken(pc("poppen", 15)))
  assert.ok(!taken(pc("poppen", -5, hid)))
  assert.ok(!taken(pc("poppen", 5, hid)))
  assert.ok(!taken(pc("poppen", 15, { ...hid, hitPoints: 0 })))
  assert.ok(!stowedOn({ ...floor, vessel: undefined }, [pc("poppen", 15, hid)]).length)
})

test("who rides is settled as each round ends", () => {
  const leaving = ridingOn({ from: {}, to: bank, leaving: true, characters: [pc("lyra", -5), pc("poppen", 15, hid)], floor })
  assert.deepEqual([ids(leaving.riding), ids(leaving.back)], [["poppen"], []])
  // Where the next scene knows of no stowaways, nobody is one.
  assert.deepEqual(ids(ridingOn({ from: {}, to: {}, leaving: true, characters: [pc("lyra", -5), pc("poppen", 15, hid)], floor }).riding), [])
  const party = [pc("lyra", -5), pc("poppen"), pc("thalbern")]
  const on = (judged = {}, to: object = bank, going = false) => {
    const { riding, back } = ridingOn({ from: bank, to, leaving: going, characters: party, judged })
    return [ids(riding), ids(back)]
  }
  assert.deepEqual(on(), [["poppen", "thalbern"], []])
  assert.deepEqual(on({ offBoat_poppen: "yes" }), [["thalbern"], ["poppen"]])
  assert.deepEqual(on({ offBoat_poppen: "yes" }, quay, true), [["thalbern"], ["poppen"]], "who rides to the quay lands there")
  assert.deepEqual(on({}, {}, true), [[], []])
})

test("one who swims back stands by the bank in plain sight, and nobody else moves", () => {
  const party = [pc("lyra", -20), pc("poppen", undefined, hid)]
  const after = cameBack(party, new Set(["poppen"]), "bank", floor)
  const [lyra, poppen] = after
  assert.deepEqual(lyra, party[0])
  assert.ok(poppen.position && Math.hypot(poppen.position.x + 20, poppen.position.y) < 12)
  assert.notDeepEqual(poppen.position, lyra.position)
  assert.equal(poppen.conditions, undefined)
  assert.deepEqual(cameBack(party, new Set(), "bank", floor), party)
})

test("the ride opens for the stowaway alone, and its end is told to all by whether they were found out", () => {
  const party = [pc("lyra", -5), pc("poppen")]
  const riding = new Set(["poppen"])
  assert.deepEqual(stowawayBeats(bank, riding, party, party), [{ kind: "action", by: { step: "intro" }, actor: "poppen", text: "Poppen keeps still.", private: true }])
  const landed = (left: TurnCharacter[]) => stowawayBeats(quay, riding, party, left).map((beat) => ["text" in beat && beat.text, "private" in beat])
  assert.deepEqual(landed([pc("poppen", undefined, hid)]), [["Poppen slips off.", false]])
  assert.deepEqual(landed([pc("poppen")]), [["Poppen is seen.", false]])
  assert.deepEqual(stowawayBeats(quay, new Set(), party, party), [])
})

test("what a stowaway does and says is told to them alone", () => {
  const cast = [{ id: "poppen", name: "Poppen", type: "pc", apart: true }, { id: "lyra", name: "Lyra", type: "pc" }]
  const scene = { cast } as unknown as StoryScene
  const told = (character: string) =>
    cleanStory([{ kind: "action", who: character, text: "A hand feels along the crate." }, { kind: "narration", text: "A slip of paper gives." }] as never, scene, { step: "roll", character }).map((beat) => [beat.kind, "private" in beat && beat.private])
  assert.deepEqual(told("poppen"), [["action", true], ["action", true]])
  assert.deepEqual(told("lyra"), [["action", false], ["narration", false]])
})
