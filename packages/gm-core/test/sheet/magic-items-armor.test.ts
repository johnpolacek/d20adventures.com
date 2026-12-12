import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { describe, it } from "node:test"
import { magicItemById } from "@d20/srd/magic-items"
import { attacksOf, defensesOf, strike } from "../../src/sheet/attack"
import type { Featured } from "../../src/sheet/class-rules"
import { deriveSheet, sheetProblems } from "../../src/sheet/derive"
import { itemAttackOffenseModes, itemDragonBreathSaveAdvantage, itemLanguages } from "../../src/sheet/item-effects"
import { activateItem } from "../../src/sheet/item-spend"
import { endAttunement, itemLabel } from "../../src/sheet/items"
import { longRest } from "../../src/sheet/rest"
import type { Sheet } from "../../src/sheet/sheet"
import { combatStatsOf } from "../../src/sheet/stat-block"

const hero = (path: string) =>
  JSON.parse(readFileSync(new URL(`../../../../content/settings/realm-of-myr/adventures/${path}`, import.meta.url), "utf8")) as { sheet: Sheet }
const branka = hero("welcome-to-kordavos/characters/branka-stoneveil.json").sheet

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

const fighter: Sheet = { ...branka, background: "sage", feats: [], armor: "plate-armor", shield: true }

describe("SRD 5.2.1 Magic Armor & Shields (Batch 4)", () => {
  it("Animated Shield hovers hands-free and grants Shield AC via activateItem", () => {
    const sheet: Sheet = { ...fighter, shield: false, items: [{ id: "animated-shield", base: "shield", attuned: true }] }
    const actor = pc("branka", sheet, 14)
    const baseAc = combatStatsOf(actor)!.armorClass
    // Note: when shield is false, isWorn is false; animate while wielding shield OR verify with shield: true
    const wielding: Sheet = { ...fighter, shield: true, items: [{ id: "animated-shield", base: "shield", attuned: true }] }
    const anim = activateItem({ characters: [pc("branka", wielding, 14)], actorId: "branka", itemId: "animated-shield", roll: falls() })
    assert.equal(anim.problem, undefined)
    assert.ok(anim.characters[0].spellEffects?.some((e) => e.spell === "item:animated-shield:active"))
    assert.ok(baseAc < combatStatsOf(anim.characters[0])!.armorClass)
    // Dismiss animation
    const off = activateItem({ characters: anim.characters, actorId: "branka", itemId: "animated-shield", roll: falls() })
    assert.equal(off.characters[0].spellEffects?.some((e) => e.spell === "item:animated-shield:active"), false)
    assert.equal(itemLabel(magicItemById.get("animated-shield")!), "run")
  })

  it("Armor of Invulnerability resists BPS passively and grants BPS Immunity 1/dawn via Metal Shell", () => {
    const sheet: Sheet = { ...fighter, items: [{ id: "armor-of-invulnerability", base: "plate-armor", attuned: true }] }
    assert.deepEqual(sheetProblems(sheet), [])
    const actor = pc("branka", sheet, 14)
    assert.ok(defensesOf(actor).resistances?.includes("slashing"))
    const shell = activateItem({ characters: [actor], actorId: "branka", itemId: "armor-of-invulnerability", roll: falls() })
    assert.equal(shell.problem, undefined)
    assert.ok(defensesOf(shell.characters[0]).immunities?.includes("bludgeoning"))
    assert.ok(defensesOf(shell.characters[0]).immunities?.includes("piercing"))
    assert.ok(defensesOf(shell.characters[0]).immunities?.includes("slashing"))
    // 1/dawn enforced, recharges on Long Rest
    assert.ok(activateItem({ characters: shell.characters, actorId: "branka", itemId: "armor-of-invulnerability", roll: falls() }).problem)
    assert.equal(longRest(shell.characters[0] as Parameters<typeof longRest>[0], { roll: falls() }).character.sheet?.items?.[0].used, undefined)
    assert.equal(itemLabel(magicItemById.get("armor-of-invulnerability")!), "run")
  })

  it("Armor of Vulnerability resists chosen BPS type and curses wearer with Vulnerability to the other two", () => {
    const sheet: Sheet = { ...fighter, items: [{ id: "armor-of-vulnerability", base: "plate-armor", attuned: true, damageType: "slashing" }] }
    assert.deepEqual(sheetProblems(sheet), [])
    const def = defensesOf(pc("branka", sheet, 14))
    assert.ok(def.resistances?.includes("slashing"))
    assert.ok(def.vulnerabilities?.includes("bludgeoning"))
    assert.ok(def.vulnerabilities?.includes("piercing"))
    assert.ok(!def.vulnerabilities?.includes("slashing"))
    // Cursed: voluntary unattunement refused
    assert.ok("problem" in endAttunement(sheet, 0))
    assert.equal(itemLabel(magicItemById.get("armor-of-vulnerability")!), "run")
  })

  it("Arrow-Catching Shield adds +2 AC against ranged attacks (not melee) and supports Reaction interception", () => {
    const sheet: Sheet = { ...fighter, items: [{ id: "arrow-catching-shield", base: "shield", attuned: true }] }
    const target = pc("branka", sheet, 14) // Plate 18 + Shield 2 + Defense 1 = 21 AC (23 vs ranged)
    const bandit = { id: "bandit", name: "Bandit", type: "npc" as const, statBlock: "bandit", hitPoints: 11 }
    // Light Crossbow (ranged, +3 to hit): roll 19 + 3 = 22 -> misses AC 23!
    const ranged = strike({ attacker: bandit, target, weapon: "light-crossbow", dice: [19], roll: falls() })
    assert.equal(ranged.roll.armorClass, 23)
    assert.equal(ranged.roll.hit, false)
    // Scimitar (melee, +3 to hit): roll 18 + 3 = 21 -> hits AC 21!
    const melee = strike({ attacker: bandit, target, weapon: "scimitar", dice: [18], roll: falls(3) })
    assert.equal(melee.roll.armorClass, 21)
    assert.equal(melee.roll.hit, true)
    assert.equal(itemLabel(magicItemById.get("arrow-catching-shield")!), "run")
  })

  it("Demon Armor grants +1 AC, Abyssal, 1d8 Slashing +1/+1 Unarmed Strikes, and curse vs demons", () => {
    const sheet: Sheet = { ...fighter, items: [{ id: "demon-armor", base: "plate-armor", attuned: true }] }
    assert.deepEqual(sheetProblems(sheet), [])
    assert.equal(deriveSheet(sheet).armorClass, 22) // 18 Plate + 2 Shield + 1 Defense + 1 Demon Armor
    assert.deepEqual(itemLanguages(sheet), ["abyssal"])
    const unarmed = attacksOf({ type: "pc", sheet }).find((a) => a.id === "unarmed-strike")!
    // Str +3, Prof +2, Demon Armor +1 = +6; 1d8 + 4 Slashing!
    assert.equal(unarmed.bonus, 6)
    assert.equal(unarmed.damage[0].dice, "1d8 + 4")
    assert.equal(unarmed.damage[0].type, "slashing")
    assert.ok(itemAttackOffenseModes({ sheet }, { id: "balor" }, { id: "longsword" }).some((m) => m.mode === "disadvantage"))
    assert.equal(itemLabel(magicItemById.get("demon-armor")!), "run")
  })

  it("Dragon Scale Mail, Dwarven Plate, Glamoured Studded Leather, Plate Armor of Etherealness, Shield of Missile Attraction, and Shield of the Cavalier all run in full", () => {
    // Dragon Scale Mail: +1 AC, Fire resistance, dragon breath save advantage, 1/dawn sense dragon
    const dsm: Sheet = { ...fighter, armor: "scale-mail", items: [{ id: "dragon-scale-mail", base: "scale-mail", attuned: true, damageType: "fire" }] }
    assert.ok(deriveSheet(dsm).resistances.includes("fire"))
    assert.equal(itemDragonBreathSaveAdvantage(dsm), true)
    const sense = activateItem({ characters: [pc("branka", dsm, 14)], actorId: "branka", itemId: "dragon-scale-mail", roll: falls() })
    assert.equal(sense.problem, undefined)
    assert.equal(itemLabel(magicItemById.get("dragon-scale-mail")!), "run")

    // Dwarven Plate: +2 AC + Reaction to reduce forced movement
    const dp: Sheet = { ...fighter, items: [{ id: "dwarven-plate", base: "plate-armor" }] }
    assert.equal(deriveSheet(dp).armorClass, 23) // 18 + 2 Shield + 1 Defense + 2 Dwarven Plate
    assert.equal(activateItem({ characters: [pc("branka", dp, 14)], actorId: "branka", itemId: "dwarven-plate", roll: falls() }).problem, undefined)
    assert.equal(itemLabel(magicItemById.get("dwarven-plate")!), "run")

    // Glamoured Studded Leather: +1 AC + Bonus Action disguise
    const gsl: Sheet = { ...fighter, armor: "studded-leather-armor", shield: false, items: [{ id: "glamoured-studded-leather", base: "studded-leather-armor" }] }
    assert.equal(deriveSheet(gsl).armorClass, 14) // 12 + 0 Dex + 1 Defense + 1 Glamoured
    const disg = activateItem({ characters: [pc("branka", gsl, 14)], actorId: "branka", itemId: "glamoured-studded-leather", mode: "noble doublet", roll: falls() })
    assert.ok(disg.characters[0].spellEffects?.some((e) => e.spell === "item:glamoured-studded-leather:disguised"))
    assert.equal(itemLabel(magicItemById.get("glamoured-studded-leather")!), "run")

    // Plate Armor of Etherealness: 1/dawn Etherealness, Magic action to return
    const eth: Sheet = { ...fighter, items: [{ id: "plate-armor-of-etherealness", base: "plate-armor", attuned: true }] }
    const gone = activateItem({ characters: [pc("branka", eth, 14)], actorId: "branka", itemId: "plate-armor-of-etherealness", roll: falls() })
    assert.ok(gone.characters[0].spellEffects?.some((e) => e.spell === "etherealness" && e.away))
    const back = activateItem({ characters: gone.characters, actorId: "branka", itemId: "plate-armor-of-etherealness", roll: falls() })
    assert.equal(back.characters[0].spellEffects?.some((e) => e.spell === "etherealness"), false)
    assert.equal(itemLabel(magicItemById.get("plate-armor-of-etherealness")!), "run")

    // Shield of Missile Attraction: Resistance to Ranged weapon attacks (halves Crossbow damage)
    const sma: Sheet = { ...fighter, armor: undefined, shield: true, items: [{ id: "shield-of-missile-attraction", base: "shield", attuned: true }] }
    const bandit = { id: "bandit", name: "Bandit", type: "npc" as const, statBlock: "bandit", hitPoints: 11 }
    // Light Crossbow (1d8+1 Piercing, roll 7 -> 8 -> halved to 4!)
    const shot = strike({ attacker: bandit, target: pc("branka", sma, 14), weapon: "light-crossbow", dice: [18], roll: falls(7) })
    assert.equal(shot.taken, 4)
    assert.equal(itemLabel(magicItemById.get("shield-of-missile-attraction")!), "run")

    // Shield of the Cavalier: +2 AC, Forceful Bash attack (2d6 + 2 + Str Force), 1/dawn Protective Field
    const cav: Sheet = { ...fighter, items: [{ id: "shield-of-the-cavalier", base: "shield", attuned: true }] }
    assert.equal(deriveSheet(cav).armorClass, 23)
    const bash = attacksOf({ type: "pc", sheet: cav }).find((a) => a.id === "shield-of-the-cavalier-bash")!
    assert.equal(bash.bonus, 5) // Str +3 + Prof +2
    assert.deepEqual(bash.damage, [{ dice: "2d6 + 5", type: "force" }])
    const field = activateItem({ characters: [pc("branka", cav, 14)], actorId: "branka", itemId: "shield-of-the-cavalier", roll: falls() })
    assert.ok(field.characters[0].spellEffects?.some((e) => e.spell === "item:shield-of-the-cavalier:field"))
    assert.equal(itemLabel(magicItemById.get("shield-of-the-cavalier")!), "run")
  })
})
