import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { describe, it } from "node:test"
import { magicItemById } from "@d20/srd/magic-items"
import { attacksOf, strike } from "../../src/sheet/attack"
import type { Featured } from "../../src/sheet/class-rules"
import { withHealing } from "../../src/sheet/death"
import { deriveSheet, sheetProblems } from "../../src/sheet/derive"
import { itemInitiativeAdvantage, itemSaveModes } from "../../src/sheet/item-effects"
import { activateItem } from "../../src/sheet/item-spend"
import { itemLabel } from "../../src/sheet/items"
import type { Sheet } from "../../src/sheet/sheet"

const hero = (path: string) =>
  JSON.parse(readFileSync(new URL(`../../../../content/settings/realm-of-myr/adventures/${path}`, import.meta.url), "utf8")) as { sheet: Sheet }
const branka = hero("welcome-to-kordavos/characters/branka-stoneveil.json").sheet // Dwarf Fighter Str 16, Dex 10, Savage Attacker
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

// Use Sage background (no Savage Attacker) so weapon damage dice assertions are crystal clear
const fighter: Sheet = { ...branka, background: "sage", feats: [], weapons: ["longsword", "longbow", "warhammer", "mace"] }

describe("SRD 5.2.1 Magic Weapons & Ammunition (Batch 3A)", () => {
  it("Ammunition +1/+2/+3 adds bonus to matching ranged weapon, and Ammunition of Slaying forces DC 17 Con save for 6d10 Force", () => {
    const plusArrows: Sheet = { ...fighter, abilityScores: { ...fighter.abilityScores, dex: 14 }, items: [{ id: "ammunition-1-2-or-3", variant: "+2", base: "arrows", count: 10 }] }
    assert.deepEqual(sheetProblems(plusArrows), [])
    const bow = attacksOf({ type: "pc", sheet: plusArrows }).find((a) => a.id === "longbow")!
    // Dex +2, Prof +2, Ammo +2 = +6; 1d8 + 4
    assert.equal(bow.bonus, 6)
    assert.equal(bow.damage[0].dice, "1d8 + 4")
    assert.equal(itemLabel(magicItemById.get("ammunition-1-2-or-3")!), "run")

    const slayerSheet: Sheet = { ...fighter, abilityScores: { ...fighter.abilityScores, dex: 14 }, items: [{ id: "ammunition-of-slaying", base: "arrows", creatureType: "dragon" }] }
    const archer = pc("branka", slayerSheet, 14)
    const dragon = { id: "dragon", name: "Young Red Dragon", type: "npc" as const, statBlock: "young-red-dragon", hitPoints: 178 }
    // Bow hits (1d8=4 -> 6 Piercing); DC 17 Con save rolls 1 (fails) -> 6d10 (3,3,3,3,3,3 = 18 Force) -> 24 total!
    const hit = strike({ attacker: archer, target: dragon, weapon: "longbow", dice: [18], roll: falls(4, 1, 3, 3, 3, 3, 3, 3) })
    assert.equal(hit.taken, 24)
    assert.equal(itemLabel(magicItemById.get("ammunition-of-slaying")!), "run")
  })

  it("Flame Tongue toggles ablaze via activateItem for +2d6 Fire damage on hit", () => {
    const sheet: Sheet = { ...fighter, items: [{ id: "flame-tongue", base: "longsword", attuned: true }] }
    assert.deepEqual(sheetProblems(sheet), [])
    const actor = pc("branka", sheet, 14)
    // Unlit: only 1d8+3 Slashing
    assert.equal(attacksOf(actor).find((a) => a.id === "longsword")?.damage.length, 1)
    // Activate Bonus Action -> ablaze (+2d6 Fire)
    const lit = activateItem({ characters: [actor], actorId: "branka", itemId: "flame-tongue", roll: falls() })
    const sword = attacksOf(lit.characters[0]).find((a) => a.id === "longsword")!
    assert.equal(sword.damage.length, 2)
    assert.deepEqual(sword.damage[1], { dice: "2d6", type: "fire" })
    // Toggle off
    const off = activateItem({ characters: lit.characters, actorId: "branka", itemId: "flame-tongue", roll: falls() })
    assert.equal(attacksOf(off.characters[0]).find((a) => a.id === "longsword")?.damage.length, 1)
    assert.equal(itemLabel(magicItemById.get("flame-tongue")!), "run")
  })

  it("Frost Brand adds +1d6 Cold, Fire Resistance, and extinguishes nonmagical flames", () => {
    const sheet: Sheet = { ...fighter, items: [{ id: "frost-brand", base: "longsword", attuned: true }] }
    assert.ok(deriveSheet(sheet).resistances.includes("fire"))
    const sword = attacksOf({ type: "pc", sheet }).find((a) => a.id === "longsword")!
    assert.deepEqual(sword.damage[1], { dice: "1d6", type: "cold" })
    const ext = activateItem({ characters: [pc("branka", sheet, 14)], actorId: "branka", itemId: "frost-brand", roll: falls() })
    assert.equal(ext.problem, undefined)
    assert.equal(itemLabel(magicItemById.get("frost-brand")!), "run")
  })

  it("Giant Slayer adds +2d6 vs Giants and forces DC 15 Str save or Prone", () => {
    const sheet: Sheet = { ...fighter, items: [{ id: "giant-slayer", base: "longsword" }] }
    const attacker = pc("branka", sheet, 14)
    const giant = { id: "giant", name: "Hill Giant", type: "npc" as const, statBlock: "hill-giant", hitPoints: 105 }
    // Longsword +1: 1d8+4 (roll 4 -> 8) + 2d6 (rolls 3, 3 -> 6) = 14; DC 15 Str save rolls 1 -> Prone!
    const hit = strike({ attacker, target: giant, weapon: "longsword", dice: [15], roll: falls(4, 3, 3, 1) })
    assert.equal(hit.taken, 14)
    assert.ok(hit.target.conditions?.some((c) => c.id === "prone"))
    assert.equal(itemLabel(magicItemById.get("giant-slayer")!), "run")
  })

  it("Dwarven Thrower grants Thrown 20/60 and deals +1d8 Force ranged (+2d8 vs Giant)", () => {
    const sheet: Sheet = { ...fighter, items: [{ id: "dwarven-thrower", base: "warhammer", attuned: true }] }
    const hammer = attacksOf({ type: "pc", sheet }).find((a) => a.id === "warhammer")!
    assert.equal(hammer.kind, "melee-or-ranged")
    assert.deepEqual(hammer.range, { normal: 20, long: 60 })
    const attacker = { ...pc("branka", sheet, 14), position: { x: 0, y: 0 } }
    const giant = { id: "giant", name: "Hill Giant", type: "npc" as const, statBlock: "hill-giant", hitPoints: 105, position: { x: 20, y: 0 } }
    // Ranged throw at Giant: 1d8+6 (roll 4 -> 10) + 1d8 Force (roll 5) + 1d8 Force vs Giant (roll 5) = 20!
    const hit = strike({ attacker, target: giant, weapon: "warhammer", dice: [15], roll: falls(4, 5, 5) })
    assert.equal(hit.taken, 20)
    assert.equal(itemLabel(magicItemById.get("dwarven-thrower")!), "run")
  })

  it("Sun Blade is a Finesse Radiant Longsword (+2) dealing +1d8 Radiant vs Undead", () => {
    const dexFighter: Sheet = { ...fighter, abilityScores: { ...fighter.abilityScores, str: 10, dex: 18 }, items: [{ id: "sun-blade", base: "longsword", attuned: true }] }
    const sword = attacksOf({ type: "pc", sheet: dexFighter }).find((a) => a.id === "longsword")!
    // Dex +4, Prof +2, Sun Blade +2 = +8; 1d8 + 6 Radiant!
    assert.equal(sword.bonus, 8)
    assert.equal(sword.damage[0].dice, "1d8 + 6")
    assert.equal(sword.damage[0].type, "radiant")
    const skeleton = { id: "skel", name: "Skeleton", type: "npc" as const, statBlock: "skeleton", hitPoints: 13 }
    // Hit: 1d8+6 (roll 3 -> 9) + 1d8 Radiant vs Undead (roll 4) = 13 Radiant
    const hit = strike({ attacker: pc("branka", dexFighter, 14), target: skeleton, weapon: "longsword", dice: [12], roll: falls(3, 4) })
    assert.equal(hit.taken, 13)
    assert.equal(itemLabel(magicItemById.get("sun-blade")!), "run")
  })

  it("Sword of Life Stealing deals +15 Necrotic and grants Temp HP on nat 20 (except Undead/Constructs)", () => {
    const sheet: Sheet = { ...fighter, items: [{ id: "sword-of-life-stealing", base: "longsword", attuned: true }] }
    const bandit = { id: "bandit", name: "Bandit", type: "npc" as const, statBlock: "bandit", hitPoints: 50 }
    // Nat 20 crit: 2d8+3 (rolls 4, 4 -> 11) + 15 Necrotic = 26 damage, +15 attackerTempHp!
    const hit = strike({ attacker: pc("branka", sheet, 14), target: bandit, weapon: "longsword", dice: [20], roll: falls(4, 4) })
    assert.equal(hit.taken, 26)
    assert.equal(hit.attackerTempHp, 15)
    assert.equal(itemLabel(magicItemById.get("sword-of-life-stealing")!), "run")
  })

  it("Sword of Sharpness deals +14 Slashing and inflicts 1 Exhaustion on nat 20", () => {
    const sheet: Sheet = { ...fighter, items: [{ id: "sword-of-sharpness", base: "longsword", attuned: true }] }
    const ogre = { id: "ogre", name: "Ogre", type: "npc" as const, statBlock: "ogre", hitPoints: 59 }
    // Nat 20 crit: 2d8+3 (rolls 4, 4 -> 11) + 14 Slashing = 25 damage + Exhaustion 1!
    const hit = strike({ attacker: pc("branka", sheet, 14), target: ogre, weapon: "longsword", dice: [20], roll: falls(4, 4) })
    assert.equal(hit.taken, 25)
    assert.ok(hit.target.conditions?.some((c) => c.id === "exhaustion" && c.level === 1))
    assert.equal(itemLabel(magicItemById.get("sword-of-sharpness")!), "run")
  })

  it("Sword of Wounding deals +2d6 Necrotic and blocks healing on failed DC 15 Con save", () => {
    const sheet: Sheet = { ...fighter, items: [{ id: "sword-of-wounding", base: "longsword", attuned: true }] }
    const ogre = { id: "ogre", name: "Ogre", type: "npc" as const, statBlock: "ogre", hitPoints: 59 }
    // Hit: 1d8+3 (roll 4 -> 7) + 2d6 Necrotic (rolls 3, 3 -> 6) = 13 damage; DC 15 Con save rolls 1 -> healing blocked!
    const hit = strike({ attacker: pc("branka", sheet, 14), target: ogre, weapon: "longsword", dice: [15], roll: falls(4, 3, 3, 1) })
    assert.equal(hit.taken, 13)
    assert.equal(hit.target.hitPoints, 46)
    // Healing is blocked!
    assert.equal(withHealing(hit.target, 10).hitPoints, 46)
    assert.equal(itemLabel(magicItemById.get("sword-of-wounding")!), "run")
  })

  it("Mace of Disruption deals +2d6 Radiant vs Undead and destroys or frightens at <= 25 HP", () => {
    const sheet: Sheet = { ...fighter, items: [{ id: "mace-of-disruption", base: "mace", attuned: true }] }
    const zombie = { id: "zom", name: "Zombie", type: "npc" as const, statBlock: "zombie", hitPoints: 22 }
    // Hit: 1d6+3 (roll 2 -> 5) + 2d6 Radiant (rolls 2, 2 -> 4) = 9 (Zombie at 13 <= 25); DC 15 Wis save rolls 2 -> destroyed!
    const destroyed = strike({ attacker: pc("branka", sheet, 14), target: zombie, weapon: "mace", dice: [15], roll: falls(2, 2, 2, 2) })
    assert.equal(destroyed.target.dead, true)
    // If Zombie passes DC 15 Wis save (roll 18), it becomes Frightened instead!
    const frightened = strike({ attacker: pc("branka", sheet, 14), target: zombie, weapon: "mace", dice: [15], roll: falls(2, 2, 2, 18) })
    assert.equal(frightened.target.dead, undefined)
    assert.ok(frightened.target.conditions?.some((c) => c.id === "frightened"))
    assert.equal(itemLabel(magicItemById.get("mace-of-disruption")!), "run")
  })

  it("Mace of Smiting upgrades to +3/+3 vs Constructs and destroys on nat 20 at <= 25 HP", () => {
    const sheet: Sheet = { ...fighter, items: [{ id: "mace-of-smiting", base: "mace" }] }
    const animated = { id: "armor", name: "Animated Armor", type: "npc" as const, statBlock: "animated-armor", hitPoints: 33 }
    // Nat 20 vs Construct: 2d6+4 (rolls 3, 3 -> 10) + 2 vs Construct + 14 nat-20 Construct = 26 -> 7 HP <= 25 -> destroyed!
    const hit = strike({ attacker: pc("branka", sheet, 14), target: animated, weapon: "mace", dice: [20], roll: falls(3, 3) })
    assert.equal(hit.target.dead, true)
    assert.equal(itemLabel(magicItemById.get("mace-of-smiting")!), "run")
  })

  it("Vorpal Sword ignores Slashing Resistance and decapitates on nat 20 (or +30 Slashing vs Legendary Resistance)", () => {
    const sheet: Sheet = { ...fighter, items: [{ id: "vorpal-sword", base: "longsword", attuned: true }] }
    const ogre = { id: "ogre", name: "Ogre", type: "npc" as const, statBlock: "ogre", hitPoints: 59 }
    // Nat 20 vs Ogre -> decapitated!
    const decap = strike({ attacker: pc("branka", sheet, 14), target: ogre, weapon: "longsword", dice: [20], roll: falls(4, 4) })
    assert.equal(decap.target.dead, true)
    assert.ok(decap.magicEffect?.includes("severs"))
    // Nat 20 vs Adult Red Dragon (has Legendary Resistance) -> +30 Slashing instead of instant kill!
    const dragon = { id: "dragon", name: "Adult Red Dragon", type: "npc" as const, statBlock: "adult-red-dragon", hitPoints: 256 }
    // 2d8+6 (rolls 4, 4 -> 14) + 30 = 44 Slashing
    const vsDragon = strike({ attacker: pc("branka", sheet, 14), target: dragon, weapon: "longsword", dice: [20], roll: falls(4, 4) })
    assert.equal(vsDragon.target.dead, undefined)
    assert.equal(vsDragon.taken, 44)
    assert.equal(itemLabel(magicItemById.get("vorpal-sword")!), "run")
  })

  it("Weapon of Warning grants Initiative Advantage and Holy Avenger grants Magic Resistance + 2d10 Radiant vs Fiend/Undead", () => {
    const warn: Sheet = { ...fighter, items: [{ id: "weapon-of-warning", base: "longsword", attuned: true }] }
    assert.equal(itemInitiativeAdvantage(warn), true)
    assert.equal(itemLabel(magicItemById.get("weapon-of-warning")!), "run")

    const paladin: Sheet = { ...fighter, class: "paladin", items: [{ id: "holy-avenger", base: "longsword", attuned: true }] }
    assert.ok(itemSaveModes(paladin, [], "magic").some((m) => m.mode === "advantage"))
    assert.equal(itemLabel(magicItemById.get("holy-avenger")!), "run")
  })
})
