import assert from "node:assert/strict"
import { test } from "node:test"
import { monsterById } from "@d20/srd/monsters"
import { attacksOf, landBlow, rollAttack } from "../../src/sheet/attack"
import { autoCreate, createSheet } from "../../src/sheet/create"
import { deathSave } from "../../src/sheet/death"
import { deriveSheet } from "../../src/sheet/derive"
import {
  difficultyDisplayLabel,
  effectiveHitPointMaximum,
  honourBossGrantFor,
  isPartyWiped,
  isSingleSaveLocked,
  recordHonourWipe,
  resolveDeathRules,
  selectHonourBossIds,
} from "../../src/sheet/difficulty"
import { evaluateHazardAction, springTrap } from "../../src/sheet/hazards"
import type { EncounterHazards, TrapDef } from "../../src/sheet/hazards-state"
import { legendaryActionsAfter, legendaryActionsOf, readLegendaryActions, withLegendaryActionsRegained } from "../../src/sheet/legendary-actions"
import { legendaryResistanceOf, spendsLegendaryResistance, withLegendaryResistanceSpent } from "../../src/sheet/legendary-resistance"
import { executeLegendarySpecial } from "../../src/sheet/legendary-specials"
import { levelUp } from "../../src/sheet/level-up"
import { autoChoices } from "../../src/sheet/milestone"
import { shortRest } from "../../src/sheet/rest"
import type { Sheet } from "../../src/sheet/sheet"
import { spellcastingOf } from "../../src/sheet/spells"
import { useBlockAction } from "../../src/sheet/stat-block-actions"

function buildSingle(classId: "fighter" | "rogue", level: number): Sheet {
  const pick = { class: classId, species: "human", background: "soldier" } as const
  const made = createSheet(pick, autoCreate(pick))
  if ("problems" in made) assert.fail(made.problems.join("; "))
  let sheet = made.sheet
  for (let lvl = 2; lvl <= level; lvl++) {
    const next = levelUp(sheet, autoChoices(sheet))
    if ("problems" in next) assert.fail(`level ${lvl}: ${next.problems.join("; ")}`)
    sheet = next.sheet
  }
  return sheet
}

test("Story / Balanced / Tactician / Honour scale monster attacks, spells, HP, hit riders, special actions, and Legendary Specials", () => {
  const fighter5 = buildSingle("fighter", 5)
  const hero = { id: "hero", name: "Branka", type: "pc" as const, sheet: fighter5, hitPoints: 50, position: { x: 0, y: 0 } }

  // 1. Monster attacks & HP scaling (Ogre: base +6 attack, 68 HP) — party ally NEVER scaled!
  const ogreBase = { id: "ogre", name: "Ogre", type: "npc" as const, statBlock: "ogre", hitPoints: 68 }
  const ogreStory = { ...ogreBase, difficulty: "story" as const }
  const ogreHonour = { ...ogreBase, difficulty: "honour" as const }
  const ogreAlly = { ...ogreBase, side: "party" as const, difficulty: "honour" as const }
  assert.equal(effectiveHitPointMaximum(ogreStory, 68), 51)
  assert.equal(effectiveHitPointMaximum(ogreBase, 68), 68)
  assert.equal(effectiveHitPointMaximum(ogreHonour, 68), 88)
  assert.equal(effectiveHitPointMaximum(ogreAlly, 68), 68)
  const baseAtk = attacksOf(ogreBase).find((a) => a.id === "greatclub")!.bonus
  assert.equal(attacksOf(ogreStory).find((a) => a.id === "greatclub")!.bonus, baseAtk - 2)
  assert.equal(attacksOf(ogreHonour).find((a) => a.id === "greatclub")!.bonus, baseAtk + 2)
  assert.equal(attacksOf(ogreAlly).find((a) => a.id === "greatclub")!.bonus, baseAtk)

  // 2. Monster Spellcasting DC & attack bonus (Mage: base DC 14, atk +6)
  const mage = { id: "mage", name: "Mage", type: "npc" as const, statBlock: "mage", hitPoints: 40 }
  const mageBase = spellcastingOf(mage)!
  assert.equal(spellcastingOf({ ...mage, difficulty: "story" })?.saveDc, mageBase.saveDc - 2)
  assert.equal(spellcastingOf({ ...mage, difficulty: "story" })?.attackBonus, mageBase.attackBonus - 2)
  assert.equal(spellcastingOf({ ...mage, difficulty: "tactician" })?.saveDc, mageBase.saveDc + 2)
  assert.equal(spellcastingOf({ ...mage, difficulty: "honour" })?.attackBonus, mageBase.attackBonus + 2)

  // 3. Monster Hit Riders (Ghoul Claw paralyze DC: base 10 -> Story 8, Honour 12)
  const ghoulStory = { id: "gs", name: "Ghoul", type: "npc" as const, statBlock: "ghoul", hitPoints: 22, difficulty: "story" as const, position: { x: 5, y: 0 } }
  const ghoulHonour = { ...ghoulStory, id: "gh", difficulty: "honour" as const }
  const storyBlow = landBlow(
    { attacker: ghoulStory, target: hero, roll: () => 2, present: [ghoulStory, hero] },
    rollAttack({ attacker: ghoulStory, target: hero, weapon: "claw", dice: [19], roll: () => 2 })
  )
  const honourBlow = landBlow(
    { attacker: ghoulHonour, target: hero, roll: () => 2, present: [ghoulHonour, hero] },
    rollAttack({ attacker: ghoulHonour, target: hero, weapon: "claw", dice: [19], roll: () => 2 })
  )
  const storyRiderDc = storyBlow.riders?.find((r) => r.save)?.save?.dc
  const honourRiderDc = honourBlow.riders?.find((r) => r.save)?.save?.dc
  assert.ok(storyRiderDc !== undefined && honourRiderDc !== undefined)
  assert.equal(honourRiderDc - storyRiderDc, 4)

  // 4. Special block actions (`executeSpecialBlockAction` — Wight Life Drain, base DC 13 -> Story 11, Honour 15!)
  const wightBase = { id: "wight", name: "Wight", type: "npc" as const, statBlock: "wight", hitPoints: 45, position: { x: 5, y: 0 } }
  const wightStory = useBlockAction({ characters: [{ ...wightBase, difficulty: "story" as const }, hero], actorId: "wight", action: "life-drain", targets: ["hero"], d20: () => 10, roll: () => 4 })
  const wightHonour = useBlockAction({ characters: [{ ...wightBase, difficulty: "honour" as const }, hero], actorId: "wight", action: "life-drain", targets: ["hero"], d20: () => 10, roll: () => 4 })
  assert.equal(wightStory.saves[0]?.dc, 11)
  assert.equal(wightHonour.saves[0]?.dc, 15)

  // 5. Two-stage special save outcome (`applySpecialSaveOutcome` — Gorgon Petrifying Breath, base DC 15 -> Honour 17, including encoded stage2 repeat DC!)
  const gorgon = { id: "gor", name: "Gorgon", type: "npc" as const, statBlock: "gorgon", hitPoints: 114, difficulty: "honour" as const, position: { x: 10, y: 0 } }
  const gaze = useBlockAction({ characters: [gorgon, hero], actorId: "gor", action: "petrifying-breath", targets: ["hero"], d20: () => 2, roll: () => 4 })
  assert.equal(gaze.saves[0]?.dc, 17)
  const petrifyingHero = gaze.characters.find((c) => c.id === "hero")
  const stage2Effect = petrifyingHero?.turnEffects?.find((e) => e.id.startsWith("stage2:"))
  assert.ok(stage2Effect, "Gorgon Petrifying Breath should attach stage2 turn effect on failed save")
  assert.ok(stage2Effect.id.includes(":17:"), `Expected Honour-adjusted DC 17 in stage2 effect, got ${stage2Effect.id}`)

  // 6. Legendary Special save actions (`executeLegendarySpecial` — Adult Black Dragon Cloud of Insects, base DC 17 -> Story 15, Honour 19!)
  const abdMonster = monsterById.get("adult-black-dragon")!
  const abdActions = readLegendaryActions(abdMonster)
  assert.ok(abdActions && !("unread" in abdActions))
  const cloudOpt = abdActions.options.find((opt) => opt.name === "Cloud of Insects" && opt.special)
  assert.ok(cloudOpt?.special)
  const dragonStory = { id: "abd", name: "Dragon", type: "npc" as const, statBlock: "adult-black-dragon", hitPoints: 195, difficulty: "story" as const, position: { x: 20, y: 0 } }
  const dragonHonour = { ...dragonStory, difficulty: "honour" as const }
  const cloudStory = executeLegendarySpecial({
    characters: [dragonStory, hero],
    legendId: "abd",
    optionName: cloudOpt.name,
    monster: abdMonster,
    enemies: [hero],
    special: cloudOpt.special,
    d20: () => 10,
    roll: () => 4,
  })
  const cloudHonour = executeLegendarySpecial({
    characters: [dragonHonour, hero],
    legendId: "abd",
    optionName: cloudOpt.name,
    monster: abdMonster,
    enemies: [hero],
    special: cloudOpt.special,
    d20: () => 10,
    roll: () => 4,
  })
  assert.ok(cloudStory.facts.some((f) => f.includes("DC 15")), `Expected DC 15 in Story mode, got: ${cloudStory.facts.join(" | ")}`)
  assert.ok(cloudHonour.facts.some((f) => f.includes("DC 19")), `Expected DC 19 in Honour mode, got: ${cloudHonour.facts.join(" | ")}`)
})

test("Honour Mode bosses: native Legendary bosses are NEVER double-buffed; non-legendary bosses gain valid Legendary Actions & Resistance", () => {
  // 1. Native Legendary bosses (Adult Red Dragon: 3 LA, 3 LR; Lich: 3 LA, 3 LR) get ZERO extra from Honour Mode!
  for (const id of ["adult-red-dragon", "lich"] as const) {
    const monster = monsterById.get(id)!
    const grant = honourBossGrantFor(monster)
    assert.equal(grant.legendaryActionUses, 0)
    assert.equal(grant.legendaryResistanceUses, 0)
    assert.equal(grant.legendaryOptions.length, 0)

    const boss = { id, name: monster.name, type: "npc" as const, statBlock: id, difficulty: "honour" as const, honourBoss: true as const }
    assert.equal(legendaryActionsOf(boss)?.uses, monster.legendaryActions?.uses.count)
    assert.equal(legendaryResistanceOf(boss)?.uses, monster.traits?.find((t) => t.name === "Legendary Resistance")?.uses?.count)
  }

  // 2. Non-legendary boss CR < 5 (Owlbear CR 3) -> 1 LA/round + 1 LR/day; CR >= 5 (Troll CR 5) -> 2 LA/round + 1 LR/day!
  const owlbear = { id: "owl", name: "Owlbear", type: "npc" as const, statBlock: "owlbear", hitPoints: 77, difficulty: "honour" as const, honourBoss: true as const, position: { x: 5, y: 0 } }
  const troll = { id: "troll", name: "Troll", type: "npc" as const, statBlock: "troll", hitPoints: 120, difficulty: "honour" as const, honourBoss: true as const, position: { x: 10, y: 0 } }
  const goblin = { id: "gob", name: "Goblin", type: "npc" as const, statBlock: "goblin-warrior", hitPoints: 10, difficulty: "honour" as const }

  const selected = selectHonourBossIds([owlbear, troll, goblin], (id) => monsterById.get(id), { difficulty: "honour" })
  assert.equal(selected.has("owl"), true)
  assert.equal(selected.has("troll"), true)
  assert.equal(selected.has("gob"), false)
  // Outside Honour Mode, selectHonourBossIds is always empty
  assert.equal(selectHonourBossIds([owlbear, troll], (id) => monsterById.get(id), { difficulty: "tactician" }).size, 0)

  assert.equal(legendaryActionsOf(owlbear)?.uses, 1)
  assert.equal(legendaryResistanceOf(owlbear)?.uses, 1)
  assert.equal(legendaryActionsOf(troll)?.uses, 2)
  assert.equal(legendaryResistanceOf(troll)?.uses, 1)

  // 3. Live execution of Honour Boss Legendary Action (Honour Strike) after hero's turn, with Honour +2 attack bonus!
  const hero = { id: "hero", name: "Branka", type: "pc" as const, sheet: buildSingle("fighter", 5), hitPoints: 50, position: { x: 0, y: 0 } }
  const afterLa = legendaryActionsAfter({
    characters: [hero, owlbear],
    endedId: "hero",
    d20: () => 15,
    roll: () => 5,
    ask: () => false,
  })
  assert.equal(afterLa.taken.length, 1)
  assert.equal(afterLa.taken[0]?.name, "Honour Strike")
  const owlAfter = afterLa.characters.find((c) => c.id === "owl")!
  assert.equal(legendaryActionsOf(owlAfter)?.left, 0)
  // Regains Legendary Action uses at start of its own turn
  assert.equal(legendaryActionsOf(withLegendaryActionsRegained(owlAfter))?.left, 1)

  // 4. Live Legendary Resistance on Honour Boss against disabling condition
  assert.equal(spendsLegendaryResistance(owlbear, { conditions: ["paralyzed"] }), true)
  const spentLr = withLegendaryResistanceSpent(owlbear)
  assert.equal(legendaryResistanceOf(spentLr)?.left, 0)
  assert.equal(spendsLegendaryResistance(spentLr, { conditions: ["paralyzed"] }), false)
})

test("Traps & Locks scale DCs with Difficulty (-2 Story, +2 Tactician/Honour), halve total damage properly, and respect Evasion", () => {
  const trap: TrapDef = {
    id: "fire-dart",
    label: "Flame Jet",
    detectDc: 15,
    detectSkills: ["perception"],
    disarmDc: 15,
    disarmTool: "thieves-tools",
    resets: true,
    effect: {
      save: "dex",
      dc: 14,
      damage: { dice: "4d6", type: "fire", halfOnSuccess: true },
    },
  }
  const encounter: EncounterHazards = {
    locks: [{ id: "iron-door", label: "Iron Door", dc: 15, forceDc: 18 }],
    traps: [trap],
  }
  const fighterSheet: Sheet = { ...buildSingle("fighter", 5), pack: [{ id: "thieves-tools", kind: "equipment" }] }
  const fMax = deriveSheet(fighterSheet).hitPointMaximum
  const fighter = { id: "f", name: "Branka", type: "pc" as const, sheet: fighterSheet, hitPoints: fMax }
  const rogue7Sheet = buildSingle("rogue", 7) // Has Evasion!
  const rMax = deriveSheet(rogue7Sheet).hitPointMaximum
  const rogue7 = { id: "r", name: "Sable", type: "pc" as const, sheet: rogue7Sheet, hitPoints: rMax }

  // 1. Lockpick & Trap detect DCs scale with difficulty (-2 Story, 0 Balanced, +2 Tactician/Honour)
  const pickStory = evaluateHazardAction({ encounterId: "e1", encounter, character: fighter, hazardId: "iron-door", action: "pick", difficulty: "story" })
  const pickBalanced = evaluateHazardAction({ encounterId: "e1", encounter, character: fighter, hazardId: "iron-door", action: "pick", difficulty: "balanced" })
  const pickHonour = evaluateHazardAction({ encounterId: "e1", encounter, character: fighter, hazardId: "iron-door", action: "pick", difficulty: "honour" })
  assert.equal(pickStory?.kind === "roll" ? pickStory.dc : 0, 13)
  assert.equal(pickBalanced?.kind === "roll" ? pickBalanced.dc : 0, 15)
  assert.equal(pickHonour?.kind === "roll" ? pickHonour.dc : 0, 17)

  // 2. springTrap DC scales with difficulty AND halves total damage (4d6 rolling [3,3,3,3] = 12 -> half = 6, NOT 4!)
  const sprungHonour = springTrap({
    encounterId: "e1",
    trap,
    targets: [fighter],
    allCharacters: [fighter],
    d20: () => 18, // succeeds even against Honour DC 16
    roll: () => 3, // 4d6 = 12 -> half = 6!
    difficulty: "honour",
  })
  assert.ok(sprungHonour.facts.some((f) => f.includes("DC 16")), `Expected Honour DC 16, got: ${sprungHonour.facts.join(" | ")}`)
  assert.equal(sprungHonour.characters[0].hitPoints, fMax - 6)

  // 3. Rogue 7 with Evasion: takes 0 damage on Dex save success, and half damage (6) on failure!
  const evadedSuccess = springTrap({
    encounterId: "e1",
    trap,
    targets: [rogue7],
    allCharacters: [rogue7],
    d20: () => 15,
    roll: () => 3,
    difficulty: "balanced",
  })
  assert.equal(evadedSuccess.characters[0].hitPoints, rMax)

  const evadedFail = springTrap({
    encounterId: "e1",
    trap,
    targets: [rogue7],
    allCharacters: [rogue7],
    d20: () => 1,
    roll: () => 3,
    difficulty: "balanced",
  })
  assert.equal(evadedFail.characters[0].hitPoints, rMax - 6)
})

test("Short Rest Story bonus HP, Death Saves across difficulties, and Honour -> Dishonoured wipe transition", () => {
  const sheet = buildSingle("fighter", 5)
  const maxHp = deriveSheet(sheet).hitPointMaximum
  const wounded = { id: "h1", name: "Branka", type: "pc" as const, sheet, hitPoints: 10 }

  // Story Short Rest restores +25% max HP (rounded) BEFORE Hit Point Dice (hitDice: 0 isolates the bonus!)
  const expectedBonus = Math.max(1, Math.round(maxHp * 0.25))
  const srStory = shortRest(wounded, { roll: () => 5, hitDice: 0, difficulty: "story" })
  assert.equal(srStory.character.hitPoints, 10 + expectedBonus)

  // Balanced, Tactician, Honour restore 0 bonus HP before Hit Point Dice
  for (const difficulty of ["balanced", "tactician", "honour"] as const) {
    const sr = shortRest(wounded, { roll: () => 5, hitDice: 0, difficulty })
    assert.equal(sr.character.hitPoints, 10)
  }

  // Death Saves & Honour Mode wipe -> Dishonoured
  const dying = { ...wounded, hitPoints: 0, deathSaves: { successes: 0, failures: 2 } }
  assert.equal(deathSave(dying, 4, resolveDeathRules(true, "story")).fate, "stable")
  assert.equal(deathSave(dying, 4, resolveDeathRules(true, "balanced")).fate, "dies")
  assert.equal(deathSave(dying, 4, resolveDeathRules(false, "honour")).fate, "dies")

  const deadHero = deathSave(dying, 4, resolveDeathRules(false, "honour")).character
  assert.equal(isPartyWiped([deadHero]), true)
  assert.equal(isSingleSaveLocked("honour", undefined), true)
  const wiped = recordHonourWipe("honour", undefined, { encounterId: "boss-room", turnOrder: 7, now: 1700000000000 })
  assert.equal(wiped?.failed, true)
  assert.equal(difficultyDisplayLabel("honour", wiped), "Dishonoured")
  assert.equal(isSingleSaveLocked("honour", wiped), false)
})
