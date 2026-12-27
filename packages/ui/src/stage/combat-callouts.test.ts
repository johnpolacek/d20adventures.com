import assert from "node:assert/strict"
import test from "node:test"
import { calloutToneForCondition, calloutToneForDamage } from "./combat-callouts"

test("calloutToneForDamage maps SRD damage types and elements cleanly", () => {
  assert.equal(calloutToneForDamage("fire"), "fire")
  assert.equal(calloutToneForDamage("Cold"), "cold")
  assert.equal(calloutToneForDamage("frost"), "cold")
  assert.equal(calloutToneForDamage("lightning"), "lightning")
  assert.equal(calloutToneForDamage("radiant"), "radiant")
  assert.equal(calloutToneForDamage("necrotic"), "necrotic")
  assert.equal(calloutToneForDamage("force"), "force")
  assert.equal(calloutToneForDamage("poison"), "poison")
  assert.equal(calloutToneForDamage("slashing"), "damage")
  assert.equal(calloutToneForDamage(undefined), "damage")
})

test("calloutToneForCondition maps combat conditions to fitting badge tones", () => {
  assert.equal(calloutToneForCondition("burning"), "fire")
  assert.equal(calloutToneForCondition("frozen"), "cold")
  assert.equal(calloutToneForCondition("poisoned"), "poison")
  assert.equal(calloutToneForCondition("blessed"), "heal")
  assert.equal(calloutToneForCondition("frightened"), "radiant")
  assert.equal(calloutToneForCondition("prone"), "condition")
})
