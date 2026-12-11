import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { describe, it } from "node:test"
import { hasCondition } from "../../src/sheet/conditions"
import { damageProp, dropBrazier } from "../../src/sheet/destructible-props"
import { ignite, isBurning } from "../../src/sheet/environmental-hazards"
import { type EncounterHazards, emptyHazardState } from "../../src/sheet/hazards-state"
import { takeMove } from "../../src/sheet/moves"
import { type EncounterFloor, floorFromMetres, standingWords } from "../../src/sheet/placement"
import type { Sheet } from "../../src/sheet/sheet"
import { FEET_PER_METRE, type SetHazard } from "../../src/sheet/space"
import { areasWalked, roundTurns } from "../../src/sheet/spell-rounds"
import {
  activeSurfaces,
  addSurface,
  resolveSurfacesAtRoundEnd,
  resolveSurfacesOnMove,
  type SurfaceActor,
  surfaceFogBlocked,
  triggerSurfaceReaction,
} from "../../src/sheet/surface-reactions"
import { throwFlask } from "../../src/sheet/throwing"

const falls = (...values: number[]) => {
  let i = 0
  return () => {
    const v = values[i++]
    if (v === undefined) throw new Error("No die left to roll.")
    return v
  }
}

function makeHero(id = "hero", name = "Branka", position = { x: 0, y: 0 }, extra: Partial<SurfaceActor> = {}): SurfaceActor {
  const sheet: Sheet = {
    species: "human",
    background: "acolyte",
    class: "fighter",
    level: 3,
    abilityScores: { str: 16, dex: 10, con: 14, int: 10, wis: 12, cha: 10 },
    classSkills: ["athletics"],
    weapons: ["longsword"],
  }
  return { id, name, type: "pc", sheet, hitPoints: 28, position, ...extra }
}

function makeNpc(id: string, name: string, hp: number, position: { x: number; y: number; z?: number }, extra: Partial<SurfaceActor> = {}): SurfaceActor {
  return { id, name, type: "npc", statBlock: "tough", hitPoints: hp, position, ...extra }
}

function makeFloor(overrides: Partial<EncounterFloor> = {}): EncounterFloor {
  return {
    solids: [],
    doors: [],
    places: [
      { id: "west", label: "the west wall", at: { x: 0, y: 0 } },
      { id: "east", label: "the east door", at: { x: 30, y: 0 } },
    ],
    cast: [],
    party: [],
    spare: [],
    ...overrides,
  }
}

describe("Set Hazards extracted from 3D sets & floor plans", () => {
  it("extracts typed fire, ice, and rubble hazards across Myr set plans and converts metres to feet", () => {
    const loadPlan = (name: string) =>
      JSON.parse(readFileSync(`../stage/src/plans/sets/realm-of-myr-${name}.json`, "utf8"))

    const inn = loadPlan("dragonbone-inn")
    assert.ok(inn.hazards?.some((h: any) => h.kind === "fire" && h.label.includes("hearth")))

    const gate = loadPlan("kordavos-south-gate")
    assert.ok(gate.hazards?.some((h: any) => h.kind === "fire" && h.label.includes("brazier")))

    const sealed = loadPlan("catacombs-sealed-door")
    assert.ok(sealed.hazards?.some((h: any) => h.kind === "ice"))

    const docks = loadPlan("kordavos-docks-wrecked")
    assert.ok(docks.hazards?.some((h: any) => h.kind === "rubble"))

    const stones = loadPlan("old-standing-stones")
    assert.ok(stones.hazards?.some((h: any) => h.kind === "rubble"))

    // Verify metre -> feet conversion in floorFromMetres
    const floor = floorFromMetres({
      solids: [],
      doors: [],
      places: [],
      hazards: [
        { id: "h-fire", kind: "fire", label: "burning brazier", shape: "circle", x: 2, z: -1, r: 1 },
        { id: "h-ice", kind: "ice", label: "frost-slick stone", shape: "rect", x: 0, z: 3, hw: 2, hd: 1.5, ry: 0.5 },
      ],
      cast: [],
      party: [],
      spare: [],
    })
    assert.equal(floor.hazards?.length, 2)
    const [fire, ice] = floor.hazards!
    assert.equal(fire.shape.kind, "circle")
    assert.ok(Math.abs(fire.shape.x - 2 * FEET_PER_METRE) < 1e-4)
    assert.ok(Math.abs(fire.shape.y - -FEET_PER_METRE) < 1e-4)
    assert.ok(Math.abs(fire.shape.radius - FEET_PER_METRE) < 1e-4)
    assert.equal(ice.shape.kind, "rect")
    assert.ok(Math.abs(ice.shape.halfWidth - 2 * FEET_PER_METRE) < 1e-4)
    assert.equal(ice.shape.turn, 0.5)
  })

  it("treats rubble and ice set hazards as Difficult Terrain in takeMove (flying ignores them)", () => {
    const rubble: SetHazard = {
      id: "rubble-1",
      kind: "rubble",
      label: "fallen stone rubble",
      shape: { kind: "rect", x: 15, y: 0, halfWidth: 5, halfDepth: 10, turn: 0 },
    }
    const floor = makeFloor({ hazards: [rubble] })
    const hero = makeHero("hero", "Branka", { x: 0, y: 0 })

    // 10 ft clear + 10 ft rubble (costs 20 ft) = 30 ft budget -> stops at x=20 instead of x=30
    const moved = takeMove({ floor, mover: hero, others: [], ask: { to: "east" } })
    assert.ok(moved)
    assert.equal(Math.round(moved.at.x), 20)
    assert.equal(moved.feet, 30)

    // Flying creature at z=15 flies straight over rubble without paying Difficult Terrain (3D dist to (30,0,0) = 33.54 ft -> x ≈ 27 vs grounded x = 20)
    const flyer = makeHero("flyer", "Branka", { x: 0, y: 0, z: 15 } as any)
    const flew = takeMove({ floor, mover: flyer, others: [], ask: { to: "east" } })
    assert.ok(flew)
    assert.ok(flew.at.x > 25, `Flyer should bypass rubble Difficult Terrain, got x=${flew.at.x}`)
  })

  it("forces DEX save vs Prone when entering or Dashing across ice set hazards", () => {
    const ice: SetHazard = {
      id: "ice-1",
      kind: "ice",
      label: "frost-slick stone",
      shape: { kind: "rect", x: 15, y: 0, halfWidth: 10, halfDepth: 10, turn: 0 },
    }
    const floor = makeFloor({ hazards: [ice] })
    const hero = makeHero("hero", "Branka", { x: 0, y: 0 })

    // Entering ice with d20=4 (fail DC 12) -> falls Prone!
    const slipped = areasWalked({
      characters: [hero],
      moverId: "hero",
      from: { x: 0, y: 0 },
      to: { x: 12, y: 0 },
      floor,
      d20: falls(4),
      roll: falls(),
    })
    assert.equal(hasCondition(slipped.characters[0], "prone"), true)
    assert.ok(slipped.facts.some((f) => f.includes("slips on frost-slick stone") && f.includes("Prone")))

    // Moving cautiously inside ice (already started on ice, not dashing) -> no extra save
    const cautious = resolveSurfacesOnMove({
      characters: [makeHero("hero", "Branka", { x: 10, y: 0 })],
      moverId: "hero",
      from: { x: 10, y: 0 },
      to: { x: 14, y: 0 },
      floor,
      dash: false,
      d20: falls(),
      roll: falls(),
    })
    assert.equal(cautious.saves.length, 0)

    // Dashing inside ice -> forces DEX save! (d20=15 succeeds DC 12 -> keeps balance)
    const dashed = resolveSurfacesOnMove({
      characters: [makeHero("hero", "Branka", { x: 10, y: 0 })],
      moverId: "hero",
      from: { x: 10, y: 0 },
      to: { x: 18, y: 0 },
      floor,
      dash: true,
      d20: falls(15),
      roll: falls(),
    })
    assert.equal(dashed.saves.length, 1)
    assert.equal(hasCondition(dashed.characters[0], "prone"), false)
  })

  it("deals Fire damage and ignites Burning on fire set hazard entry and round end", () => {
    const fire: SetHazard = {
      id: "brazier-1",
      kind: "fire",
      label: "burning brazier",
      shape: { kind: "circle", x: 10, y: 0, radius: 5 },
    }
    const floor = makeFloor({ hazards: [fire] })
    const hero = makeHero("hero", "Branka", { x: 0, y: 0 })

    // Step into burning brazier: fails DC 12 DEX save (d20=5), rolls 4 Fire -> takes 4 Fire & starts Burning
    const entered = areasWalked({
      characters: [hero],
      moverId: "hero",
      from: { x: 0, y: 0 },
      to: { x: 10, y: 0 },
      floor,
      d20: falls(5),
      roll: falls(4),
    })
    assert.equal(entered.characters[0].hitPoints, 24)
    assert.equal(isBurning(entered.characters[0]), true)

    // Standing in fire at round end (fresh turn without surface entry mark): succeeds DC 12 DEX save (d20=15), rolls 6 -> half = 3 Fire
    const npcInFire = makeNpc("bandit", "Bandit", 20, { x: 10, y: 0 })
    const ended = roundTurns({
      characters: [npcInFire],
      floor,
      d20: falls(15),
      roll: falls(6),
    })
    assert.equal(ended.characters[0].hitPoints, 17)
    assert.equal(isBurning(ended.characters[0]), false)
  })

  it("skirts static fire fixtures during voluntary takeMove to a brazier place, while forced movement still burns", () => {
    const brazier: SetHazard = {
      id: "brazier",
      kind: "fire",
      label: "burning brazier",
      shape: { kind: "circle", x: 12.8, y: 38.06, radius: 3.28 },
    }
    // Place anchor sits inside the fire radius (as in kordavos-south-gate)
    const floor = makeFloor({
      solids: [{ kind: "circle", x: 12.8, y: 38.06, radius: 1.97 }],
      places: [
        { id: "brazier", label: "the brazier", at: { x: 12.8, y: 40.68 } },
        { id: "cart", label: "the handcart", at: { x: 16.4, y: 43.6 } },
      ],
      hazards: [brazier],
    })
    const hero = makeHero("hero", "Branka", { x: 2.6, y: 48 })

    // Voluntary walk to "brazier" stops safely just outside the fire radius
    const moved = takeMove({ floor, mover: hero, others: [], ask: { to: "brazier" } })
    assert.ok(moved)
    let cur = hero
    for (const step of moved.path) {
      const walked = areasWalked({
        characters: [cur],
        moverId: "hero",
        from: cur.position!,
        to: step,
        floor,
        d20: falls(1),
        roll: falls(6),
      })
      assert.equal(walked.saves.length, 0, `Expected no fire save walking beside brazier, got: ${walked.facts.join("; ")}`)
      cur = walked.characters[0]
    }
    assert.equal(cur.hitPoints, 28)
    assert.equal(isBurning(cur), false)

    // Walking past the brazier from the north side to the south side routes around the fire halo
    const northHero = makeHero("north", "Branka", { x: 12.8, y: 30 })
    const past = takeMove({ floor, mover: northHero, others: [], ask: { to: "cart" } })
    assert.ok(past)
    let curPast = northHero
    for (const step of past.path) {
      const walked = areasWalked({
        characters: [curPast],
        moverId: "north",
        from: curPast.position!,
        to: step,
        floor,
        d20: falls(1),
        roll: falls(6),
      })
      assert.equal(walked.saves.length, 0, `Expected route around brazier to avoid fire, got: ${walked.facts.join("; ")}`)
      curPast = walked.characters[0]
    }
    assert.equal(curPast.hitPoints, 28)
    assert.equal(isBurning(curPast), false)
  })
})

describe("Reactive Surfaces Engine — Elemental Reaction Pairs", () => {
  it("Fire + Grease / Oil / Web ignites the entire connected flammable network, flares creatures, and consumes Web spell", () => {
    const caster = makeHero("lyra", "Lyra", { x: -20, y: 0 }, {
      concentration: { spell: "web" },
      spellEffects: [{ spell: "web", by: "lyra", at: { x: 24, y: 0 }, turns: 10 }],
    })
    const victim1 = makeNpc("bandit-1", "Bandit 1", 25, { x: 0, y: 0 })
    const victim2 = makeNpc("bandit-2", "Bandit 2", 25, { x: 24, y: 0 }) // standing inside connected Web!
    const dryNpc = makeNpc("bandit-3", "Bandit 3", 25, { x: 60, y: 0 })

    const state = {
      ...emptyHazardState(),
      surfaces: [
        {
          id: "oil-1",
          encounterId: "enc",
          kind: "oil" as const,
          shape: { kind: "circle" as const, x: 0, y: 0, radius: 8 },
          label: "oil slick",
          source: "prop" as const,
        },
        {
          id: "grease-1",
          encounterId: "enc",
          kind: "grease" as const,
          shape: { kind: "circle" as const, x: 12, y: 0, radius: 8 }, // overlaps oil-1 AND Web at x=24 (20ft cube = x∈[14,34])!
          label: "grease puddle",
          source: "reaction" as const,
        },
      ],
    }

    // Fire hits oil-1 at (0,0) -> chains across oil-1 -> grease-1 -> Web at (24,0)!
    // victim1 fails DEX save (d20=3, 2d4=3+4=7 -> 7 Fire + Burning)
    // victim2 succeeds DEX save (d20=17, 2d4=4+2=6 -> half 3 Fire, not Burning)
    const res = triggerSurfaceReaction({
      encounterId: "enc",
      element: "fire",
      area: { kind: "circle", x: 0, y: 0, radius: 5 },
      dc: 12,
      by: "lyra",
      characters: [caster, victim1, victim2, dryNpc],
      state,
      d20: falls(3, 17),
      roll: falls(3, 4, 4, 2),
    })

    assert.equal(res.reactions.length, 1)
    assert.equal(res.reactions[0].kind, "ignite")
    assert.equal(res.reactions[0].sourceIds.length, 3) // oil-1, grease-1, spell:web:lyra
    assert.equal(res.reactions[0].createdIds.length, 3)
    assert.equal(res.state.surfaces?.every((s) => s.kind === "fire" && s.roundsLeft === 2), true)

    // Web spell effect was burned away from Lyra!
    const lyraAfter = res.characters.find((c) => c.id === "lyra")!
    assert.equal(lyraAfter.spellEffects?.length ?? 0, 0)

    const b1 = res.characters.find((c) => c.id === "bandit-1")!
    const b2 = res.characters.find((c) => c.id === "bandit-2")!
    const b3 = res.characters.find((c) => c.id === "bandit-3")!
    assert.equal(b1.hitPoints, 18) // 25 - 7
    assert.equal(isBurning(b1), true)
    assert.equal(b2.hitPoints, 22) // 25 - 3
    assert.equal(isBurning(b2), false)
    assert.equal(b3.hitPoints, 25) // untouched
  })

  it("Cold + Water freezes Floor.water into walkable ice and forces DEX save vs Prone", () => {
    const riverRing = [
      { x: 10, y: -20 },
      { x: 20, y: -20 },
      { x: 20, y: 20 },
      { x: 10, y: 20 },
    ]
    const floor = makeFloor({ water: [riverRing] })
    const swimmer = makeNpc("bandit", "Bandit", 20, { x: 15, y: 0 })
    const walker = makeHero("hero", "Branka", { x: 0, y: 0 })

    // Before freezing, walker stops at river edge (x ≈ 9.9) instead of walking into water
    const blocked = takeMove({ floor, mover: walker, others: [], ask: { to: "east" } })
    assert.ok(blocked)
    assert.ok(blocked.at.x < 10.5)

    // Cold spell freezes river segment [10..20] around (15, 0) radius 7
    const frozen = triggerSurfaceReaction({
      encounterId: "enc",
      element: "cold",
      area: { kind: "circle", x: 15, y: 0, radius: 7 },
      dc: 12,
      characters: [walker, swimmer],
      floor,
      d20: falls(4), // swimmer fails DEX save -> Prone!
      roll: falls(),
    })

    assert.equal(frozen.reactions[0].kind, "freeze")
    assert.ok(frozen.state.surfaces?.some((s) => s.kind === "ice"))
    assert.equal(hasCondition(frozen.characters.find((c) => c.id === "bandit")!, "prone"), true)

    // Now walker can walk across the frozen river on foot (with ice Difficult Terrain cost)!
    const crossed = takeMove({
      floor,
      mover: walker,
      others: [],
      ask: { to: "east" },
      hazards: frozen.state,
      encounterId: "enc",
    })
    assert.ok(crossed)
    assert.ok(crossed.at.x > 16, `Expected walker to cross frozen river past x=16, got x=${crossed.at.x}`)
  })

  it("Fire + Ice melts ice back into water and intense fire emits obscuring steam", () => {
    const setIce: SetHazard = {
      id: "frost-floor",
      kind: "ice",
      label: "frost-slick stone",
      shape: { kind: "circle", x: 10, y: 0, radius: 6 },
    }
    const floor = makeFloor({ hazards: [setIce] })
    const hero = makeHero("hero", "Branka", { x: 0, y: 0 })

    const melted = triggerSurfaceReaction({
      encounterId: "enc",
      element: "fire",
      area: { kind: "circle", x: 10, y: 0, radius: 6 },
      intense: true,
      characters: [hero],
      floor,
      d20: falls(),
      roll: falls(),
    })

    assert.equal(melted.reactions[0].kind, "melt")
    const live = activeSurfaces({ floor, characters: [hero], state: melted.state, encounterId: "enc" })
    assert.equal(live.some((s) => s.kind === "ice"), false) // set ice suppressed!
    assert.equal(live.some((s) => s.kind === "water"), true)
    assert.equal(live.some((s) => s.kind === "steam" && s.obscures === "heavy"), true)
    assert.equal(surfaceFogBlocked(live, { x: 0, y: 0 }, { x: 20, y: 0 }), true)
  })

  it("Lightning + Water conducts across the entire connected water body without hitting dry creatures", () => {
    const state = {
      ...emptyHazardState(),
      surfaces: [
        {
          id: "w1",
          encounterId: "enc",
          kind: "water" as const,
          shape: { kind: "circle" as const, x: 0, y: 0, radius: 6 },
          label: "water puddle",
          source: "reaction" as const,
        },
        {
          id: "w2",
          encounterId: "enc",
          kind: "water" as const,
          shape: { kind: "circle" as const, x: 10, y: 0, radius: 6 }, // overlaps w1!
          label: "water puddle",
          source: "reaction" as const,
        },
      ],
    }
    const wetA = makeNpc("a", "Goblin A", 20, { x: 0, y: 0 })
    const wetB = makeNpc("b", "Goblin B", 20, { x: 14, y: 0 }) // in connected w2!
    const dryC = makeNpc("c", "Goblin C", 20, { x: 40, y: 0 })
    const flyerD = makeNpc("d", "Harpy", 20, { x: 10, y: 0, z: 10 }) // flying above water!

    // Lightning strikes w1 at (0,0) -> conducts to w2 -> hits both Goblin A (fails: 2d6=5+4=9) and Goblin B (succeeds: 2d6=6+2=8 -> half 4)
    const zapped = triggerSurfaceReaction({
      encounterId: "enc",
      element: "lightning",
      area: { kind: "circle", x: 0, y: 0, radius: 3 },
      dc: 13,
      characters: [wetA, wetB, dryC, flyerD],
      state,
      d20: falls(4, 18),
      roll: falls(5, 4, 6, 2),
    })

    assert.equal(zapped.reactions[0].kind, "conduct")
    assert.deepEqual(zapped.reactions[0].affectedActors, ["a", "b"])
    assert.equal(zapped.characters.find((c) => c.id === "a")?.hitPoints, 11)
    assert.equal(zapped.characters.find((c) => c.id === "b")?.hitPoints, 16)
    assert.equal(zapped.characters.find((c) => c.id === "c")?.hitPoints, 20)
    assert.equal(zapped.characters.find((c) => c.id === "d")?.hitPoints, 20)
  })

  it("Water / Cold + Fire douses non-permanent fires into steam and extinguishes Burning while preserving permanent hearths", () => {
    const hearth: SetHazard = {
      id: "hearth",
      kind: "fire",
      label: "blazing hearth",
      shape: { kind: "rect", x: 0, y: 0, halfWidth: 3, halfDepth: 2, turn: 0 },
    }
    const floor = makeFloor({ hazards: [hearth] })
    const burningHero = ignite(makeHero("hero", "Branka", { x: 20, y: 0 })).character
    const state = {
      ...emptyHazardState(),
      surfaces: [
        {
          id: "temp-fire",
          encounterId: "enc",
          kind: "fire" as const,
          shape: { kind: "circle" as const, x: 20, y: 0, radius: 6 },
          label: "burning oil slick",
          source: "reaction" as const,
          roundsLeft: 2,
        },
      ],
    }

    // Douse the whole area (covering both permanent hearth at x=0 and temporary fire at x=20)
    const doused = triggerSurfaceReaction({
      encounterId: "enc",
      element: "water",
      area: { kind: "circle", x: 10, y: 0, radius: 20 },
      characters: [burningHero],
      floor,
      state,
      d20: falls(),
      roll: falls(),
    })

    assert.equal(doused.reactions[0].kind, "douse")
    const live = activeSurfaces({ floor, characters: doused.characters, state: doused.state, encounterId: "enc" })
    // Permanent stone hearth still burns, temporary fire became steam!
    assert.equal(live.some((s) => s.id === "set:hearth" && s.kind === "fire"), true)
    assert.equal(live.some((s) => s.id === "temp-fire"), false)
    assert.equal(live.some((s) => s.kind === "steam" && s.obscures === "heavy"), true)
    assert.equal(isBurning(doused.characters[0]), false)
  })
})

describe("Chain Reactions, Destructible Props, Thrown Flasks, Cycle Guard & standingWords", () => {
  it("full chain: smash oil barrel -> drop brazier ignites entire oil slick -> water barrel douses fire into steam -> round decay", () => {
    const encounter: EncounterHazards = {
      props: [
        { id: "oil-barrel", label: "Oil Barrel", kind: "barrel", contents: "oil", position: { x: 10, y: 0 }, hitPoints: 5 },
        { id: "brazier", label: "Hanging Brazier", kind: "brazier", position: { x: 18, y: 0 } },
        { id: "water-barrel", label: "Rainwater Cask", kind: "barrel", contents: "water", position: { x: 12, y: 0 }, hitPoints: 5 },
      ],
    }
    const hero = makeHero("hero", "Branka", { x: -20, y: 0 })
    const banditEdge = makeNpc("bandit-edge", "Bandit", 32, { x: 5, y: 0 })

    // Step 1: Smash oil barrel with slashing weapon -> spills oil slick at (10,0) r=10, no explosion yet!
    const step1 = damageProp({
      encounterId: "enc",
      encounter,
      propId: "oil-barrel",
      damage: 8,
      damageType: "slashing",
      characters: [hero, banditEdge],
      actorId: "hero",
      d20: falls(),
      roll: falls(),
    })
    assert.equal(step1.destroyed, true)
    assert.equal(step1.state.surfaces?.length, 1)
    assert.equal(step1.state.surfaces?.[0].kind, "oil")
    assert.equal(step1.characters.find((c) => c.id === "bandit-edge")?.hitPoints, 32)

    // Step 2: Drop hanging brazier at (18,0) r=10 -> overlaps oil slick at (10,0) r=10 -> ignites ENTIRE slick, flaring bandit-edge at x=5!
    // Brazier rolls 2d6 blast (unused on bandit-edge since dist=13 > 10.5), then addSurface fire triggers ignite flare on bandit-edge (d20=3 fail, 2d4=4+3=7 Fire + Burning)!
    const step2 = dropBrazier({
      encounterId: "enc",
      encounter,
      state: step1.state,
      propId: "brazier",
      characters: step1.characters,
      actorId: "hero",
      d20: falls(3),
      roll: falls(3, 4, 4, 3),
    })
    assert.equal(step2.destroyed, true)
    assert.ok(step2.state.surfaces?.every((s) => s.kind === "fire"))
    const burntBandit = step2.characters.find((c) => c.id === "bandit-edge")!
    assert.equal(burntBandit.hitPoints, 25) // 32 - 7
    assert.equal(isBurning(burntBandit), true)

    // Step 3: Smash rainwater cask at (12,0) r=10 -> spills water overlapping both burning surfaces -> douses them into steam & extinguishes bandit!
    const step3 = damageProp({
      encounterId: "enc",
      encounter,
      state: step2.state,
      propId: "water-barrel",
      damage: 8,
      damageType: "bludgeoning",
      characters: step2.characters,
      actorId: "hero",
      d20: falls(),
      roll: falls(),
    })
    assert.equal(step3.state.surfaces?.some((s) => s.kind === "fire"), false)
    assert.equal(step3.state.surfaces?.some((s) => s.kind === "steam"), true)
    assert.equal(isBurning(step3.characters.find((c) => c.id === "bandit-edge")!), false)

    // Step 4: Advance 2 rounds -> steam (roundsLeft: 2) dissipates cleanly!
    const r1 = resolveSurfacesAtRoundEnd({ characters: step3.characters, state: step3.state, encounterId: "enc", d20: falls(), roll: falls() })
    assert.equal(r1.state.surfaces?.some((s) => s.kind === "steam"), true)
    const r2 = resolveSurfacesAtRoundEnd({ characters: r1.characters, state: r1.state, encounterId: "enc", d20: falls(), roll: falls() })
    assert.equal(r2.state.surfaces?.some((s) => s.kind === "steam"), false)
    assert.ok(r2.facts.some((f) => f.includes("dissipates")))
  })

  it("smashing an oil barrel next to a set brazier fire hazard immediately triggers ignition", () => {
    const setBrazier: SetHazard = {
      id: "brazier",
      kind: "fire",
      label: "burning brazier",
      shape: { kind: "circle", x: 15, y: 0, radius: 3.5 },
    }
    const floor = makeFloor({ hazards: [setBrazier] })
    const encounter: EncounterHazards = {
      props: [{ id: "oil-1", label: "Oil Barrel", kind: "barrel", contents: "oil", position: { x: 10, y: 0 }, hitPoints: 5 }],
    }
    const bandit = makeNpc("bandit", "Bandit", 25, { x: 8, y: 0 })

    const res = damageProp({
      encounterId: "enc",
      encounter,
      propId: "oil-1",
      damage: 8,
      damageType: "slashing",
      characters: [bandit],
      floor,
      d20: falls(4), // fails DEX save against oil flare
      roll: falls(3, 3), // 6 Fire
    })
    assert.equal(res.state.surfaces?.[0].kind, "fire")
    assert.equal(res.characters[0].hitPoints, 19)
    assert.equal(isBurning(res.characters[0]), true)
  })

  it("Burning creature walking into an oil slick and thrown flasks trigger reactive surfaces", () => {
    const hero = makeHero("hero", "Branka", { x: 0, y: 0 })
    const bandit = makeNpc("bandit", "Bandit", 30, { x: 10, y: 0 })

    // Throw Oil flask at Bandit -> leaves oil slick on ground
    const oiled = throwFlask({
      characters: [hero, bandit],
      throwerId: "hero",
      targetId: "bandit",
      flask: "oil",
      hazards: emptyHazardState(),
      encounterId: "enc",
      d20: falls(3), // bandit fails save
      roll: falls(),
    })
    assert.equal(oiled.oiled, true)
    assert.equal(oiled.hazards?.surfaces?.[0].kind, "oil")

    // Burning runner moves into the oil slick -> ignites it immediately!
    const burningRunner = ignite(makeNpc("runner", "Torchbearer", 30, { x: 0, y: 0 })).character
    const moved = resolveSurfacesOnMove({
      characters: [burningRunner, oiled.characters[1]],
      moverId: "runner",
      from: { x: 0, y: 0 },
      to: { x: 8, y: 0 },
      state: oiled.hazards,
      encounterId: "enc",
      d20: falls(16, 4), // runner succeeds (half), bandit fails (full + oil +5 bonus!)
      roll: falls(2, 2, 3, 3),
    })
    assert.equal(moved.state.surfaces?.[0].kind, "fire")
    assert.ok(moved.facts.some((f) => f.includes("Flames roar")))
  })

  it("terminates deterministically with cycle guard on overlapping oil + ice + fire + water", () => {
    const hero = makeHero("hero", "Branka", { x: 0, y: 0 })
    const state = {
      ...emptyHazardState(),
      surfaces: [
        { id: "s-oil", encounterId: "enc", kind: "oil" as const, shape: { kind: "circle" as const, x: 0, y: 0, radius: 10 }, label: "oil", source: "prop" as const },
        { id: "s-ice", encounterId: "enc", kind: "ice" as const, shape: { kind: "circle" as const, x: 5, y: 0, radius: 10 }, label: "ice", source: "reaction" as const },
        { id: "s-water", encounterId: "enc", kind: "water" as const, shape: { kind: "circle" as const, x: 10, y: 0, radius: 10 }, label: "water", source: "reaction" as const },
      ],
    }

    // Fire ignites oil -> secondary fire melts overlapping ice -> terminates cleanly without infinite loop or double-hitting Branka
    const res = triggerSurfaceReaction({
      encounterId: "enc",
      element: "fire",
      area: { kind: "circle", x: 0, y: 0, radius: 10 },
      intense: true,
      characters: [hero],
      state,
      d20: falls(15), // only ONE flare save for Branka!
      roll: falls(2, 2),
    })
    assert.equal(res.saves.length, 1)
    assert.ok(res.reactions.some((r) => r.kind === "ignite"))
    assert.ok(res.reactions.some((r) => r.kind === "melt"))
    assert.ok(res.reactions.length <= 4)
  })

  it("surfaces nearby set hazards and active reactive surfaces in standingWords without inventing geometry", () => {
    const hearth: SetHazard = {
      id: "hearth",
      kind: "fire",
      label: "blazing hearth",
      shape: { kind: "circle", x: 10, y: 0, radius: 4 },
    }
    const floor = makeFloor({ hazards: [hearth] })
    const branka = makeHero("hero", "Branka", { x: 0, y: 0 })
    const bandit = makeNpc("bandit", "Bandit", 20, { x: 20, y: 0 })

    const spilled = addSurface({
      encounterId: "enc",
      kind: "oil",
      shape: { kind: "circle", x: 20, y: 0, radius: 5 },
      label: "spilled oil slick",
      source: "prop",
      characters: [branka, bandit],
      floor,
      d20: falls(),
      roll: falls(),
    })

    const words = standingWords([branka, bandit], floor, { hazards: spilled.state, encounterId: "enc" }) ?? ""
    assert.match(words, /Ground hazards and active surfaces/)
    assert.match(words, /blazing hearth: fire hazard/)
    assert.match(words, /10 ft from Branka/)
    assert.match(words, /spilled oil slick: flammable oil slick \(Bandit standing in it\)/)

    // Floor with no hazards or surfaces produces no ground-hazards block
    const plainWords = standingWords([branka, bandit], makeFloor()) ?? ""
    assert.doesNotMatch(plainWords, /Ground hazards and active surfaces/)
  })
})
