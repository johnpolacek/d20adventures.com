import assert from "node:assert/strict"
import test from "node:test"
import { castObjectLightSpell, extinguishMundaneSource, lightMundaneSource, setLanternHood } from "../../src/sheet/mundane-light"
import { metres } from "../../src/sheet/space"
import { emptyClock } from "../../src/sheet/time"
import { extractStoryLighting } from "../../src/story/story-lighting"

test("extractStoryLighting returns zero clock and no sources when nothing is active", () => {
  const out = extractStoryLighting({ encounterId: "enc-1", characters: [] })
  assert.equal(out.clockSeconds, 0)
  assert.deepEqual(out.sources, [])
})

test("extractStoryLighting extracts lit carried torches, dropped torches, hooded lanterns, and skips extinguished or covered objects", () => {
  let state = lightMundaneSource({
    state: undefined,
    encounterId: "catacombs",
    actorId: "hero-1",
    equipmentId: "torch",
  }).state

  state = lightMundaneSource({
    state,
    encounterId: "catacombs",
    actorId: "hero-2",
    equipmentId: "hooded-lantern",
  }).state
  state = setLanternHood(state, "light:hero-2:hooded-lantern", true).state

  state = lightMundaneSource({
    state,
    encounterId: "catacombs",
    actorId: "hero-3",
    equipmentId: "torch",
    objectId: "ground-torch",
    at: { x: 10, y: 15 },
  }).state

  state = lightMundaneSource({
    state,
    encounterId: "catacombs",
    actorId: "hero-4",
    equipmentId: "candle",
  }).state
  state = extinguishMundaneSource(state, "light:hero-4:candle").state

  // Covered Light spell object is suppressed completely.
  state = castObjectLightSpell({
    state,
    encounterId: "catacombs",
    casterId: "hero-1",
    spellId: "light",
    objectName: "pebble",
    nowSeconds: 100,
  }).state
  state = {
    objects: state.objects.map((o) => (o.sourceId === "light" ? { ...o, covered: true } : o)),
  }

  const out = extractStoryLighting({
    clock: { ...emptyClock(), seconds: 3600 },
    worldObjects: state,
    encounterId: "catacombs",
    characters: [
      { id: "hero-1", position: { x: 5, y: 10 } },
      { id: "hero-2", position: { x: 0, y: 0 } },
    ],
  })

  assert.equal(out.clockSeconds, 3600)
  assert.equal(out.sources.length, 3)

  const torch = out.sources.find((s) => s.id === "light:hero-1:torch")
  assert.ok(torch)
  assert.equal(torch.kind, "torch")
  assert.equal(torch.carrierId, "hero-1")
  assert.equal(torch.handProp, "torch")
  assert.equal(torch.brightMeters, metres(20))
  assert.equal(torch.dimMeters, metres(40))

  const hooded = out.sources.find((s) => s.id === "light:hero-2:hooded-lantern")
  assert.ok(hooded)
  assert.equal(hooded.kind, "lantern")
  assert.equal(hooded.dimmed, true)
  assert.equal(hooded.brightMeters, 0)
  assert.equal(hooded.dimMeters, metres(5))
  assert.equal(hooded.handProp, undefined)

  const ground = out.sources.find((s) => s.id === "ground-torch")
  assert.ok(ground)
  assert.equal(ground.carrierId, undefined)
  assert.deepEqual(ground.atMeters, [metres(10), 0.45, metres(15)])
})

test("extractStoryLighting reads Light, Daylight, Darkness, flame spells, Sun Blade, and deduplicates object-targeted spells", () => {
  const { state } = castObjectLightSpell({
    state: undefined,
    encounterId: "ruins",
    casterId: "cleric",
    spellId: "light",
    objectName: "mace",
    nowSeconds: 60,
  })

  const out = extractStoryLighting({
    clock: { seconds: 120 },
    worldObjects: state,
    encounterId: "ruins",
    characters: [
      {
        id: "cleric",
        position: { x: 5, y: 5 },
        spellEffects: [
          { spell: "light", by: "cleric" }, // duplicated by worldObject above -> deduplicated
          { spell: "daylight", by: "cleric", at: { x: 20, y: 10 }, amount: 3 },
        ],
      },
      {
        id: "warlock",
        position: { x: -10, y: 0 },
        spellEffects: [{ spell: "darkness", by: "warlock", amount: 2 }],
      },
      {
        id: "paladin",
        position: { x: 0, y: 0 },
        sheet: { items: [{ id: "sun-blade", attuned: true }] },
      },
    ],
  })

  assert.equal(out.sources.filter((s) => s.kind === "light-spell").length, 1, "should not duplicate cleric's Light")

  const daylight = out.sources.find((s) => s.id === "spell:daylight:cleric")
  assert.ok(daylight)
  assert.equal(daylight.kind, "daylight")
  assert.equal(daylight.sunlight, true)
  assert.equal(daylight.carrierId, undefined, "placed Daylight stays at floor coordinates")
  assert.deepEqual(daylight.atMeters, [metres(20), 0.45, metres(10)])

  const darkness = out.sources.find((s) => s.id === "spell:darkness:warlock")
  assert.ok(darkness)
  assert.equal(darkness.kind, "darkness")
  assert.equal(darkness.spellLevel, 2)

  const sunBlade = out.sources.find((s) => s.id === "item:sun-blade:paladin")
  assert.ok(sunBlade)
  assert.equal(sunBlade.kind, "daylight")
  assert.equal(sunBlade.sunlight, true)
})

test("extractStoryLighting skips expired spell effects and burned-out light objects", () => {
  const { state } = lightMundaneSource({
    state: undefined,
    encounterId: "cellar",
    actorId: "hero",
    equipmentId: "torch",
  })
  const burnedOut = { objects: state.objects.map((o) => ({ ...o, burnSecondsLeft: 0 })) }

  const out = extractStoryLighting({
    clock: { seconds: 7200 },
    worldObjects: burnedOut,
    encounterId: "cellar",
    characters: [
      {
        id: "hero",
        spellEffects: [{ spell: "light", by: "hero", expiresAtSeconds: 3600 }],
      },
    ],
  })

  assert.deepEqual(out.sources, [])
})

test("one staged with a lit lantern carries its light until they fall or leave", () => {
  const lit = (over: object) => extractStoryLighting({ encounterId: "pier", lanterns: ["sergeant"], characters: [{ id: "sergeant", position: { x: 0, y: 0 }, ...over }, { id: "thug", position: { x: 5, y: 0 } }] }).sources
  assert.deepEqual(lit({}).map(({ carrierId, kind, handProp }) => [carrierId, kind, handProp]), [["sergeant", "candle", "lantern"]])
  assert.deepEqual([lit({ dead: true }), lit({ fled: true })], [[], []])
})
