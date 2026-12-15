import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { awardRoleplayInspiration, hasHeroicInspiration } from "../../src/sheet/heroic-inspiration"

const hero = (id: string, name: string, extra: Record<string, unknown> = {}) => ({
  id,
  name,
  type: "pc" as const,
  ...extra,
})

describe("Phase 3.2: Engine-bounded Roleplay Heroic Inspiration (SRD 5.2.1 pp. 8 & 183)", () => {
  it("grants Heroic Inspiration for genuine roleplay to background/bond and enforces per-scene rate limit", () => {
    const party = [hero("branka", "Branka Stoneveil"), hero("lyra", "Lyra Vance")]
    const first = awardRoleplayInspiration({
      characters: party,
      encounterId: "the-front-of-the-line",
      award: {
        heroId: "branka",
        trait: "Soldier / Stoneveil gate-ward oath",
        reason: "Paid the turned-away family's three-mark gate fee out of her own purse to uphold her great-grandfather's surety law.",
      },
    })
    assert.equal(first.granted, true)
    assert.equal(first.recipientId, "branka")
    assert.equal(hasHeroicInspiration(first.characters[0]), true)
    assert.deepEqual(first.awardedInEncounter["the-front-of-the-line"], ["branka"])

    // Same hero cannot earn roleplay Inspiration twice in the same encounter even after spending it
    const spent = first.characters.map((c) => (c.id === "branka" ? { id: c.id, name: c.name, type: c.type } : c))
    const secondSameScene = awardRoleplayInspiration({
      characters: spent,
      encounterId: "the-front-of-the-line",
      award: {
        heroId: "branka",
        trait: "Soldier",
        reason: "Saluted Sergeant Garlan a second time.",
      },
      awardedInEncounter: first.awardedInEncounter,
    })
    assert.equal(secondSameScene.granted, false)
    assert.match(secondSameScene.problem, /already earned/i)

    // In a new encounter, earning again is allowed once spent
    const nextScene = awardRoleplayInspiration({
      characters: spent,
      encounterId: "clan-conflict",
      award: {
        heroId: "branka",
        trait: "Stoneveil honor",
        reason: "Stepped unarmed between Barok and Larya to stop bloodshed.",
      },
      awardedInEncounter: first.awardedInEncounter,
    })
    assert.equal(nextScene.granted, true)
  })

  it("enforces SRD 5.2.1 cap (no stacking > 1) and supports passing overflow to an uninspired ally", () => {
    const party = [hero("branka", "Branka", { heroicInspiration: true as const }), hero("lyra", "Lyra")]

    // Without passToHeroId, cannot stack above 1
    const stacked = awardRoleplayInspiration({
      characters: party,
      encounterId: "clan-conflict",
      award: {
        heroId: "branka",
        trait: "Soldier",
        reason: "Held the line for a bystander.",
      },
    })
    assert.equal(stacked.granted, false)
    assert.match(stacked.problem, /cannot stack/i)

    // With passToHeroId naming an ally who lacks Heroic Inspiration -> passes cleanly (SRD 5.2.1 p. 183)
    const passed = awardRoleplayInspiration({
      characters: party,
      encounterId: "clan-conflict",
      award: {
        heroId: "branka",
        trait: "Soldier",
        reason: "Held the line for a bystander.",
        passToHeroId: "lyra",
      },
    })
    assert.equal(passed.granted, true)
    assert.equal(passed.recipientId, "lyra")
    assert.equal(passed.passedFromId, "branka")
    assert.equal(hasHeroicInspiration(passed.characters[0]), true)
    assert.equal(hasHeroicInspiration(passed.characters[1]), true)

    // Passing to an ally who already holds it is refused
    const bothInspired = passed.characters
    const passToFull = awardRoleplayInspiration({
      characters: bothInspired,
      encounterId: "the-dragonbone-inn",
      award: {
        heroId: "branka",
        trait: "Soldier",
        reason: "Bought a round for the exhausted watchmen.",
        passToHeroId: "lyra",
      },
    })
    assert.equal(passToFull.granted, false)
    assert.match(passToFull.problem, /already holds/i)
  })

  it("refuses unearned player begs and blank traits/reasons", () => {
    const party = [hero("poppen", "Poppen")]
    const begged = awardRoleplayInspiration({
      characters: party,
      encounterId: "the-harvest-festival",
      award: {
        heroId: "poppen",
        trait: "Criminal",
        reason: "Player asked the GM directly for Heroic Inspiration.",
        begged: true,
      },
    })
    assert.equal(begged.granted, false)
    assert.equal(hasHeroicInspiration(begged.characters[0]), false)

    const emptyTrait = awardRoleplayInspiration({
      characters: party,
      encounterId: "the-harvest-festival",
      award: { heroId: "poppen", trait: " ", reason: "Made a joke." },
    })
    assert.equal(emptyTrait.granted, false)
  })
})
