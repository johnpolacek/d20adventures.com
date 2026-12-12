import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { describe, it } from "node:test"
import { magicItemById } from "@d20/srd/magic-items"
import { sheetModes } from "../../src/sheet/check"
import type { Featured } from "../../src/sheet/class-rules"
import { deathSave, withDamage } from "../../src/sheet/death"
import { deriveSheet, sheetProblems } from "../../src/sheet/derive"
import { canBreatheUnderwater } from "../../src/sheet/environmental-hazards"
import {
  itemAttackDefenseModes,
  itemColdWeatherImmune,
  itemConditionalSkillBonuses,
  itemInitiativeAdvantage,
  itemLanguages,
  itemWardsSpell,
} from "../../src/sheet/item-effects"
import { activateItem } from "../../src/sheet/item-spend"
import { itemLabel } from "../../src/sheet/items"
import { jumpMultiplier } from "../../src/sheet/jump"
import { longRest, passHours, shortRest } from "../../src/sheet/rest"
import type { Sheet } from "../../src/sheet/sheet"

const hero = (path: string) =>
  JSON.parse(readFileSync(new URL(`../../../../content/settings/realm-of-myr/adventures/${path}`, import.meta.url), "utf8")) as { sheet: Sheet }
const branka = hero("welcome-to-kordavos/characters/branka-stoneveil.json").sheet // Dwarf Fighter
const lyra = hero("welcome-to-kordavos/characters/1749159962941.json").sheet // Human Wizard

const falls =
  (...dice: number[]) =>
  () => {
    if (!dice.length) throw new Error("No die left to roll.")
    return dice.shift() as number
  }

const pc = (id: string, sheet: Sheet, hitPoints: number): Featured & { hitPoints: number } => ({
  id,
  name: id[0].toUpperCase() + id.slice(1),
  type: "pc",
  sheet,
  hitPoints,
})

describe("SRD 5.2.1 Passive & Worn Magic Items (Batch 2)", () => {
  it("Amulet of Proof against Detection and Location wards against Divination spells", () => {
    const sheet: Sheet = { ...lyra, items: [{ id: "amulet-of-proof-against-detection-and-location", attuned: true }] }
    assert.deepEqual(sheetProblems(sheet), [])
    assert.equal(itemWardsSpell(sheet, "detect-magic"), true)
    assert.equal(itemWardsSpell(sheet, "scrying"), true)
    assert.equal(itemWardsSpell(sheet, "fireball"), false)
    assert.equal(itemLabel(magicItemById.get("amulet-of-proof-against-detection-and-location")!), "run")
  })

  it("Belt of Dwarvenkind raises Con +2, grants Dwarvish, and gives non-dwarves Darkvision 60 and Poison Resistance", () => {
    // Human (Lyra): gets Con +2 (10 -> 12), Dwarvish, Darkvision 60, Poison Resistance
    const human: Sheet = { ...lyra, items: [{ id: "belt-of-dwarvenkind", attuned: true }] }
    assert.deepEqual(sheetProblems(human), [])
    const derivedHuman = deriveSheet(human)
    assert.equal(derivedHuman.abilityScores.con, 12)
    assert.ok(derivedHuman.resistances.includes("poison"))
    assert.ok(derivedHuman.senses.some((s) => s.type === "darkvision" && s.range === 60))
    assert.deepEqual(itemLanguages(human), ["dwarvish"])

    // Dwarf (Branka): gets Con +2 (16 -> 18) and Dwarvish; non-dwarf extra effects gated off
    const dwarf: Sheet = { ...branka, items: [{ id: "belt-of-dwarvenkind", attuned: true }] }
    assert.equal(deriveSheet(dwarf).abilityScores.con, 18)
    assert.equal(itemLabel(magicItemById.get("belt-of-dwarvenkind")!), "run")
  })

  it("Boots of Elvenkind, Boots of Striding and Springing, Boots of the Winterlands, and Ring of Warmth run in full", () => {
    const elven: Sheet = { ...lyra, items: [{ id: "boots-of-elvenkind" }] }
    assert.ok(sheetModes({ type: "pc", sheet: elven }, { kind: "skill", skill: "stealth" }).some((m) => m.mode === "advantage"))
    assert.equal(itemLabel(magicItemById.get("boots-of-elvenkind")!), "run")

    const striding: Sheet = { ...branka, items: [{ id: "boots-of-striding-and-springing", attuned: true }] }
    assert.equal(jumpMultiplier({ sheet: striding }), 3)
    assert.equal(itemLabel(magicItemById.get("boots-of-striding-and-springing")!), "run")

    const winter: Sheet = { ...lyra, items: [{ id: "boots-of-the-winterlands", attuned: true }] }
    assert.ok(deriveSheet(winter).resistances.includes("cold"))
    assert.equal(itemColdWeatherImmune(winter), true)
    assert.equal(itemLabel(magicItemById.get("boots-of-the-winterlands")!), "run")

    const warmth: Sheet = { ...lyra, items: [{ id: "ring-of-warmth", attuned: true }] }
    assert.equal(itemColdWeatherImmune(warmth), true)
    assert.equal(itemLabel(magicItemById.get("ring-of-warmth")!), "run")
  })

  it("Cloak of Displacement imposes Disadvantage on attacks until taking damage or Speed 0", () => {
    const cloaked = pc("lyra", { ...lyra, items: [{ id: "cloak-of-displacement", attuned: true }] }, 6)
    assert.equal(itemAttackDefenseModes(cloaked).length, 1)
    assert.equal(itemAttackDefenseModes(cloaked)[0].mode, "disadvantage")
    // Suppressed when Speed is 0 (Grappled / Restrained)
    assert.equal(itemAttackDefenseModes({ ...cloaked, conditions: [{ id: "restrained" }] }).length, 0)
    // Suppressed when taking damage until start of next turn
    const hurt = withDamage(cloaked, 2).character
    assert.equal(itemAttackDefenseModes(hurt).length, 0)
    assert.equal(itemLabel(magicItemById.get("cloak-of-displacement")!), "run")
  })

  it("Cloak of the Manta Ray, Necklace of Adaptation, and Slippers of Spider Climbing run in full", () => {
    const manta: Sheet = { ...lyra, items: [{ id: "cloak-of-the-manta-ray", attuned: true }] }
    assert.equal(deriveSheet(manta).speeds.swim, 60)
    assert.equal(canBreatheUnderwater({ type: "pc", sheet: manta }), true)
    assert.equal(itemLabel(magicItemById.get("cloak-of-the-manta-ray")!), "run")

    const neck: Sheet = { ...lyra, items: [{ id: "necklace-of-adaptation", attuned: true }] }
    assert.equal(canBreatheUnderwater({ type: "pc", sheet: neck }), true)
    assert.equal(itemLabel(magicItemById.get("necklace-of-adaptation")!), "run")

    const slippers: Sheet = { ...lyra, items: [{ id: "slippers-of-spider-climbing", attuned: true }] }
    assert.equal(deriveSheet(slippers).speeds.climb, 30)
    assert.equal(itemLabel(magicItemById.get("slippers-of-spider-climbing")!), "run")
  })

  it("Eyes of the Eagle, Eyes of Minute Seeing, Gloves of Swimming and Climbing, Gloves of Thievery, and Robe of Eyes run in full", () => {
    const eagle: Sheet = { ...lyra, items: [{ id: "eyes-of-the-eagle" }] }
    assert.ok(sheetModes({ type: "pc", sheet: eagle }, { kind: "skill", skill: "perception" }).some((m) => m.mode === "advantage"))
    assert.equal(deriveSheet(eagle).passivePerception, deriveSheet(lyra).passivePerception + 5)
    assert.equal(itemLabel(magicItemById.get("eyes-of-the-eagle")!), "run")

    const minute: Sheet = { ...lyra, items: [{ id: "eyes-of-minute-seeing" }] }
    assert.ok(sheetModes({ type: "pc", sheet: minute }, { kind: "skill", skill: "investigation" }).some((m) => m.mode === "advantage"))
    assert.ok(deriveSheet(minute).senses.some((s) => s.type === "darkvision" && s.range === 1))
    assert.equal(itemLabel(magicItemById.get("eyes-of-minute-seeing")!), "run")

    const swimGloves: Sheet = { ...lyra, items: [{ id: "gloves-of-swimming-and-climbing", attuned: true }] }
    assert.equal(deriveSheet(swimGloves).speeds.climb, 30)
    assert.equal(deriveSheet(swimGloves).speeds.swim, 30)
    assert.equal(itemConditionalSkillBonuses(swimGloves, "athletics")[0]?.value, 5)
    assert.equal(itemLabel(magicItemById.get("gloves-of-swimming-and-climbing")!), "run")

    const thievery: Sheet = { ...lyra, items: [{ id: "gloves-of-thievery" }] }
    assert.equal(deriveSheet(thievery).skills["sleight-of-hand"].bonus, deriveSheet(lyra).skills["sleight-of-hand"].bonus + 5)
    assert.equal(itemLabel(magicItemById.get("gloves-of-thievery")!), "run")

    const robe: Sheet = { ...lyra, items: [{ id: "robe-of-eyes", attuned: true }] }
    assert.ok(deriveSheet(robe).senses.some((s) => s.type === "truesight" && s.range === 120))
    assert.ok(sheetModes({ type: "pc", sheet: robe }, { kind: "skill", skill: "perception" }).some((m) => m.mode === "advantage"))
    assert.equal(itemLabel(magicItemById.get("robe-of-eyes")!), "run")
  })

  it("Periapt of Wound Closure lifts Death Saves < 10 to 10 and doubles Hit Point Die healing", () => {
    const periaptSheet: Sheet = { ...branka, items: [{ id: "periapt-of-wound-closure", attuned: true }] }
    assert.deepEqual(sheetProblems(periaptSheet), [])
    // Death save roll of 1 becomes 10 -> success!
    const dyingHero = { id: "branka", name: "Branka", type: "pc" as const, sheet: periaptSheet, hitPoints: 0 }
    const saved = deathSave(dyingHero, 1)
    assert.equal(saved.natural, 10)
    assert.equal(saved.success, true)
    assert.equal(saved.saves.successes, 1)

    // Short Rest Hit Point Die: roll 2 + Con (+3) = 5, doubled to 10! From 2 HP -> 12 of 14!
    const wounded = pc("branka", periaptSheet, 2)
    const rested = shortRest(wounded as Parameters<typeof shortRest>[0], { roll: falls(2), hitDice: 1 })
    assert.equal(rested.character.hitPoints, 12)
    assert.equal(itemLabel(magicItemById.get("periapt-of-wound-closure")!), "run")
  })

  it("Periapt of Health heals 2d4 + 2 once per dawn via activateItem and recharges on Long Rest", () => {
    const heroWithPeriapt = pc("branka", { ...branka, items: [{ id: "periapt-of-health", attuned: true }] }, 4)
    const used = activateItem({ characters: [heroWithPeriapt], actorId: "branka", itemId: "periapt-of-health", roll: falls(3, 2) })
    assert.equal(used.problem, undefined)
    // 3 + 2 + 2 = 7 healed -> 4 + 7 = 11 of 14
    assert.equal(used.characters[0].hitPoints, 11)
    // Second use same day refused
    const again = activateItem({ characters: used.characters, actorId: "branka", itemId: "periapt-of-health", roll: falls() })
    assert.ok(again.problem)
    // Long Rest restores use
    const rested = longRest(used.characters[0] as Parameters<typeof longRest>[0], { roll: falls() })
    assert.equal(rested.character.sheet?.items?.[0].used, undefined)
    assert.equal(itemLabel(magicItemById.get("periapt-of-health")!), "run")
  })

  it("Ring of Regeneration heals 1d6 per 10 minutes during downtime/Short Rest while at 1+ HP", () => {
    const ringSheet: Sheet = { ...branka, items: [{ id: "ring-of-regeneration", attuned: true }] }
    const wounded = pc("branka", ringSheet, 2)
    // 1 hour = 6 intervals of 10 min -> stops once at max HP (14). Rolls 4, 4, 4 = 12 -> 14 of 14!
    const passed = passHours(wounded as Parameters<typeof passHours>[0], 1, falls(4, 4, 4))
    assert.equal(passed.character.hitPoints, 14)
    assert.equal(itemLabel(magicItemById.get("ring-of-regeneration")!), "run")
  })

  it("Ring of Mind Shielding wards thought/lie spells and toggles visibility via activateItem", () => {
    const ringSheet: Sheet = { ...lyra, items: [{ id: "ring-of-mind-shielding", attuned: true }] }
    assert.equal(itemWardsSpell(ringSheet, "detect-thoughts"), true)
    assert.equal(itemWardsSpell(ringSheet, "zone-of-truth"), true)
    const actor = pc("lyra", ringSheet, 6)
    const hidden = activateItem({ characters: [actor], actorId: "lyra", itemId: "ring-of-mind-shielding", roll: falls() })
    assert.ok(hidden.characters[0].spellEffects?.some((e) => e.spell === "item:ring-of-mind-shielding:invisible"))
    assert.equal(itemLabel(magicItemById.get("ring-of-mind-shielding")!), "run")
  })

  it("Ioun Stone variants raise ability scores, Proficiency Bonus, AC, Initiative/Perception, and regenerate HP", () => {
    const mastery: Sheet = { ...branka, items: [{ id: "ioun-stone", variant: "Mastery", attuned: true }] }
    assert.deepEqual(sheetProblems(mastery), [])
    assert.equal(deriveSheet(mastery).proficiencyBonus, 3) // base 2 + 1 Mastery

    const protection: Sheet = { ...lyra, items: [{ id: "ioun-stone", variant: "Protection", attuned: true }] }
    assert.equal(deriveSheet(protection).armorClass, deriveSheet(lyra).armorClass + 1)

    const agility: Sheet = { ...lyra, items: [{ id: "ioun-stone", variant: "Agility", attuned: true }] }
    assert.equal(deriveSheet(agility).abilityScores.dex, 12)

    const awareness: Sheet = { ...lyra, items: [{ id: "ioun-stone", variant: "Awareness", attuned: true }] }
    assert.equal(itemInitiativeAdvantage(awareness), true)
    assert.ok(sheetModes({ type: "pc", sheet: awareness }, { kind: "skill", skill: "perception" }).some((m) => m.mode === "advantage"))

    const regen: Sheet = { ...branka, items: [{ id: "ioun-stone", variant: "Regeneration", attuned: true }] }
    const passed = passHours(pc("branka", regen, 1) as Parameters<typeof passHours>[0], 1, falls())
    assert.equal(passed.character.hitPoints, 14) // +15 capped at 14
  })
})
