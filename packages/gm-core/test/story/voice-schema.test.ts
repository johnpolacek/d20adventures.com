import assert from "node:assert/strict"
import test from "node:test"
import { withStoryOf } from "../../src/character/hero-make"
import { baseCharacterGenerationSchema, npcSchema, pcTemplateSchema } from "../../src/types/character"

test("character schemas accept optional voice and exclude it from AI generation schema", () => {
  const npc = npcSchema.parse({
    id: "captain-garlan",
    type: "npc",
    name: "Captain Garlan",
    image: "",
    archetype: "Fighter",
    race: "Human",
    gender: "Male",
    voice: "bm_lewis",
    appearance: "Broad-shouldered watch captain.",
  })
  assert.equal(npc.voice, "bm_lewis")

  const pc = pcTemplateSchema.parse({
    id: "hero-rowan",
    type: "pc",
    name: "Rowan Brightwood",
    image: "",
    archetype: "Ranger",
    race: "Elf",
    gender: "Female",
    voice: "bf_isabella",
    appearance: "Lean forest scout.",
    attributes: { strength: 10, dexterity: 16, constitution: 12, intelligence: 12, wisdom: 14, charisma: 10 },
  })
  assert.equal(pc.voice, "bf_isabella")

  assert.equal("voice" in baseCharacterGenerationSchema.shape, false)
})

test("withStoryOf updates and clears hero voice cleanly", () => {
  const stored = { name: "Rowan", gender: "Female", appearance: "Cloaked", voice: "bf_isabella" as string | undefined }
  assert.equal(withStoryOf(stored, { name: "Rowan" }).voice, "bf_isabella")
  assert.equal(withStoryOf(stored, { voice: "af_bella" }).voice, "af_bella")
  assert.equal(withStoryOf(stored, { voice: undefined }).voice, undefined)
})
