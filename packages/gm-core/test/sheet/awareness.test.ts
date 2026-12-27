import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { attacksOf } from "../../src/sheet/attack"
import { type Aware, fightFacts, knownTo, type TargetFacts } from "../../src/sheet/awareness"
import { takeMove } from "../../src/sheet/moves"
import { type EncounterFloor, type FloorPlanInMetres, floorFromMetres, placeCharacters } from "../../src/sheet/placement"
import type { Sheet } from "../../src/sheet/sheet"
import { FEET_PER_METRE, feetBetween } from "../../src/sheet/space"

// The Battle on the Boat, Covert Cargo: the three heroes with their own sheets and the two men with their stat blocks,
// placed by the engine on the encounter's own floor plan.

const plan = (path: string) => JSON.parse(readFileSync(new URL(`../../../stage/src/plans/${path}`, import.meta.url), "utf8"))
const content = (path: string) => JSON.parse(readFileSync(new URL(`../../../../content/settings/realm-of-myr/${path}`, import.meta.url), "utf8")) as { name: string; sheet?: Sheet; statBlock?: string }
const boat = (): EncounterFloor => floorFromMetres({ ...plan("sets/realm-of-myr-mordava-river-pier.json"), ...plan("encounters/battle-on-the-boat.json") } as FloorPlanInMetres)
const REINHARD = "npcs-1749163978757"
const SILAS = "npcs-1749181492795"
const WHO: { id: string; file: string; type: "pc" | "npc" }[] = [
  { id: "lyra", file: "adventures/covert-cargo/characters/1749159962941.json", type: "pc" },
  { id: REINHARD, file: "npcs/npcs-1749163978757.json", type: "npc" },
  { id: "thalbern", file: "adventures/covert-cargo/characters/thalbern.json", type: "pc" },
  { id: SILAS, file: "npcs/npcs-1749181492795.json", type: "npc" },
  { id: "poppen", file: "adventures/covert-cargo/characters/1749307435667.json", type: "pc" },
]
const at = (x: number, z: number) => ({ x: x * FEET_PER_METRE, y: z * FEET_PER_METRE })

function fight(change: Record<string, Partial<Aware>> = {}): { floor: EncounterFloor; cast: Aware[] } {
  const floor = boat()
  const cast = WHO.map(({ id, file, type }) => {
    const data = content(file)
    return { id, name: data.name, type, healthPercent: 100, ...(data.sheet ? { sheet: data.sheet } : {}), ...(data.statBlock ? { statBlock: data.statBlock } : {}), ...(type === "pc" ? { side: "party" as const } : {}) }
  })
  return { floor, cast: (placeCharacters(cast, floor) as Aware[]).map((c) => ({ ...c, ...change[c.id] }) as Aware) }
}
const of = (targets: readonly TargetFacts[], id: string) => targets.find((t) => t.id === id) as TargetFacts
const hero = (cast: readonly Aware[], id: string) => cast.find((c) => c.id === id) as Aware

test("a fresh turn holds all its movement, its action, its Bonus Action and its Reaction", () => {
  const { floor, cast } = fight()
  const { turn, targets } = fightFacts({ viewer: hero(cast, "lyra"), present: cast, floor })
  assert.equal(turn.hero, "Lyra")
  assert.equal(turn.left, turn.speed)
  assert.equal(turn.dashLeft, turn.speed * 2)
  assert.deepEqual([turn.actionUsed, turn.bonusUsed, turn.reactionOpen], [false, false, true])
  assert.equal(turn.concentration, undefined)
  // The two men are foes and come first, the nearer before the farther. Her friends are allies.
  assert.deepEqual(targets.map((t) => t.foe), [true, true, false, false])
  assert.ok((targets[0].feet ?? 0) <= (targets[1].feet ?? 0))
  assert.equal(of(targets, "thalbern").verdict, "Ally")
  // Shut in the cabin with both of them, she can attack either from where she stands.
  for (const id of [REINHARD, SILAS]) assert.equal(of(targets, id).tone, "ready", id)
})

test("a hero who has moved and acted is told so, with the feet still theirs", () => {
  const { floor, cast } = fight({ poppen: { position: at(2.4, 5.9), movementUsed: 25, actionUsed: true } })
  const { turn, targets } = fightFacts({ viewer: hero(cast, "poppen"), present: cast, floor })
  assert.equal(turn.left, turn.speed - 25)
  assert.equal(turn.actionUsed, true)
  const silas = of(targets, SILAS)
  assert.equal(silas.tone, "spent")
  assert.equal(silas.verdict, "Action Spent")
  assert.ok(silas.notes.includes(`You can still move ${turn.left} ft.`))
})

test("a spell on a creature names its caster, and the caster's own is theirs", () => {
  const { floor, cast } = fight({
    thalbern: { position: at(-0.3, -1.0), concentration: { spell: "hunters-mark" } as Aware["concentration"], bonusActionUsed: true },
    [REINHARD]: { spellEffects: [{ spell: "hunters-mark", by: "thalbern" }] as Aware["spellEffects"] },
  })
  const ranger = fightFacts({ viewer: hero(cast, "thalbern"), present: cast, floor })
  assert.equal(ranger.turn.concentration, "Hunter’s Mark")
  assert.equal(ranger.turn.bonusUsed, true)
  assert.deepEqual(of(ranger.targets, REINHARD).marks, [{ name: "Hunter’s Mark", kind: "spell", by: "You", mine: true }])
  const wizard = fightFacts({ viewer: hero(cast, "lyra"), present: cast, floor })
  assert.deepEqual(of(wizard.targets, REINHARD).marks, [{ name: "Hunter’s Mark", kind: "spell", by: "Thalbern", mine: false }])
})

test("a foe hidden from the party is not told of at all, and a hidden friend is", () => {
  const hiding = { conditions: [{ id: "invisible", hidden: true }] } as unknown as Partial<Aware>
  const { floor, cast } = fight({ [SILAS]: hiding, poppen: hiding })
  const lyra = hero(cast, "lyra")
  assert.equal(knownTo(lyra, hero(cast, SILAS)), false)
  assert.equal(knownTo(lyra, hero(cast, "poppen")), true)
  const { targets } = fightFacts({ viewer: lyra, present: cast, floor })
  assert.deepEqual(targets.map((t) => t.id).sort(), [REINHARD, "poppen", "thalbern"].sort())
  // Dead, or gone from the scene: neither.
  const gone = fight({ [SILAS]: { dead: true }, [REINHARD]: { fled: true } })
  assert.deepEqual(fightFacts({ viewer: hero(gone.cast, "lyra"), present: gone.cast, floor: gone.floor }).targets.map((t) => t.foe), [false, false])
})

test("with no floor, distance and odds are told and cover and routes are not", () => {
  const { cast } = fight()
  const { targets } = fightFacts({ viewer: hero(cast, "thalbern"), present: cast })
  const reinhard = of(targets, REINHARD)
  assert.ok((reinhard.feet ?? 0) > 5)
  assert.equal(reinhard.cover, undefined)
  assert.equal(reinhard.approach, undefined)
  assert.ok(reinhard.odds.length > 0)
})

test("the walk up to strike is the move the attack itself makes", () => {
  // Poppen set down at spots about the boat: whatever the lens says of reaching Silas with a blade, the engine's own
  // move bears out, with this turn's movement and then with a Dash.
  const spots: [number, number][] = [
    [4.2, 5.2],
    [-0.3, -1.0],
    [-1.4, -6.4],
  ]
  const needs = new Set<string>()
  for (const [x, z] of spots) {
    const { floor, cast } = fight({ poppen: { position: at(x, z) } })
    const viewer = hero(cast, "poppen")
    const quick = of(fightFacts({ viewer, present: cast, floor, walks: false }).targets, SILAS)
    const silas = of(fightFacts({ viewer, present: cast, floor }).targets, SILAS)
    // Asked for a first answer at once, the walk is left unread and said to be.
    assert.equal(quick.pending, true)
    assert.equal(quick.approach, undefined)
    assert.equal(silas.pending, undefined)
    assert.ok(silas.approach && !silas.approach.blocked, `a way from ${x},${z}`)
    needs.add(silas.approach.needs)
    const reach = Math.max(...attacksOf(viewer).map((a) => a.reach ?? 0))
    const args = { floor, mover: viewer as Parameters<typeof takeMove>[0]["mover"], others: cast.filter((c) => c.id !== viewer.id) as Parameters<typeof takeMove>[0]["others"], close: { target: SILAS, reach } }
    const arrives = (moved: ReturnType<typeof takeMove>) => !!moved && (feetBetween({ ...viewer, position: moved.at }, hero(cast, SILAS)) ?? 99) <= reach + 0.5
    const walked = takeMove(args)
    assert.equal(arrives(walked), silas.approach.needs === "move", `walk from ${x},${z}`)
    if (arrives(walked)) assert.equal(walked?.feet, silas.approach.feet)
    else assert.equal(arrives(takeMove({ ...args, dash: true })), silas.approach.needs === "dash", `dash from ${x},${z}`)
    // In range with his sling either way, the walk is offered only where this turn's movement covers it.
    assert.equal(silas.notes.some((note) => note.startsWith("Or walk")), silas.verdict === "In Range" && silas.approach.needs === "move")
  }
  assert.ok(needs.size >= 2, [...needs].join(" | "))
})

test("approach surfaces difficultTerrain when the movement path crosses rough ground", () => {
  const { floor, cast } = fight({ poppen: { position: at(4.2, 5.2) } })
  const poppen = hero(cast, "poppen")
  const silas = hero(cast, SILAS)
  const midX = ((poppen.position?.x ?? 0) + (silas.position?.x ?? 0)) / 2
  const midY = ((poppen.position?.y ?? 0) + (silas.position?.y ?? 0)) / 2
  const roughFloor: EncounterFloor = {
    ...floor,
    hazards: [...(floor.hazards ?? []), { id: "rubble-1", kind: "rubble", label: "Splintered timber", shape: { kind: "circle", x: midX, y: midY, radius: 10 } }],
  }
  const facts = fightFacts({ viewer: poppen, present: cast, floor: roughFloor })
  const target = of(facts.targets, SILAS)
  assert.ok(target.approach && !target.approach.blocked)
  assert.equal(target.approach.difficultTerrain, true)
})
