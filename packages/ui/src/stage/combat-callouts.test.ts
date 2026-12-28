import assert from "node:assert/strict"
import test from "node:test"
import { calloutToneForCondition, calloutToneForDamage, clampCalloutY } from "./combat-callouts"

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

test("clampCalloutY pushes callouts below the TurnOrder strip when overlapping horizontally", () => {
  const avoid = { left: 420, right: 980, bottom: 152 }
  // Centered figure projecting near the active hero name is pushed cleanly below `bottom + gap + chipHeight`.
  assert.equal(clampCalloutY({ x: 700, y: 120, chipHeight: 34, chipHalfWidth: 50, avoid }), 152 + 10 + 34)
  // Edge overlap within chip half-width + padding still clears the strip.
  assert.equal(clampCalloutY({ x: 370, y: 100, chipHeight: 34, chipHalfWidth: 50, avoid }), 152 + 10 + 34)
  // A callout already safely below the strip keeps its natural anchor.
  assert.equal(clampCalloutY({ x: 700, y: 260, chipHeight: 34, chipHalfWidth: 50, avoid }), 260)
  // A callout well outside the strip horizontally only respects the top viewport margin.
  assert.equal(clampCalloutY({ x: 180, y: 90, chipHeight: 34, chipHalfWidth: 50, avoid }), 90)
  assert.equal(clampCalloutY({ x: 180, y: 20, chipHeight: 34, chipHalfWidth: 50, avoid }), 12 + 34)
  // Without a TurnOrder strip, only the top viewport margin applies.
  assert.equal(clampCalloutY({ x: 700, y: 10, chipHeight: 30, chipHalfWidth: 50, avoid: null }), 12 + 30)
})
