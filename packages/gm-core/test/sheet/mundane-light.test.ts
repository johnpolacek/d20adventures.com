import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import "../../src/sheet/spells"
import { createRollRequirementService } from "../../src/services/roll-requirement-service"
import {
  activeLightObjectsOf,
  carriedLightGearOf,
  castObjectLightSpell,
  dropLightObject,
  evaluateLightAction,
  extinguishMundaneSource,
  lightMundaneSource,
  pickupLightObject,
  resolveLightAttempt,
  setLanternHood,
} from "../../src/sheet/mundane-light"
import type { Sheet } from "../../src/sheet/sheet"
import { canSee, canSeeEthereal, lightAt, obscurementBetween, seesInvisible, sightCheckModes, sightFailedBy, type SightCreature } from "../../src/sheet/sight"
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

test("carried mundane light actions evaluate action economy, resolve into worldObjects, and clear darkness for sight checks", async () => {
  const baseSheet = (JSON.parse(readFileSync(new URL("../../../../content/settings/realm-of-myr/adventures/the-midnight-summons/characters/thalbern.json", import.meta.url), "utf8")) as { sheet: Sheet }).sheet
  const sheet: Sheet = {
    ...baseSheet,
    pack: [
      { id: "torch", kind: "equipment", count: 2 },
      { id: "lantern-hooded", kind: "equipment", count: 1 },
    ],
  }
  const carried = carriedLightGearOf(sheet)
  assert.deepEqual(
    carried.map((item) => item.id),
    ["torch", "lantern-hooded"]
  )

  const actor = { id: "branka", name: "Branka", type: "pc", sheet, position: { x: 0, y: 0 } }
  // Without a Tinderbox, lighting a lantern in combat spends the hero's Action.
  const litEval = evaluateLightAction({ encounterId: "crypt", actor, action: "light", itemId: "lantern-hooded", inFight: true })
  assert.equal(litEval.kind, "light-attempt")
  if (litEval.kind !== "light-attempt") return
  assert.equal(litEval.attempt.spendsAction, true)
  assert.equal(litEval.attempt.spendsBonus, undefined)

  // With a Tinderbox, lighting takes a Bonus Action instead.
  const tinderActor = { ...actor, sheet: { ...sheet, pack: [...(sheet.pack ?? []), { id: "tinderbox", kind: "equipment" as const, count: 1 }] } }
  const tinderEval = evaluateLightAction({ encounterId: "crypt", actor: tinderActor, action: "light", itemId: "torch", inFight: true })
  assert.equal(tinderEval.kind, "light-attempt")
  if (tinderEval.kind === "light-attempt") assert.equal(tinderEval.attempt.spendsBonus, true)

  // Already spent Action blocks lighting without Tinderbox.
  const blocked = evaluateLightAction({ encounterId: "crypt", actor, action: "light", itemId: "torch", inFight: true, actionUsed: true })
  assert.equal(blocked.kind, "ruling")

  // Before lighting, sight check in Darkness fails automatically; after resolving lightAttempt, it succeeds cleanly.
  const perception = { kind: "skill" as const, skill: "perception" as const }
  assert.equal(sightFailedBy(actor as SightCreature, perception, "sight", [actor as SightCreature], "dark", emptyWorldObjects()), "Darkness")
  const resolved = resolveLightAttempt({
    encounterId: "crypt",
    actor,
    worldObjects: emptyWorldObjects(),
    attempt: litEval.attempt,
    by: { step: "reply", character: "branka" },
  })
  assert.equal(activeLightObjectsOf(resolved.worldObjects, "crypt").length, 1)
  assert.equal(sightFailedBy(actor as SightCreature, perception, "sight", [actor as SightCreature], "dark", resolved.worldObjects), undefined)
  assert.deepEqual(sightCheckModes(actor as SightCreature, perception, "sight", [actor as SightCreature], "dark", resolved.worldObjects), [])

  // Lowering the hood of the hooded lantern takes a Bonus Action and drops surrounding light to 5-ft Dim Light.
  const hoodEval = evaluateLightAction({ encounterId: "crypt", actor, worldObjects: resolved.worldObjects, action: "hood", inFight: true })
  assert.equal(hoodEval.kind, "light-attempt")
  if (hoodEval.kind !== "light-attempt") return
  assert.equal(hoodEval.attempt.spendsBonus, true)
  const hooded = resolveLightAttempt({
    encounterId: "crypt",
    actor,
    worldObjects: resolved.worldObjects,
    attempt: hoodEval.attempt,
    by: { step: "reply", character: "branka" },
  })
  assert.equal(sightCheckModes(actor as SightCreature, perception, "sight", [actor as SightCreature], "dark", hooded.worldObjects).length, 1)

  // RollRequirementService wires lightAction cleanly from a read pick into TurnReading.lightAttempt.
  const ports = { llm: { generateObject: async () => ({ object: { check: "none", fight: false, lightAction: "light", lightItem: "lantern-hooded" } }) } } as never
  const reading = await createRollRequirementService(ports).readAction("Branka lights her hooded lantern.", actor as never, {
    present: [actor] as never,
    encounterId: "crypt",
    lighting: "dark",
    worldObjects: emptyWorldObjects(),
  })
  assert.equal(reading.roll, null)
  assert.equal(reading.lightAttempt?.action, "light")
  assert.equal(reading.lightAttempt?.itemId, "lantern-hooded")
})
