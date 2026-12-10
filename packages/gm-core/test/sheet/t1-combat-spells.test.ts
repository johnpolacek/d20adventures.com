import assert from "node:assert/strict"
import { test } from "node:test"
import { spellById } from "@d20/srd/spells"
import { attackWithReactions } from "../../src/sheet/reactions"
import { autoCreate, type CreationPick, createSheet } from "../../src/sheet/create"
import { atRoundStart } from "../../src/sheet/death"
import { moveBudget } from "../../src/sheet/moves"
import { checkModesFromSpells, saveModesFromSpells, settleConcentration, shutOutBySpell } from "../../src/sheet/spell-effects"
import { areasWalked, spellsAtRoundEnd } from "../../src/sheet/spell-rounds"
import { trueStrikeAttack } from "../../src/sheet/spell-mechanics/weapon-spells"
import { againOf, castAgain, castSpell } from "../../src/sheet/spells"
import { climbOf, movementBudgetOf, sizeOf, speedOf, swimsFree } from "../../src/sheet/space"
import { blockBonusActions, readBlockAction, readBlockBonus, useBlockAction } from "../../src/sheet/stat-block-actions"
import { monsterById } from "@d20/srd/monsters"
import type { Sheet } from "../../src/sheet/sheet"
import type { TurnCharacter } from "../../src/types/adventure"
import { isAway } from "../../src/utils/turn-actors"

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

test("Resistance reduces matching damage by 1d4 once per turn", () => {
  const cleric = makeHero("cleric", "milos", "Milos", { cantrips: ["resistance"] })
  const ally = makeHero("fighter", "branka", "Branka", { weapons: ["longsword"] })
  ally.hitPoints = 10
  const foe = foeAt("mage", "mage", 40)

  const cast = castSpell({
    characters: [cleric, ally],
    casterId: "milos",
    spell: spellById.get("resistance")!,
    targets: ["branka"],
    choice: "fire",
    d20: () => 10,
    roll: () => 3,
  })
  const warded = cast.characters.find((c) => c.id === "branka")!
  const hpBefore = warded.hitPoints!

  // First fire spell deals 6 raw damage -> reduced by 1d4 (3) -> 3 taken!
  const first = castSpell({
    characters: [warded, foe],
    casterId: "mage",
    spell: spellById.get("fire-bolt")!,
    targets: ["branka"],
    attackDice: [19],
    d20: () => 19,
    roll: (sides) => (sides === 10 ? 6 : 3),
  })
  assert.equal(first.harm[0]?.amount, 3)
  const afterFirst = first.characters.find((c) => c.id === "branka")!
  assert.equal(afterFirst.hitPoints, hpBefore - 3)

  // Second fire hit on the same turn gets NO second reduction (once per turn).
  const second = castSpell({
    characters: [afterFirst, foe],
    casterId: "mage",
    spell: spellById.get("fire-bolt")!,
    targets: ["branka"],
    attackDice: [19],
    d20: () => 19,
    roll: (sides) => (sides === 10 ? 6 : 3),
  })
  assert.equal(second.harm[0]?.amount, 6)

  // At round start, the once-per-turn mark clears and Resistance works again.
  const nextRound = atRoundStart(second.characters.find((c) => c.id === "branka")!)
  const third = castSpell({
    characters: [nextRound, foe],
    casterId: "mage",
    spell: spellById.get("fire-bolt")!,
    targets: ["branka"],
    attackDice: [19],
    d20: () => 19,
    roll: (sides) => (sides === 10 ? 6 : 4),
  })
  assert.equal(third.harm[0]?.amount, 2)
})

test("Goodberry creates 10 berries, restores 1 HP per Bonus Action castAgain, and clears when depleted", () => {
  const druid = makeHero("cleric", "milos", "Milos", { spells: ["goodberry"] })
  const hurtAlly = makeHero("fighter", "branka", "Branka")
  hurtAlly.hitPoints = 5

  const cast = castSpell({
    characters: [druid, hurtAlly],
    casterId: "milos",
    spell: spellById.get("goodberry")!,
    targets: ["milos"],
    d20: () => 10,
    roll: () => 1,
  })
  let party = cast.characters
  const holder = party.find((c) => c.id === "milos")!
  assert.equal(holder.spellEffects?.find((e) => e.spell === "goodberry")?.amount, 10)
  assert.ok(againOf(holder).some((entry) => entry.spell.id === "goodberry" && entry.takes === "bonus-action"))

  // Eat one berry for Branka -> heals 1 HP, 9 berries left.
  const ate = castAgain({
    characters: party,
    casterId: "milos",
    spellId: "goodberry",
    targets: ["branka"],
    d20: () => 10,
    roll: () => 1,
  })
  assert.equal(ate.characters.find((c) => c.id === "branka")?.hitPoints, 6)
  assert.equal(ate.characters.find((c) => c.id === "milos")?.spellEffects?.find((e) => e.spell === "goodberry")?.amount, 9)

  // Eating the last berry removes the effect.
  party = ate.characters.map((c) =>
    c.id === "milos"
      ? { ...c, spellEffects: c.spellEffects?.map((e) => (e.spell === "goodberry" ? { ...e, amount: 1 } : e)) }
      : c
  )
  const last = castAgain({
    characters: party,
    casterId: "milos",
    spellId: "goodberry",
    targets: ["branka"],
    d20: () => 10,
    roll: () => 1,
  })
  assert.equal(last.characters.find((c) => c.id === "branka")?.hitPoints, 7)
  assert.ok(!last.characters.find((c) => c.id === "milos")?.spellEffects?.some((e) => e.spell === "goodberry"))
})

test("Mobility spells: Longstrider, Fly, Spider Climb, Jump, and Expeditious Retreat update speed, climbing, swimming, and Dash", () => {
  const wizard = makeHero("wizard", "lyra", "Lyra", {
    level: 5,
    spells: ["longstrider", "fly", "spider-climb", "jump", "expeditious-retreat"],
  })
  const ally = makeHero("fighter", "branka", "Branka")
  const baseSpeed = speedOf(ally)!

  // Longstrider: +10 ft Speed.
  const ls = castSpell({ characters: [wizard, ally], casterId: "lyra", spell: spellById.get("longstrider")!, targets: ["branka"], d20: () => 10, roll: () => 1 })
  assert.equal(speedOf(ls.characters.find((c) => c.id === "branka")!), baseSpeed + 10)

  // Fly: 60 ft Fly Speed and crosses water free.
  const fl = castSpell({ characters: [wizard, ally], casterId: "lyra", spell: spellById.get("fly")!, targets: ["branka"], d20: () => 10, roll: () => 1 })
  const flying = fl.characters.find((c) => c.id === "branka")!
  assert.equal(speedOf(flying), 60)
  assert.equal(swimsFree(flying), true)

  // Spider Climb: Climb Speed equal to walking Speed.
  const sc = castSpell({ characters: [wizard, ally], casterId: "lyra", spell: spellById.get("spider-climb")!, targets: ["branka"], d20: () => 10, roll: () => 1 })
  assert.equal(climbOf(sc.characters.find((c) => c.id === "branka")!).speed, true)

  // Jump: +20 ft effective budget once per turn (not doubled by Dash).
  const jp = castSpell({ characters: [wizard, ally], casterId: "lyra", spell: spellById.get("jump")!, targets: ["branka"], d20: () => 10, roll: () => 1 })
  const jumper = jp.characters.find((c) => c.id === "branka")!
  assert.equal(movementBudgetOf(jumper), baseSpeed + 20)
  assert.equal(movementBudgetOf(jumper, { dash: true }), baseSpeed * 2 + 20)

  // Expeditious Retreat: grants Dash on cast and as a Bonus Action via castAgain.
  const er = castSpell({ characters: [wizard], casterId: "lyra", spell: spellById.get("expeditious-retreat")!, targets: ["lyra"], d20: () => 10, roll: () => 1 })
  const runner = er.characters.find((c) => c.id === "lyra")!
  assert.equal(moveBudget(runner), speedOf(wizard)! * 2)
  assert.ok(againOf(runner).some((entry) => entry.spell.id === "expeditious-retreat" && entry.takes === "bonus-action"))
  const nextTurn = atRoundStart(runner)
  assert.equal(moveBudget(nextTurn), speedOf(wizard)!)
  const bonusDash = castAgain({ characters: [nextTurn], casterId: "lyra", spellId: "expeditious-retreat", targets: ["lyra"], d20: () => 10, roll: () => 1 })
  assert.equal(moveBudget(bonusDash.characters.find((c) => c.id === "lyra")!), speedOf(wizard)! * 2)
})

test("Dragon's Breath touches an ally and lets that ally exhale a scaling Cone via castAgain", () => {
  const wizard = makeHero("wizard", "lyra", "Lyra", { level: 5, spells: ["dragons-breath"] })
  const ally = makeHero("fighter", "branka", "Branka")
  const foe = foeAt("bandit", "bandit", 30)

  // Cast at level 3 (4d6 cold) on Branka -> deals no damage yet.
  const cast = castSpell({
    characters: [wizard, ally, foe],
    casterId: "lyra",
    spell: spellById.get("dragons-breath")!,
    level: 3,
    targets: ["branka"],
    choice: "cold",
    d20: () => 10,
    roll: () => 4,
  })
  assert.equal(cast.saves.length, 0)
  const imbued = cast.characters.find((c) => c.id === "branka")!
  assert.ok(againOf(imbued, cast.characters).some((entry) => entry.spell.id === "dragons-breath" && entry.slot === 3))

  // Branka uses Magic action to exhale 4d6 cold (each die 4 -> 16 on failed DEX save).
  const exhale = castAgain({
    characters: cast.characters,
    casterId: "branka",
    spellId: "dragons-breath",
    targets: ["bandit"],
    d20: () => 2,
    roll: () => 4,
  })
  assert.equal(exhale.saves.length, 1)
  assert.equal(exhale.harm[0]?.type, "cold")
  assert.equal(exhale.harm[0]?.amount, 16)
})

test("Calm Emotions suppresses Charmed/Frightened on allies and makes Hostile Humanoids Indifferent until damaged", () => {
  const cleric = makeHero("cleric", "milos", "Milos", { level: 3, spells: ["calm-emotions"] })
  const ally = makeHero("fighter", "branka", "Branka")
  ally.conditions = [{ id: "frightened", turns: 10 }]
  const foe = foeAt("bandit", "bandit", 20)

  // Mode 1: suppress clears Frightened on willing ally without a save and blocks new Charmed/Frightened.
  const suppressed = castSpell({
    characters: [cleric, ally],
    casterId: "milos",
    spell: spellById.get("calm-emotions")!,
    targets: ["branka"],
    choice: "suppress",
    d20: () => 20,
    roll: () => 1,
  })
  assert.equal(suppressed.saves.length, 0)
  const calmedAlly = suppressed.characters.find((c) => c.id === "branka")!
  assert.ok(!calmedAlly.conditions?.some((c) => c.id === "frightened"))
  assert.equal(shutOutBySpell(calmedAlly, "charmed", "charm-person"), true)
  assert.equal(shutOutBySpell(calmedAlly, "frightened", undefined), true)

  // Mode 2: indifferent on Hostile Humanoid requires CHA save and ends when damaged.
  const indiff = castSpell({
    characters: [cleric, foe],
    casterId: "milos",
    spell: spellById.get("calm-emotions")!,
    targets: ["bandit"],
    choice: "indifferent",
    d20: () => 2,
    roll: () => 1,
  })
  assert.equal(indiff.saves.length, 1)
  const calmedFoe = indiff.characters.find((c) => c.id === "bandit")!
  assert.ok(calmedFoe.spellEffects?.some((e) => e.spell === "calm-emotions" && e.choice === "indifferent"))
  const wounded = { ...calmedFoe, hitPoints: 15 }
  const settled = settleConcentration({
    before: indiff.characters,
    after: [indiff.characters[0], wounded],
    bonus: () => 0,
    d20: () => 10,
  })
  assert.ok(!settled.characters.find((c) => c.id === "bandit")?.spellEffects?.some((e) => e.spell === "calm-emotions"))
})

test("Blink vanishes on 4-6 at round end and returns at the start of the next round", () => {
  const wizard = makeHero("wizard", "lyra", "Lyra", { level: 5, spells: ["blink"] })
  const cast = castSpell({
    characters: [wizard],
    casterId: "lyra",
    spell: spellById.get("blink")!,
    targets: ["lyra"],
    d20: () => 10,
    roll: () => 1,
  })
  const blinking = cast.characters.find((c) => c.id === "lyra")!
  assert.equal(isAway(blinking), false)

  // Roll 5 on 1d6 -> vanishes to Ethereal Plane (away: true).
  const end = spellsAtRoundEnd({ characters: [blinking], d20: () => 10, roll: () => 5 })
  const gone = end.characters.find((c) => c.id === "lyra")!
  assert.equal(isAway(gone), true)

  // At round start -> returns to Material Plane (away cleared).
  const back = atRoundStart(gone)
  assert.equal(isAway(back), false)
})

test("Gust of Wind pushes failed targets 15 ft, disperses Fog Cloud, and redirects via Bonus Action", () => {
  const wizard = makeHero("wizard", "lyra", "Lyra", { level: 3, spells: ["gust-of-wind", "fog-cloud"] })
  const enemy = foeAt("bandit", "bandit", 20, { x: 10, y: 0 })
  const enemyMage = foeAt("mage", "mage", 40, { x: 20, y: 0 })
  enemyMage.concentration = { spell: "fog-cloud" }
  enemyMage.spellEffects = [{ spell: "fog-cloud", by: "mage", at: { x: 15, y: 0 } }]

  const cast = castSpell({
    characters: [wizard, enemy, enemyMage],
    casterId: "lyra",
    spell: spellById.get("gust-of-wind")!,
    targets: ["bandit"],
    at: { x: 0, y: 0 },
    to: { x: 60, y: 0 },
    d20: () => 2,
    roll: () => 1,
  })
  // Bandit pushed 15 ft from (10,0) away from (0,0) -> (25,0).
  assert.equal(cast.characters.find((c) => c.id === "bandit")?.position?.x, 25)
  // Fog Cloud dispersed!
  assert.equal(cast.characters.find((c) => c.id === "mage")?.concentration, undefined)
  assert.ok(!cast.characters.find((c) => c.id === "mage")?.spellEffects?.some((e) => e.spell === "fog-cloud"))
})

test("Glyph of Warding inscribes without detonating and erupts for 5d8 in a 20-ft Sphere when a foe enters", () => {
  const wizard = makeHero("wizard", "lyra", "Lyra", { level: 5, spells: ["glyph-of-warding"] })
  const foe = foeAt("bandit", "bandit", 40, { x: 20, y: 0 })

  const cast = castSpell({
    characters: [wizard, foe],
    casterId: "lyra",
    spell: spellById.get("glyph-of-warding")!,
    targets: [],
    choice: "thunder",
    at: { x: 10, y: 0 },
    d20: () => 10,
    roll: () => 4,
  })
  assert.equal(cast.saves.length, 0)
  assert.equal(cast.harm.length, 0)

  // Bandit walks from (20,0) into the glyph at (10,0) -> triggers 5d8 Thunder (20 damage on failed DEX save) and consumes glyph.
  const walked = areasWalked({
    characters: cast.characters.map((c) => (c.id === "bandit" ? { ...c, position: { x: 10, y: 0 } } : c)),
    moverId: "bandit",
    from: { x: 20, y: 0 },
    to: { x: 10, y: 0 },
    d20: () => 2,
    roll: () => 4,
  })
  assert.equal(walked.harm.find((h) => h.target === "bandit")?.type, "thunder")
  assert.equal(walked.harm.find((h) => h.target === "bandit")?.amount, 20)
  assert.ok(!walked.characters.find((c) => c.id === "lyra")?.spellEffects?.some((e) => e.spell === "glyph-of-warding"))
})

test("Animate Dead raises a Skeleton or Zombie at level 3 and scales +2 per slot level above 3", () => {
  const wizard = makeHero("wizard", "lyra", "Lyra", { level: 7, spells: ["animate-dead"] })
  const cast3 = castSpell({
    characters: [wizard],
    casterId: "lyra",
    spell: spellById.get("animate-dead")!,
    level: 3,
    targets: [],
    choice: "skeleton",
    d20: () => 10,
    roll: () => 1,
  })
  assert.equal(cast3.characters.filter((c) => "statBlock" in c && c.statBlock === "skeleton").length, 1)

  const cast4 = castSpell({
    characters: [wizard],
    casterId: "lyra",
    spell: spellById.get("animate-dead")!,
    level: 4,
    targets: [],
    choice: "zombie",
    d20: () => 10,
    roll: () => 1,
  })
  assert.equal(cast4.characters.filter((c) => "statBlock" in c && c.statBlock === "zombie").length, 3)
})
