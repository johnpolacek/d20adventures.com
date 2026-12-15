import assert from "node:assert/strict"
import { test } from "node:test"
import {
  advanceWorldObjectsTime,
  checkArcaneLockAccess,
  checkFloorWardTriggers,
  emptyWorldObjects,
  findWorldObject,
  removeFromWorldContainer,
  setWorldObjectCovered,
  storeInWorldContainer,
  suppressArcaneLock,
  upsertWorldObject,
  worldObjectsPromptLines,
} from "../../src/sheet/world-objects"

test("SRD 5.2.1 p. 110 Arcane Lock: cannot be unlocked nonmagically; opens for designated, password within 5 ft, or Knock", () => {
  let state = upsertWorldObject(emptyWorldObjects(), {
    id: "vault-door",
    encounterId: "vault",
    kind: "lock",
    name: "Iron Vault Door",
    at: { x: 10, y: 0 },
    by: "lyra",
    sourceId: "arcane-lock",
    arcaneLock: { designatedIds: ["branka"], password: "starlight" },
  })
  const door = findWorldObject(state, "vault-door")!
  // Unauthorized creature cannot open nonmagically.
  assert.equal(checkArcaneLockAccess(door, "bandit", { nowSeconds: 0 }).allowed, false)
  // Caster and designated creature can open.
  assert.equal(checkArcaneLockAccess(door, "lyra", { nowSeconds: 0 }).allowed, true)
  assert.equal(checkArcaneLockAccess(door, "branka", { nowSeconds: 0 }).allowed, true)
  // Password works only within 5 ft.
  assert.equal(checkArcaneLockAccess(door, "bandit", { password: "starlight", within5Ft: false, nowSeconds: 0 }).allowed, false)
  const pw = checkArcaneLockAccess(door, "bandit", { password: "Starlight", within5Ft: true, nowSeconds: 100 })
  assert.equal(pw.allowed, true)
  assert.equal(pw.suppressedFor1Min, true)

  // Knock suppresses for 10 minutes (600s).
  const knocked = suppressArcaneLock(state, "vault-door", 600, 100, true)
  assert.equal(knocked.suppressed, true)
  state = knocked.state
  assert.equal(checkArcaneLockAccess(findWorldObject(state, "vault-door")!, "bandit", { nowSeconds: 500 }).allowed, true)
  assert.equal(checkArcaneLockAccess(findWorldObject(state, "vault-door")!, "bandit", { nowSeconds: 700 }).allowed, false)

  // Instant Fortress door is immune to Knock (SRD 5.2.1 p. 227).
  const fortress = upsertWorldObject(state, {
    id: "fortress-door",
    encounterId: "vault",
    kind: "lock",
    name: "Instant Fortress Door",
    by: "lyra",
    sourceId: "instant-fortress",
    arcaneLock: { designatedIds: [], immuneToKnock: true },
  })
  const blocked = suppressArcaneLock(fortress, "fortress-door", 600, 100, true)
  assert.equal(blocked.suppressed, false)
})

test("lit mundane lights tick down burn duration and covering/uncovering suppresses light", () => {
  let state = upsertWorldObject(emptyWorldObjects(), {
    id: "torch-1",
    encounterId: "crypt",
    kind: "light-object",
    name: "Torch",
    carrierId: "lyra",
    lit: true,
    burnSecondsLeft: 3600,
    light: { bright: 20, dim: 40 },
  })
  const cov = setWorldObjectCovered(state, "torch-1", true)
  assert.equal(findWorldObject(cov.state, "torch-1")?.covered, true)

  const halfHour = advanceWorldObjectsTime(cov.state, 1800, 1800)
  assert.equal(findWorldObject(halfHour.state, "torch-1")?.burnSecondsLeft, 1800)
  assert.equal(findWorldObject(halfHour.state, "torch-1")?.lit, true)

  const burnedOut = advanceWorldObjectsTime(halfHour.state, 1800, 3600)
  assert.equal(findWorldObject(burnedOut.state, "torch-1")?.lit, false)
  assert.equal(findWorldObject(burnedOut.state, "torch-1")?.burnSecondsLeft, 0)
  assert.ok(burnedOut.facts.some((f) => f.includes("burns out")))
})

test("extradimensional containers enforce weight limits and trigger Astral Rift on nested planar bags", () => {
  let state = upsertWorldObject(emptyWorldObjects(), {
    id: "bag-1",
    encounterId: "camp",
    kind: "container",
    name: "Bag of Holding",
    carrierId: "lyra",
    sourceId: "bag-of-holding",
    container: { itemId: "bag-of-holding", maxWeightLb: 500, carriedWeightLb: 5, contentsWeightLb: 0, extradimensional: true, contents: [] },
  })

  const s1 = storeInWorldContainer(state, "bag-1", { id: "iron-ingot", name: "Iron Ingot", weightLb: 100, count: 3 })
  assert.equal(s1.ok, true)
  assert.equal(findWorldObject(s1.state, "bag-1")?.container?.contentsWeightLb, 300)

  // Over capacity rejected.
  const over = storeInWorldContainer(s1.state, "bag-1", { id: "anvil", name: "Anvil", weightLb: 250, count: 1 })
  assert.equal(over.ok, false)

  // Retrieve 1 ingot.
  const rem = removeFromWorldContainer(s1.state, "bag-1", "iron-ingot", 1)
  assert.equal(rem.removed?.count, 1)
  assert.equal(findWorldObject(rem.state, "bag-1")?.container?.contentsWeightLb, 200)

  // Placing Portable Hole inside Bag of Holding destroys both and opens Astral Rift!
  const rift = storeInWorldContainer(rem.state, "bag-1", { id: "portable-hole", name: "Portable Hole", weightLb: 0, count: 1 })
  assert.equal(rift.ok, false)
  assert.equal(rift.astralRift, true)
  assert.equal(findWorldObject(rift.state, "bag-1"), undefined)
})

test("floor wards detect triggers (Alarm/Glyph) and creature-type exclusions (Hallow) while summarizing cleanly", () => {
  let state = upsertWorldObject(emptyWorldObjects(), {
    id: "alarm-1",
    encounterId: "hall",
    kind: "ward",
    name: "Alarm",
    at: { x: 0, y: 0 },
    by: "lyra",
    sourceId: "alarm",
    ward: { radiusFt: 20, mode: "mental", designatedIds: ["branka"] },
  })
  state = upsertWorldObject(state, {
    id: "hallow-1",
    encounterId: "hall",
    kind: "ward",
    name: "Hallow",
    at: { x: 0, y: 0 },
    by: "milos",
    sourceId: "hallow",
    ward: { radiusFt: 60, excludedCreatureTypes: ["undead", "fiend"], secondaryEffect: "courage" },
  })

  // Designated ally does not trigger Alarm.
  const allyCheck = checkFloorWardTriggers(state, "hall", { id: "branka", name: "Branka", position: { x: 5, y: 0 }, creatureType: "humanoid" })
  assert.equal(allyCheck.triggeredWards.length, 0)
  assert.equal(allyCheck.blockedByHallow.length, 0)

  // Skeleton triggers Alarm and is blocked by Hallow.
  const foeCheck = checkFloorWardTriggers(state, "hall", { id: "skel", name: "Skeleton", position: { x: 10, y: 0 }, creatureType: "undead" })
  assert.equal(foeCheck.triggeredWards.length, 1)
  assert.equal(foeCheck.blockedByHallow.length, 1)

  const lines = worldObjectsPromptLines(state, "hall")
  assert.equal(lines.length, 2)
})
