import assert from "node:assert/strict"
import { test } from "node:test"
import { type RollAsk, rollNeed, rollSpeech, thrownView } from "./roll-view"

test("thrownView and rollNeed include applied Guidance and Bardic Inspiration bonuses transparently", () => {
  const baseAsk: RollAsk = {
    kind: "check",
    character: "Thalbern",
    check: "Stealth",
    modifier: 3,
    dc: 15,
  }
  assert.deepEqual(rollNeed(baseAsk), { number: 12, words: "or Higher to Succeed" })

  // With Guidance (+3) applied before rolling, target d20 drops from 12 to 9
  const guidedAsk: RollAsk = { ...baseAsk, adds: [{ from: "Guidance", amount: 3 }] }
  assert.deepEqual(rollNeed(guidedAsk), { number: 9, words: "or Higher to Succeed" })

  // Throwing a 10 with +3 mod + 3 Guidance = 16 -> Success, with Guidance in breakdown & speech
  const guidedThrown = thrownView(guidedAsk, [10])
  assert.equal(guidedThrown.total, 16)
  assert.equal(guidedThrown.success, true)
  assert.deepEqual(guidedThrown.adds, [{ from: "Guidance", amount: 3 }])
  assert.match(rollSpeech(guidedThrown), /plus 3 from Guidance makes 16/)

  // Post-miss Bardic Inspiration (+5) turns a missed 8 (+3 mod = 11 vs DC 15) into 16 -> Success
  const missed = thrownView(baseAsk, [8])
  assert.equal(missed.total, 11)
  assert.equal(missed.success, false)

  const rescued = thrownView(baseAsk, [8], { inspired: 5 })
  assert.equal(rescued.total, 16)
  assert.equal(rescued.success, true)
  assert.equal(rescued.inspired, 5)
  assert.match(rollSpeech(rescued), /Bardic Inspiration die of 5 makes 16/)

  // Natural 1 on an attack still misses even with Bardic Inspiration (SRD 5.2.1)
  const attackAsk: RollAsk = { kind: "attack", character: "Thalbern", check: "Longsword", target: "Bandit", modifier: 5, dc: 10 }
  const nat1 = thrownView(attackAsk, [1], { inspired: 6 })
  assert.equal(nat1.total, 12)
  assert.equal(nat1.success, false)
})
