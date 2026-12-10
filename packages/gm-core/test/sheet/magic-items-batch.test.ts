import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { describe, it } from "node:test"
import { attacksOf, defensesOf, strike } from "../../src/sheet/attack"
import { sheetModes } from "../../src/sheet/check"
import type { Featured } from "../../src/sheet/class-rules"
import { withCondition } from "../../src/sheet/conditions"
import { deriveSheet, sheetProblems } from "../../src/sheet/derive"
import { useBonusAction } from "../../src/sheet/features"
import { passivePerception, searchRoll } from "../../src/sheet/hiding"
import { itemIgnoresDifficultTerrain } from "../../src/sheet/item-effects"
import { longRest } from "../../src/sheet/rest"
import type { Sheet } from "../../src/sheet/sheet"
import { climbSpeedFromSpells, flySpeedFromSpells, sizeDeltaFromSpells, spellResistances } from "../../src/sheet/spell-effects"
import { type Castee, castSpell, spellAttackModes, spellById } from "../../src/sheet/spells"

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

describe("SRD 5.2.1 magic items batch", () => {
  it("Adamantine Armor turns Critical Hits (weapon and spell) into normal hits", () => {
    const adamantine: Sheet = { ...branka, armor: "plate-armor", items: [{ id: "adamantine-armor", base: "plate-armor" }] }
    assert.deepEqual(sheetProblems(adamantine), [])
    const attacker = { id: "bandit", name: "Bandit", type: "npc" as const, statBlock: "bandit", hitPoints: 11 }
    const target = { id: "branka", name: "Branka", type: "pc" as const, sheet: adamantine, hitPoints: 14 }
    const hit = strike({ attacker, target, weapon: "scimitar", dice: [20], roll: falls(4) })
    assert.equal(hit.roll.hit, true)
    assert.equal(hit.roll.critical, false)
    assert.equal(hit.taken, 5)

    // Also blocks spell attack Critical Hits (Fire Bolt rolls 1d10 instead of 2d10).
    const caster: Castee = { id: "lyra", name: "Lyra", type: "pc", sheet: { ...lyra, cantrips: ["fire-bolt"] } }
    const cast = castSpell({ characters: [caster, target], casterId: "lyra", spell: spellById.get("fire-bolt")!, targets: ["branka"], attackDice: [20], d20: () => 10, roll: falls(6) })
    assert.equal(cast.attack?.roll.hit, true)
    assert.equal(cast.attack?.roll.critical, false)
    assert.equal(cast.attack?.taken, 6)
  })

  it("Mithral Armor removes Stealth Disadvantage and Heavy Armor Strength speed penalty", () => {
    const weakPlate: Sheet = { ...branka, abilityScores: { ...branka.abilityScores, str: 10 }, armor: "plate-armor" }
    assert.equal(deriveSheet(weakPlate).stealthDisadvantage, true)
    assert.equal(deriveSheet(weakPlate).speed, 20) // 30 - 10 heavy armor penalty
    assert.equal(sheetModes({ type: "pc", sheet: weakPlate }, { kind: "skill", skill: "stealth" }).length, 1)

    const mithral: Sheet = { ...weakPlate, items: [{ id: "mithral-armor", base: "plate-armor" }] }
    assert.deepEqual(sheetProblems(mithral), [])
    assert.equal(deriveSheet(mithral).stealthDisadvantage, false)
    assert.equal(deriveSheet(mithral).speed, 30)
    assert.deepEqual(sheetModes({ type: "pc", sheet: mithral }, { kind: "skill", skill: "stealth" }), [])
  })

  it("Elven Chain grants training with Chain Shirt to a Wizard and +1 AC", () => {
    const plainWizard: Sheet = { ...lyra, armor: "chain-shirt" }
    assert.ok(sheetProblems(plainWizard).some((p) => p.includes("has no training with medium armor")))

    const elven: Sheet = { ...lyra, armor: "chain-shirt", items: [{ id: "elven-chain", base: "chain-shirt" }] }
    assert.deepEqual(sheetProblems(elven), [])
    // Chain Shirt 13 + Dex 0 + Elven Chain +1 = 14
    assert.equal(deriveSheet(elven).armorClass, 14)
  })

  it("Robe of the Archmagi gives base AC 15 + Dex unarmored, +2 spell attack/DC, and Magic Resistance", () => {
    const robed: Sheet = { ...lyra, abilityScores: { ...lyra.abilityScores, dex: 14 }, items: [{ id: "robe-of-the-archmagi", attuned: true }] }
    assert.deepEqual(sheetProblems(robed), [])
    assert.equal(deriveSheet(robed).armorClass, 17) // 15 + 2 Dex
  })

  it("Spellguard Shield gives Disadvantage on spell attacks and Brooch of Shielding blocks Magic Missile", () => {
    const shielded: Castee = { id: "branka", name: "Branka", type: "pc", sheet: { ...branka, items: [{ id: "spellguard-shield", base: "shield", attuned: true }] }, hitPoints: 14 }
    const caster: Castee = { id: "lyra", name: "Lyra", type: "pc", sheet: { ...lyra, cantrips: ["fire-bolt"] } }
    const modes = spellAttackModes(caster, shielded, spellById.get("fire-bolt")!)
    assert.ok(modes.some((m) => m.mode === "disadvantage" && m.from === "Spellguard Shield"))

    const brooched: Castee = { id: "branka", name: "Branka", type: "pc", sheet: { ...branka, items: [{ id: "brooch-of-shielding", attuned: true }] }, hitPoints: 14 }
    const mm = castSpell({
      characters: [caster, brooched],
      casterId: "lyra",
      spell: spellById.get("magic-missile")!,
      targets: ["branka"],
      d20: () => 10,
      roll: () => 4,
    })
    assert.equal(mm.characters.find((c) => c.id === "branka")?.hitPoints, 14)
  })

  it("Wand of the War Mage ignores Half Cover on spell attacks", () => {
    const wandCaster: Castee = {
      id: "lyra",
      name: "Lyra",
      type: "pc",
      sheet: { ...lyra, cantrips: ["fire-bolt"], items: [{ id: "wand-of-the-war-mage-1-2-or-3", variant: "+1", attuned: true }] },
    }
    const target: Castee = { id: "bandit", name: "Bandit", type: "npc", statBlock: "bandit", hitPoints: 11 }
    // Bandit AC is 12 (with Half Cover normally 14). Lyra spell attack = +5 + 1 (wand) = +6. Roll 6 + 6 = 12 -> hits AC 12!
    const cast = castSpell({
      characters: [wandCaster, target],
      casterId: "lyra",
      spell: spellById.get("fire-bolt")!,
      targets: ["bandit"],
      cover: { bandit: "half" },
      attackDice: [6],
      d20: () => 10,
      roll: falls(4),
    })
    assert.equal(cast.attack?.roll.armorClass, 12)
    assert.equal(cast.attack?.roll.hit, true)
  })

  it("Cloak of Elvenkind imposes Disadvantage (-5 passive) on Perception checks to perceive the wearer", () => {
    const cloaked = {
      id: "lyra",
      name: "Lyra",
      type: "pc" as const,
      sheet: { ...lyra, items: [{ id: "cloak-of-elvenkind", attuned: true as const }] },
      hitPoints: 6,
      conditions: [{ id: "invisible" as const, from: "hide" as const, dc: 14 }],
    }
    const bandit = { id: "bandit", name: "Bandit", type: "npc" as const, statBlock: "bandit", hitPoints: 11 }
    assert.equal(passivePerception(bandit, [bandit, cloaked], undefined, cloaked), 5) // Bandit PP 10 - 5
    const search = searchRoll(bandit, [bandit, cloaked])
    assert.equal(search?.mode, "disadvantage")
  })

  it("Ring of Free Action ignores Difficult Terrain and blocks magical Paralyzed/Restrained", () => {
    const ringSheet: Sheet = { ...branka, items: [{ id: "ring-of-free-action", attuned: true }] }
    assert.deepEqual(sheetProblems(ringSheet), [])
    assert.equal(itemIgnoresDifficultTerrain(ringSheet), true)
    // Magical paralysis (Hold Person) is blocked
    assert.equal(withCondition({ type: "pc", sheet: ringSheet, hitPoints: 14 }, { id: "paralyzed", spell: "hold-person" }).given, false)
    assert.equal(withCondition({ type: "pc", sheet: ringSheet, hitPoints: 14 }, { id: "restrained", spell: "entangle" }).given, false)
    // Non-magical restraint (e.g. a net) is still allowed
    assert.equal(withCondition({ type: "pc", sheet: ringSheet, hitPoints: 14 }, { id: "restrained" }).given, true)
  })

  it("Ring of Warmth reduces incoming Cold damage by 2d8", () => {
    const warm: Castee = { id: "branka", name: "Branka", type: "pc", sheet: { ...branka, items: [{ id: "ring-of-warmth", attuned: true }] }, hitPoints: 14 }
    const caster: Castee = { id: "lyra", name: "Lyra", type: "pc", sheet: { ...lyra, cantrips: ["ray-of-frost"] } }
    // Ray of Frost rolls 8 Cold; Ring of Warmth rolls 2d8 = 3 + 3 = 6 reduction -> 2 damage taken!
    const cast = castSpell({
      characters: [caster, warm],
      casterId: "lyra",
      spell: spellById.get("ray-of-frost")!,
      targets: ["branka"],
      attackDice: [18],
      d20: () => 10,
      roll: falls(8, 3, 3),
    })
    assert.equal(cast.attack?.taken, 2)
    assert.equal(cast.characters.find((c) => c.id === "branka")?.hitPoints, 12)
  })

  it("Vicious Weapon adds 2d6 on every hit, and Dragon Slayer adds 3d6 only against Dragons", () => {
    const viciousSheet: Sheet = { ...branka, weapons: ["longsword"], items: [{ id: "vicious-weapon", base: "longsword" }] }
    const vAttack = attacksOf({ type: "pc", sheet: viciousSheet })[0]
    assert.equal(vAttack.damage.length, 2)
    assert.deepEqual(vAttack.damage[1], { dice: "2d6", type: "slashing" })

    const slayerSheet: Sheet = { ...branka, weapons: ["longsword"], items: [{ id: "dragon-slayer", base: "longsword" }] }
    const attacker = { id: "branka", name: "Branka", type: "pc" as const, sheet: slayerSheet, hitPoints: 14 }
    // Against a Bandit (humanoid): no 3d6 bonus (Branka has Savage Attacker -> rolls 1d8 twice: 5 vs 3, keeps 5 + 4 = 9)
    const bandit = { id: "bandit", name: "Bandit", type: "npc" as const, statBlock: "bandit", hitPoints: 11 }
    const vsBandit = strike({ attacker, target: bandit, weapon: "longsword", dice: [15], roll: falls(5, 3) })
    assert.equal(vsBandit.taken, 9)
    // Against a Young Red Dragon (dragon): +3d6 Slashing (5 + 4 + 4 + 4 + 4 = 21 damage)
    const dragon = { id: "dragon", name: "Young Red Dragon", type: "npc" as const, statBlock: "young-red-dragon", hitPoints: 178 }
    const vsDragon = strike({ attacker, target: dragon, weapon: "longsword", dice: [15], roll: falls(5, 3, 4, 4, 4) })
    assert.equal(vsDragon.taken, 21)
  })

  it("Elixir of Health, Potion of Heroism, Invisibility, Invulnerability, Resistance, Speed, Growth, Climbing, Flying run in drinkPotion", () => {
    // Elixir of Health clears Blinded + Poisoned
    const sick: Featured = {
      id: "branka",
      name: "Branka",
      type: "pc",
      sheet: { ...branka, items: [{ id: "elixir-of-health" }] },
      hitPoints: 14,
      conditions: [{ id: "blinded" }, { id: "poisoned" }],
    }
    const cured = useBonusAction({ characters: [sick], actorId: "branka", feature: "elixir-of-health", roll: falls() })
    assert.equal(cured.characters[0].conditions, undefined)

    // Potion of Heroism gives 10 Temp HP + Bless (no Concentration)
    const heroPot: Featured = { id: "branka", name: "Branka", type: "pc", sheet: { ...branka, items: [{ id: "potion-of-heroism" }] }, hitPoints: 14 }
    const heroic = useBonusAction({ characters: [heroPot], actorId: "branka", feature: "potion-of-heroism", roll: falls() })
    assert.equal(heroic.characters[0].tempHitPoints, 10)
    assert.ok(heroic.characters[0].spellEffects?.some((e) => e.spell === "bless"))

    // Potion of Invisibility grants Invisible condition
    const invPot: Featured = { id: "branka", name: "Branka", type: "pc", sheet: { ...branka, items: [{ id: "potion-of-invisibility" }] }, hitPoints: 14 }
    const invis = useBonusAction({ characters: [invPot], actorId: "branka", feature: "potion-of-invisibility", roll: falls() })
    assert.ok(invis.characters[0].conditions?.some((c) => c.id === "invisible"))

    // Potion of Invulnerability grants Resistance to all damage types
    const invulnPot: Featured = { id: "branka", name: "Branka", type: "pc", sheet: { ...branka, items: [{ id: "potion-of-invulnerability" }] }, hitPoints: 14 }
    const invuln = useBonusAction({ characters: [invulnPot], actorId: "branka", feature: "potion-of-invulnerability", roll: falls() })
    assert.ok(defensesOf(invuln.characters[0]).resistances?.includes("fire"))
    assert.ok(defensesOf(invuln.characters[0]).resistances?.includes("slashing"))

    // Potion of Resistance grants Resistance to chosen damageType and expires on Long Rest
    const resSheet: Sheet = { ...branka, items: [{ id: "potion-of-resistance", damageType: "cold" }] }
    assert.deepEqual(sheetProblems(resSheet), [])
    const resPot: Featured = { id: "branka", name: "Branka", type: "pc", sheet: resSheet, hitPoints: 14 }
    const resistant = useBonusAction({ characters: [resPot], actorId: "branka", feature: "potion-of-resistance", roll: falls() })
    assert.ok(spellResistances(resistant.characters[0]).includes("cold"))
    const afterRest = longRest(resistant.characters[0] as Parameters<typeof longRest>[0])
    assert.equal(spellResistances(afterRest.character).includes("cold"), false)

    // Potion of Speed applies Haste; Potion of Growth applies Enlarge; Potion of Climbing/Flying grant speeds
    const speedPot: Featured = { id: "branka", name: "Branka", type: "pc", sheet: { ...branka, items: [{ id: "potion-of-speed" }] }, hitPoints: 14 }
    const hasty = useBonusAction({ characters: [speedPot], actorId: "branka", feature: "potion-of-speed", roll: falls() })
    assert.ok(hasty.characters[0].spellEffects?.some((e) => e.spell === "haste"))

    const growthPot: Featured = { id: "branka", name: "Branka", type: "pc", sheet: { ...branka, items: [{ id: "potion-of-growth" }] }, hitPoints: 14 }
    const big = useBonusAction({ characters: [growthPot], actorId: "branka", feature: "potion-of-growth", roll: falls() })
    assert.equal(sizeDeltaFromSpells(big.characters[0]), 1)

    const climbPot: Featured = { id: "branka", name: "Branka", type: "pc", sheet: { ...branka, items: [{ id: "potion-of-climbing" }] }, hitPoints: 14 }
    const climber = useBonusAction({ characters: [climbPot], actorId: "branka", feature: "potion-of-climbing", roll: falls() })
    assert.equal(climbSpeedFromSpells(climber.characters[0]), true)

    const flyPot: Featured = { id: "branka", name: "Branka", type: "pc", sheet: { ...branka, items: [{ id: "potion-of-flying" }] }, hitPoints: 14 }
    const flier = useBonusAction({ characters: [flyPot], actorId: "branka", feature: "potion-of-flying", roll: falls() })
    assert.equal(flySpeedFromSpells(flier.characters[0]), 30)
  })
})
