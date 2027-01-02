import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { afterEach, test } from "node:test"
import { createAdventure } from "../../src/orchestration/adventure"
import type { AdventureRecord, GmPorts, TurnRecord } from "../../src/ports"
import { isHidden } from "../../src/sheet/conditions"
import { type EncounterFloor, floorFromMetres, type FloorPlanInMetres } from "../../src/sheet/placement"
import type { Sheet } from "../../src/sheet/sheet"
import { between, FEET_PER_METRE, inWater, type Point } from "../../src/sheet/space"
import { type StepCommand, type Stepping, stepOf } from "../../src/sheet/step"
import { effectiveFloor } from "../../src/sheet/traversal"
import type { EncounterTraversalRule } from "../../src/sheet/traversal-types"
import { mergeTurnFields } from "../../src/story/merge-turn"
import type { TurnCharacter } from "../../src/types/adventure"
import { setDiceSource } from "../../src/utils/game-utils"

const json = (path: string) => JSON.parse(readFileSync(new URL(`../../../../${path}`, import.meta.url), "utf8"))
const metres = (x: number, z: number): Point => ({ x: x * FEET_PER_METRE, y: z * FEET_PER_METRE })
const pier = floorFromMetres({ ...json("packages/stage/src/plans/sets/realm-of-myr-mordava-river-pier.json"), ...json("packages/stage/src/plans/encounters/battle-on-the-boat.json") } as FloorPlanInMetres)
const windowRule = { id: "cabin-window", matchKind: "window", cost: { kind: "all-movement" }, check: null } as unknown as EncounterTraversalRule
const boat = effectiveFloor(pier, { encounterId: "battle-on-the-boat", encounter: { traversal: [windowRule] } })
const heroOf = (file: string) => (json(`content/settings/realm-of-myr/adventures/covert-cargo/characters/${file}.json`) as { sheet: Sheet }).sheet
const hero = (position: Point, more: Partial<TurnCharacter> = {}) => ({ id: "poppen", name: "Poppen", type: "pc", userId: "player", sheet: heroOf("1749307435667"), healthPercent: 100, position, ...more }) as unknown as TurnCharacter
const foe = (id: string, name: string, position: Point) => ({ id, name, type: "npc", role: "enemy", healthPercent: 100, position }) as unknown as TurnCharacter
const silas = foe("silas", "Silas", metres(5.2, 2.35))
const bank = metres(-0.6, 0.5)
const upstream = metres(-0.9, -4.5)
const window = boat.links!.find((link) => link.id === "port-window-3")!
const step = (command: StepCommand, more: { from?: Point; others?: TurnCharacter[]; fight?: boolean; hero?: Partial<TurnCharacter> } = {}) =>
  stepOf({ floor: boat, hero: hero(more.from ?? bank, more.hero) as unknown as Stepping, others: (more.others ?? []) as unknown as Stepping[], command, fight: more.fight ?? true })

afterEach(() => setDiceSource())

test("a walk along the bank goes by land, counts its feet and draws no one", () => {
  const walked = step({ at: bank, how: "walk" }, { from: upstream })
  assert.ok(walked.ok)
  assert.ok(between(walked.move.at, bank) < 1)
  assert.equal(walked.left, 30 - walked.move.feet)
  assert.deepEqual([walked.threats, walked.dangers, walked.short], [[], [], undefined])
  assert.ok(walked.move.path.every((point) => !inWater(boat.water, point)))
})

test("a walk farther than the feet left goes as far as they do in a fight, and all the way outside one", () => {
  const far = metres(-2.4, 9.4)
  const fighting = step({ at: far, how: "walk" }, { from: upstream })
  assert.ok(fighting.ok && fighting.short && fighting.move.feet <= 30 && fighting.left === 30 - fighting.move.feet)
  const free = step({ at: far, how: "walk" }, { from: upstream, fight: false })
  assert.ok(free.ok && !free.short && free.left === undefined && between(free.move.at, far) < 3)
  assert.deepEqual(step({ at: far, how: "walk" }, { hero: { movementUsed: 30 } }), { ok: false, reason: "No movement left this turn." })
})

test("a jump at a window lands in the cabin, and one too far says so", () => {
  const leapt = step({ at: window.to, how: "jump", via: window.id })
  assert.ok(leapt.ok)
  assert.deepEqual(leapt.move.usedLinkIds, [window.id])
  const far = step({ at: metres(5.2, 5.6), how: "jump" })
  assert.ok(!far.ok && far.reason.length > 8, "says why")
})

test("one sneaks where no enemy sees them, hiding first when they start unseen, and is refused in plain sight", () => {
  const quiet = step({ at: bank, how: "walk", sneak: true }, { from: upstream, others: [silas] })
  assert.ok(quiet.ok && quiet.quiet?.when === "first" && quiet.quiet.spends, JSON.stringify(quiet))
  const watcher = foe("reinhard", "Reinhard", metres(-1.6, -2))
  const open = step({ at: bank, how: "walk", sneak: true }, { from: upstream, others: [watcher] })
  assert.deepEqual(open, { ok: false, reason: "In plain sight of Reinhard." })
  const spent = step({ at: bank, how: "walk", sneak: true }, { from: upstream, others: [silas], hero: { actionUsed: true, bonusActionUsed: true } })
  assert.deepEqual(spent, { ok: false, reason: "No action left to hide with this turn." })
  const hidden = step({ at: bank, how: "walk", sneak: true }, { from: upstream, others: [watcher], hero: { actionUsed: true, conditions: [{ id: "invisible", dc: 17 }] } as unknown as Partial<TurnCharacter> })
  assert.ok(hidden.ok && hidden.quiet?.when === "already")
  // One the scene opened on as hidden has thrown no Stealth yet, so he throws it as he first moves.
  const opened = step({ at: bank, how: "walk", sneak: true }, { from: upstream, others: [watcher], fight: false, hero: { conditions: [{ id: "invisible" }] } as unknown as Partial<TurnCharacter> })
  assert.ok(opened.ok && opened.quiet?.when === "first")
})

test("a walk out of an enemy's reach warns of the blow it draws, in a fight only", () => {
  const near = foe("reinhard", "Reinhard", metres(-1.6, -4.5))
  const leaving = step({ at: bank, how: "walk" }, { from: upstream, others: [near] })
  assert.ok(leaving.ok)
  assert.deepEqual(leaving.threats.map((threat) => threat.name), ["Reinhard"])
  const calm = step({ at: bank, how: "walk" }, { from: upstream, others: [near], fight: false })
  assert.ok(calm.ok && !calm.threats.length)
})

// The command as the game sends it, with a store in memory and no model to ask.
function game(characters: TurnCharacter[], mode: "combat" | "exploration" = "combat", floor: EncounterFloor = pier) {
  let turn = { _id: "turn", adventureId: "game", encounterId: "battle-on-the-boat", order: 1, mode, story: [], characters } as unknown as TurnRecord
  const adventure = { _id: "game", settingId: "realm-of-myr", planId: "covert-cargo", ownerId: "player", playerIds: ["player"] } as unknown as AdventureRecord
  const ports = {
    store: { getTurn: async () => turn, getTurns: async () => [turn], getAdventure: async () => adventure, mergeTurn: async (patch: Parameters<GmPorts["store"]["mergeTurn"]>[0]) => (turn = { ...turn, ...mergeTurnFields(turn as never, patch as never) } as TurnRecord), patchAdventure: async () => {} },
    llm: { generateObject: () => assert.fail("no model is asked"), generateText: () => assert.fail("no model is asked") },
    content: { isWikiAdventure: () => false, loadPlan: async () => null, floor: async () => floor, loadWikiRuntime: async () => assert.fail("no wiki") },
    narration: { afterTurn: () => {} },
    identity: async () => "player",
  } as unknown as GmPorts
  const { moveHero } = createAdventure(ports)
  return { move: (command: StepCommand, characterId = "poppen") => moveHero({ turnId: "turn", characterId, command }), now: () => turn, poppen: () => (turn.characters as TurnCharacter[]).find((c) => c.id === "poppen")! }
}

test("a click walks Poppen along the bank, then he jumps in at the window, and his turn and Action are still his", async () => {
  const play = game([hero(upstream, { initiative: 20 }), silas])
  assert.deepEqual(await play.move({ at: metres(-0.9, -2.8), how: "walk" }), { ok: true })
  const first = play.poppen()
  assert.ok((first.movementUsed ?? 0) > 0 && !first.actionUsed && !first.isComplete && !first.hasReplied)
  assert.deepEqual(play.now().story.map((beat) => beat.kind), ["move"])
  assert.deepEqual(await play.move({ at: window.to, how: "jump", via: window.id }), { ok: true })
  const inside = play.poppen()
  assert.ok(between(inside.position!, window.to) < 5)
  assert.ok((inside.movementUsed ?? 0) > (first.movementUsed ?? 0) && !inside.actionUsed && !inside.isComplete)
})

test("a jump through a window is told in the story and costs what it says", async () => {
  const play = game([hero(bank, { initiative: 20 }), silas])
  assert.deepEqual(await play.move({ at: window.to, how: "jump", via: window.id }), { ok: true })
  assert.ok(between(play.poppen().position!, window.to) < 5)
  assert.deepEqual(play.now().story.map((beat) => (beat.kind === "feature" ? beat.name : beat.kind)), ["move", "Jump"])
  assert.equal(play.poppen().actionUsed, undefined)
})

test("sneaking throws Stealth on the spot: a high roll hides him, and a low one leaves him seen", async () => {
  for (const [die, hidden] of [[0.99, true], [0, false]] as const) {
    setDiceSource(() => die)
    const play = game([hero(upstream, { initiative: 20 }), silas])
    assert.deepEqual(await play.move({ at: metres(-0.9, -2.8), how: "walk", sneak: true }), { ok: true })
    assert.equal(isHidden(play.poppen()), hidden)
    assert.ok(play.now().story.some((beat) => beat.kind === "roll" && beat.check === "Hide (Stealth)"))
    assert.ok(play.poppen().actionUsed || play.poppen().bonusActionUsed)
  }
})

test("Poppen, hidden as the scene opens, sneaks past bystanders on one roll", async () => {
  // Reinhard, a Tough, has a Passive Perception of 10. Poppen's Stealth is +7.
  const reinhard = { ...foe("reinhard", "Reinhard", metres(5.2, 2.35)), statBlock: "tough", side: "none" } as unknown as TurnCharacter
  const rolls = (play: ReturnType<typeof game>) => play.now().story.filter((beat) => beat.kind === "roll").length
  for (const [die, hidden, dc] of [[0.99, true, 27], [0.2, true, 12], [0.05, false, undefined]] as const) {
    setDiceSource(() => die)
    const play = game([hero(upstream, { initiative: 20, conditions: [{ id: "invisible" }] } as Partial<TurnCharacter>), reinhard], "exploration")
    assert.deepEqual(await play.move({ at: metres(-0.9, -2.8), how: "walk", sneak: true }), { ok: true })
    assert.equal(isHidden(play.poppen()), hidden, `die ${die}`)
    assert.equal(play.poppen().conditions?.[0]?.dc, dc)
    assert.equal(play.now().story.some((beat) => beat.kind === "feature" && beat.name === "Passive Perception"), !hidden)
    if (!hidden) continue
    // He goes on, and the roll he made still holds, good or bad.
    assert.deepEqual(await play.move({ at: bank, how: "walk", sneak: true }), { ok: true })
    assert.equal(rolls(play), 1)
  }
})

test("a leap past what he clears alone is rolled for at once, and a failure comes down short in the river", async () => {
  // Thirteen feet of river, three more than Poppen's Strength of 10 clears with a run.
  const river: EncounterFloor = { solids: [], doors: [], water: [[{ x: 0, y: -60 }, { x: 13, y: -60 }, { x: 13, y: 60 }, { x: 0, y: 60 }]], places: [], cast: [], party: [], spare: [] }
  setDiceSource(() => 0)
  const play = game([hero({ x: -8, y: 0 }, { initiative: 20 })], "exploration", river)
  assert.deepEqual(await play.move({ at: { x: 13.5, y: 0 }, how: "jump" }), { ok: true })
  assert.ok(inWater(river.water, play.poppen().position!))
  const story = play.now().story
  assert.ok(story.some((beat) => beat.kind === "roll" && !beat.success && /Athletics/.test(beat.check)))
  assert.ok(story.some((beat) => beat.kind === "feature" && /jumps short/.test(beat.text)))
})

test("no one steps out of turn, mid-roll, or for another player's hero", async () => {
  const waiting = game([{ ...hero(upstream, { initiative: 20 }), id: "lyra", name: "Lyra" } as TurnCharacter, hero(bank, { initiative: 10 }), silas])
  assert.deepEqual(await waiting.move({ at: upstream, how: "walk" }), { ok: false, reason: "Not this hero's turn." })
  const rolling = game([hero(bank, { initiative: 20, hasReplied: true, rollRequired: { check: { kind: "skill", skill: "stealth" }, rollType: "Stealth", difficulty: 10, modifier: 0, mode: "normal" } } as unknown as Partial<TurnCharacter>), silas])
  assert.deepEqual(await rolling.move({ at: upstream, how: "walk" }), { ok: false, reason: "Not this hero's turn." })
  const theirs = game([hero(bank, { initiative: 20, userId: "someone-else" } as Partial<TurnCharacter>), silas])
  await assert.rejects(theirs.move({ at: upstream, how: "walk" }))
})
