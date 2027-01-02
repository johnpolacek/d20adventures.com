import assert from "node:assert/strict"
import test from "node:test"
import { heroEpiloguesOf, type EpilogueHero } from "../../src/story/epilogue"
import { partedFlag } from "../../src/story/judged"

const THALBERN: EpilogueHero = { id: "thalbern", name: "Thalbern", type: "pc", race: "Human", archetype: "Ranger" }
const LYRA: EpilogueHero = { id: "1749159962941", name: "Lyra Silvanus", type: "pc", race: "Elf", archetype: "Wizard" }
const POPPEN: EpilogueHero = { id: "1749307435667", name: "Poppen Quickfoot", type: "pc", race: "Halfling", archetype: "Rogue" }
const BRANKA: EpilogueHero = { id: "branka-stoneveil", name: "Branka Stoneveil", type: "pc", race: "Dwarf", archetype: "Fighter" }
const MILOS: EpilogueHero = { id: "milos-radan", name: "Milos Radan", type: "pc", race: "Human", archetype: "Cleric" }
const CUSTOM: EpilogueHero = {
  id: "custom-aria",
  name: "Aria Vance",
  type: "pc",
  race: "Tiefling",
  archetype: "Bard",
  sheet: { level: 3, background: "Wayfarer" },
}
const NPC: EpilogueHero = { id: "silas", name: "Silas", type: "npc", race: "Human", archetype: "Rogue" }

test("heroEpiloguesOf produces distinct bespoke epilogues for every hero across all 11 Myr endings", () => {
  const myrEndings = [
    { planId: "the-midnight-summons", id: "preparing-for-the-city", cast: [THALBERN] },
    { planId: "the-midnight-summons", id: "back-home", cast: [THALBERN] },
    { planId: "covert-cargo", id: "return-to-the-city", cast: [LYRA, POPPEN, THALBERN] },
    { planId: "covert-cargo", id: "down-the-mordava", cast: [LYRA, POPPEN, THALBERN] },
    { planId: "covert-cargo", id: "the-end", cast: [LYRA, POPPEN, THALBERN] },
    { planId: "the-road-to-kordavos", id: "the-gates-ahead", cast: [THALBERN, LYRA, POPPEN] },
    { planId: "the-road-to-kordavos", id: "the-river-approach", cast: [THALBERN, LYRA, POPPEN] },
    { planId: "welcome-to-kordavos", id: "the-new-dawn", cast: [BRANKA, MILOS, THALBERN, LYRA, POPPEN] },
    { planId: "welcome-to-kordavos", id: "vengeance-of-the-blackthorn", cast: [BRANKA, MILOS, THALBERN, LYRA, POPPEN] },
    { planId: "welcome-to-kordavos", id: "the-fugitives", cast: [BRANKA, MILOS, THALBERN, LYRA, POPPEN] },
    { planId: "welcome-to-kordavos", id: "the-dust-settles", cast: [BRANKA, MILOS, THALBERN, LYRA, POPPEN] },
  ]

  const thalbernTexts = new Set<string>()
  for (const e of myrEndings) {
    const out = heroEpiloguesOf({
      planId: e.planId,
      endingEncounterId: e.id,
      characters: [...e.cast, NPC],
    })
    assert.equal(out.length, e.cast.length, `only PCs get epilogues in ${e.id}`)
    for (const item of out) {
      assert.ok(item.epithet.length > 0)
      assert.ok(item.text.length > 40)
      assert.equal(item.fallen, false)
    }
    const t = out.find((x) => x.characterId === "thalbern")
    if (t) thalbernTexts.add(t.text)
  }
  assert.equal(thalbernTexts.size, myrEndings.length, "Thalbern gets a distinct epilogue for every Myr ending")
})

test("heroEpiloguesOf writes memorial epilogues for fallen heroes, custom hero epilogues, and engine deed flourishes", () => {
  const fallenBranka: EpilogueHero = { ...BRANKA, dead: true, hitPoints: 0 }
  const out = heroEpiloguesOf({
    planId: "welcome-to-kordavos",
    endingEncounterId: "the-new-dawn",
    characters: [fallenBranka, CUSTOM],
    worldState: {
      flags: { "silverhand.deal": "allied" },
    },
    turns: [
      {
        encounterId: "final-confrontation",
        story: [
          { kind: "roll", by: { step: "roll", character: CUSTOM.id }, character: CUSTOM.id, name: CUSTOM.name, check: "Persuasion", natural: 20, total: 24, dc: 15, success: true },
          { kind: "roll", by: { step: "roll", character: CUSTOM.id }, character: CUSTOM.id, name: CUSTOM.name, check: "Attack", natural: 20, total: 25, dc: 14, success: true },
        ],
      },
    ],
  })
  assert.equal(out.length, 2)
  assert.equal(out[0].fallen, true)
  assert.match(out[0].epithet, /Fallen/)
  assert.match(out[0].text, /Branka Stoneveil/)
  assert.equal(out[1].fallen, false)
  assert.match(out[1].text, /Aria Vance/)
  assert.match(out[1].text, /Silverhand/)
})

test("heroEpiloguesOf handles custom adventures and empty parties gracefully", () => {
  const empty = heroEpiloguesOf({ planId: "homebrew", endingEncounterId: "finale", characters: [NPC] })
  assert.deepEqual(empty, [])

  const custom = heroEpiloguesOf({
    planId: "homebrew",
    adventureTitle: "The Sunken Vault",
    endingEncounterId: "vault-cleared",
    endingTitle: "Sunlight Above the Reef",
    characters: [CUSTOM],
  })
  assert.equal(custom.length, 1)
  assert.match(custom[0].text, /The Sunken Vault/)
  assert.match(custom[0].text, /Sunlight Above the Reef/)
})

test("Cargo separates the book, the boat and the path, including older saves", () => {
  for (const endingEncounterId of ["the-end", "return-to-the-city", "down-the-mordava"]) {
    const ending = (flags: Record<string, boolean | string>) => heroEpiloguesOf({
      planId: "covert-cargo", endingEncounterId, characters: [LYRA, THALBERN, POPPEN], worldState: { flags },
    }).map(h => h.text)
    const held = { "oathStone.reachedKordavos": false, "cargo.outcome": "held-boat" }
    assert.doesNotMatch(ending(held)[0], /damp|dry/)
    assert.match(ending(held)[1], /moored boat/)
    assert.match(ending({ ...held, "cargo.lyraWet": true })[0], /damp/)
    const ran = ending({ "oathStone.reachedKordavos": true, "cargo.outcome": "escaped" })
    assert.match(ran[0], /pine needles/)
    assert.doesNotMatch(ran[0], /damp|dry/)
    assert.match(ran[1], /tug disappear/)
    assert.doesNotMatch(ending({})[0], /damp|dry|pine needles/)
    assert.match(ending({ "cargo.caseStolen": true })[2], /miss that case/)
    assert.match(ending({ "oathStone.reachedKordavos": false, "oathStone.custody": "taken-upriver" })[1], /captured tug lies under the willows/)
    assert.match(ending({ "oathStone.reachedKordavos": false, "oathStone.custody": "hidden-sunk" })[1], /under the shallow water/)
    assert.match(ending({ "oathStone.reachedKordavos": false, "oathStone.custody": "returned-wollandora" })[1], /Wollandora's keeping/)
    assert.match(ending({ "oathStone.reachedKordavos": false, "oathStone.custody": "hidden-ashore" })[1], /drag marks/)
    for (const custody of ["blackthorn-tug", "hidden-sunk"]) assert.match(ending({ "cargo.waited": true, "oathStone.custody": custody })[1], /eight men with lanterns/)
  }

  // Those who came in on Blackthorn's tug were not on the bank to watch it go.
  for (const flags of [{ "cargo.allAboard": true, "cargo.outcome": "escaped" }, { "cargo.sailedIn": true, "cargo.outcome": "held-boat", "cargo.caseStolen": true }]) {
    const rode = heroEpiloguesOf({
      planId: "covert-cargo", endingEncounterId: "down-the-mordava", characters: [LYRA, THALBERN, POPPEN, CUSTOM],
      worldState: { flags: { ...flags, "oathStone.reachedKordavos": true, "oathStone.custody": "blackthorn-tug" } as never },
    }).map(h => h.text)
    assert.doesNotMatch(rode.join("\n"), /pine needles|tug disappear|bank trail|miss that case/)
    assert.match(rode[1], /make their tug fast/)
    // Those who sailed it in themselves were taken for thieves. The stowaways were not seen.
    if ("cargo.sailedIn" in flags) {
      for (const [n, words] of [/the sergeant/, /two dock guards/, /his irons/, /taken for a thief/].entries()) assert.match(rode[n], words)
      assert.doesNotMatch(rode.join("\n"), /barge|unseen|no name/)
    } else assert.match(rode[3], /into a passing barge, .* steps ashore/)
  }

  // One who parted from the others closes where their own choice led, and not aboard with them.
  const flags = { "cargo.sailedIn": true, "cargo.outcome": "held-boat", "oathStone.reachedKordavos": false, "oathStone.custody": "taken-upriver", [partedFlag(CUSTOM.id)]: "down-the-mordava", [partedFlag(THALBERN.id)]: "the-end" }
  const parted = heroEpiloguesOf({ planId: "covert-cargo", endingEncounterId: "return-to-the-city", characters: [POPPEN, CUSTOM, THALBERN], worldState: { flags } })
  assert.match(parted[0].text, /Festival crowd/)
  assert.match(parted[1].text, /follows the Mordava bank trail/)
  assert.equal(parted[2].epithet, "Watcher of the Valkarr Woods")
  assert.doesNotMatch(parted[2].text, /captured tug/)
  assert.equal(heroEpiloguesOf({ planId: "covert-cargo", endingEncounterId: "return-to-the-city", characters: [{ ...THALBERN, dead: true }], worldState: { flags } })[0].fallen, true)

  // MS-2 & RK-3: back-home honors refusal without reversing it; river approach does not assume silver paid over rowing
  const homeThalbern = heroEpiloguesOf({ planId: "the-midnight-summons", endingEncounterId: "back-home", characters: [THALBERN] })[0]
  assert.doesNotMatch(homeThalbern.text, /by nightfall|sets out down the Mordava/i)
  const riverPoppen = heroEpiloguesOf({ planId: "the-road-to-kordavos", endingEncounterId: "the-river-approach", characters: [POPPEN] })[0]
  assert.doesNotMatch(riverPoppen.text, /silver piece/i)
})
