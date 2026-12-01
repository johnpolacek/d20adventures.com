import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { landBlow, rollAttack, strike, strikeFacts } from "../../src/sheet/attack"
import { sheetProblems } from "../../src/sheet/derive"
import { itemName } from "../../src/sheet/items"
import { activeCoatingFor, coatWeapon, expireCoatings } from "../../src/sheet/poisons"
import { attackWithReactions } from "../../src/sheet/reactions"
import { canCastScroll, consumeScroll, resolveScrollCheck } from "../../src/sheet/scrolls"
import type { Sheet } from "../../src/sheet/sheet"
import { castCost, castSpell, spellsOf, withCastPaid } from "../../src/sheet/spells"

const hero = (path: string) =>
  JSON.parse(readFileSync(new URL(`../../../../content/settings/realm-of-myr/adventures/${path}`, import.meta.url), "utf8")) as {
    name: string
    sheet: Sheet
  }

const branka = hero("welcome-to-kordavos/characters/branka-stoneveil.json").sheet
const lyra = hero("welcome-to-kordavos/characters/1749159962941.json").sheet
const poppen = hero("welcome-to-kordavos/characters/1749307435667.json").sheet
const thalbern = hero("welcome-to-kordavos/characters/thalbern.json").sheet

test("Spell Scroll: class list validation, auto-cast within slot level, DC 10 + level check above slot, and consumption", () => {
  const magicMissileScroll = { id: "spell-scroll", variant: "magic-missile", count: 2 as const }
  const fireballScroll = { id: "spell-scroll", variant: "fireball" }
  const cureWoundsScroll = { id: "spell-scroll", variant: "cure-wounds" }

  assert.equal(itemName(fireballScroll), "Spell Scroll (Fireball)")
  assert.equal(itemName(magicMissileScroll), "Spell Scroll (Magic Missile)")

  // Level 1 Wizard with Magic Missile scroll & Fireball scroll: sheet is valid with zero problems.
  const wizWithScrolls: Sheet = { ...lyra, items: [magicMissileScroll, fireballScroll] }
  assert.deepEqual(sheetProblems(wizWithScrolls), [])

  // Level 1 Wizard can auto-cast Level 1 Magic Missile scroll (no slot spent, no ability check).
  const mmCheck = canCastScroll(wizWithScrolls, magicMissileScroll)
  assert.equal(mmCheck.ok, true)
  if (mmCheck.ok) {
    assert.equal(mmCheck.autoSucceeds, true)
    assert.equal(mmCheck.saveDc, 13)
    assert.equal(mmCheck.attackBonus, 5)
  }

  // Level 1 Wizard needs DC 13 (10 + 3) Intelligence check for Level 3 Fireball scroll.
  const fbCheck = canCastScroll(wizWithScrolls, fireballScroll)
  assert.equal(fbCheck.ok, true)
  if (fbCheck.ok) {
    assert.equal(fbCheck.autoSucceeds, false)
    assert.equal(fbCheck.checkDc, 13)
    assert.equal(fbCheck.ability, "int")
  }

  // Failed scroll check disintegrates the scroll with no effect.
  const failed = resolveScrollCheck(wizWithScrolls, 1, 5)
  assert.ok(!("problem" in failed))
  if (!("problem" in failed)) {
    assert.equal(failed.passed, false)
    assert.equal(failed.dc, 13)
    assert.equal(failed.sheet.items?.length, 1) // Fireball scroll disintegrated; Magic Missile scroll remains.
  }

  // Successful scroll check passes.
  const passed = resolveScrollCheck(wizWithScrolls, 1, 15)
  assert.ok(!("problem" in passed))
  if (!("problem" in passed)) {
    assert.equal(passed.passed, true)
  }

  // Wizard cannot cast Cure Wounds (not on Wizard spell list).
  const wrongList = canCastScroll(wizWithScrolls, cureWoundsScroll)
  assert.equal(wrongList.ok, false)

  // Fighter cannot cast Wizard scrolls.
  assert.equal(canCastScroll(branka, magicMissileScroll).ok, false)

  // Level 13 Thief (Use Magic Device) CAN cast any Spell Scroll!
  const thief13: Sheet = { ...poppen, level: 13, subclass: "thief", items: [cureWoundsScroll, fireballScroll] }
  const thiefCure = canCastScroll(thief13, cureWoundsScroll)
  assert.equal(thiefCure.ok, true)
  if (thiefCure.ok) assert.equal(thiefCure.autoSucceeds, true)
  const thiefFb = canCastScroll(thief13, fireballScroll)
  assert.equal(thiefFb.ok, true)
  if (thiefFb.ok) {
    assert.equal(thiefFb.autoSucceeds, false)
    assert.equal(thiefFb.checkDc, 13)
  }

  // Scroll integrates directly with spellsOf / castCost / castSpell / withCastPaid (no slot spent, count decrements!).
  const caster = { id: "lyra", name: "Lyra", type: "pc", sheet: wizWithScrolls, spellSlots: [2] } // 0 level-1 slots left!
  const known = spellsOf(caster)
  assert.ok(known.some((k) => k.spell.id === "fireball" && k.item?.cost === "scroll"))
  const paid = castCost(caster, "magic-missile", false, undefined, true)
  assert.ok("cost" in paid)
  if ("cost" in paid) {
    assert.equal(paid.cost.kind, "item")
    if (paid.cost.kind === "item") assert.equal(paid.cost.scroll, true)
    const afterPaid = withCastPaid(caster, paid.cost, () => 4)
    assert.equal(afterPaid.character.sheet?.items?.[0].count, undefined) // 2 -> 1
    assert.deepEqual(afterPaid.character.spellSlots, [2]) // Spell slots untouched!
    // Consume the second copy -> entry removed completely.
    const gone = consumeScroll(afterPaid.character.sheet!, 0)
    assert.equal(gone.items?.length, 1) // Only Fireball scroll left.
  }

  // Casting Fireball from the scroll uses scroll's DC 15 via castSpell.
  const goblin = { id: "goblin", name: "Goblin", type: "npc", statBlock: "goblin-warrior", hitPoints: 10, healthPercent: 100 }
  const cast = castSpell({
    characters: [caster, goblin],
    casterId: "lyra",
    spell: fbCheck.ok ? fbCheck.spell : (() => { throw new Error("missing") })(),
    targets: ["goblin"],
    item: true,
    d20: () => 5,
    roll: () => 3,
  })
  assert.equal(cast.saves?.[0]?.dc, 15)
})

test("Basic Poison coats piercing/slashing weapon or 3 ammo, deals extra 1d4 Poison on hit, consumes coating, and expires after 1 minute", () => {
  // Bludgeoning Warhammer cannot be coated with Basic Poison.
  const brankaPoison: Sheet = { ...branka, pack: [{ id: "basic-poison", kind: "poison", count: 2 }] }
  const bluntFail = coatWeapon(brankaPoison, "warhammer", "basic-poison", { inCombat: false, currentOrder: 1 })
  assert.equal(bluntFail.ok, false)

  // Piercing Shortsword on Thalbern CAN be coated; Basic Poison requires Bonus Action in combat.
  const thalbernPoison: Sheet = { ...thalbern, pack: [{ id: "basic-poison", kind: "poison", count: 2 }] }
  const blockedInCombat = coatWeapon(thalbernPoison, "shortsword", "basic-poison", {
    inCombat: true,
    currentOrder: 2,
    bonusActionAvailable: false,
  })
  assert.equal(blockedInCombat.ok, false)

  const coated = coatWeapon(thalbernPoison, "shortsword", "basic-poison", {
    inCombat: true,
    currentOrder: 2,
    bonusActionAvailable: true,
  })
  assert.equal(coated.ok, true)
  if (!coated.ok) return
  assert.equal(coated.actionCost, "bonus-action")
  assert.equal(coated.sheet.pack?.[0].count, undefined) // 2 -> 1 remaining
  assert.deepEqual(coated.sheet.coated?.shortsword, { poisonId: "poison-basic", hitsLeft: 1, expiresAtOrder: 12 })

  // Coating dries out after turn order 12 (1 minute = 10 rounds).
  assert.ok(activeCoatingFor(coated.sheet, "shortsword", 12))
  assert.equal(activeCoatingFor(coated.sheet, "shortsword", 13), undefined)
  assert.equal(expireCoatings(coated.sheet, 13).coated, undefined)

  // Hitting a target with the coated Shortsword deals weapon damage + 1d4 Poison and clears the coating.
  const attacker = { id: "thalbern", name: "Thalbern", type: "pc", sheet: coated.sheet }
  const target = { id: "bandit", name: "Bandit", type: "npc", statBlock: "bandit", hitPoints: 11, healthPercent: 100 }
  const rolled = rollAttack({ attacker, target, weapon: "shortsword", dice: [18], roll: () => 4 })
  const blow = landBlow({ attacker, target, roll: () => 4, currentOrder: 3 }, rolled)
  assert.ok(blow.poison)
  assert.equal(blow.poison.poisonName, "Basic Poison")
  assert.equal(blow.poison.damageTaken, 4)
  // Shortsword 1d6+3 (4+3=7) + Basic Poison 1d4 (4) = 11 total damage -> Bandit (11 HP) drops to 0 HP.
  assert.equal(blow.taken, 11)
  assert.equal(blow.target.hitPoints, 0)
  assert.equal(blow.attackerSheet?.coated, undefined)
  assert.match(strikeFacts("Thalbern", "Bandit", blow), /Basic Poison deals an extra 4 poison damage/)

  // Coating 3 Arrows with Basic Poison gives hitsLeft: 3 and fires through Longbow via attackWithReactions.
  const coatedArrows = coatWeapon(coated.sheet, "arrows", "basic-poison", { inCombat: false, currentOrder: 1 })
  assert.equal(coatedArrows.ok, true)
  if (!coatedArrows.ok) return
  assert.equal(coatedArrows.sheet.coated?.arrows?.hitsLeft, 3)

  const made = attackWithReactions({
    characters: [
      { id: "thalbern", name: "Thalbern", type: "pc", sheet: coatedArrows.sheet },
      { id: "bandit", name: "Bandit", type: "npc", statBlock: "bandit", hitPoints: 20, healthPercent: 100 },
    ],
    attackerId: "thalbern",
    targetId: "bandit",
    weapon: "longbow",
    dice: [17],
    roll: () => 3,
    currentOrder: 2,
    ask: () => false,
  })
  assert.equal(made.blow.poison?.damageTaken, 3)
  const afterThalbern = made.characters.find((c) => c.id === "thalbern")!
  assert.equal(afterThalbern.sheet?.coated?.arrows?.hitsLeft, 2)
})

test("SRD injury poisons (Serpent Venom & Spider's Sting) force CON saves and apply Poison damage and conditions on hit", () => {
  const withVenom: Sheet = { ...thalbern, pack: [{ id: "serpent-venom", kind: "poison" }] }
  const coated = coatWeapon(withVenom, "shortsword", "serpent-venom", { inCombat: false, currentOrder: 1 })
  assert.equal(coated.ok, true)
  if (!coated.ok) return

  // Failed CON save (roll 2 vs DC 11) deals full 3d6 Poison (9 with roll=3).
  let rollCalls = 0
  const blow = strike({
    attacker: { id: "thalbern", name: "Thalbern", type: "pc", sheet: coated.sheet },
    target: { id: "bandit", name: "Bandit", type: "npc", statBlock: "bandit", hitPoints: 30, healthPercent: 100 },
    weapon: "shortsword",
    dice: [18],
    roll: (sides) => {
      rollCalls++
      if (sides === 20) return 2 // Fail CON DC 11
      return 3
    },
  })
  assert.ok(rollCalls > 0)
  assert.equal(blow.poison?.save?.dc, 11)
  assert.equal(blow.poison?.save?.success, false)
  assert.equal(blow.poison?.damageTaken, 9) // 3d6 = 9
  assert.equal(blow.attackerSheet?.coated, undefined)

  // Spider's Sting: failing CON DC 13 by 5+ inflicts both Poisoned and Unconscious.
  const withSting: Sheet = { ...thalbern, pack: [{ id: "spiders-sting", kind: "poison" }] }
  const stingCoated = coatWeapon(withSting, "shortsword", "spiders-sting", { inCombat: false, currentOrder: 1 })
  assert.equal(stingCoated.ok, true)
  if (!stingCoated.ok) return
  const stingBlow = strike({
    attacker: { id: "thalbern", name: "Thalbern", type: "pc", sheet: stingCoated.sheet },
    target: { id: "bandit", name: "Bandit", type: "npc", statBlock: "bandit", hitPoints: 30, healthPercent: 100 },
    weapon: "shortsword",
    dice: [18],
    roll: (sides) => (sides === 20 ? 3 : 2), // CON save 3 vs DC 13 -> failed by 10 >= 5!
  })
  const condIds = (stingBlow.poison?.conditions ?? []).map((c) => c.condition)
  assert.ok(condIds.includes("poisoned"))
  assert.ok(condIds.includes("unconscious"))
})
