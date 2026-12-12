import assert from "node:assert/strict"
import { test } from "node:test"
import type { ClassId } from "@d20/srd"
import { landBlow, rollAttack, UNARMED_STRIKE } from "../../src/sheet/attack"
import {
  atInitiative,
  attackRescued,
  classCheckModes,
  classConditionImmunities,
  classIgnoredResistances,
  classResistances,
  classSpeed,
  criticalHitByClasses,
  reactionRule,
  roundStartRules,
  seesRules,
  settledByClasses,
  turnEffectRule,
  withTurnEffect,
} from "../../src/sheet/class-rules"
import { autoCreate, createSheet } from "../../src/sheet/create"
import { deriveSheet, sheetProblems } from "../../src/sheet/derive"
import { criticalFrom, featureUseCount, usesLeft } from "../../src/sheet/feature-rules"
import { bonusActionsOf, useBonusAction } from "../../src/sheet/features"
import { applyLevelUp } from "../../src/sheet/level-up"
import { autoChoices } from "../../src/sheet/milestone"
import { shortRest } from "../../src/sheet/rest"
import { rescuedSave } from "../../src/sheet/save-rules"
import type { Sheet } from "../../src/sheet/sheet"
import { battleDieSides } from "../../src/sheet/subclasses/martial"

const falls =
  (...dice: number[]) =>
  () =>
    dice.shift() ?? 1

function buildHero(classId: ClassId, level: number, subclassId: string, weapons?: string[]): Sheet {
  const pick = { class: classId, species: "human", background: "soldier" }
  const created = createSheet(pick, autoCreate(pick))
  if ("problems" in created) assert.fail(created.problems.join("; "))
  let sheet = created.sheet
  for (let lvl = 2; lvl <= level; lvl++) {
    const res = applyLevelUp(sheet, autoChoices(sheet, undefined, subclassId))
    if ("problems" in res) assert.fail(`${classId} (${subclassId}) L${lvl}: ${res.problems.join("; ")}`)
    sheet = res.sheet
  }
  if (weapons) sheet = { ...sheet, weapons }
  assert.deepEqual(sheetProblems(sheet), [])
  return sheet
}

const makeActor = (id: string, name: string, sheet: Sheet, extra: Record<string, unknown> = {}) => ({
  id,
  name,
  type: "pc" as const,
  sheet,
  hitPoints: deriveSheet(sheet).hitPointMaximum,
  position: { x: 0, y: 0 },
  ...extra,
})

const makeFoe = (id = "ogre", name = "Ogre", statBlock = "ogre", extra: Record<string, unknown> = {}) => ({
  id,
  name,
  type: "npc" as const,
  statBlock,
  hitPoints: 50,
  position: { x: 5, y: 0 },
  ...extra,
})

// ── BARBARIAN: Path of the Ironbound ─────────────────────────────────────────

test("Path of the Ironbound (Barbarian L3–L14): Iron Hide, Unyielding Frame, Bulwark Intercept, Juggernaut Endurance", () => {
  const sheet6 = buildHero("barbarian", 6, "path-of-the-ironbound")
  const raging6 = withTurnEffect(makeActor("b1", "Brak", sheet6), "rage", "b1")

  // L3 Iron Hide: resists all except psychic while raging, grants Temp HP via Bonus Action or roundStart
  const res6 = classResistances(raging6)
  assert.ok(res6.includes("fire") && res6.includes("force") && res6.includes("necrotic"))
  assert.equal(res6.includes("psychic"), false)
  const bolstered = useBonusAction({ characters: [raging6], actorId: "b1", feature: "path-of-the-ironbound-iron-hide", roll: falls() })
  assert.ok(bolstered.use)
  assert.ok((bolstered.characters[0].tempHitPoints ?? 0) >= 6)

  // L6 Unyielding Frame: Advantage on CON saves and immune to Grappled & Prone while raging
  assert.ok(classCheckModes(raging6, { kind: "save", ability: "con" }).some((m) => m.mode === "advantage"))
  const imm = classConditionImmunities(raging6)
  assert.ok(imm.includes("grappled") && imm.includes("prone"))

  // L10 Bulwark Intercept: reduces nearby ally's attack damage by 1d10 + CON
  const sheet10 = buildHero("barbarian", 10, "path-of-the-ironbound")
  const protector = makeActor("b10", "Brak", sheet10, { position: { x: 0, y: 0 } })
  const ally = makeActor("ally", "Mira", buildHero("fighter", 3, "tactician"), { position: { x: 5, y: 0 } })
  const foe = makeFoe()
  const intercept = reactionRule("path-of-the-ironbound-bulwark-intercept")
  assert.ok(intercept?.onAnyDamage)
  const intercepted = intercept.onAnyDamage({
    characters: [protector, ally, foe],
    target: ally,
    attacker: foe,
    taken: 20,
    hit: "Ogre hits for 20",
    ask: () => true,
    types: ["bludgeoning"],
    roll: falls(8),
  })
  assert.ok(intercepted)
  assert.equal(intercepted.taken, 20 - (8 + Math.max(1, deriveSheet(sheet10).abilityModifiers.con)))

  // L14 Juggernaut Endurance: resists psychic too while raging, heals 5 + CON at round start when Bloodied
  const sheet14 = buildHero("barbarian", 14, "path-of-the-ironbound")
  const max14 = deriveSheet(sheet14).hitPointMaximum
  const bloodied14 = withTurnEffect(makeActor("b14", "Brak", sheet14, { hitPoints: Math.floor(max14 / 3) }), "rage", "b14")
  assert.ok(classResistances(bloodied14).includes("psychic"))
  let afterStart = bloodied14
  for (const rule of roundStartRules()) afterStart = rule(afterStart).character
  assert.equal(afterStart.hitPoints, Math.floor(max14 / 3) + 5 + deriveSheet(sheet14).abilityModifiers.con)
})

// ── BARBARIAN: Path of the Stormheart ────────────────────────────────────────

test("Path of the Stormheart (Barbarian L3–L14): Tempest Aura, Gale Stride, Thunderclap Strike, Wrath of the Squall", () => {
  const sheet14 = buildHero("barbarian", 14, "path-of-the-stormheart", ["greataxe"])
  const derived14 = deriveSheet(sheet14)
  assert.ok(derived14.resistances.includes("lightning") && derived14.resistances.includes("thunder"))
  // Gale Stride +10 ft Speed (beside Fast Movement +10 ft = 50 ft total for Human)
  assert.equal(derived14.speed, 50)

  const barb = withTurnEffect(makeActor("s1", "Kora", sheet14), "rage", "s1")
  assert.ok(classCheckModes(barb, { kind: "skill", skill: "acrobatics" }).some((m) => m.mode === "advantage"))
  assert.deepEqual(classIgnoredResistances(barb).sort(), ["lightning", "thunder"])

  // L3/L10/L14 Tempest Aura extra 3d6 Lightning/Thunder + Thunderclap Strike Prone rider on failed STR save
  const foe = makeFoe("ogre", "Ogre", "ogre", { hitPoints: 68 })
  const rolled = rollAttack({ attacker: barb, target: foe, weapon: "greataxe", dice: [15], mode: "normal", roll: falls() })
  const blow = landBlow(
    { attacker: barb, target: foe, roll: falls(6, 5, 4, 3, 2), turnOf: "s1" },
    rolled
  )
  assert.ok(blow.features.includes("Tempest Aura"))
  assert.ok(blow.riders?.some((r) => r.id === "path-of-the-stormheart-thunderclap-strike" && r.took))
  assert.ok(blow.target.conditions?.some((c) => c.id === "prone"))

  // L14 Wrath of the Squall Bonus Action deals 4d8 Lightning to enemies within 20 ft
  const squall = useBonusAction({
    characters: [barb, foe],
    actorId: "s1",
    feature: "path-of-the-stormheart-wrath-of-the-squall",
    roll: falls(6, 6, 6, 6, 1), // 4d8=24, ogre rolls d20=1 fails DEX save -> 24 damage
  })
  assert.ok(squall.use)
  assert.equal(squall.characters[1].hitPoints, 68 - 24)
  assert.equal(usesLeft(squall.characters[0], "path-of-the-stormheart-wrath-of-the-squall"), derived14.proficiencyBonus - 1)
})

// ── FIGHTER: Tactician ───────────────────────────────────────────────────────

test("Tactician (Fighter L3–L18): Battle Dice scaling, Rallying Call, Precision Strike, Trip Maneuver, Keen Assessment, Relentless, Master Strategist", () => {
  const sheet3 = buildHero("fighter", 3, "tactician", ["longsword"])
  const sheet10 = buildHero("fighter", 10, "tactician", ["longsword"])
  const sheet18 = buildHero("fighter", 18, "tactician", ["longsword"])

  assert.equal(featureUseCount(sheet3, "tactician-battle-dice"), 4)
  assert.equal(featureUseCount(sheet10, "tactician-battle-dice"), 5)
  assert.equal(featureUseCount(sheet18, "tactician-battle-dice"), 6)
  assert.equal(battleDieSides(makeActor("f3", "Vael", sheet3)), 8)
  assert.equal(battleDieSides(makeActor("f10", "Vael", sheet10)), 10)
  assert.equal(battleDieSides(makeActor("f18", "Vael", sheet18)), 12)

  // Rallying Call Bonus Action spends 1 Battle Die and grants Temp HP; Short Rest restores all Battle Dice
  const fighter = makeActor("f3", "Vael", sheet3)
  const ally = makeActor("a1", "Lyra", buildHero("wizard", 3, "diviner"))
  const rallied = useBonusAction({ characters: [fighter, ally], actorId: "f3", feature: "tactician-rallying-call", target: "a1", roll: falls(6) })
  assert.ok(rallied.use)
  assert.ok((rallied.characters[1].tempHitPoints ?? 0) >= 7)
  assert.equal(usesLeft(rallied.characters[0], "tactician-battle-dice"), 3)
  const rested = shortRest(rallied.characters[0], { hitDice: 0 })
  assert.equal(usesLeft(rested.character, "tactician-battle-dice"), 4)

  // Precision Strike turns a near-miss into a hit
  const rescued = attackRescued({
    attacker: fighter,
    target: makeFoe(),
    roll: { dice: [10], natural: 10, bonus: 5, total: 15, armorClass: 18, hit: false, critical: false, fumble: false, mode: "normal" },
    extra: 0,
    d20: falls(5), // maps to 5 on d8 -> 15 + 5 = 20 >= 18!
  })
  assert.ok(rescued)
  assert.equal(rescued.feature, "tactician-battle-dice")
  assert.equal(rescued.roll.hit, true)

  // Trip Maneuver adds Battle Die damage and knocks target Prone on failed save
  const goblin = makeFoe("goblin", "Goblin", "goblin", { hitPoints: 30 })
  const tripRoll = rollAttack({ attacker: fighter, target: goblin, weapon: "longsword", dice: [14], mode: "normal", roll: falls() })
  const blow = landBlow(
    { attacker: fighter, target: goblin, roll: falls(5, 6, 1), choices: { maneuver: "trip" } },
    tripRoll
  )
  assert.ok(blow.features.includes("Trip Maneuver"))
  assert.ok(blow.riders?.some((r) => r.effect === "prone" && r.took))

  // L7 Keen Assessment `sees` & L10 Improved Battle Dice Advantage on Insight/Investigation
  const f10 = makeActor("f10", "Vael", sheet10)
  assert.ok(seesRules().some((fn) => fn(f10, makeFoe())?.includes("Keen Assessment")))
  assert.ok(classCheckModes(f10, { kind: "skill", skill: "insight" }).some((m) => m.mode === "advantage"))

  // L15 Relentless Tactician regains 1 Battle Die on Initiative when at 0 left
  const empty18 = makeActor("f18", "Vael", sheet18, { featureUses: { "tactician-battle-dice": 6 } })
  assert.equal(usesLeft(empty18, "tactician-battle-dice"), 0)
  const atInit = atInitiative(empty18, falls(10))
  assert.equal(usesLeft(atInit, "tactician-battle-dice"), 1)

  // L18 Master Strategist adds free 1d8 once per turn when at 0 Battle Dice
  const foe18 = makeFoe()
  const freeRoll = rollAttack({ attacker: empty18, target: foe18, weapon: "longsword", dice: [15], mode: "normal", roll: falls() })
  const freeBlow = landBlow({ attacker: empty18, target: foe18, roll: falls(5, 7), turnOf: "f18" }, freeRoll)
  assert.ok(freeBlow.features.includes("Master Strategist"))
})

// ── FIGHTER: Runeblade ───────────────────────────────────────────────────────

test("Runeblade (Fighter L3–L18): Etched Armament, Warding Glyph, Runic Rupture, Arcane Aegis, Sovereign Sigil", () => {
  const sheet18 = buildHero("fighter", 18, "runeblade", ["longsword"])
  const derived18 = deriveSheet(sheet18)
  // L15 Arcane Aegis: INT save proficiency + Cold, Fire, Lightning resistances
  assert.equal(derived18.savingThrows.int.proficient, true)
  assert.ok(derived18.resistances.includes("cold") && derived18.resistances.includes("fire") && derived18.resistances.includes("lightning"))
  // L18 Sovereign Sigil: crit on 19-20
  assert.equal(criticalFrom({ sheet: sheet18 }), 19)

  // L3 Etched Armament Bonus Action ignites weapon -> Force resistance + 3d6 Force hit damage + L10 Runic Rupture
  const runeFighter = makeActor("r18", "Soren", sheet18, { featureUses: { "runeblade-warding-glyph": 2 } })
  const ignited = useBonusAction({ characters: [runeFighter], actorId: "r18", feature: "runeblade-etched-armament", roll: falls() })
  assert.ok(ignited.use)
  const active = ignited.characters[0]
  assert.ok(classResistances(active).includes("force"))

  const ogre = makeFoe("ogre", "Ogre", "ogre", { hitPoints: 80 })
  const runeRoll = rollAttack({ attacker: active, target: ogre, weapon: "longsword", dice: [15], mode: "normal", roll: falls() })
  const blow = landBlow({ attacker: active, target: ogre, roll: falls(5, 4, 4, 4, 1), turnOf: "r18" }, runeRoll)
  assert.ok(blow.features.includes("Etched Armament"))
  assert.ok(blow.riders?.some((r) => r.id === "runeblade-runic-rupture" && r.took))
  assert.ok(blow.target.turnEffects?.some((e) => e.id === "runic-rupture"))

  // L7 Warding Glyph cuts attack damage by 1d8 + max(1, INT)
  const glyph = reactionRule("runeblade-warding-glyph")
  assert.ok(glyph?.onDamage)
  const warded = glyph.onDamage({
    target: active,
    attacker: makeFoe(),
    taken: 20,
    hit: "Ogre hits for 20",
    ask: () => true,
    types: ["bludgeoning"],
    roll: falls(6),
  })
  assert.ok(warded)
  assert.equal(warded.taken, 20 - (6 + Math.max(1, derived18.abilityModifiers.int)))

  // L18 Sovereign Sigil restores 1 expended Warding Glyph on a Critical Hit
  const afterCrit = criticalHitByClasses(active) as typeof active
  assert.equal(afterCrit.featureUses?.["runeblade-warding-glyph"], 1)
})

// ── MONK: Way of Shadowstep & Way of Elemental Flow ──────────────────────────

test("Way of Shadowstep (Monk L3–L17): Dusk Arts, Umbral Leap, Phantom Strike, Eclipse Mastery", () => {
  const sheet17 = buildHero("monk", 17, "way-of-shadowstep")
  const derived17 = deriveSheet(sheet17)
  assert.ok(derived17.senses.some((s) => s.type === "darkvision" && s.range >= 60))
  assert.ok(derived17.resistances.includes("necrotic") && derived17.resistances.includes("psychic"))

  const monk = makeActor("m17", "Nyx", sheet17)
  assert.ok(classCheckModes(monk, { kind: "skill", skill: "stealth" }).some((m) => m.mode === "advantage"))

  // Dusk Arts Shadow Veil Bonus Action spends 1 Focus Point
  const veiled = useBonusAction({ characters: [monk], actorId: "m17", feature: "shadowstep-veil", roll: falls() })
  assert.ok(veiled.use)
  assert.ok(veiled.characters[0].turnEffects?.some((e) => e.id === "shadowstep-veil"))
  assert.equal(usesLeft(veiled.characters[0], "monk-monks-focus"), 16)

  // Umbral Leap Bonus Action (no Focus cost)
  const leaped = useBonusAction({ characters: [monk], actorId: "m17", feature: "way-of-shadowstep-umbral-leap", roll: falls() })
  assert.ok(leaped.use)
  assert.ok(leaped.characters[0].turnEffects?.some((e) => e.id === "umbral-leap"))

  // L11 Phantom Strike adds Martial Arts die Psychic damage on Advantage hit
  const foeM = makeFoe()
  const monkRoll = rollAttack({ attacker: monk, target: foeM, weapon: UNARMED_STRIKE, dice: [16, 12], mode: "advantage", roll: falls() })
  const blow = landBlow({ attacker: monk, target: foeM, roll: falls(8, 9), turnOf: "m17" }, monkRoll)
  assert.ok(blow.features.includes("Phantom Strike"))

  // L17 Eclipse Mastery strikes back with Unarmed Strike
  assert.equal(reactionRule("way-of-shadowstep-eclipse-mastery")?.strikesBack?.({ target: monk, attacker: makeFoe(), taken: 10 }), UNARMED_STRIKE)
})

test("Way of Elemental Flow (Monk L3–L17): Elemental Attunement, Tempest Burst, Stride of the Elements, Primal Convergence", () => {
  const sheet17 = buildHero("monk", 17, "way-of-elemental-flow")
  const monk = makeActor("me17", "Taro", sheet17)
  const entered = useBonusAction({ characters: [monk], actorId: "me17", feature: "elemental-stance", roll: falls() })
  assert.ok(entered.use)
  const active = entered.characters[0]

  // L11 Stride of the Elements: elemental resistances + fly speed while in stance
  const res = classResistances(active)
  assert.ok(res.includes("cold") && res.includes("fire") && res.includes("lightning") && res.includes("thunder"))
  assert.equal(classSpeed(active), deriveSheet(sheet17).speed)
  // L17 Primal Convergence: ignores elemental resistance
  assert.deepEqual(classIgnoredResistances(active).sort(), ["cold", "fire", "lightning", "thunder"])

  // Elemental Attunement bonus damage on Unarmed Strike
  const foeE = makeFoe()
  const elemRoll = rollAttack({ attacker: active, target: foeE, weapon: UNARMED_STRIKE, dice: [15], mode: "normal", roll: falls() })
  const blow = landBlow({ attacker: active, target: foeE, roll: falls(7, 8), turnOf: "me17" }, elemRoll)
  assert.ok(blow.features.includes("Elemental Attunement"))

  // L6 Tempest Burst spends 2 Focus Points for 3× Martial Arts die AoE
  const foe = makeFoe("ogre", "Ogre", "ogre", { hitPoints: 68 })
  const burst = useBonusAction({
    characters: [active, foe],
    actorId: "me17",
    feature: "way-of-elemental-flow-tempest-burst",
    roll: falls(8, 8, 8, 1), // 3d12 = 24, ogre fails save -> 24 Lightning damage
  })
  assert.ok(burst.use)
  assert.equal(burst.characters[1].hitPoints, 68 - 24)

  // L17 Primal Convergence regains 1 Focus Point at round start when at 0 Focus
  const emptyFocus = { ...active, featureUses: { "monk-monks-focus": 17 } }
  assert.equal(usesLeft(emptyFocus, "monk-monks-focus"), 0)
  let afterStart = emptyFocus
  for (const rule of roundStartRules()) afterStart = rule(afterStart).character
  assert.equal(usesLeft(afterStart, "monk-monks-focus"), 1)
})

// ── ROGUE: Duelist & Shadowcaster ────────────────────────────────────────────

test("Duelist (Rogue L3–L17): Footwork & Panache, solo Sneak Attack, Charming Feint, Elegant Maneuver, Master Duelist", () => {
  const sheet17 = buildHero("rogue", 17, "duelist", ["rapier"])
  const derived17 = deriveSheet(sheet17)
  // L3 Initiative bonus (+CHA min 1) & L13 Elegant Maneuver +10 ft Speed
  assert.equal(derived17.initiative, derived17.abilityModifiers.dex + Math.max(1, derived17.abilityModifiers.cha))
  assert.equal(derived17.speed, 40)

  const rogue = makeActor("d17", "Caspian", sheet17)
  const foe = makeFoe("ogre", "Ogre", "ogre", { hitPoints: 100 })
  // Solo melee finesse Sneak Attack with normal roll & no ally beside
  const rapierRoll = rollAttack({ attacker: rogue, target: foe, weapon: "rapier", dice: [14], mode: "normal", roll: falls() })
  const blow = landBlow(
    { attacker: rogue, target: foe, roll: falls(6, 4, 4, 4, 4, 4, 4, 4, 4, 4), present: [rogue, foe], turnOf: "d17" },
    rapierRoll
  )
  assert.ok(blow.features.includes("Sneak Attack (Duelist)"))
  // Fancy Footwork bars Opportunity Attacks after attack settles
  const settled = settledByClasses(rogue, foe, false)
  assert.ok(settled.turnEffects?.some((e) => e.id === "fancy-footwork"))
  assert.equal(turnEffectRule("fancy-footwork")?.barsOpportunityAttacks, true)

  // L9 Charming Feint Bonus Action + Advantage on Persuasion
  assert.ok(classCheckModes(rogue, { kind: "skill", skill: "persuasion" }).some((m) => m.mode === "advantage"))
  const feint = useBonusAction({ characters: [rogue, foe], actorId: "d17", feature: "duelist-charming-feint", target: "ogre", roll: falls(1) })
  assert.ok(feint.use)
  assert.ok(feint.characters[1].turnEffects?.some((e) => e.id === "charming-feint"))

  // L13 Elegant Maneuver Bonus Action
  const maneuver = useBonusAction({ characters: [rogue], actorId: "d17", feature: "duelist-elegant-maneuver", roll: falls() })
  assert.ok(maneuver.use)
  assert.ok(maneuver.characters[0].turnEffects?.some((e) => e.id === "elegant-maneuver"))

  // L17 Master Duelist rerolls a missed attack with Advantage
  const rescued = attackRescued({
    attacker: rogue,
    target: foe,
    roll: { dice: [3], natural: 3, bonus: 11, total: 14, armorClass: 18, hit: false, critical: false, fumble: false, mode: "normal" },
    extra: 0,
    d20: falls(4, 15),
  })
  assert.ok(rescued)
  assert.equal(rescued.feature, "duelist-master-duelist")
  assert.equal(rescued.roll.hit, true)
  assert.equal(rescued.roll.total, 26)
})

test("Shadowcaster (Rogue L3–L17): Veil of Tricks, Arcane Ambush, Mirror Step, Spell Siphon", () => {
  const sheet17 = buildHero("rogue", 17, "shadowcaster", ["shortsword"])
  const derived17 = deriveSheet(sheet17)
  assert.ok(derived17.senses.some((s) => s.type === "darkvision" && s.range >= 60))

  const rogue = makeActor("sc17", "Vesper", sheet17)
  const foe = makeFoe("ogre", "Ogre", "ogre", { hitPoints: 100 })

  // L3 Veil of Tricks Bonus Action places phantom-distracted on foe
  assert.ok(bonusActionsOf(rogue).some((b) => b.id === "shadowcaster-veil-of-tricks"))
  const tricked = useBonusAction({ characters: [rogue, foe], actorId: "sc17", feature: "shadowcaster-veil-of-tricks", target: "ogre", roll: falls() })
  assert.ok(tricked.use)
  assert.ok(tricked.characters[1].turnEffects?.some((e) => e.id === "phantom-distracted"))

  // L9 Arcane Ambush deals +2d6 Psychic and Blinds on Advantage hit
  const scRoll = rollAttack({ attacker: rogue, target: foe, weapon: "shortsword", dice: [15, 10], mode: "advantage", roll: falls() })
  const blow = landBlow(
    { attacker: rogue, target: foe, roll: falls(4, 3, 3, 3, 3, 3, 3, 3, 3, 3, 5, 5, 1), present: [rogue, foe], turnOf: "sc17" },
    scRoll
  )
  assert.ok(blow.features.includes("Arcane Ambush"))
  assert.ok(blow.riders?.some((r) => r.id === "shadowcaster-arcane-ambush" && r.took))
  assert.ok(blow.target.conditions?.some((c) => c.id === "blinded"))

  // L13 Mirror Step halves attack damage and blurs Shadowcaster
  const mirror = reactionRule("shadowcaster-mirror-step")
  assert.ok(mirror?.onDamage)
  const dodged = mirror.onDamage({
    target: rogue,
    attacker: foe,
    taken: 22,
    hit: "Ogre hits for 22",
    ask: () => true,
    types: ["bludgeoning"],
    roll: falls(),
  })
  assert.ok(dodged)
  assert.equal(dodged.taken, 11)

  // L17 Spell Siphon rescues a failed saving throw adding max(1, INT)
  const saved = rescuedSave({
    character: rogue,
    ability: "wis",
    result: { dice: [4], natural: 4, bonus: 6, total: 10, dc: 18, success: false, mode: "normal" },
    stakes: { damage: 25 },
    d20: falls(14),
  })
  assert.ok(saved)
  assert.equal(saved.feature, "shadowcaster-spell-siphon")
  assert.equal(saved.result.success, true)
})
