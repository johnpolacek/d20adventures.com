import assert from "node:assert/strict"
import { test } from "node:test"
import { accentOf, alterSpeech, baseVoice, speedOf } from "./altered"
import { mixedStyle } from "./mixed"
import { ALTERED_VOICES, assignCastVoices, CASTABLE_VOICES, isKokoroVoice, isVoice, MIXED_VOICES, voiceById } from "./voices"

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

test("an attack spell's words are said louder with nothing bent, and other words as ever", () => {
  const loud = alterSpeech(speech, RATE, "am_onyx", "Virrel thayn!")
  const by = loud[100] / speech[100]
  assert.ok(by > 1.1 && loud.every((v, i) => Math.abs(v) <= 0.951 && Math.abs(v - speech[i] * by) < 1e-4))
  for (const words of ["Amareth lissa.", "Look out!"]) assert.equal(alterSpeech(speech, RATE, "am_onyx", words), speech)
})

test("an altered voice speaks from a real one", () => {
  for (const { id, base } of ALTERED_VOICES) {
    assert.ok(isKokoroVoice(base))
    assert.equal(baseVoice(id), base)
  }
})

test("every altered or mixed voice stays clean, as loud and nearly as long", () => {
  for (const { id } of [...ALTERED_VOICES, ...MIXED_VOICES]) {
    const said = alterSpeech(speech, RATE, id)
    assert.ok(said.every(Number.isFinite), `${id} has a hole in it`)
    assert.ok(said.reduce((m, v) => Math.max(m, Math.abs(v)), 0) <= 1, `${id} clips`)
    assert.ok(Math.abs(loudness(said) / loudness(speech) - 1) < 0.25, `${id} is ${loudness(said) / loudness(speech)} times as loud`)
    assert.ok(said.length - speech.length < RATE * 0.8, `${id} keeps the next words waiting`)
    // A mix with nothing done to it after ends as Kokoro ended it.
    if (said !== speech) assert.ok(Math.abs(said[said.length - 1]) < 0.001, `${id} ends on a click`)
  }
})

test("the masked voice is lower and duller, as if through wood", () => {
  const middle = alterSpeech(speech, RATE, "fx_masked").subarray(RATE * 0.2, RATE * 0.8)
  const before = speech.subarray(RATE * 0.2, RATE * 0.8)
  assert.ok(tone(middle, 92.4) > 3 * tone(middle, 110), "it is not lower")
  // A high overtone against the first, beside the same two before.
  assert.ok(tone(middle, 92.4 * 29) / tone(middle, 92.4) < 0.7 * (tone(before, 110 * 29) / tone(before, 110)), "it is as bright as before")
})

test("a mixed voice is shaped lower, with more chest, and no hall after it", () => {
  const said = alterSpeech(speech, RATE, "mx_innkeeper")
  const middle = said.subarray(RATE * 0.2, RATE * 0.8)
  const before = speech.subarray(RATE * 0.2, RATE * 0.8)
  assert.ok(tone(middle, 94.6) > 3 * tone(middle, 110), "it is not lower")
  assert.ok(tone(middle, 94.6 * 20) / tone(middle, 94.6) < 0.85 * (tone(before, 110 * 20) / tone(before, 110)), "it has no more chest")
  assert.equal(said.length, Math.round(speech.length * 1.04))
})

test("the biggest voices are played slower, and spoken faster to win back the time", () => {
  const said = alterSpeech(speech, RATE, "mx_giant")
  const middle = said.subarray(RATE * 0.2, RATE * 0.8)
  assert.ok(tone(middle, 88) > 3 * tone(middle, 110), "it is not lower")
  assert.equal(said.length, Math.floor(speech.length / 0.8))
  assert.equal(speedOf("mx_giant"), 1.15)
  assert.equal(speedOf("am_onyx"), 1)
})

test("a mixed voice speaks with its sources' row for the sentence's length, each by its share", async () => {
  const read = async (source: string) => Float32Array.from({ length: 510 * 256 }, (_, i) => (source === "am_onyx" ? 1 : 2) * Math.floor(i / 256))
  const row = await mixedStyle("mx_cellar", 12, read)
  assert.equal(row?.length, 256)
  assert.ok(row?.every((v) => Math.abs(v - (1.35 * 10 - 0.35 * 20)) < 1e-4))
  assert.equal((await mixedStyle("mx_cellar", 9999, read))?.every(Number.isFinite), true)
  assert.equal(await mixedStyle("am_onyx", 12, read), null)
  // Old Bear sounds like one voice and speaks like another.
  const bear = await mixedStyle("mx_old_bear", 12, read)
  assert.deepEqual([bear?.[0], bear?.[127], bear?.[128], bear?.[255]], [20, 20, 10, 10])
})

test("each mix is a whole voice, and its accent is sounded out as listed", () => {
  for (const { id, mix, accent } of MIXED_VOICES) {
    const whole = Object.values(mix).reduce((n: number, share) => n + share, 0)
    assert.ok(Math.abs(whole - 1) < 1e-9, `${id} adds up to ${whole}`)
    assert.equal(accentOf(id), accent === "american" ? "a" : "b")
    assert.equal(voiceById(id)?.id, id)
  }
  assert.equal(accentOf("fx_masked"), "a")
  assert.equal(accentOf("bf_emma"), "b")
})

test("an altered voice is only ever given by a sheet", () => {
  assert.equal(isKokoroVoice("fx_masked"), false)
  assert.ok(isVoice("fx_masked"))
  assert.ok(CASTABLE_VOICES.every((v) => isKokoroVoice(v.id)))
  const cast = assignCastVoices([{ id: "cultist", voice: "fx_masked" }, { id: "guard" }], "bf_emma")
  assert.equal(cast.get("cultist"), "fx_masked")
  assert.ok(isKokoroVoice(cast.get("guard")))
})
