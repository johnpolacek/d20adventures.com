import assert from "node:assert/strict"
import test from "node:test"
import {
  assignCastVoices,
  CASTABLE_VOICES,
  isKokoroVoice,
  KOKORO_VOICE_IDS,
  KOKORO_VOICES,
  type KokoroVoiceId,
  parseVoiceGender,
  voiceById,
  voiceForCharacter,
  voicePreviewLine,
} from "./voices"

test("KOKORO_VOICES catalog has unique English Kokoro ids and valid metadata", () => {
  assert.ok(KOKORO_VOICES.length >= 24)
  assert.equal(new Set(KOKORO_VOICE_IDS).size, KOKORO_VOICES.length)
  for (const v of KOKORO_VOICES) {
    assert.match(v.id, /^[ab][fm]_[a-z]+$/)
    assert.equal(v.accent, v.id.startsWith("a") ? "american" : "british")
    assert.equal(v.gender, v.id[1] === "f" ? "female" : "male")
    assert.ok(v.name.length > 0 && v.label.length > 0 && v.tone.length > 0)
    assert.ok(isKokoroVoice(v.id))
    assert.equal(voiceById(v.id)?.id, v.id)
  }
  assert.equal(isKokoroVoice("invalid_voice"), false)
  assert.equal(isKokoroVoice(""), false)
  assert.equal(isKokoroVoice(undefined), false)
  assert.equal(voiceById("missing"), undefined)
})

test("voiceForCharacter honors valid explicitVoice even if it matches narratorVoice", () => {
  const voice = voiceForCharacter({
    characterId: "mira-ashford",
    gender: "female",
    explicitVoice: "bf_emma",
    narratorVoice: "bf_emma",
  })
  assert.equal(voice, "bf_emma")

  // Invalid explicitVoice falls back to deterministic assignment instead of returning invalid id.
  const fallback = voiceForCharacter({
    characterId: "mira-ashford",
    gender: "female",
    explicitVoice: "not_a_real_voice",
    narratorVoice: "bf_emma",
  })
  assert.ok(isKokoroVoice(fallback))
  assert.notEqual(fallback, "bf_emma")
})

test("voiceForCharacter is deterministic for the same character across calls", () => {
  const first = voiceForCharacter({ characterId: "captain-garlan", name: "Captain Garlan", gender: "Male", archetype: "Fighter", narratorVoice: "bf_emma" })
  const second = voiceForCharacter({ characterId: "captain-garlan", name: "Captain Garlan", gender: "Male", archetype: "Fighter", narratorVoice: "bf_emma" })
  assert.equal(first, second)
  assert.equal(voiceById(first)?.gender, "male")
  assert.notEqual(first, "bf_emma")
})

test("voiceForCharacter avoids the active narrator voice for all four narrator choices", () => {
  const narrators: KokoroVoiceId[] = ["bf_emma", "bm_george", "af_heart", "am_michael"]
  const ids = ["elara", "thalbern", "branka", "garlan", "lyra", "osric", "mira", "brennan", "seraphina", "dorn"]
  for (const narratorVoice of narrators) {
    for (const characterId of ids) {
      for (const gender of ["female", "male", undefined] as const) {
        const picked = voiceForCharacter({ characterId, gender, narratorVoice })
        assert.notEqual(picked, narratorVoice, `${characterId} (${gender}) should not reuse narrator ${narratorVoice}`)
        if (gender) assert.equal(voiceById(picked)?.gender, gender)
      }
    }
  }
})

test("voiceForCharacter respects gender and pronoun inference", () => {
  assert.equal(parseVoiceGender({ gender: "Female" }), "female")
  assert.equal(parseVoiceGender({ gender: "man" }), "male")
  assert.equal(parseVoiceGender({ appearance: "She wears a tattered green cloak and keeps her bow close." }), "female")
  assert.equal(parseVoiceGender({ personality: "He speaks softly and guards his ledger." }), "male")
  assert.equal(parseVoiceGender({ appearance: "A hulking mossy construct of stone." }), undefined)

  const femaleVoice = voiceForCharacter({ characterId: "innkeeper-nora", appearance: "She wipes down the bar.", narratorVoice: "bf_emma" })
  assert.equal(voiceById(femaleVoice)?.gender, "female")

  const maleVoice = voiceForCharacter({ characterId: "guard-tomas", personality: "He eyes every stranger.", narratorVoice: "bm_george" })
  assert.equal(voiceById(maleVoice)?.gender, "male")
})

test("voiceForCharacter avoids collisions with castVoices", () => {
  const narratorVoice: KokoroVoiceId = "bf_emma"
  const first = voiceForCharacter({ characterId: "npc-one", gender: "male", narratorVoice })
  // Force a collision by marking `first` as already taken by another character in castVoices.
  const second = voiceForCharacter({
    characterId: "npc-one",
    gender: "male",
    narratorVoice,
    castVoices: { "other-npc": first },
  })
  assert.notEqual(second, first)
  assert.equal(voiceById(second)?.gender, "male")

  // Array form of castVoices also avoids taken voices.
  const third = voiceForCharacter({
    characterId: "npc-one",
    gender: "male",
    narratorVoice,
    castVoices: [first, second],
  })
  assert.notEqual(third, first)
  assert.notEqual(third, second)
})

test("assignCastVoices gives every character in a multi-speaker cast a distinct, order-independent voice", () => {
  const cast = [
    { id: "garlan", name: "Captain Garlan", gender: "male", archetype: "Fighter" },
    { id: "osric", name: "Magistrate Osric", gender: "male", archetype: "Wizard" },
    { id: "brennan", name: "Brennan", gender: "male", archetype: "Rogue" },
    { id: "torin", name: "Torin", gender: "male", archetype: "Cleric" },
    { id: "elara", name: "Elara", gender: "female", archetype: "Wizard" },
    { id: "mira", name: "Mira", gender: "female", archetype: "Rogue" },
    { id: "branka", name: "Branka", gender: "female", archetype: "Fighter", voice: "bf_isabella" },
  ]
  const forward = assignCastVoices(cast, "bf_emma")
  const reversed = assignCastVoices([...cast].reverse(), "bf_emma")

  assert.deepEqual([...forward.entries()], [...reversed.entries()])
  assert.equal(forward.get("branka"), "bf_isabella")
  // All 7 characters get distinct voices, and none uses the narrator voice.
  const used = new Set(forward.values())
  assert.equal(used.size, cast.length)
  assert.equal(used.has("bf_emma"), false)
})

test("assignCastVoices wraps cleanly when cast exceeds available voices of a gender", () => {
  const maleCount = CASTABLE_VOICES.filter((v) => v.gender === "male").length
  const crowd = Array.from({ length: maleCount + 4 }, (_, i) => ({
    id: `guard-${i}`,
    gender: "male",
  }))
  const assigned = assignCastVoices(crowd, "bm_george")
  assert.equal(assigned.size, crowd.length)
  for (const voice of assigned.values()) {
    assert.ok(isKokoroVoice(voice))
    assert.equal(voiceById(voice)?.gender, "male")
    assert.notEqual(voice, "bm_george")
  }
})

test("voicePreviewLine formats character name cleanly", () => {
  assert.match(voicePreviewLine("Rowan"), /Rowan/)
  assert.ok(voicePreviewLine().length > 10)
})

test("elves speak with British voices and everyone else with American ones", () => {
  for (const name of ["Aelar", "Wollandora", "Silas", "Lyra"]) {
    assert.equal(voiceById(voiceForCharacter({ characterId: name, gender: "female", race: "Elf" }))?.accent, "british")
    assert.equal(voiceById(voiceForCharacter({ characterId: name, gender: "male", race: "High Elf" }))?.accent, "british")
    assert.equal(voiceById(voiceForCharacter({ characterId: name, gender: "female", race: "Asterian" }))?.accent, "american")
    assert.equal(voiceById(voiceForCharacter({ characterId: name, gender: "male", race: "Halfling" }))?.accent, "american")
  }
})
