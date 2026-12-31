import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import type { GmPorts } from "../../src/ports"
import { npcWays } from "../../src/services/npc-turn-generation-service"
import { createRollRequirementService } from "../../src/services/roll-requirement-service"
import { type Aware, fightFacts } from "../../src/sheet/awareness"
import { autoCreate, type CreationPick, createSheet } from "../../src/sheet/create"
import { takeMove, takeTeleport } from "../../src/sheet/moves"
import type { EncounterFloor } from "../../src/sheet/placement"
import { ruledReading } from "../../src/sheet/ruled-turns"
import { between, type Point } from "../../src/sheet/space"
import { castSpell, spellById } from "../../src/sheet/spells"
import { type Stepping, stepOf } from "../../src/sheet/step"
import { previewMovementAction } from "../../src/sheet/traversal-preview"
import type { TurnCharacter } from "../../src/types/adventure"

// Frightened, SRD 5.2.1: "You can't willingly move closer to the source of fear."

const floor: EncounterFloor = {
  solids: [],
  doors: [],
  places: [
    { id: "vault", label: "the vault", at: { x: 0, y: -10 } },
    { id: "door", label: "the door", at: { x: 0, y: 60 } },
    { id: "aside", label: "the brazier", at: { x: 40, y: 0 } },
  ],
  cast: [],
  party: [],
  spare: [],
}
// The same open floor with a way over it marked, so a walk is worked out by the route solver instead.
const routed: EncounterFloor = { ...floor, links: [{ id: "far-gate", kind: "gate", label: "the far gate", from: { x: 200, y: 200 }, to: { x: 204, y: 200 }, methods: ["walk"], cost: { kind: "distance" }, state: "open", bidirectional: true }] as unknown as EncounterFloor["links"] }

const sheetOf = (kind: string, weapons: string[]) => {
  const pick = { class: kind, species: "human", background: "soldier" } as unknown as CreationPick
  const built = createSheet(pick, autoCreate(pick))
  if ("problems" in built) assert.fail(built.problems.join("; "))
  return { ...built.sheet, weapons }
}
const fighter = sheetOf("fighter", ["longsword"])
const malakor: Point = { x: 0, y: 0 }
const START: Point = { x: 0, y: 25 }
const fear = [{ id: "frightened", source: "malakor", turns: 1 }]
const who = (id: string, name: string, position: Point, more: object = {}) => ({ id, name, type: "npc", statBlock: "bandit", side: "foe", hitPoints: 11, healthPercent: 100, position, ...more }) as unknown as TurnCharacter
const taro = (more: object = {}) => ({ id: "taro", name: "Taro", type: "pc", controlledBy: "player", sheet: fighter, hitPoints: 12, healthPercent: 100, position: START, conditions: fear, ...more }) as unknown as TurnCharacter
const lich = (more: object = {}) => who("malakor", "Malakor", malakor, more)
type Args = Parameters<typeof takeMove>[0]
const go = (on: EncounterFloor, ask: Args["ask"], more: { hero?: object; others?: TurnCharacter[]; close?: Args["close"]; dash?: boolean } = {}) =>
  takeMove({ floor: on, mover: taro(more.hero) as Args["mover"], others: (more.others ?? [lich()]) as Args["others"], ...(ask ? { ask } : {}), ...(more.close ? { close: more.close } : {}), ...(more.dash ? { dash: true } : {}) })

for (const [name, on] of [["a plain floor", floor], ["a floor with routes", routed]] as const) {
  test(`one Frightened does not go nearer to what they fear, on ${name}`, () => {
    assert.ok(go(on, { to: "malakor" }, { hero: { conditions: [] } }), "with no fear he walks up")
    assert.equal(go(on, { to: "malakor" }), undefined)
    assert.equal(go(on, undefined, { close: { target: "malakor", reach: 5 } }), undefined, "nor to strike him")
    assert.equal(go(on, { at: { x: 5, y: 15 } }), undefined, "nor to a spot nearer him")
    assert.equal(go(on, { to: "malakor", jump: "long" }), undefined, "nor by a leap")
  })

  test(`they may still back off, and go round no nearer than they stand, on ${name}`, () => {
    const back = go(on, { away: "malakor" })
    assert.ok(back && back.feet === 30 && back.at.y > 54)
    assert.ok(go(on, { to: "door" }))
    // The brazier is 40 feet from Malakor, and the straight way there passes 21 feet from him.
    const round = go(on, { to: "aside" }, { dash: true })
    assert.ok(round && round.feet > 47, JSON.stringify(round))
    assert.ok(between(round.at, floor.places[2].at) < 6)
    const way = [START, ...round.path]
    for (let leg = 1; leg < way.length; leg++)
      for (let share = 0; share <= 1; share += 0.1) {
        const at = { x: way[leg - 1].x + (way[leg].x - way[leg - 1].x) * share, y: way[leg - 1].y + (way[leg].y - way[leg - 1].y) * share }
        assert.ok(between(at, malakor) >= 24.5, `${between(at, malakor)} feet off`)
      }
  })
}

test("fear holds no one back from who is dead, gone or hidden from them, nor where its source is unknown", () => {
  for (const [why, others] of [
    ["dead", [lich({ hitPoints: 0, healthPercent: 0, dead: true })]],
    ["fled", [lich({ fled: true })]],
    ["hidden", [lich({ conditions: [{ id: "invisible" }] })]],
  ] as const)
    assert.ok(go(floor, { at: { x: 5, y: 15 } }, { others: [...others] }), why)
  assert.ok(go(floor, { to: "malakor" }, { hero: { conditions: [{ id: "frightened", turns: 1 }] } }), "no source named")
})

test("fear is no wall to an unwilling move or a teleport", () => {
  // The bandit fails its save against Command's Approach on a 1: "The target moves toward you by the shortest and most direct route."
  const wizard = taro({ id: "lyra", name: "Lyra", sheet: sheetOf("wizard", ["quarterstaff"]), position: malakor, conditions: [] })
  const bandit = who("bandit", "Bandit", START, { conditions: [{ id: "frightened", source: "lyra", turns: 1 }] })
  const cast = castSpell({ characters: [wizard, bandit] as never, casterId: "lyra", spell: spellById.get("command") as never, targets: ["bandit"], choice: "approach", d20: () => 1, roll: () => 1 })
  const told = (cast.characters as unknown as TurnCharacter[]).find((each) => each.id === "bandit") as TurnCharacter
  const ruled = ruledReading(told as never, [wizard, told] as never, floor)
  assert.ok(ruled?.move && between(ruled.move.at, malakor) <= 5.01, JSON.stringify(ruled))
  const leapt = takeTeleport({ floor, mover: taro() as Parameters<typeof takeTeleport>[0]["mover"], others: [lich()] as Parameters<typeof takeTeleport>[0]["others"], ask: { to: "malakor" }, feet: 30 })
  assert.ok(leapt && between(leapt.at, malakor) < 10)
})

test("a step pointed at and the tactics readout say it is fear", () => {
  const step = (at: Point) => stepOf({ floor, hero: taro() as unknown as Stepping, others: [lich()] as unknown as Stepping[], command: { at, how: "walk" }, fight: true })
  assert.deepEqual(step({ x: 5, y: 12 }), { ok: false, reason: "Frightened of Malakor. Cannot move closer." })
  assert.ok(step({ x: 5, y: 40 }).ok)
  const seen = fightFacts({ viewer: taro() as unknown as Aware, present: [taro(), lich()] as unknown as Aware[], floor }).targets[0]
  assert.equal(seen.verdict, "Too Frightened To Approach")
  assert.deepEqual(seen.notes, ["You are Frightened of Malakor and cannot move closer to them."])
  const preview = previewMovementAction({ floor: routed, mover: taro() as never, characters: [taro(), lich()] as never, destination: { x: 5, y: 12 } })
  assert.equal(preview.reachable, false)
})

test("an NPC is offered no way nearer to one it fears", () => {
  const reinhard = who("reinhard", "Reinhard", START, { conditions: [{ id: "frightened", source: "lyra", turns: 1 }] })
  const lyra = taro({ id: "lyra", name: "Lyra", position: malakor, conditions: [] })
  const friend = who("silas", "Silas", { x: 0, y: 32 })
  assert.deepEqual(npcWays(reinhard, [reinhard, lyra, friend], floor)?.ids, ["door", "aside", "silas"])
  assert.deepEqual(npcWays({ ...reinhard, conditions: [] } as TurnCharacter, [reinhard, lyra, friend], floor)?.ids, ["vault", "door", "aside", "lyra", "silas"])
})

test("a marked way over the floor does not carry them nearer either", () => {
  // A wall between him and Malakor with one window in it, 20 feet off.
  const walled = {
    ...floor,
    solids: [{ kind: "box", x: 0, y: 18, halfWidth: 60, halfDepth: 0.5, angle: 0, top: 12 }],
    links: [{ id: "window", kind: "window", label: "the window", from: { x: 0, y: 21 }, to: { x: 0, y: 15 }, methods: ["climb"], cost: { kind: "climb" }, state: "open", bidirectional: true }],
  } as unknown as EncounterFloor
  const there = { x: 0, y: 12 }
  assert.ok(go(walled, { at: there }, { hero: { conditions: [] } }), "with no fear he climbs through")
  assert.equal(go(walled, { at: there }), undefined)
  const look = (conditions: object[]) => previewMovementAction({ floor: walled, mover: taro({ conditions }) as never, characters: [taro({ conditions }), lich()] as never, destination: there }).reachable
  assert.equal(look([]), true)
  assert.equal(look(fear), false)
})

// What the game makes of a hero's or an NPC's words, with the model's reading of them given.
const read = (pick: object, more: object = {}, others: TurnCharacter[] = [lich()]) => {
  const hero = taro(more)
  const ports = { llm: { generateObject: async () => ({ object: { check: "none", ...pick } }), generateText: async () => ({ text: "" }) } } as unknown as GmPorts
  return createRollRequirementService(ports).readAction("Taro acts.", hero as never, { encounterInstructions: "A fight.", narrativeContext: "Malakor glares.", present: [hero, ...others], floor, encounterMode: "combat" })
}
const TOLD = { name: "Frightened", text: "Taro is Frightened of Malakor and cannot willingly move closer to them.", revise: true }

test("a hero who can only get there by facing their fear is told so, and has the turn back", async () => {
  const swing = { check: "attack", weapon: "longsword", target: "malakor" }
  assert.ok((await read(swing, { conditions: [] })).roll, "with no fear he closes and swings")
  const refused = await read(swing)
  assert.deepEqual([refused.roll, refused.ruling, refused.move], [null, TOLD, undefined])
  assert.deepEqual((await read({ check: "dash", moveTo: "malakor" })).ruling, TOLD)
  assert.deepEqual((await read({ moveTo: "malakor" })).ruling, TOLD)
})

test("beside what they fear they still fight, and may walk away", async () => {
  const beside = { position: { x: 0, y: 5 } }
  assert.ok((await read({ check: "attack", weapon: "longsword", target: "malakor" }, beside)).roll)
  const off = await read({ moveTo: "door" })
  assert.ok(off.move && off.ruling === undefined)
  // A foe on the far side of him from Malakor is no nearer to Malakor, so he goes to it and strikes.
  assert.ok((await read({ check: "attack", weapon: "longsword", target: "ghoul" }, {}, [lich(), who("ghoul", "Ghoul", { x: 0, y: 45 })])).roll)
})

test("an attack out of reach for another reason is still told as that", async () => {
  const far = await read({ check: "attack", weapon: "longsword", target: "malakor" }, { conditions: [], position: { x: 0, y: 120 } })
  assert.equal(far.ruling?.name, "Out Of Reach")
})

test("a Paladin's Aura of Courage lets them go up to it, and the ground fear bars is no cover", () => {
  // Gideon, level 14, stands 5 feet from Taro: "You and your allies have Immunity to the Frightened condition while in your Aura."
  const { sheet } = JSON.parse(readFileSync(new URL("../../../../content/settings/rules-lab/adventures/high-tier-gauntlet/characters/gideon-paladin.json", import.meta.url), "utf8"))
  const gideon = (at: Point) => taro({ id: "gideon", name: "Gideon", sheet, hitPoints: 100, position: at, conditions: [] })
  assert.ok(go(floor, { to: "malakor" }, { others: [lich(), gideon({ x: 5, y: 25 })] }))
  assert.equal(go(floor, { to: "malakor" }, { others: [lich(), gideon({ x: 5, y: 90 })] }), undefined)
  // The barred ground is no wall to hide behind on an open floor.
  const hide = (on: EncounterFloor) => takeMove({ floor: on, mover: taro() as Args["mover"], others: [lich()] as Args["others"], hide: { from: ["malakor"] } })
  assert.equal(hide(floor), undefined)
  const crate = { ...floor, solids: [{ kind: "circle", x: 0, y: 34, radius: 4, top: 8 }] } as unknown as EncounterFloor
  assert.ok((hide(crate)?.at.y ?? 0) > 37, "behind a real crate, farther off, they do hide")
})
