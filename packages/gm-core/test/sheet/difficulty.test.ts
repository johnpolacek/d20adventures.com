import assert from "node:assert/strict"
import { test } from "node:test"
import { monsterById } from "@d20/srd/monsters"
import {
  adjustHazardDcForDifficulty,
  adjustSaveDcForDifficulty,
  DEFAULT_DIFFICULTY,
  DIFFICULTY_MODES,
  difficultyDisplayLabel,
  difficultyExamineLines,
  difficultyModeSchema,
  difficultyOf,
  difficultyProfile,
  difficultyTacticalNote,
  effectiveHitPointMaximum,
  foeAttackModifier,
  foeAttackModifierPart,
  foeSaveDcModifier,
  foeSaveDcModifierPart,
  honourBossGrantFor,
  honourStateSchema,
  isFoeForDifficulty,
  isPartyWiped,
  isSingleSaveLocked,
  recordHonourWipe,
  resolveDeathRules,
  scaleFoeHitPointMaximum,
  selectHonourBossIds,
  shortRestDifficultyBonusHp,
} from "../../src/sheet/difficulty"

test("difficultyModeSchema accepts the four modes and defaults to balanced", () => {
  assert.deepEqual([...DIFFICULTY_MODES], ["story", "balanced", "tactician", "honour"])
  for (const mode of DIFFICULTY_MODES) {
    assert.equal(difficultyModeSchema.parse(mode), mode)
  }
  assert.throws(() => difficultyModeSchema.parse("nightmare"))
  assert.equal(difficultyOf(undefined), DEFAULT_DIFFICULTY)
  assert.equal(difficultyOf(null), "balanced")
  assert.equal(difficultyOf("tactician"), "tactician")
})

test("balanced difficulty is the exact unmodified SRD baseline", () => {
  const p = difficultyProfile("balanced")
  assert.equal(p.foeHpMultiplier, 1)
  assert.equal(p.foeAttackDelta, 0)
  assert.equal(p.foeSaveDcDelta, 0)
  assert.equal(p.hazardDcDelta, 0)
  assert.equal(p.playerDeathOverride, undefined)
  assert.equal(p.shortRestBonusHpFraction, 0)
  assert.equal(p.aggressiveFocus, false)
  assert.equal(p.singleSave, false)
  assert.equal(p.bossLegendaryActions, false)

  const foe = { type: "npc" as const }
  assert.equal(scaleFoeHitPointMaximum(11, "balanced"), 11)
  assert.equal(effectiveHitPointMaximum(foe, 11, "balanced"), 11)
  assert.equal(foeAttackModifier(foe, "balanced"), 0)
  assert.equal(foeAttackModifierPart(foe, "balanced"), undefined)
  assert.equal(foeSaveDcModifier(foe, "balanced"), 0)
  assert.equal(foeSaveDcModifierPart(foe, "balanced"), undefined)
  assert.equal(adjustSaveDcForDifficulty(14, foe, "balanced"), 14)
  assert.equal(adjustHazardDcForDifficulty(15, "balanced"), 15)
  assert.deepEqual(resolveDeathRules(true, "balanced"), { playerDeath: true })
  assert.deepEqual(resolveDeathRules(false, "balanced"), { playerDeath: false })
  assert.equal(shortRestDifficultyBonusHp(20, "balanced"), 0)
  assert.equal(difficultyTacticalNote("balanced"), "")
})

test("story difficulty tunes foes down, disables player death, and boosts short rests", () => {
  const foe = { type: "npc" as const }
  const ally = { type: "npc" as const, side: "party" as const }
  const bystander = { type: "npc" as const, side: "none" as const }
  const hero = { type: "pc" as const }

  assert.equal(isFoeForDifficulty(foe), true)
  assert.equal(isFoeForDifficulty(ally), false)
  assert.equal(isFoeForDifficulty(bystander), false)
  assert.equal(isFoeForDifficulty(hero), false)

  // 75% HP with minimum 1
  assert.equal(scaleFoeHitPointMaximum(100, "story"), 75)
  assert.equal(scaleFoeHitPointMaximum(11, "story"), 8)
  assert.equal(scaleFoeHitPointMaximum(1, "story"), 1)
  assert.equal(scaleFoeHitPointMaximum(0, "story"), 0)
  // Non-foes are never scaled
  assert.equal(effectiveHitPointMaximum(ally, 20, "story"), 20)
  assert.equal(effectiveHitPointMaximum(hero, 20, "story"), 20)

  // -2 foe attacks and save DCs, -2 hazard DCs
  assert.equal(foeAttackModifier(foe, "story"), -2)
  assert.equal(foeAttackModifier(hero, "story"), 0)
  assert.deepEqual(foeAttackModifierPart(foe, "story"), { from: "Story difficulty", value: -2 })
  assert.equal(foeSaveDcModifier(foe, "story"), -2)
  assert.deepEqual(foeSaveDcModifierPart(foe, "story"), { from: "Story difficulty", value: -2 })
  assert.equal(adjustSaveDcForDifficulty(13, foe, "story"), 11)
  assert.equal(adjustSaveDcForDifficulty(2, foe, "story"), 1)
  assert.equal(adjustSaveDcForDifficulty(13, hero, "story"), 13)
  assert.equal(adjustHazardDcForDifficulty(14, "story"), 12)

  // Player death off even when adventure allows death
  assert.deepEqual(resolveDeathRules(true, "story"), { playerDeath: false })
  assert.deepEqual(resolveDeathRules(undefined, "story"), { playerDeath: false })

  // Extra Short Rest HP: 25% of max, min 1
  assert.equal(shortRestDifficultyBonusHp(20, "story"), 5)
  assert.equal(shortRestDifficultyBonusHp(3, "story"), 1)
  assert.equal(shortRestDifficultyBonusHp(0, "story"), 0)
})

test("tactician difficulty scales foes up (+30% HP, +2 attacks & DCs, +2 hazards, aggressive focus)", () => {
  const foe = { type: "npc" as const }
  assert.equal(scaleFoeHitPointMaximum(10, "tactician"), 13)
  assert.equal(scaleFoeHitPointMaximum(11, "tactician"), 14)
  assert.equal(scaleFoeHitPointMaximum(59, "tactician"), 77)
  assert.equal(foeAttackModifier(foe, "tactician"), 2)
  assert.deepEqual(foeAttackModifierPart(foe, "tactician"), { from: "Tactician difficulty", value: 2 })
  assert.equal(foeSaveDcModifier(foe, "tactician"), 2)
  assert.equal(adjustSaveDcForDifficulty(13, foe, "tactician"), 15)
  assert.equal(adjustHazardDcForDifficulty(13, "tactician"), 15)
  assert.equal(isSingleSaveLocked("tactician"), false)
  assert.match(difficultyTacticalNote("tactician"), /Tactician difficulty/)
})

test("honour mode enforces single save, party wipe detection, and dishonoured transition", () => {
  assert.equal(isSingleSaveLocked("honour"), true)
  assert.equal(isSingleSaveLocked("honour", {}), true)
  assert.equal(isSingleSaveLocked("honour", { failed: false }), true)
  assert.equal(isSingleSaveLocked("honour", { failed: true }), false)
  assert.equal(isSingleSaveLocked("balanced"), false)

  assert.equal(difficultyDisplayLabel("honour"), "Honour")
  assert.equal(difficultyDisplayLabel("honour", { failed: true }), "Dishonoured")
  assert.equal(difficultyDisplayLabel("tactician"), "Tactician")

  assert.deepEqual(resolveDeathRules(false, "honour"), { playerDeath: true })

  // Party wipe detection
  assert.equal(isPartyWiped([]), false)
  assert.equal(isPartyWiped([{ type: "npc", hitPoints: 0, dead: true }]), false)
  assert.equal(
    isPartyWiped([
      { type: "pc", hitPoints: 0, dead: true },
      { type: "pc", hitPoints: 5 },
    ]),
    false
  )
  assert.equal(
    isPartyWiped([
      { type: "pc", hitPoints: 0, dead: true },
      { type: "pc", hitPoints: 0 },
      { type: "npc", hitPoints: 15 },
    ]),
    true
  )

  const wiped = recordHonourWipe("honour", undefined, { encounterId: "boss-room", turnOrder: 7, now: 123456 })
  assert.deepEqual(honourStateSchema.parse(wiped), {
    failed: true,
    failedAt: 123456,
    failedEncounterId: "boss-room",
    failedTurnOrder: 7,
  })
  // Already failed state is permanent and not overwritten
  assert.equal(recordHonourWipe("honour", wiped, { encounterId: "other", turnOrder: 9, now: 999999 }), wiped)
  // Non-honour runs are unaffected
  assert.equal(recordHonourWipe("tactician", undefined, { encounterId: "boss-room", turnOrder: 7 }), undefined)
})

test("honour mode boss selection and deterministic Legendary Action & Resistance grants", () => {
  const lookup = (id: string) => monsterById.get(id)
  const goblin = monsterById.get("goblin-warrior") ?? monsterById.get("goblin") ?? monsterById.get("guard")!
  const owlbear = monsterById.get("owlbear")!
  const hillGiant = monsterById.get("hill-giant")!
  const adultRedDragon = monsterById.get("adult-red-dragon")!
  const banditCaptain = monsterById.get("bandit-captain")!

  // Owlbear (CR 3) is auto-selected in Honour Mode, never in Tactician/Balanced
  const encounterFoes = [
    { id: "guard-1", type: "npc", statBlock: goblin.id },
    { id: "owlbear-1", type: "npc", statBlock: owlbear.id },
    { id: "ally-1", type: "npc", side: "party" as const, statBlock: owlbear.id },
  ]
  assert.deepEqual([...selectHonourBossIds(encounterFoes, lookup, { difficulty: "tactician" })], [])
  assert.deepEqual([...selectHonourBossIds(encounterFoes, lookup, { difficulty: "honour" })], ["owlbear-1"])

  // Final encounter with only CR 2 leader picks the strongest boss deterministically
  const lowTierBoss = [
    { id: "bandit-1", type: "npc", statBlock: "bandit" },
    { id: "captain-1", type: "npc", statBlock: banditCaptain.id },
  ]
  assert.deepEqual([...selectHonourBossIds(lowTierBoss, lookup, { difficulty: "honour", isFinalEncounter: false })], [])
  assert.deepEqual([...selectHonourBossIds(lowTierBoss, lookup, { difficulty: "honour", isFinalEncounter: true })], ["captain-1"])

  // CR 3 non-legendary boss gets 1 Legendary Action/round + 1 Legendary Resistance/day
  const owlbearGrant = honourBossGrantFor(owlbear)
  assert.equal(owlbearGrant.legendaryActionUses, 1)
  assert.equal(owlbearGrant.legendaryResistanceUses, 1)
  assert.ok(owlbearGrant.legendaryOptions.some((o) => o.name === "Honour Strike" && o.attacks.length > 0))
  assert.ok(owlbearGrant.legendaryOptions.some((o) => o.name === "Relentless Advance" && o.move?.kind === "walk" && o.move.disengaged))

  // CR 5+ non-legendary boss gets 2 Legendary Actions/round + 1 Legendary Resistance/day
  const giantGrant = honourBossGrantFor(hillGiant)
  assert.equal(giantGrant.legendaryActionUses, 2)
  assert.equal(giantGrant.legendaryResistanceUses, 1)

  // Already-legendary dragon gets 0 synthetic grants (keeps native SRD actions & resistance)
  const dragonGrant = honourBossGrantFor(adultRedDragon)
  assert.equal(dragonGrant.legendaryActionUses, 0)
  assert.equal(dragonGrant.legendaryResistanceUses, 0)
  assert.deepEqual(dragonGrant.legendaryOptions, [])

  // Examine lines transparently surface modifiers and Honour Boss perks
  const lines = difficultyExamineLines(
    { type: "npc", difficulty: "honour", honourBoss: true },
    { monster: owlbear }
  )
  assert.equal(lines.length, 2)
  assert.match(lines[0], /Honour difficulty: \+30% HP, \+2 attacks, \+2 save DCs/)
  assert.match(lines[1], /Honour Boss: 1 Legendary Action\/round, 1 Legendary Resistance\/day/)
})

import { attackBonusParts, attacksOf, rollAttack } from "../../src/sheet/attack"
import { deathSave, withDamage } from "../../src/sheet/death"
import { examineOf } from "../../src/sheet/examine"
import { hitPointsOf } from "../../src/sheet/hit-points"
import { legendaryActionsAfter, legendaryActionsOf, withLegendaryActionsRegained } from "../../src/sheet/legendary-actions"
import { legendaryResistanceOf } from "../../src/sheet/legendary-resistance"
import { partyRest } from "../../src/sheet/rest"
import { answeredSave, withSaveAnswered } from "../../src/sheet/save-rules"
import type { Sheet } from "../../src/sheet/sheet"
import { spellcastingOf } from "../../src/sheet/spells"
import { useBlockAction } from "../../src/sheet/stat-block-actions"
import { buildLocalWikiTurnCharacters } from "../../src/wiki-adventures/characters"
import type { RuntimeArtifacts, RuntimeEncounter } from "../../src/wiki-adventures/types"

const fighterSheet: Sheet = {
  class: "fighter",
  level: 3,
  species: "human",
  background: "soldier",
  abilityScores: { str: 16, dex: 12, con: 14, int: 10, wis: 12, cha: 10 },
  classSkills: ["athletics", "perception"],
  weapons: ["longsword"],
  armor: "chain-mail",
}

function makeEncounterFixture(npcIds: { id: string; statBlock: string; side?: "party" | "none" }[]) {
  const npcs: RuntimeArtifacts["characterSheets"]["npcs"] = {}
  for (const n of npcIds) {
    npcs[n.id] = {
      filePath: `${n.id}.json`,
      sheet: {
        id: n.id,
        name: n.id,
        type: "npc",
        image: "",
        archetype: "Beast",
        race: "Beast",
        appearance: "Fierce",
        statBlock: n.statBlock,
      },
    }
  }
  const encounter: RuntimeEncounter = {
    id: "forest-clearing",
    title: "Forest Clearing",
    filePath: "forest-clearing.md",
    npcRefs: npcIds.map((n) => ({ id: n.id, ...(n.side ? { side: n.side } : {}) })),
    transitions: [],
    sections: { intro: "A clearing." },
  }
  const artifacts = {
    manifest: {
      id: "test-adv",
      title: "Test Adventure",
      startEncounterId: "forest-clearing",
      premadeCharacterIds: ["hero-1"],
      level: 3,
      playerDeath: true,
    },
    encounters: { "forest-clearing": encounter },
    graph: { encounterTransitions: [] },
    characterSheets: {
      premadeCharacters: {
        "hero-1": {
          filePath: "hero-1.json",
          sheet: {
            id: "hero-1",
            name: "Branka",
            type: "pc",
            image: "",
            archetype: "Fighter",
            race: "Human",
            appearance: "Armored",
            attributes: { strength: 16, dexterity: 12, constitution: 14, intelligence: 10, wisdom: 12, charisma: 10 },
            sheet: fighterSheet,
          },
        },
      },
      npcs,
    },
  } as unknown as RuntimeArtifacts
  return { artifacts, encounter }
}

test("combat encounter scales cleanly across Story, Balanced, Tactician, and Honour", () => {
  const owlbearBlock = monsterById.get("owlbear")!
  const mageBlock = monsterById.get("mage")!
  const { artifacts, encounter } = makeEncounterFixture([
    { id: "owlbear-1", statBlock: "owlbear" },
    { id: "mage-1", statBlock: "mage" },
    { id: "ally-guard", statBlock: "guard", side: "party" },
  ])
  const build = (difficulty?: "story" | "balanced" | "tactician" | "honour") =>
    buildLocalWikiTurnCharacters({
      artifacts,
      encounter,
      players: [{ userId: "u1", characterId: "hero-1" }],
      difficulty,
      isFinalEncounter: true,
    })

  const storyChars = build("story")
  const balancedChars = build("balanced")
  const unsetChars = build(undefined)
  const tacticianChars = build("tactician")
  const honourChars = build("honour")

  const find = (list: ReturnType<typeof build>, id: string) => list.find((c) => c.id === id)!
  const baseHp = owlbearBlock.hp.average

  // Unset === Balanced (zero behavior change)
  assert.equal(find(unsetChars, "owlbear-1").hitPoints, baseHp)
  assert.equal(find(balancedChars, "owlbear-1").hitPoints, baseHp)
  assert.equal(find(storyChars, "owlbear-1").hitPoints, Math.round(baseHp * 0.75))
  assert.equal(find(tacticianChars, "owlbear-1").hitPoints, Math.round(baseHp * 1.3))
  assert.equal(find(honourChars, "owlbear-1").hitPoints, Math.round(baseHp * 1.3))

  // Scaled max HP persists through hitPointsOf and withDamage without clamping back to SRD base
  const tacOwlbear = find(tacticianChars, "owlbear-1")
  const expectedTacMax = Math.round(baseHp * 1.3)
  assert.deepEqual(hitPointsOf(tacOwlbear), { current: expectedTacMax, maximum: expectedTacMax })
  const woundedTac = withDamage(tacOwlbear, 5).character
  assert.equal(woundedTac.hitPoints, expectedTacMax - 5)

  // Allied NPC is never scaled on any difficulty
  const guardBaseHp = monsterById.get("guard")!.hp.average
  assert.equal(find(storyChars, "ally-guard").hitPoints, guardBaseHp)
  assert.equal(find(tacticianChars, "ally-guard").hitPoints, guardBaseHp)
  assert.equal(find(honourChars, "ally-guard").hitPoints, guardBaseHp)

  // Attack bonuses scale (-2 Story, 0 Balanced, +2 Tactician/Honour) with transparent breakdown parts
  const baseAttack = attacksOf(find(balancedChars, "owlbear-1"))[0]
  const storyAttack = attacksOf(find(storyChars, "owlbear-1"))[0]
  const tacAttack = attacksOf(find(tacticianChars, "owlbear-1"))[0]
  const honourAttack = attacksOf(find(honourChars, "owlbear-1"))[0]
  assert.equal(storyAttack.bonus, baseAttack.bonus - 2)
  assert.equal(tacAttack.bonus, baseAttack.bonus + 2)
  assert.equal(honourAttack.bonus, baseAttack.bonus + 2)

  assert.equal(attackBonusParts(find(balancedChars, "owlbear-1"), baseAttack), undefined)
  assert.deepEqual(attackBonusParts(find(tacticianChars, "owlbear-1"), tacAttack), [
    { from: owlbearBlock.name, value: baseAttack.bonus },
    { from: "Tactician difficulty", value: 2 },
  ])

  // Attack roll resolves with the scaled bonus
  const hero = find(tacticianChars, "hero-1")
  const rolledTac = rollAttack({ attacker: tacOwlbear, target: hero, weapon: tacAttack.id, dice: [10], roll: () => 4 })
  assert.equal(rolledTac.roll.bonus, baseAttack.bonus + 2)
  assert.equal(rolledTac.roll.total, 10 + baseAttack.bonus + 2)

  // Spellcasting save DC and attack bonus scale on foe casters
  const baseCast = spellcastingOf(find(balancedChars, "mage-1"))!
  const storyCast = spellcastingOf(find(storyChars, "mage-1"))!
  const tacCast = spellcastingOf(find(tacticianChars, "mage-1"))!
  assert.equal(storyCast.saveDc, baseCast.saveDc - 2)
  assert.equal(storyCast.attackBonus, baseCast.attackBonus - 2)
  assert.equal(tacCast.saveDc, baseCast.saveDc + 2)
  assert.equal(tacCast.attackBonus, baseCast.attackBonus + 2)
  assert.ok(mageBlock.cr >= 3)

  // Examine card shows transparent difficulty notes on Tactician/Honour and omits on Balanced
  const balExam = examineOf({ target: find(balancedChars, "owlbear-1"), viewer: find(balancedChars, "hero-1"), present: balancedChars })
  assert.equal(balExam.difficultyNotes, undefined)
  const honourExam = examineOf({ target: find(honourChars, "owlbear-1"), viewer: find(honourChars, "hero-1"), present: honourChars })
  assert.ok(honourExam.difficultyNotes?.some((l) => l.includes("Honour difficulty")))
  assert.ok(honourExam.difficultyNotes?.some((l) => l.includes("Honour Boss")))
})

test("Honour Mode grants deterministic Legendary Actions and Legendary Resistance to non-legendary bosses", () => {
  const { artifacts, encounter } = makeEncounterFixture([{ id: "owlbear-1", statBlock: "owlbear" }])
  const balancedChars = buildLocalWikiTurnCharacters({
    artifacts,
    encounter,
    players: [{ userId: "u1", characterId: "hero-1" }],
    difficulty: "balanced",
    isFinalEncounter: true,
  })
  const honourChars = buildLocalWikiTurnCharacters({
    artifacts,
    encounter,
    players: [{ userId: "u1", characterId: "hero-1" }],
    difficulty: "honour",
    isFinalEncounter: true,
  })

  const balOwlbear = balancedChars.find((c) => c.id === "owlbear-1")!
  const honOwlbear = honourChars.find((c) => c.id === "owlbear-1")!
  assert.equal(legendaryActionsOf(balOwlbear), undefined)
  assert.equal(legendaryResistanceOf(balOwlbear), undefined)

  const la = legendaryActionsOf(honOwlbear)
  assert.ok(la)
  assert.equal(la.uses, 1)
  assert.equal(la.left, 1)
  const lr = legendaryResistanceOf(honOwlbear)
  assert.deepEqual(lr, { uses: 1, left: 1 })

  // Boss executes a Legendary Action immediately after the hero's turn
  const placed = honourChars.map((c) => ({
    ...c,
    position: c.id === "hero-1" ? { x: 0, y: 0 } : { x: 5, y: 0 },
  }))
  const after = legendaryActionsAfter({
    characters: placed,
    endedId: "hero-1",
    d20: () => 15,
    roll: () => 4,
    ask: () => false,
  })
  assert.equal(after.taken.length, 1)
  assert.equal(after.taken[0].by, "owlbear-1")
  assert.equal(after.taken[0].name, "Honour Strike")
  const spentOwlbear = after.characters.find((c) => c.id === "owlbear-1")!
  assert.equal(legendaryActionsOf(spentOwlbear)?.left, 0)
  // Regains uses at start of its own turn
  assert.equal(legendaryActionsOf(withLegendaryActionsRegained(spentOwlbear))?.left, 1)

  // Boss uses its Honour Legendary Resistance to succeed on a failed disabling save
  const failedSave = { dice: [3], natural: 3, bonus: 1, total: 4, dc: 14, success: false, mode: "normal" as const }
  const answer = answeredSave({
    character: honOwlbear,
    ability: "wis",
    result: failedSave,
    stakes: { conditions: ["paralyzed"] },
    d20: () => 3,
    roll: () => 1,
    present: honourChars,
  })
  assert.equal(answer.legendary, true)
  assert.equal(answer.result.success, true)
  const updated = withSaveAnswered(honourChars, "owlbear-1", answer, answer.result, "Owlbear")
  const resOwlbear = updated.characters.find((c) => c.id === "owlbear-1")!
  assert.equal(legendaryResistanceOf(resOwlbear)?.left, 0)
  assert.match(updated.facts[0], /Legendary Resistance, 0 of 1 left today/)
})

test("Story difficulty stabilizes on 3rd failed death save and restores extra HP on Short Rest", () => {
  const hero = {
    id: "hero-1",
    name: "Branka",
    type: "pc" as const,
    sheet: fighterSheet,
    hitPoints: 0,
    healthPercent: 0,
    deathSaves: { successes: 0, failures: 2 },
  }
  const storySave = deathSave(hero, 4, resolveDeathRules(true, "story"))
  assert.equal(storySave.fate, "stable")
  assert.equal(storySave.character.dead, undefined)
  assert.equal(storySave.character.deathSaves?.stable, true)

  const honourSave = deathSave(hero, 4, resolveDeathRules(false, "honour"))
  assert.equal(honourSave.fate, "dies")
  assert.equal(honourSave.character.dead, true)

  // Short Rest in Story grants +25% max HP even with 0 Hit Dice spent
  const hurtHero = {
    id: "hero-1",
    name: "Branka",
    type: "pc" as const,
    sheet: fighterSheet,
    hitPoints: 10,
  }
  const maxHp = hitPointsOf(hurtHero)!.maximum
  const storyRest = partyRest([hurtHero], "short", () => 5, { hitDiceToSpend: { "hero-1": 0 }, difficulty: "story" })
  assert.equal(storyRest.characters[0].hitPoints, 10 + Math.round(maxHp * 0.25))
  assert.ok(storyRest.rested[0].facts.some((f) => f.includes("Story difficulty")))

  const balancedRest = partyRest([hurtHero], "short", () => 5, { hitDiceToSpend: { "hero-1": 0 }, difficulty: "balanced" })
  assert.equal(balancedRest.characters[0].hitPoints, 10)
})

test("stat-block save actions scale DC by difficulty", () => {
  const dragon = { id: "dragon-1", name: "Wyrmling", type: "npc" as const, statBlock: "red-dragon-wyrmling", difficulty: "tactician" as const }
  const hero = { id: "hero-1", name: "Branka", type: "pc" as const, sheet: fighterSheet, hitPoints: 28, healthPercent: 100 }
  const res = useBlockAction({
    characters: [dragon, hero],
    actorId: "dragon-1",
    action: "fire-breath",
    targets: ["hero-1"],
    d20: () => 10,
    roll: () => 3,
  })
  const baseBreathDc = monsterById.get("red-dragon-wyrmling")!.actions!.find((a) => a.name.startsWith("Fire Breath"))!.saves![0].dc
  assert.equal(res.saves[0].dc, baseBreathDc + 2)
})
