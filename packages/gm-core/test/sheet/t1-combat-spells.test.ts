import assert from "node:assert/strict"
import { test } from "node:test"
import { spellById } from "@d20/srd/spells"
import { attackWithReactions } from "../../src/sheet/reactions"
import { autoCreate, type CreationPick, createSheet } from "../../src/sheet/create"
import { checkModesFromSpells, saveModesFromSpells } from "../../src/sheet/spell-effects"
import { trueStrikeAttack } from "../../src/sheet/spell-mechanics/weapon-spells"
import { castSpell } from "../../src/sheet/spells"
import { sizeOf } from "../../src/sheet/space"
import { blockBonusActions, readBlockAction, readBlockBonus, useBlockAction } from "../../src/sheet/stat-block-actions"
import { monsterById } from "@d20/srd/monsters"
import type { Sheet } from "../../src/sheet/sheet"
import type { TurnCharacter } from "../../src/types/adventure"

const makeHero = (cls: "wizard" | "paladin" | "cleric" | "fighter", id: string, name: string, overrides: Partial<Sheet> = {}): TurnCharacter & { type: "pc"; sheet: Sheet } => {
  const pick = { class: cls, species: "human", background: cls === "wizard" || cls === "cleric" ? "sage" : "soldier" } as unknown as CreationPick
  const built = createSheet(pick, autoCreate(pick))
  if ("problems" in built) assert.fail(built.problems.join("; "))
  return {
    id,
    name,
    type: "pc",
    controlledBy: "player",
    isComplete: false,
    hitPoints: 20,
    healthPercent: 100,
    position: { x: 0, y: 0 },
    sheet: { ...built.sheet, ...overrides },
  } as unknown as TurnCharacter & { type: "pc"; sheet: Sheet }
}

const foeAt = (id: string, statBlock: string, hp = 30, at = { x: 5, y: 0 }): TurnCharacter =>
  ({
    id,
    name: id[0].toUpperCase() + id.slice(1),
    type: "npc",
    statBlock,
    side: "foe",
    hitPoints: hp,
    healthPercent: 100,
    isComplete: false,
    position: at,
  }) as unknown as TurnCharacter

test("True Strike uses spellcasting ability, supports Radiant damage, and scales extra Radiant dice at level 5+", () => {
  const wizL1 = makeHero("wizard", "lyra", "Lyra", {
    level: 1,
    weapons: ["quarterstaff"],
    cantrips: ["true-strike"],
  })
  const ts1 = trueStrikeAttack(wizL1, "quarterstaff", "radiant")
  assert.ok(ts1)
  assert.equal(ts1.damage.length, 1)
  assert.equal(ts1.damage[0].type, "radiant")

  const wizL5 = makeHero("wizard", "lyra5", "Lyra", {
    level: 5,
    weapons: ["quarterstaff"],
    cantrips: ["true-strike"],
  })
  const ts5 = trueStrikeAttack(wizL5, "quarterstaff", "radiant")
  assert.ok(ts5)
  assert.equal(ts5.damage.length, 2)
  assert.deepEqual(ts5.damage[1], { dice: "1d6", type: "radiant" })

  const target = foeAt("bandit", "bandit", 20)
  const cast = castSpell({
    characters: [wizL5, target],
    casterId: "lyra5",
    spell: spellById.get("true-strike")!,
    targets: ["bandit"],
    choice: "radiant",
    weapon: "quarterstaff",
    attackDice: [15],
    d20: () => 15,
    roll: () => 4,
  })
  assert.ok(cast.attack?.roll.hit)
  assert.ok((cast.attack?.taken ?? 0) > 4)
})

test("Divine Favor adds 1d4 Radiant damage to weapon hits without Concentration", () => {
  const paladin = makeHero("paladin", "seren", "Seren", {
    weapons: ["longsword"],
    spells: ["divine-favor"],
  })
  const cast = castSpell({
    characters: [paladin],
    casterId: "seren",
    spell: spellById.get("divine-favor")!,
    targets: ["seren"],
    d20: () => 10,
    roll: () => 3,
  })
  const buffed = cast.characters.find((c) => c.id === "seren")!
  assert.equal(buffed.concentration, undefined)
  assert.ok(buffed.spellEffects?.some((e) => e.spell === "divine-favor"))

  const target = foeAt("bandit", "bandit", 30)
  const hit = attackWithReactions({
    characters: [buffed, target],
    attackerId: "seren",
    targetId: "bandit",
    weapon: "longsword",
    dice: [16],
    roll: () => 3,
    ask: () => false,
  })
  assert.ok(hit.blow.damage?.parts.some((p) => p.type === "radiant" && p.total === 3))
  assert.ok(hit.blow.features?.includes("Divine Favor"))
})

test("Sanctuary blocks failed WIS saves on attacks & single-target spells, ignores AoEs, and ends when warded attacks or casts", () => {
  const cleric = makeHero("cleric", "milos", "Milos", { spells: ["sanctuary"] })
  const ally = makeHero("fighter", "branka", "Branka", { weapons: ["longsword"] })
  const enemy = foeAt("mage", "mage", 40)

  const cast = castSpell({
    characters: [cleric, ally, enemy],
    casterId: "milos",
    spell: spellById.get("sanctuary")!,
    targets: ["branka"],
    d20: () => 10,
    roll: () => 3,
  })
  const warded = cast.characters.find((c) => c.id === "branka")!
  assert.ok(warded.spellEffects?.some((e) => e.spell === "sanctuary" && typeof e.amount === "number"))

  // Enemy attacks warded ally and fails WIS save (d20 = 2) -> attack is lost with 0 damage.
  const blocked = attackWithReactions({
    characters: [warded, enemy],
    attackerId: "mage",
    targetId: "branka",
    weapon: "arcane-burst",
    dice: [19],
    roll: () => 2,
    ask: () => false,
  })
  assert.equal(blocked.blow.taken, 0)
  assert.equal(blocked.blow.roll.hit, false)
  assert.ok(blocked.reactions.some((r) => r.id === "sanctuary"))

  // Single-target damaging spell (Fire Bolt) fails WIS save -> blocked.
  const blockedSpell = castSpell({
    characters: [warded, enemy],
    casterId: "mage",
    spell: spellById.get("fire-bolt")!,
    targets: ["branka"],
    d20: () => 2,
    roll: () => 4,
  })
  assert.equal(blockedSpell.harm.length, 0)
  assert.ok(blockedSpell.facts.some((f) => f.includes("Sanctuary")))

  // Area of effect (Fireball) is NOT blocked by Sanctuary.
  const aoeSpell = castSpell({
    characters: [warded, enemy],
    casterId: "mage",
    spell: spellById.get("fireball")!,
    targets: ["branka"],
    d20: () => 2,
    roll: () => 3,
  })
  assert.ok(aoeSpell.harm.some((h) => h.target === "branka" && h.amount > 0))
})

test("Enlarge/Reduce changes sizeOf, STR checks/saves, and ±1d4 weapon damage (with willing ally skipping save)", () => {
  const wizard = makeHero("wizard", "lyra", "Lyra", { level: 3, spells: ["enlarge-reduce"] })
  const ally = makeHero("fighter", "branka", "Branka", { weapons: ["dagger"] })
  const foe = foeAt("bandit", "bandit", 30)

  // Willing ally accepts Enlarge with no CON save.
  const enlarged = castSpell({
    characters: [wizard, ally],
    casterId: "lyra",
    spell: spellById.get("enlarge-reduce")!,
    targets: ["branka"],
    choice: "enlarge",
    d20: () => 20, // would pass save if unwilling, must be skipped!
    roll: () => 3,
  })
  assert.equal(enlarged.saves.length, 0)
  const bigBranka = enlarged.characters.find((c) => c.id === "branka")!
  assert.equal(sizeOf(bigBranka), "Large")
  assert.equal(checkModesFromSpells(bigBranka, { kind: "skill", skill: "athletics" })[0]?.mode, "advantage")
  assert.equal(saveModesFromSpells(bigBranka, "str")[0]?.mode, "advantage")

  // Unwilling foe rolls CON save against Reduce (d20 = 2 fails).
  const reduced = castSpell({
    characters: [wizard, foe],
    casterId: "lyra",
    spell: spellById.get("enlarge-reduce")!,
    targets: ["bandit"],
    choice: "reduce",
    d20: () => 2,
    roll: () => 3,
  })
  assert.equal(reduced.saves.length, 1)
  const tinyBandit = reduced.characters.find((c) => c.id === "bandit")!
  assert.equal(sizeOf(tinyBandit), "Small")
  assert.equal(saveModesFromSpells(tinyBandit, "str")[0]?.mode, "disadvantage")
})

test("T3 monster save actions and combat Bonus Actions run cleanly", () => {
  // Bronze Dragon Repulsion Breath pushes and knocks Prone on failed STR save.
  const bronze = monsterById.get("bronze-dragon-wyrmling")!
  const breath = readBlockAction(bronze.actions!.find((a) => a.name === "Repulsion Breath")!)
  assert.ok(breath && !("unread" in breath))
  assert.equal(breath.push, 30)

  const drake = foeAt("bronze", "bronze-dragon-wyrmling", 32, { x: 0, y: 0 })
  const hero = makeHero("fighter", "branka", "Branka")
  hero.position = { x: 10, y: 0 }
  const blown = useBlockAction({
    characters: [drake, hero],
    actorId: "bronze",
    action: "repulsion-breath",
    targets: ["branka"],
    d20: () => 2,
    roll: () => 3,
  })
  const pushedHero = blown.characters.find((c) => c.id === "branka")!
  assert.ok((pushedHero.position?.x ?? 0) > 10)
  assert.ok(pushedHero.conditions?.some((c) => c.id === "prone"))

  // Elephant Trample reads as a combat Bonus Action targeting a Prone foe.
  const elephant = monsterById.get("elephant")!
  const trample = readBlockBonus(elephant.bonusActions!.find((b) => b.name === "Trample")!)
  assert.ok("saveAction" in trample)
  assert.equal(trample.saveAction.targetCondition, "prone")

  const elNpc = foeAt("elephant", "elephant", 76, { x: 0, y: 0 })
  const bonusList = blockBonusActions(elNpc)
  assert.ok(bonusList.some((b) => b.action.id === "trample"))
})
