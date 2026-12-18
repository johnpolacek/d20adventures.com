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

test("assignCastVoices keeps every character's voice stable regardless of who else is in the cast", () => {
  const hero = { id: "thalbern", name: "Thalbern", gender: "male", archetype: "Ranger", race: "Human" }
  const solo = assignCastVoices([hero], "bf_emma").get("thalbern")
  assert.equal(solo, voiceForCharacter({ characterId: hero.id, name: hero.name, gender: hero.gender, archetype: hero.archetype, race: hero.race, narratorVoice: "bf_emma" }))

  // Adding other characters — even ones with the same voice or earlier alphabetical ids — must not shift the voice.
  const crowd = [
    { id: "1749307435667", name: "Poppen Quickfoot", gender: "male", archetype: "Rogue", race: "Halfling" },
    { id: "garlan-ironfist", name: "Garlan Ironfist", gender: "male", archetype: "Fighter", race: "Human" },
    { id: "a-explicit", name: "Explicit", gender: "male", voice: solo },
    hero,
  ]
  const withCrowd = assignCastVoices(crowd, "bf_emma")
  const reversed = assignCastVoices([...crowd].reverse(), "bf_emma")
  assert.equal(withCrowd.get("thalbern"), solo)
  assert.equal(reversed.get("thalbern"), solo)
  assert.equal(withCrowd.get("a-explicit"), solo)
})

test("assignCastVoices resolves explicit and auto voices cleanly across a crowd", () => {
  const maleCount = CASTABLE_VOICES.filter((v) => v.gender === "male").length
  const crowd = [
    { id: "branka", name: "Branka", gender: "female", archetype: "Fighter", voice: "bf_isabella" },
    ...Array.from({ length: maleCount + 4 }, (_, i) => ({
      id: `guard-${i}`,
      gender: "male",
    })),
  ]
  const assigned = assignCastVoices(crowd, "bm_george")
  assert.equal(assigned.size, crowd.length)
  assert.equal(assigned.get("branka"), "bf_isabella")
  for (const [id, voice] of assigned.entries()) {
    if (id === "branka") continue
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
