import assert from "node:assert/strict"
import { test } from "node:test"
import { alterSpeech, baseVoice } from "./altered"
import { ALTERED_VOICES, assignCastVoices, CASTABLE_VOICES, isKokoroVoice, isVoice } from "./voices"

const RATE = 24000
// Two seconds of a buzz at 110 Hz with a pause in the middle, as speech has.
const speech = Float32Array.from({ length: RATE * 2 }, (_, i) => {
  if (Math.abs(i - RATE) < RATE * 0.15) return 0
  return 0.12 * Array.from({ length: 30 }, (_, h) => Math.sin((2 * Math.PI * 110 * (h + 1) * i) / RATE) / (h + 1)).reduce((a, b) => a + b, 0)
})
const loudness = (x: Float32Array) => {
  const said = x.filter((v) => Math.abs(v) >= 0.01)
  return Math.sqrt(said.reduce((n, v) => n + v * v, 0) / said.length)
}
// How much of one tone a stretch of sound holds.
const tone = (x: Float32Array, hz: number) => {
  let [re, im] = [0, 0]
  for (let i = 0; i < x.length; i++) {
    re += x[i] * Math.cos((2 * Math.PI * hz * i) / RATE)
    im += x[i] * Math.sin((2 * Math.PI * hz * i) / RATE)
  }
  return Math.hypot(re, im) / x.length
}

test("a plain voice is given back untouched", () => {
  assert.equal(alterSpeech(speech, RATE, "am_onyx"), speech)
  assert.equal(baseVoice("am_onyx"), "am_onyx")
})

test("every altered voice speaks from a real one and stays clean, as loud and nearly as long", () => {
  for (const { id, base } of ALTERED_VOICES) {
    assert.ok(isKokoroVoice(base))
    assert.equal(baseVoice(id), base)
    const said = alterSpeech(speech, RATE, id)
    assert.ok(said.every(Number.isFinite), `${id} has a hole in it`)
    assert.ok(said.reduce((m, v) => Math.max(m, Math.abs(v)), 0) <= 1, `${id} clips`)
    assert.ok(Math.abs(loudness(said) / loudness(speech) - 1) < 0.25, `${id} is ${loudness(said) / loudness(speech)} times as loud`)
    assert.ok(said.length - speech.length < RATE * 0.8, `${id} keeps the next words waiting`)
    assert.ok(Math.abs(said[said.length - 1]) < 0.001, `${id} ends on a click`)
  }
})

test("the masked voice is lower and duller, as if through wood", () => {
  const middle = alterSpeech(speech, RATE, "fx_masked").subarray(RATE * 0.2, RATE * 0.8)
  const before = speech.subarray(RATE * 0.2, RATE * 0.8)
  assert.ok(tone(middle, 92.4) > 3 * tone(middle, 110), "it is not lower")
  // A high overtone against the first, beside the same two before.
  assert.ok(tone(middle, 92.4 * 29) / tone(middle, 92.4) < 0.7 * (tone(before, 110 * 29) / tone(before, 110)), "it is as bright as before")
})

test("the gruff voice is lower, with more chest, and no hall after it", () => {
  const said = alterSpeech(speech, RATE, "fx_gruff")
  const middle = said.subarray(RATE * 0.2, RATE * 0.8)
  const before = speech.subarray(RATE * 0.2, RATE * 0.8)
  assert.ok(tone(middle, 94.6) > 3 * tone(middle, 110), "it is not lower")
  assert.ok(tone(middle, 94.6 * 20) / tone(middle, 94.6) < 0.85 * (tone(before, 110 * 20) / tone(before, 110)), "it has no more chest")
  assert.equal(said.length, Math.round(speech.length * 1.06))
})

test("an altered voice is only ever given by a sheet", () => {
  assert.equal(isKokoroVoice("fx_masked"), false)
  assert.ok(isVoice("fx_masked"))
  assert.ok(CASTABLE_VOICES.every((v) => !v.id.startsWith("fx_")))
  const cast = assignCastVoices([{ id: "cultist", voice: "fx_masked" }, { id: "guard" }], "bf_emma")
  assert.equal(cast.get("cultist"), "fx_masked")
  assert.ok(isKokoroVoice(cast.get("guard")))
})
