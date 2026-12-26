import assert from "node:assert/strict"
import test from "node:test"
import { createRollRequirementService } from "../../src/services/roll-requirement-service"
import type { TurnCharacter } from "../../src/types/adventure"

function sharedPrefixLength(a: string, b: string): number {
  const max = Math.min(a.length, b.length)
  let i = 0
  while (i < max && a.charCodeAt(i) === b.charCodeAt(i)) i++
  return i
}

const martialHero = {
  id: "poppen",
  name: "Poppen Quickfoot",
  type: "pc",
  archetype: "Rogue",
  race: "Halfling",
  hitPoints: 10,
  maxHitPoints: 10,
  image: "",
  appearance: "",
  attributes: { strength: 8, dexterity: 17, constitution: 12, intelligence: 13, wisdom: 12, charisma: 14 },
  equipment: [{ name: "Dagger" }],
  skills: ["Stealth", "Sleight of Hand"],
  specialAbilities: [],
  hasReplied: false,
  isComplete: false,
  sheet: {
    class: "rogue",
    level: 1,
    species: "halfling",
    background: "criminal",
    abilityScores: { str: 8, dex: 17, con: 12, int: 13, wis: 12, cha: 14 },
    classSkills: ["stealth", "sleight-of-hand"],
    otherSkills: ["perception"],
    weapons: ["dagger"],
    armor: "leather-armor",
  },
} as unknown as TurnCharacter

const casterHero = {
  ...martialHero,
  id: "lyra",
  name: "Lyra Silvanus",
  archetype: "Wizard",
  race: "Human",
  sheet: {
    class: "wizard",
    level: 1,
    species: "human",
    background: "sage",
    abilityScores: { str: 8, dex: 14, con: 12, int: 17, wis: 12, cha: 10 },
    classSkills: ["arcana", "investigation"],
    otherSkills: ["history"],
    weapons: ["quarterstaff"],
    spells: ["fire-bolt", "detect-magic", "magic-missile", "shield"],
    slots: { 1: 2 },
  },
} as unknown as TurnCharacter

test("roll-requirement prompt orders static rules -> stable encounter -> volatile turn for prefix caching and prunes unused spell/bonus menus", async () => {
  const prompts: string[] = []
  const { getRollRequirementForAction } = createRollRequirementService({
    llm: {
      generateText: async () => {
        throw new Error("unused")
      },
      generateObject: async ({ prompt }) => {
        prompts.push(prompt)
        return { object: { check: "none" } } as never
      },
    },
  })

  const intro = "A river boat lies moored at the hidden pier."
  const instructions = "Keep watch on the crate and the bank trail."

  // Turn 1 (martial) and Turn 2 (caster) in the same encounter, with different recent narrative & actions.
  await getRollRequirementForAction("Poppen listens to the voices inside the cabin.", martialHero, {
    narrativeContext: "Round 1 narrative: Silas holds the scrollcase.",
    encounterInstructions: instructions,
    encounterIntro: intro,
    present: [martialHero, casterHero],
    encounterId: "the-shipment",
  })
  await getRollRequirementForAction("Lyra inspects the glowing runes on the crate.", casterHero, {
    narrativeContext: "Round 2 narrative: Reinhard shifts beside the crate and watches Lyra.",
    encounterInstructions: instructions,
    encounterIntro: intro,
    present: [martialHero, casterHero],
    encounterId: "the-shipment",
  })
  // Turn 3 in a completely different encounter.
  await getRollRequirementForAction("Poppen peers through the foggy trees.", martialHero, {
    narrativeContext: "Round 1 narrative: A branch cracks on the trail.",
    encounterInstructions: "Different encounter instructions entirely.",
    encounterIntro: "Different encounter intro.",
    present: [martialHero],
    encounterId: "broken-silence",
  })

  const [sameSceneA, sameSceneB, otherScene] = prompts

  // Static rules prefix is byte-identical across completely different encounters and characters.
  const crossEncounterShared = sharedPrefixLength(sameSceneA, otherScene)
  assert.ok(crossEncounterShared > 5000, `expected >5k char static rules prefix, got ${crossEncounterShared}`)
  assert.ok(sameSceneA.startsWith("You are a Dungeon Master adjudicating"), "static rules come first")

  // Same-encounter calls share BOTH the static rules AND the encounter intro + instructions as one contiguous prefix.
  const sameEncounterShared = sharedPrefixLength(sameSceneA, sameSceneB)
  assert.ok(sameEncounterShared > crossEncounterShared + intro.length + instructions.length, "same-encounter prefix includes Encounter Intro and Encounter Instructions")
  assert.ok(sameSceneA.slice(0, sameEncounterShared).includes(instructions))
  assert.ok(!sameSceneA.slice(0, sameEncounterShared).includes("Round 1 narrative"), "volatile narrative comes after stable encounter prefix")

  // Non-caster martial character gets compact spell & bonus-action pruning (no multi-paragraph spell slot/ritual rules).
  assert.match(sameSceneA, /Their Spells: none\. A spell that is not in Their Spells cannot be cast/)
  assert.doesNotMatch(sameSceneA, /A cantrip spends nothing/)
  assert.match(sameSceneA, /Their Bonus Actions: none\./)
  assert.doesNotMatch(sameSceneA, /A spell cast with a Bonus Action goes in "bonus"/)

  // Caster still gets full spellcasting rules.
  assert.match(sameSceneB, /A cantrip spends nothing/)
  assert.match(sameSceneB, /fire-bolt/)
  assert.ok(sameSceneB.length - sameSceneA.length > 1200, "martial non-caster prompt is materially shorter than caster prompt")
})
