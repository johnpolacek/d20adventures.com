import assert from "node:assert/strict"
import { test } from "node:test"
import "../../src/sheet/spells"
import {
  castObjectLightSpell,
  dropLightObject,
  extinguishMundaneSource,
  lightMundaneSource,
  pickupLightObject,
  setLanternHood,
} from "../../src/sheet/mundane-light"
import { canSee, canSeeEthereal, lightAt, obscurementBetween, seesInvisible, type SightCreature } from "../../src/sheet/sight"
import { advanceWorldObjectsTime, emptyWorldObjects, setWorldObjectCovered } from "../../src/sheet/world-objects"

const human = (id: string, x: number, y = 0, extra: Partial<SightCreature> = {}): SightCreature => ({
  id,
  name: id,
  type: "npc",
  statBlock: "commoner",
  position: { x, y },
  ...extra,
})

test("mundane Torch, Hooded Lantern (open & lowered), and Bullseye Lantern cone integrate with lightAt", () => {
  const lyra = human("lyra", 0, 0)
  let state = emptyWorldObjects()

  // Torch: 20 ft Bright, 20 ft Dim beyond (40 ft total), 1 hr burn.
  const litTorch = lightMundaneSource({ state, encounterId: "crypt", actorId: "lyra", equipmentId: "torch" })
  state = litTorch.state
  assert.equal(lightAt({ x: 15, y: 0 }, [lyra], "dark", state), "bright")
  assert.equal(lightAt({ x: 35, y: 0 }, [lyra], "dark", state), "dim")
  assert.equal(lightAt({ x: 45, y: 0 }, [lyra], "dark", state), "dark")

  // Drop torch at (30, 0): illuminates (45, 0) instead of (0, 0).
  state = dropLightObject(state, litTorch.object!.id, { x: 30, y: 0 }).state
  assert.equal(lightAt({ x: 45, y: 0 }, [lyra], "dark", state), "bright")
  assert.equal(lightAt({ x: 0, y: 0 }, [lyra], "dark", state), "dim")
  // Pick it back up and extinguish preserves fuel.
  state = pickupLightObject(state, litTorch.object!.id, "lyra").state
  state = advanceWorldObjectsTime(state, 600, 600).state
  state = extinguishMundaneSource(state, litTorch.object!.id).state
  assert.equal(lightAt({ x: 5, y: 0 }, [lyra], "dark", state), "dark")

  // Hooded Lantern: 30 ft Bright + 30 ft Dim; lowered hood reduces to 5 ft Dim.
  const lantern = lightMundaneSource({ state: emptyWorldObjects(), encounterId: "crypt", actorId: "lyra", equipmentId: "hooded-lantern" })
  assert.equal(lightAt({ x: 25, y: 0 }, [lyra], "dark", lantern.state), "bright")
  assert.equal(lightAt({ x: 55, y: 0 }, [lyra], "dark", lantern.state), "dim")
  const hooded = setLanternHood(lantern.state, lantern.object!.id, true).state
  assert.equal(lightAt({ x: 5, y: 0 }, [lyra], "dark", hooded), "dim")
  assert.equal(lightAt({ x: 10, y: 0 }, [lyra], "dark", hooded), "dark")

  // Bullseye Lantern: 60-ft Cone facing east (0 deg) lights (50, 0) but NOT (-20, 0).
  const bullseye = lightMundaneSource({ state: emptyWorldObjects(), encounterId: "crypt", actorId: "lyra", equipmentId: "bullseye-lantern", facingDeg: 0 })
  assert.equal(lightAt({ x: 50, y: 0 }, [lyra], "dark", bullseye.state), "bright")
  assert.equal(lightAt({ x: 100, y: 0 }, [lyra], "dark", bullseye.state), "dim")
  assert.equal(lightAt({ x: -20, y: 0 }, [lyra], "dark", bullseye.state), "dark")
})

test("object-targeted Light, Darkness, and Daylight respect covering/uncovering and spell-level priority", () => {
  const lyra = human("lyra", 0, 0)
  const foe = human("foe", 10, 0)

  // Cast Light on pebble on the floor at (10, 0).
  const lit = castObjectLightSpell({ state: emptyWorldObjects(), encounterId: "cave", casterId: "lyra", spellId: "light", objectName: "Pebble", at: { x: 10, y: 0 } })
  assert.equal(lightAt({ x: 10, y: 0 }, [lyra, foe], "dark", lit.state), "bright")
  assert.equal(canSee(lyra, foe, [lyra, foe], "dark", lit.state), true)

  // Covering the pebble with an opaque bowl suppresses Light completely.
  const covered = setWorldObjectCovered(lit.state, lit.object.id, true).state
  assert.equal(lightAt({ x: 10, y: 0 }, [lyra, foe], "dark", covered), "dark")
  assert.equal(canSee(lyra, foe, [lyra, foe], "dark", covered), false)

  // Uncovering restores it.
  const uncovered = setWorldObjectCovered(covered, lit.object.id, false).state
  assert.equal(lightAt({ x: 10, y: 0 }, [lyra, foe], "dark", uncovered), "bright")

  // Object-targeted Darkness (L2) beats Light (L0) and mundane Torch, until covered with an opaque helm.
  const darkObj = castObjectLightSpell({ state: uncovered, encounterId: "cave", casterId: "foe", spellId: "darkness", objectName: "Dagger", carrierId: "foe" })
  assert.equal(lightAt({ x: 10, y: 0 }, [lyra, foe], "bright", darkObj.state), "magical-dark")
  const darkCovered = setWorldObjectCovered(darkObj.state, darkObj.object.id, true).state
  assert.equal(lightAt({ x: 10, y: 0 }, [lyra, foe], "bright", darkCovered), "bright")

  // Object-targeted Daylight (L3) beats Darkness (L2) with sunlight.
  const dayObj = castObjectLightSpell({ state: darkObj.state, encounterId: "cave", casterId: "lyra", spellId: "daylight", objectName: "Shield", carrierId: "lyra" })
  assert.equal(lightAt({ x: 10, y: 0 }, [lyra, foe], "dark", dayObj.state), "sunlight")
})

test("magic item light/smoke integrations (Lantern of Revealing, Eversmoking Bottle) and See Invisibility Ethereal sight", () => {
  const bearer = human("lyra", 0, 0, { spellEffects: [{ spell: "item:lantern-of-revealing:lit", by: "lyra" }] })
  const stalker = human("stalker", 20, 0, { conditions: [{ id: "invisible" }] })
  assert.equal(lightAt({ x: 20, y: 0 }, [bearer, stalker], "dark"), "bright")
  assert.equal(seesInvisible(bearer, stalker, [bearer, stalker], "dark"), true)

  const smoker = human("smoker", 0, 0, { spellEffects: [{ spell: "item:eversmoking-bottle:open", by: "smoker" }] })
  assert.equal(obscurementBetween(bearer, stalker, [bearer, stalker, smoker], "bright"), "heavily")

  const seer = human("seer", 0, 0, { spellEffects: [{ spell: "see-invisibility", by: "seer" }] })
  assert.equal(canSeeEthereal(seer), true)
  assert.equal(canSeeEthereal(human("plain", 0, 0)), false)
})
