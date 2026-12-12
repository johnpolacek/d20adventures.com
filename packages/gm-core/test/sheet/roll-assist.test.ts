import assert from "node:assert/strict"
import { test } from "node:test"
import { autoCreate, type CreationPick, createSheet } from "../../src/sheet/create"
import { deriveSheet } from "../../src/sheet/derive"
import {
  applyRollAssist,
  assistAddsOf,
  assistInspiredOf,
  availableRollAssists,
  removeRollAssist,
  type AssistCharacter,
} from "../../src/sheet/roll-assist"
import type { Sheet } from "../../src/sheet/sheet"
import type { RequiredRoll } from "../../src/validations/roll-requirement-schema"

// Every expected value below is derived directly from SRD 5.2.1 (Help p. 183, Guidance p. 138, Bardic Inspiration p. 32).

function makeSheet(classId: string, overrides: Partial<Sheet> = {}): Sheet {
  const pick = { class: classId, species: "human", background: "sage" } as unknown as CreationPick
  const result = createSheet(pick, autoCreate(pick))
  if ("problems" in result) assert.fail(result.problems.join("; "))
  return { ...result.sheet, ...overrides }
}

function hero(
  id: string,
  name: string,
  classId: string,
  opts: { level?: number; x?: number; y?: number; sheetOverrides?: Partial<Sheet>; extra?: Partial<AssistCharacter> } = {}
): AssistCharacter {
  const level = opts.level ?? 1
  return {
    id,
    name,
    type: "pc",
    hitPoints: 12,
    sheet: makeSheet(classId, { level, ...(level >= 3 && classId === "bard" ? { subclass: "college-of-lore" } : {}), ...opts.sheetOverrides }),
    ...(opts.x !== undefined ? { position: { x: opts.x, y: opts.y ?? 0 } } : {}),
    ...opts.extra,
  }
}

const bandit = (x = 5): AssistCharacter => ({
  id: "bandit",
  name: "Bandit",
  type: "npc",
  statBlock: "bandit",
  hitPoints: 11,
  position: { x, y: 0 },
})

const fixedDie =
  (...rolls: number[]) =>
  () =>
    rolls.shift() ?? assert.fail("unexpected extra die roll")

const skillRoll = (skill: "stealth" | "perception" | "athletics", mode: "normal" | "advantage" | "disadvantage" = "normal"): RequiredRoll => ({
  check: { kind: "skill", skill },
  rollType: skill[0].toUpperCase() + skill.slice(1),
  difficulty: 15,
  modifier: 3,
  mode,
})

const abilityRoll = (mode: "normal" | "advantage" | "disadvantage" = "normal"): RequiredRoll => ({
  check: { kind: "ability", ability: "str" },
  rollType: "Strength",
  difficulty: 14,
  modifier: 2,
  mode,
})

const saveRoll = (ability: "wis" | "dex" = "wis", mode: "normal" | "advantage" | "disadvantage" = "normal"): RequiredRoll => ({
  check: { kind: "save", ability },
  rollType: ability === "wis" ? "Wisdom Saving Throw" : "Dexterity Saving Throw",
  difficulty: 14,
  modifier: 1,
  mode,
})

const attackRoll = (target = "bandit", mode: "normal" | "advantage" | "disadvantage" = "normal"): RequiredRoll => ({
  attack: { weapon: "longsword", target },
  rollType: "Longsword",
  difficulty: 12,
  modifier: 5,
  mode,
})

const spellAttackRoll = (target = "bandit", mode: "normal" | "advantage" | "disadvantage" = "normal"): RequiredRoll => ({
  cast: { spell: "fire-bolt", targets: [target] },
  rollType: "Fire Bolt",
  difficulty: 12,
  modifier: 5,
  mode,
})

// ---------------------------------------------------------------------------
// HELP
// ---------------------------------------------------------------------------

test("Help on ability check requires skill/tool proficiency, grants Advantage, and consumes Action only in combat", () => {
  const roller = hero("thalbern", "Thalbern", "fighter", { x: 0 })
  // Branka proficient in Perception, NOT in Stealth
  const branka = hero("branka", "Branka Stoneveil", "fighter", {
    x: 5,
    sheetOverrides: { classSkills: ["perception", "athletics"], otherSkills: [] },
  })
  assert.equal(deriveSheet(branka.sheet!).skills.perception.proficient, true)
  assert.equal(deriveSheet(branka.sheet!).skills.stealth.proficient, false)

  // Proficient skill: offered
  const onPerception = availableRollAssists({ characters: [roller, branka], rollerId: "thalbern", roll: skillRoll("perception"), inCombat: false })
  assert.equal(onPerception.length, 1)
  assert.equal(onPerception[0].id, "help:branka")
  assert.equal(onPerception[0].label, "Help · Branka (Adv)")
  assert.equal(onPerception[0].cost, undefined)

  // Non-proficient skill: NOT offered
  const onStealth = availableRollAssists({ characters: [roller, branka], rollerId: "thalbern", roll: skillRoll("stealth"), inCombat: false })
  assert.deepEqual(onStealth, [])

  // Bare ability check: any able ally within reach can assist
  const onAbility = availableRollAssists({ characters: [roller, branka], rollerId: "thalbern", roll: abilityRoll(), inCombat: false })
  assert.equal(onAbility.length, 1)
  assert.equal(onAbility[0].id, "help:branka")

  // Saving throw: Help NEVER applies
  const onSave = availableRollAssists({ characters: [roller, branka], rollerId: "thalbern", roll: saveRoll("wis"), inCombat: false })
  assert.deepEqual(onSave, [])

  // Apply outside combat: grants Advantage, does NOT consume Action
  const outCombat = applyRollAssist({ characters: [roller, branka], rollerId: "thalbern", roll: skillRoll("perception"), assistId: "help:branka", inCombat: false })
  if ("problem" in outCombat) assert.fail(outCombat.problem)
  assert.equal(outCombat.roll.mode, "advantage")
  assert.deepEqual(outCombat.roll.reasons, ["Help from Branka Stoneveil"])
  assert.equal(outCombat.characters.find((c) => c.id === "branka")?.actionUsed, undefined)
  assert.equal(outCombat.assist.actionConsumed, undefined)

  // Apply in combat: grants Advantage AND consumes helper's Action
  const inCombat = applyRollAssist({ characters: [roller, branka], rollerId: "thalbern", roll: skillRoll("perception"), assistId: "help:branka", inCombat: true })
  if ("problem" in inCombat) assert.fail(inCombat.problem)
  assert.equal(inCombat.roll.mode, "advantage")
  assert.equal(inCombat.characters.find((c) => c.id === "branka")?.actionUsed, true)
  assert.equal(inCombat.assist.actionConsumed, true)

  // Helper who already used their Action in combat cannot Help
  const afterAction = availableRollAssists({
    characters: inCombat.characters,
    rollerId: "thalbern",
    roll: skillRoll("perception"),
    inCombat: true,
  })
  assert.deepEqual(afterAction, [])
})

test("Help on attack roll and spell attack requires helper within 5 ft of enemy target, not the roller", () => {
  // Roller is 30 ft away (ranged), helper Branka is adjacent (5 ft) to the Bandit at x=30
  const archer = hero("thalbern", "Thalbern", "ranger", { x: 0 })
  const brankaNearFoe = hero("branka", "Branka", "fighter", { x: 25 })
  const farAlly = hero("milos", "Milos", "fighter", { x: 0 })
  const foe = bandit(30)

  const meleeOpts = availableRollAssists({ characters: [archer, brankaNearFoe, farAlly, foe], rollerId: "thalbern", roll: attackRoll("bandit"), inCombat: true })
  assert.deepEqual(
    meleeOpts.map((o) => o.id),
    ["help:branka"]
  )

  const spellOpts = availableRollAssists({ characters: [archer, brankaNearFoe, farAlly, foe], rollerId: "thalbern", roll: spellAttackRoll("bandit"), inCombat: true })
  assert.deepEqual(
    spellOpts.map((o) => o.id),
    ["help:branka"]
  )

  const applied = applyRollAssist({ characters: [archer, brankaNearFoe, foe], rollerId: "thalbern", roll: attackRoll("bandit"), assistId: "help:branka", inCombat: true })
  if ("problem" in applied) assert.fail(applied.problem)
  assert.equal(applied.roll.mode, "advantage")
  assert.equal(applied.characters.find((c) => c.id === "branka")?.actionUsed, true)
  assert.match(applied.fact, /distract Bandit/)
})

test("Help stacking rules: Advantage never stacks twice, cancels Disadvantage to normal, and can be untoggled before throwing", () => {
  const roller = hero("thalbern", "Thalbern", "fighter", { x: 0 })
  const branka = hero("branka", "Branka", "fighter", { x: 5, sheetOverrides: { classSkills: ["perception", "athletics"] } })
  const milos = hero("milos", "Milos", "fighter", { x: 5, sheetOverrides: { classSkills: ["perception", "athletics"] } })

  // Already has Advantage -> no Help offered
  assert.deepEqual(availableRollAssists({ characters: [roller, branka], rollerId: "thalbern", roll: skillRoll("perception", "advantage") }), [])

  // Has Disadvantage -> Help cancels Disadvantage to normal
  const disadvOpts = availableRollAssists({ characters: [roller, branka, milos], rollerId: "thalbern", roll: skillRoll("perception", "disadvantage"), inCombat: true })
  assert.equal(disadvOpts.length, 2)
  assert.equal(disadvOpts[0].grantsMode, "normal")
  assert.equal(disadvOpts[0].label, "Help · Branka (Cancels Disadv)")

  const cancelled = applyRollAssist({
    characters: [roller, branka, milos],
    rollerId: "thalbern",
    roll: skillRoll("perception", "disadvantage"),
    assistId: "help:branka",
    inCombat: true,
  })
  if ("problem" in cancelled) assert.fail(cancelled.problem)
  assert.equal(cancelled.roll.mode, "normal")

  // Second ally CANNOT also Help on the same roll (multiple Advantage sources never overcome Disadvantage)
  const secondOpts = availableRollAssists({
    characters: cancelled.characters,
    rollerId: "thalbern",
    roll: cancelled.roll,
    inCombat: true,
  })
  assert.deepEqual(secondOpts, [])

  // Untoggling Help restores previousMode ("disadvantage") and Branka's Action
  const undone = removeRollAssist({ characters: cancelled.characters, roll: cancelled.roll, assistId: "help:branka" })
  if ("problem" in undone) assert.fail(undone.problem)
  assert.equal(undone.roll.mode, "disadvantage")
  assert.equal(undone.roll.reasons, undefined)
  assert.equal(undone.roll.assists, undefined)
  assert.equal(undone.characters.find((c) => c.id === "branka")?.actionUsed, false)
})

// ---------------------------------------------------------------------------
// GUIDANCE
// ---------------------------------------------------------------------------

test("Guidance: Touch-range ally with guidance adds deterministic +1d4 on ability checks, sets Concentration, and blocks double Guidance", () => {
  const roller = hero("thalbern", "Thalbern", "fighter", { x: 0 })
  const lyra = hero("lyra", "Lyra", "cleric", {
    x: 5,
    sheetOverrides: { cantrips: ["guidance", "sacred-flame", "thaumaturgy"], classSkills: ["religion", "medicine"] },
    extra: { concentration: { spell: "bless" }, spellEffects: [] },
  })
  const farCleric = hero("vesna", "Vesna", "cleric", {
    x: 15,
    sheetOverrides: { cantrips: ["guidance", "sacred-flame", "thaumaturgy"], classSkills: ["religion", "medicine"] },
  })

  // Ability check: Lyra (5 ft) offered, Vesna (15 ft, out of Touch range) excluded
  const opts = availableRollAssists({ characters: [roller, lyra, farCleric], rollerId: "thalbern", roll: skillRoll("stealth"), inCombat: false })
  assert.equal(opts.length, 1)
  assert.equal(opts[0].id, "guidance:lyra")
  assert.equal(opts[0].label, "Guidance · Lyra (+1d4)")
  assert.equal(opts[0].breaksConcentration, "Bless")

  // Saving throw and attack roll: Guidance NEVER applies
  assert.deepEqual(availableRollAssists({ characters: [roller, lyra], rollerId: "thalbern", roll: saveRoll("wis") }), [])
  assert.deepEqual(availableRollAssists({ characters: [roller, lyra, bandit(5)], rollerId: "thalbern", roll: attackRoll("bandit") }).filter((o) => o.kind === "guidance"), [])

  // Apply Guidance with deterministic RNG returning 3
  const blessedRoller: AssistCharacter = { ...roller, spellEffects: [{ spell: "bless", by: "lyra" }] }
  const applied = applyRollAssist({
    characters: [blessedRoller, lyra, farCleric],
    rollerId: "thalbern",
    roll: skillRoll("stealth"),
    assistId: "guidance:lyra",
    inCombat: true,
    rollDie: fixedDie(3),
  })
  if ("problem" in applied) assert.fail(applied.problem)
  assert.deepEqual(applied.add, { from: "Guidance", amount: 3 })
  assert.deepEqual(assistAddsOf(applied.roll), [{ from: "Guidance", amount: 3 }])

  // Caster's Concentration switched to guidance (ending Bless on roller) and Action consumed in combat
  const updatedLyra = applied.characters.find((c) => c.id === "lyra")!
  const updatedRoller = applied.characters.find((c) => c.id === "thalbern")!
  assert.deepEqual(updatedLyra.concentration, { spell: "guidance" })
  assert.equal(updatedLyra.actionUsed, true)
  assert.equal(updatedRoller.spellEffects?.some((e) => e.spell === "bless"), false)
  assert.equal(updatedRoller.spellEffects?.some((e) => e.spell === "guidance" && e.skill === "stealth"), true)

  // No double Guidance: another Cleric in range cannot also cast Guidance on this roll
  const secondCleric = hero("vesna", "Vesna", "cleric", {
    x: 5,
    sheetOverrides: { cantrips: ["guidance", "sacred-flame", "thaumaturgy"], classSkills: ["religion", "medicine"] },
  })
  const afterGuidance = availableRollAssists({
    characters: [updatedRoller, updatedLyra, secondCleric],
    rollerId: "thalbern",
    roll: applied.roll,
    inCombat: false,
  })
  assert.deepEqual(afterGuidance.filter((o) => o.kind === "guidance"), [])

  // Also cannot double Guidance if roller already had Guidance active from an earlier cast
  const preGuided = availableRollAssists({
    characters: [{ ...roller, spellEffects: [{ spell: "guidance", by: "lyra", skill: "stealth" }] }, secondCleric],
    rollerId: "thalbern",
    roll: skillRoll("stealth"),
  })
  assert.deepEqual(preGuided.filter((o) => o.kind === "guidance"), [])

  // Guidance cannot be untoggled once rolled (prevents reroll cheesing)
  const undoAttempt = removeRollAssist({ characters: applied.characters, roll: applied.roll, assistId: "guidance:lyra" })
  assert.ok("problem" in undoAttempt)
})

test("Guidance respects Silence (Verbal component) and cannot be cast on oneself", () => {
  const cleric = hero("lyra", "Lyra", "cleric", {
    x: 0,
    sheetOverrides: { cantrips: ["guidance", "sacred-flame", "thaumaturgy"] },
  })
  const ally = hero("thalbern", "Thalbern", "fighter", { x: 5 })

  // Cannot assist oneself with Guidance
  assert.deepEqual(
    availableRollAssists({ characters: [cleric, ally], rollerId: "lyra", roll: skillRoll("stealth") }).filter((o) => o.kind === "guidance"),
    []
  )

  // Silenced cleric cannot cast Guidance (Verbal component)
  const silencedCleric: AssistCharacter = { ...cleric, spellEffects: [{ spell: "silence", by: "enemy", choice: "silenced" }] }
  assert.deepEqual(
    availableRollAssists({ characters: [ally, silencedCleric], rollerId: "thalbern", roll: skillRoll("stealth") }).filter((o) => o.kind === "guidance"),
    []
  )
})

// ---------------------------------------------------------------------------
// BARDIC INSPIRATION
// ---------------------------------------------------------------------------

test("Bardic Inspiration: held die works on checks, attacks, and saves (including after a miss) and clears the held die", () => {
  const roller: AssistCharacter = {
    ...hero("thalbern", "Thalbern", "fighter", { x: 0 }),
    inspiration: { die: 8, by: "milo" },
  }
  const milo = hero("milo", "Milo", "bard", { level: 5, x: 10 })

  // Offered on ability check, attack roll, and saving throw; held die takes precedence (no duplicate grant)
  for (const roll of [skillRoll("stealth"), saveRoll("wis"), attackRoll("bandit")]) {
    const opts = availableRollAssists({ characters: [roller, milo, bandit(5)], rollerId: "thalbern", roll, afterMiss: true })
    assert.equal(opts.length, 1)
    assert.equal(opts[0].id, "bardic-inspiration:held")
    assert.equal(opts[0].label, "Bardic Inspiration · +1d8")
    assert.equal(opts[0].source, "held")
    assert.equal(opts[0].afterMiss, true)
  }

  // Apply after a miss with deterministic RNG
  const applied = applyRollAssist({
    characters: [roller, milo],
    rollerId: "thalbern",
    roll: saveRoll("wis"),
    assistId: "bardic-inspiration:held",
    afterMiss: true,
    rollDie: fixedDie(7),
  })
  if ("problem" in applied) assert.fail(applied.problem)
  assert.deepEqual(applied.add, { from: "Bardic Inspiration", amount: 7 })
  assert.equal(assistInspiredOf(applied.roll), 7)
  assert.equal(applied.characters.find((c) => c.id === "thalbern")?.inspiration, undefined)
  // Does not spend Milo's uses since die was already held
  assert.equal(applied.characters.find((c) => c.id === "milo")?.featureUses, undefined)

  // Cannot apply a second Bardic Inspiration die on the same roll
  assert.deepEqual(availableRollAssists({ characters: applied.characters, rollerId: "thalbern", roll: applied.roll, afterMiss: true }), [])
})

test("Bardic Inspiration: Bard ally within 60 ft scales die by level (d6/d8/d10/d12), spends use + Bonus Action in combat", () => {
  const roller = hero("thalbern", "Thalbern", "fighter", { x: 0 })

  for (const [level, expectedDie] of [
    [1, 6],
    [5, 8],
    [10, 10],
    [15, 12],
  ] as const) {
    const bard = hero("milo", "Milo", "bard", { level, x: 60 })
    const opts = availableRollAssists({ characters: [roller, bard], rollerId: "thalbern", roll: saveRoll("dex"), inCombat: true })
    assert.equal(opts.length, 1)
    assert.equal(opts[0].die, expectedDie)
    assert.equal(opts[0].label, `Bardic Inspiration · Milo (+1d${expectedDie})`)
    assert.equal(opts[0].cost, "bonus-action")

    const applied = applyRollAssist({
      characters: [roller, bard],
      rollerId: "thalbern",
      roll: saveRoll("dex"),
      assistId: "bardic-inspiration:milo",
      inCombat: true,
      rollDie: fixedDie(expectedDie),
    })
    if ("problem" in applied) assert.fail(applied.problem)
    assert.equal(applied.assist.bonus, expectedDie)
    const updatedBard = applied.characters.find((c) => c.id === "milo")!
    assert.equal(updatedBard.featureUses?.["bard-bardic-inspiration"], 1)
    assert.equal(updatedBard.bonusActionUsed, true)
  }

  // Out of range (65 ft > 60 ft): excluded
  const farBard = hero("milo", "Milo", "bard", { level: 5, x: 65 })
  assert.deepEqual(availableRollAssists({ characters: [roller, farBard], rollerId: "thalbern", roll: saveRoll("dex") }), [])

  // Out of uses (level 1 Bard with CHA +3 -> 3 uses, 3 spent): excluded
  const spentBard = hero("milo", "Milo", "bard", { level: 1, x: 10, extra: { featureUses: { "bard-bardic-inspiration": 10 } } })
  assert.deepEqual(availableRollAssists({ characters: [roller, spentBard], rollerId: "thalbern", roll: saveRoll("dex") }), [])

  // Out of uses at level 5 (Font of Inspiration): spends lowest available spell slot
  const fontBard = hero("milo", "Milo", "bard", { level: 5, x: 10, extra: { featureUses: { "bard-bardic-inspiration": 10 } } })
  const fontOpts = availableRollAssists({ characters: [roller, fontBard], rollerId: "thalbern", roll: saveRoll("dex") })
  assert.equal(fontOpts.length, 1)
  assert.match(fontOpts[0].detail, /Font of Inspiration/)
  const fontApplied = applyRollAssist({ characters: [roller, fontBard], rollerId: "thalbern", roll: saveRoll("dex"), assistId: "bardic-inspiration:milo", rollDie: fixedDie(5) })
  if ("problem" in fontApplied) assert.fail(fontApplied.problem)
  assert.equal(fontApplied.assist.bonus, 5)
  assert.equal(fontApplied.characters.find((c) => c.id === "milo")?.spellSlots?.[0], 1)

  // Roller who is both Blinded and Deafened cannot see or hear the Bard -> excluded
  const senselossRoller: AssistCharacter = { ...roller, conditions: [{ id: "blinded" }, { id: "deafened" }] }
  const nearbyBard = hero("milo", "Milo", "bard", { level: 5, x: 10 })
  assert.deepEqual(availableRollAssists({ characters: [senselossRoller, nearbyBard], rollerId: "thalbern", roll: saveRoll("dex") }), [])

  // Bard cannot inspire themselves
  assert.deepEqual(availableRollAssists({ characters: [nearbyBard, roller], rollerId: "milo", roll: saveRoll("dex") }), [])
})

test("afterMiss restricts assists strictly to Bardic Inspiration (rejects Help and Guidance)", () => {
  const roller = hero("thalbern", "Thalbern", "fighter", { x: 0 })
  const branka = hero("branka", "Branka", "fighter", { x: 5, sheetOverrides: { classSkills: ["perception", "athletics"], otherSkills: [] } })
  const lyra = hero("lyra", "Lyra", "cleric", { x: 5, sheetOverrides: { cantrips: ["guidance", "sacred-flame", "thaumaturgy"], classSkills: ["religion", "medicine"], otherSkills: [] } })
  const milo = hero("milo", "Milo", "bard", { level: 1, x: 10, sheetOverrides: { classSkills: ["performance", "persuasion", "deception"], otherSkills: [] } })

  const before = availableRollAssists({ characters: [roller, branka, lyra, milo], rollerId: "thalbern", roll: skillRoll("perception"), afterMiss: false })
  assert.deepEqual(
    before.map((o) => o.kind),
    ["help", "guidance", "bardic-inspiration"]
  )

  const after = availableRollAssists({ characters: [roller, branka, lyra, milo], rollerId: "thalbern", roll: skillRoll("perception"), afterMiss: true })
  assert.deepEqual(
    after.map((o) => o.kind),
    ["bardic-inspiration"]
  )

  assert.ok("problem" in applyRollAssist({ characters: [roller, branka], rollerId: "thalbern", roll: skillRoll("perception"), assistId: "help:branka", afterMiss: true }))
  assert.ok("problem" in applyRollAssist({ characters: [roller, lyra], rollerId: "thalbern", roll: skillRoll("perception"), assistId: "guidance:lyra", afterMiss: true }))
})

// ---------------------------------------------------------------------------
// INCAPACITATED / DEAD / DOWN / ENEMY EXCLUSIONS & STACKING COMBINATIONS
// ---------------------------------------------------------------------------

test("Dead, Down, Incapacitated, Fled, and Enemy characters are excluded from all roll assists", () => {
  const roller = hero("thalbern", "Thalbern", "fighter", { x: 0 })
  const baseCleric = hero("lyra", "Lyra", "cleric", { x: 5, sheetOverrides: { cantrips: ["guidance", "sacred-flame", "thaumaturgy"], classSkills: ["perception", "medicine"] } })
  const baseBard = hero("milo", "Milo", "bard", { level: 1, x: 5, sheetOverrides: { classSkills: ["perception", "performance", "persuasion"] } })

  const disqualified: AssistCharacter[] = [
    { ...baseCleric, id: "dead-cleric", dead: true },
    { ...baseCleric, id: "down-cleric", hitPoints: 0 },
    { ...baseCleric, id: "stunned-cleric", conditions: [{ id: "stunned" }] },
    { ...baseBard, id: "paralyzed-bard", conditions: [{ id: "paralyzed" }] },
    { ...baseBard, id: "fled-bard", fled: true },
    { ...baseBard, id: "enemy-bard", type: "npc" },
    { ...baseBard, id: "dominated-bard", master: { id: "enemy", side: "foe" } },
    { ...baseBard, id: "bystander-bard", type: "npc", side: "none" },
  ]

  const opts = availableRollAssists({ characters: [roller, ...disqualified], rollerId: "thalbern", roll: skillRoll("perception") })
  assert.deepEqual(opts, [])
})

test("Help + Guidance + Bardic Inspiration can all combine on one ability check cleanly", () => {
  const roller = hero("thalbern", "Thalbern", "fighter", { x: 0 })
  const branka = hero("branka", "Branka", "fighter", { x: 5, sheetOverrides: { classSkills: ["perception", "athletics"] } })
  const lyra = hero("lyra", "Lyra", "cleric", { x: 5, sheetOverrides: { cantrips: ["guidance", "sacred-flame", "thaumaturgy"], classSkills: ["religion", "medicine"] } })
  const milo = hero("milo", "Milo", "bard", { level: 5, x: 30 })

  const step1 = applyRollAssist({ characters: [roller, branka, lyra, milo], rollerId: "thalbern", roll: skillRoll("perception"), assistId: "help:branka", inCombat: false })
  if ("problem" in step1) assert.fail(step1.problem)
  const step2 = applyRollAssist({ characters: step1.characters, rollerId: "thalbern", roll: step1.roll, assistId: "guidance:lyra", inCombat: false, rollDie: fixedDie(4) })
  if ("problem" in step2) assert.fail(step2.problem)
  const step3 = applyRollAssist({ characters: step2.characters, rollerId: "thalbern", roll: step2.roll, assistId: "bardic-inspiration:milo", inCombat: false, rollDie: fixedDie(6) })
  if ("problem" in step3) assert.fail(step3.problem)

  assert.equal(step3.roll.mode, "advantage")
  assert.deepEqual(assistAddsOf(step3.roll), [{ from: "Guidance", amount: 4 }])
  assert.equal(assistInspiredOf(step3.roll), 6)
  assert.equal(step3.roll.assists?.length, 3)

  // No further assists available once all three types have been applied
  assert.deepEqual(availableRollAssists({ characters: step3.characters, rollerId: "thalbern", roll: step3.roll }), [])
})

test("Death Saving Throws do not offer teammate roll assists", () => {
  const dying: AssistCharacter = { ...hero("thalbern", "Thalbern", "fighter", { x: 0 }), hitPoints: 0 }
  const branka = hero("branka", "Branka", "fighter", { x: 5 })
  const lyra = hero("lyra", "Lyra", "cleric", { x: 5, sheetOverrides: { cantrips: ["guidance", "sacred-flame", "thaumaturgy"] } })
  const milo = hero("milo", "Milo", "bard", { level: 1, x: 5 })
  const deathSave: RequiredRoll = { deathSave: true, rollType: "Death Saving Throw", difficulty: 10, modifier: 0, mode: "normal" }

  assert.deepEqual(availableRollAssists({ characters: [dying, branka, lyra, milo], rollerId: "thalbern", roll: deathSave }), [])
})
