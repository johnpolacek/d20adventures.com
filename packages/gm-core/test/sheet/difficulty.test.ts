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
