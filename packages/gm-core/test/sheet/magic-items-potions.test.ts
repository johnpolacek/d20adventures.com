import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { describe, it } from "node:test"
import { magicItemById } from "@d20/srd/magic-items"
import { attacksOf, defensesOf } from "../../src/sheet/attack"
import { checkBonus } from "../../src/sheet/check"
import type { Featured } from "../../src/sheet/class-rules"
import { withCondition } from "../../src/sheet/conditions"
import { canBreatheUnderwater } from "../../src/sheet/environmental-hazards"
import { useBonusAction } from "../../src/sheet/features"
import { itemActiveFlySpeed } from "../../src/sheet/item-effects"
import { activateItem } from "../../src/sheet/item-spend"
import { itemActivationsOf } from "../../src/sheet/item-use"
import { itemLabel } from "../../src/sheet/items"
import { shortRest } from "../../src/sheet/rest"
import type { Sheet } from "../../src/sheet/sheet"
import { castCost, spellcastingFor, spellsOf, withCastPaid } from "../../src/sheet/spells"

const hero = (path: string) =>
  JSON.parse(readFileSync(new URL(`../../../../content/settings/realm-of-myr/adventures/${path}`, import.meta.url), "utf8")) as { sheet: Sheet }
const branka = hero("welcome-to-kordavos/characters/branka-stoneveil.json").sheet
const lyra = hero("welcome-to-kordavos/characters/1749159962941.json").sheet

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

describe("SRD 5.2.1 Potions & Oils (Batch 1)", () => {
  it("Potion of Giant Strength raises Strength for attacks, checks, and saves when higher", () => {
    const actor = pc("branka", { ...branka, weapons: ["longsword"], items: [{ id: "potion-of-giant-strength", variant: "Potion of Giant Strength (storm)" }] }, 14)
    // Base Branka Str 16 (+3), Prof +2 -> Longsword +5 (1d8 + 3), Str save +5.
    assert.equal(attacksOf(actor)[0].bonus, 5)
    assert.equal(checkBonus(actor, { kind: "save", ability: "str" }), 5)

    const drunk = useBonusAction({ characters: [actor], actorId: "branka", feature: "potion-of-giant-strength-storm", roll: falls() })
    const boosted = drunk.characters[0]
    assert.equal(boosted.sheet?.items, undefined)
    // Storm Giant Strength 29 (+9): Longsword +11 (1d8 + 9), Str save +11, Athletics +11!
    assert.equal(attacksOf(boosted)[0].bonus, 11)
    assert.equal(attacksOf(boosted)[0].damage[0].dice, "1d8 + 9")
    assert.equal(checkBonus(boosted, { kind: "save", ability: "str" }), 11)
    assert.equal(checkBonus(boosted, { kind: "ability", ability: "str" }), 9)
    assert.equal(itemLabel(magicItemById.get("potion-of-giant-strength")!), "run")

    // If base Strength is already equal or higher, no effect.
    const strong = pc("branka", { ...branka, abilityScores: { ...branka.abilityScores, str: 22 }, items: [{ id: "potion-of-giant-strength", variant: "Potion of Giant Strength (hill)" }] }, 14)
    const noop = useBonusAction({ characters: [strong], actorId: "branka", feature: "potion-of-giant-strength-hill", roll: falls() })
    assert.equal(noop.characters[0].spellEffects, undefined)
  })

  it("Potion of Poison deals 4d6 Poison damage and rolls a DC 13 Constitution save or inflicts Poisoned", () => {
    // Lyra max HP is 6, Con +0. 4d6 = 1+1+1+1 = 4 damage -> 2 HP left; Con save rolls 5 -> fails DC 13 -> Poisoned!
    const actor = pc("lyra", { ...lyra, items: [{ id: "potion-of-poison", count: 2 }] }, 6)
    const failed = useBonusAction({ characters: [actor], actorId: "lyra", feature: "potion-of-poison", roll: falls(1, 1, 1, 1, 5) })
    assert.equal(failed.characters[0].hitPoints, 2)
    assert.ok(failed.characters[0].conditions?.some((c) => c.id === "poisoned"))
    assert.equal(failed.characters[0].sheet?.items?.length, 1)

    // Second drink: 4d6 = 1+1+1+1 = 4 damage -> 2 HP left; Con save rolls 15 -> passes DC 13.
    const clean = pc("lyra", { ...lyra, items: [{ id: "potion-of-poison" }] }, 6)
    const passed = useBonusAction({ characters: [clean], actorId: "lyra", feature: "potion-of-poison", roll: falls(1, 1, 1, 1, 15) })
    assert.equal(passed.characters[0].hitPoints, 2)
    assert.equal(passed.characters[0].conditions, undefined)
    assert.equal(itemLabel(magicItemById.get("potion-of-poison")!), "run")
  })

  it("Potion of Vitality clears Exhaustion & Poisoned and maximizes Hit Point Dice on Short Rest", () => {
    const actor: Featured & { hitPoints: number } = {
      ...pc("branka", { ...branka, items: [{ id: "potion-of-vitality" }] }, 2),
      conditions: [{ id: "poisoned" }, { id: "exhaustion", level: 2 }],
    }
    const drunk = useBonusAction({ characters: [actor], actorId: "branka", feature: "potion-of-vitality", roll: falls() })
    const after = drunk.characters[0]
    assert.equal(after.conditions, undefined)
    assert.ok(after.spellEffects?.some((e) => e.spell === "potion-of-vitality"))

    // Short Rest spends 1 Hit Point Die (d10) -> maximized to 10 + Con (+3) = 13 -> caps at 14 of 14 without rolling!
    const rested = shortRest(after as Parameters<typeof shortRest>[0], { roll: falls(), hitDice: 1 })
    assert.equal(rested.character.hitPoints, 14)
    assert.equal(itemLabel(magicItemById.get("potion-of-vitality")!), "run")
  })

  it("Potion of Water Breathing, Gaseous Form, Mind Reading, Clairvoyance, Philter of Love, and Animal Friendship run cleanly", () => {
    // Water Breathing
    const wb = useBonusAction({ characters: [pc("lyra", { ...lyra, items: [{ id: "potion-of-water-breathing" }] }, 6)], actorId: "lyra", feature: "potion-of-water-breathing", roll: falls() })
    assert.equal(canBreatheUnderwater(wb.characters[0]), true)

    // Gaseous Form -> BPS resistance, Prone immunity, 10 ft Fly Speed
    const gf = useBonusAction({ characters: [pc("lyra", { ...lyra, items: [{ id: "potion-of-gaseous-form" }] }, 6)], actorId: "lyra", feature: "potion-of-gaseous-form", roll: falls() })
    const misty = gf.characters[0]
    assert.ok(defensesOf(misty).resistances?.includes("bludgeoning"))
    assert.ok(defensesOf(misty).resistances?.includes("piercing"))
    assert.ok(defensesOf(misty).resistances?.includes("slashing"))
    assert.equal(withCondition(misty, { id: "prone" }).given, false)
    assert.equal(itemActiveFlySpeed(misty), 10)

    // Mind Reading & Clairvoyance
    const mr = useBonusAction({ characters: [pc("lyra", { ...lyra, items: [{ id: "potion-of-mind-reading" }] }, 6)], actorId: "lyra", feature: "potion-of-mind-reading", roll: falls() })
    assert.ok(mr.characters[0].spellEffects?.some((e) => e.spell === "detect-thoughts" && e.amount === 13))
    const cv = useBonusAction({ characters: [pc("lyra", { ...lyra, items: [{ id: "potion-of-clairvoyance" }] }, 6)], actorId: "lyra", feature: "potion-of-clairvoyance", roll: falls() })
    assert.ok(cv.characters[0].spellEffects?.some((e) => e.spell === "clairvoyance"))

    // Philter of Love administered to another charms them
    const giver = pc("branka", { ...branka, items: [{ id: "philter-of-love" }] }, 14)
    const target = pc("lyra", lyra, 6)
    const charmed = useBonusAction({ characters: [giver, target], actorId: "branka", feature: "philter-of-love", target: "lyra", roll: falls() })
    assert.ok(charmed.characters[1].conditions?.some((c) => c.id === "charmed" && c.source === "branka"))

    // Potion of Animal Friendship can cast level 3 Animal Friendship DC 13 and consumes the potion
    const af = pc("branka", { ...branka, items: [{ id: "potion-of-animal-friendship" }] }, 14)
    assert.ok(spellsOf(af).some((s) => s.spell.id === "animal-friendship" && s.item?.cost === "consumable"))
    assert.equal(spellcastingFor(af, "animal-friendship")?.saveDc, 13)
    const cost = castCost(af, "animal-friendship")
    assert.ok("cost" in cost)
    assert.equal(cost.cost.level, 3)
    const paid = withCastPaid(af, cost.cost, falls())
    assert.equal(paid.character.sheet?.items, undefined)
  })

  it("Oil of Etherealness, Oil of Sharpness, and Oil of Slipperiness run via activateItem", () => {
    // Oil of Etherealness
    const eth = pc("branka", { ...branka, items: [{ id: "oil-of-etherealness" }] }, 14)
    assert.ok(itemActivationsOf(eth).some((a) => a.id === "oil-of-etherealness"))
    const ethRes = activateItem({ characters: [eth], actorId: "branka", itemId: "oil-of-etherealness", roll: falls() })
    assert.equal(ethRes.problem, undefined)
    assert.equal(ethRes.characters[0].sheet?.items, undefined)
    assert.ok(ethRes.characters[0].spellEffects?.some((e) => e.spell === "etherealness" && e.away))

    // Oil of Sharpness turns nonmagical Slashing/Piercing Melee weapon into +3 Weapon, refuses Bludgeoning
    const sharp = pc("branka", { ...branka, weapons: ["warhammer", "longsword"], items: [{ id: "oil-of-sharpness" }] }, 14)
    const bad = activateItem({ characters: [sharp], actorId: "branka", itemId: "oil-of-sharpness", weaponId: "warhammer", roll: falls() })
    assert.ok(bad.problem)
    const good = activateItem({ characters: [sharp], actorId: "branka", itemId: "oil-of-sharpness", weaponId: "longsword", roll: falls() })
    assert.equal(good.problem, undefined)
    assert.deepEqual(good.characters[0].sheet?.items, [{ id: "weapon-1-2-or-3", variant: "+3", base: "longsword" }])
    // Branka Longsword +5 -> +8 (1d8 + 6)
    const sword = attacksOf(good.characters[0]).find((a) => a.id === "longsword")
    assert.equal(sword?.bonus, 8)
    assert.equal(sword?.damage[0].dice, "1d8 + 6")

    // Oil of Slipperiness: creature mode -> Freedom of Movement (blocks magical Restrained); ground mode -> Grease
    const slip = pc("branka", { ...branka, items: [{ id: "oil-of-slipperiness", count: 2 }] }, 14)
    const fom = activateItem({ characters: [slip], actorId: "branka", itemId: "oil-of-slipperiness", mode: "creature", roll: falls() })
    assert.equal(fom.problem, undefined)
    assert.ok(fom.characters[0].spellEffects?.some((e) => e.spell === "freedom-of-movement"))
    assert.equal(withCondition(fom.characters[0], { id: "restrained", spell: "entangle" }).given, false)

    const grease = activateItem({ characters: fom.characters, actorId: "branka", itemId: "oil-of-slipperiness", mode: "ground", at: { x: 10, y: 10 }, roll: falls() })
    assert.equal(grease.problem, undefined)
    assert.ok(grease.characters[0].spellEffects?.some((e) => e.spell === "grease"))
    assert.equal(grease.characters[0].sheet?.items, undefined)

    // Potion of Longevity runs in full (Phase 2.4)
    assert.equal(itemLabel(magicItemById.get("potion-of-longevity")!), "run")
  })
})
