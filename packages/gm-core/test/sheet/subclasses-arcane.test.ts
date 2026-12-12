import assert from "node:assert/strict"
import { test } from "node:test"
import type { ClassId } from "@d20/srd"
import { spellById } from "@d20/srd/spells"
import { attacksOf, landBlow, rollAttack } from "../../src/sheet/attack"
import {
  afterClassCast,
  afterFelled,
  attackRescued,
  classCheckModes,
  classConcentrationModes,
  classConditionImmunities,
  classIgnoredResistances,
  classInitiativeAdvantage,
  classSpeed,
  classSpellDamageRolled,
  classSpellHits,
  classSpellsGiven,
  reactionRule,
  rescuedCheck,
  seesRules,
} from "../../src/sheet/class-rules"
import { autoCreate, createSheet } from "../../src/sheet/create"
import { deriveSheet, sheetProblems } from "../../src/sheet/derive"
import { attacksPerAction, featureUseCount, usesLeft } from "../../src/sheet/feature-rules"
import { useBonusAction } from "../../src/sheet/features"
import { applyLevelUp } from "../../src/sheet/level-up"
import { autoChoices } from "../../src/sheet/milestone"
import { rescuedSave } from "../../src/sheet/save-rules"
import type { Sheet } from "../../src/sheet/sheet"

const falls =
  (...dice: number[]) =>
  () =>
    dice.shift() ?? 1

const spell = (id: string) => spellById.get(id)!

function buildHero(classId: ClassId, level: number, subclassId: string, weapons?: string[]): Sheet {
  const pick = { class: classId, species: "human", background: "sage" }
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
  hitPoints: 68,
  position: { x: 5, y: 0 },
  ...extra,
})

// ── BARD: College of Valor & College of Whispers ─────────────────────────────

test("College of Valor (Bard L3–L14): Martial Training, Combat Inspiration, Extra Attack, Battle Magic", () => {
  const sheet14 = buildHero("bard", 14, "college-of-valor", ["longsword"])
  const derived14 = deriveSheet(sheet14)
  assert.ok(derived14.armorTraining.includes("medium") && derived14.armorTraining.includes("shields"))
  assert.equal(attacksPerAction({ sheet: sheet14 }), 2)

  const bard = makeActor("bv14", "Skald", sheet14)
  const ally = makeActor("a1", "Mira", buildHero("fighter", 5, "tactician", ["longsword"]))
  const foe = makeFoe()

  // L3 Combat Inspiration Bonus Action gives ally inspiration + combat-inspired bonus damage on hit
  const inspired = useBonusAction({ characters: [bard, ally], actorId: "bv14", feature: "valor-combat-inspiration", target: "a1", roll: falls() })
  assert.ok(inspired.use)
  const inspiredAlly = inspired.characters[1]
  const allyRoll = rollAttack({ attacker: inspiredAlly, target: foe, weapon: "longsword", dice: [15], mode: "normal", roll: falls() })
  const allyBlow = landBlow({ attacker: inspiredAlly, target: foe, roll: falls(5, 8), turnOf: "a1" }, allyRoll)
  assert.ok(allyBlow.features.includes("Combat Inspiration"))

  // Combat Inspiration defensive Reaction cuts incoming damage
  const defense = reactionRule("college-of-valor-combat-inspiration")?.onDamage?.({
    target: bard,
    attacker: foe,
    taken: 20,
    hit: "Ogre hits for 20",
    ask: () => true,
    types: ["bludgeoning"],
    roll: falls(7),
  })
  assert.ok(defense)
  assert.equal(defense.taken, 20 - (7 + Math.max(1, derived14.abilityModifiers.cha)))

  // L14 Battle Magic empowers next weapon attack after casting an action Bard spell
  const afterCast = afterClassCast({
    caster: bard,
    spell: spell("vicious-mockery"),
    slot: undefined,
    item: false,
    harm: [],
    characters: [bard, foe],
    roll: falls(),
  })
  const readyBard = afterCast.characters[0]
  assert.ok(readyBard.turnEffects?.some((e) => e.id === "battle-magic"))
  const bmRoll = rollAttack({ attacker: readyBard, target: foe, weapon: "longsword", dice: [15], mode: "normal", roll: falls() })
  const bmBlow = landBlow({ attacker: readyBard, target: foe, roll: falls(5), turnOf: "bv14" }, bmRoll)
  assert.ok(bmBlow.features.includes("Battle Magic"))
})

test("College of Whispers (Bard L3–L14): Psychic Blades, Words of Terror, Mantle of Shadows, Shadow Lore", () => {
  const sheet14 = buildHero("bard", 14, "college-of-whispers", ["rapier"])
  const bard = makeActor("bw14", "Mirelle", sheet14)
  const foe = makeFoe()

  assert.ok(classCheckModes(bard, { kind: "skill", skill: "deception" }).some((m) => m.mode === "advantage"))

  // L3 Psychic Blades deals +5d6 Psychic at level 14 when chosen
  const roll = rollAttack({ attacker: bard, target: foe, weapon: "rapier", dice: [15], mode: "normal", roll: falls() })
  const blow = landBlow({ attacker: bard, target: foe, roll: falls(6, 4, 4, 4, 4, 4), choices: { psychicBlades: "true" }, turnOf: "bw14" }, roll)
  assert.ok(blow.features.includes("Psychic Blades"))

  // L6 Mantle of Shadows grants 2× Bard level Temp HP and Stealth/Intimidation Advantage
  const cloaked = useBonusAction({ characters: [bard], actorId: "bw14", feature: "college-of-whispers-mantle-of-shadows", roll: falls() })
  assert.ok(cloaked.use)
  assert.equal(cloaked.characters[0].tempHitPoints, 28)
  assert.ok(classCheckModes(cloaked.characters[0], { kind: "skill", skill: "stealth" }).some((m) => m.mode === "advantage"))

  // L14 Shadow Lore Frightens foe on failed WIS save
  const feared = useBonusAction({ characters: [bard, foe], actorId: "bw14", feature: "college-of-whispers-shadow-lore", target: "ogre", roll: falls(1) })
  assert.ok(feared.use)
  assert.ok(feared.characters[1].conditions?.some((c) => c.id === "frightened"))
})

// ── SORCERER: Chaos Sorcery & Tempest Sorcery ────────────────────────────────

test("Chaos Sorcery (Sorcerer L3–L18): Tides of Chaos + recharge, Bend Luck, Controlled Chaos, Spell Bombardment", () => {
  const sheet18 = buildHero("sorcerer", 18, "chaos-sorcery")
  const derived18 = deriveSheet(sheet18)
  assert.ok(derived18.alwaysPrepared.includes("chromatic-orb") && derived18.alwaysPrepared.includes("polymorph") && derived18.alwaysPrepared.includes("animate-objects"))

  const sorc = makeActor("cs18", "Vexis", sheet18)
  // L3 Tides of Chaos rescues failed save, and casting a leveled Sorcerer spell recharges it
  const saveRes = rescuedSave({
    character: sorc,
    ability: "dex",
    result: { dice: [2], natural: 2, bonus: 3, total: 5, dc: 15, success: false, mode: "normal" },
    stakes: { damage: 20 },
    d20: falls(16),
  })
  assert.ok(saveRes && saveRes.feature === "chaos-sorcery-tides-of-chaos" && saveRes.result.success)

  const spentTides = { ...sorc, featureUses: { "chaos-sorcery-tides-of-chaos": 1 } }
  assert.equal(usesLeft(spentTides, "chaos-sorcery-tides-of-chaos"), 0)
  const recharged = afterClassCast({
    caster: spentTides,
    spell: spell("chromatic-orb"),
    slot: 1,
    item: false,
    harm: [],
    characters: [spentTides],
    roll: falls(),
  })
  assert.equal(usesLeft(recharged.characters[0], "chaos-sorcery-tides-of-chaos"), 1)

  // L6 Bend Luck cuts an enemy hit roll by 1d4 (when Tides spent, also rescues saves within 4)
  const foe = makeFoe()
  const hitRoll = rollAttack({ attacker: foe, target: sorc, weapon: "greatclub", dice: [12], mode: "normal", roll: falls() })
  const bend = reactionRule("chaos-sorcery-bend-luck")?.onAttackRoll?.({
    characters: [sorc, foe],
    attacker: foe,
    rolled: { ...hitRoll, roll: { ...hitRoll.roll, total: hitRoll.roll.armorClass + 2, hit: true } },
    hit: "Ogre hits",
    roll: falls(4),
    ask: () => true,
  })
  assert.ok(bend)
  assert.equal(bend.rolled.roll.hit, false)

  // L14 Controlled Chaos rerolls 1s and L18 Spell Bombardment adds 1 extra die when max face rolled
  const boosted = classSpellDamageRolled({
    caster: sorc,
    spell: spell("fireball"),
    rolled: { parts: [{ type: "fire", dice: [1, 6, 3], sides: 6, bonus: 0, total: 10 }], total: 10 },
    first: true,
    roll: falls(5, 4), // reroll 1 -> 5 (+4), Spell Bombardment sees 6 -> +4 => total 18!
  })
  assert.equal(boosted.rolled.total, 18)
})

test("Tempest Sorcery (Sorcerer L3–L18): Storm spells, Tempestuous Magic, Heart of the Storm, Storm's Fury, Wind Soul", () => {
  const sheet18 = buildHero("sorcerer", 18, "tempest-sorcery")
  const derived18 = deriveSheet(sheet18)
  assert.ok(derived18.resistances.includes("lightning") && derived18.resistances.includes("thunder"))
  assert.ok(derived18.alwaysPrepared.includes("thunderwave") && derived18.alwaysPrepared.includes("call-lightning"))

  const sorc = makeActor("ts18", "Zephyr", sheet18)
  const foe = makeFoe()
  assert.equal(classSpeed(sorc), 60)
  assert.deepEqual(classIgnoredResistances(sorc).sort(), ["lightning", "thunder"])

  // L3 Tempestuous Magic + L6 Heart of the Storm (deals floor(18/2)=9 Lightning to foes within 10 ft)
  const casted = afterClassCast({
    caster: sorc,
    spell: spell("shatter"),
    slot: 2,
    item: false,
    harm: [],
    characters: [sorc, foe],
    roll: falls(),
  })
  assert.ok(casted.characters[0].turnEffects?.some((e) => e.id === "tempestuous-magic"))
  assert.equal(casted.characters[1].hitPoints, 68 - 9)

  // L14 Storm's Fury retaliates with Sorcerer-level (18) Lightning damage on melee hit
  const fury = reactionRule("tempest-sorcery-storms-fury")?.onDamage?.({
    target: sorc,
    attacker: foe,
    taken: 14,
    hit: "Ogre hits for 14",
    ask: () => true,
    types: ["bludgeoning"],
    roll: falls(),
  })
  assert.ok(fury?.answer)
  const shocked = fury.answer({ characters: [sorc, foe], melee: true, roll: falls() })
  assert.equal(shocked.characters[1].hitPoints, 68 - 18)

  // L18 Wind Soul adds +CHA to first Lightning/Thunder spell damage roll
  const cha = Math.max(1, derived18.abilityModifiers.cha)
  const windDmg = classSpellDamageRolled({
    caster: sorc,
    spell: spell("lightning-bolt"),
    rolled: { parts: [{ type: "lightning", dice: [4, 4], sides: 6, bonus: 0, total: 8 }], total: 8 },
    first: true,
    roll: falls(),
  })
  assert.equal(windDmg.rolled.total, 8 + cha)
})

// ── WARLOCK: Archfey Patron & Duskblade Patron ───────────────────────────────

test("Archfey Patron (Warlock L3–L14): Steps of the Fey, Misty Escape, Beguiling Defenses, Bewitching Magic", () => {
  const sheet14 = buildHero("warlock", 14, "archfey-patron")
  const derived14 = deriveSheet(sheet14)
  assert.ok(derived14.alwaysPrepared.includes("misty-step") && derived14.alwaysPrepared.includes("greater-invisibility") && derived14.alwaysPrepared.includes("seeming"))

  const warlock = makeActor("af14", "Sylph", sheet14)
  assert.ok(classSpellsGiven(warlock).some((g) => g.feature === "archfey-patron-steps-of-the-fey" && g.spells.includes("misty-step")))
  assert.ok(classConditionImmunities(warlock).includes("charmed"))
  assert.ok(classCheckModes(warlock, { kind: "save", ability: "wis" }).some((m) => m.mode === "advantage"))

  // L3 Steps of the Fey grants 1d10 Temp HP on Misty Step cast
  const stepped = afterClassCast({
    caster: warlock,
    spell: spell("misty-step"),
    slot: undefined,
    item: false,
    harm: [],
    characters: [warlock],
    roll: falls(8),
  })
  assert.equal(stepped.characters[0].tempHitPoints, 8)

  // L6 Misty Escape halves damage and turns Warlock Invisible
  const escaped = reactionRule("archfey-patron-misty-escape")?.onDamage?.({
    target: warlock,
    attacker: makeFoe(),
    taken: 22,
    hit: "Ogre hits for 22",
    ask: () => true,
    types: ["bludgeoning"],
    roll: falls(),
  })
  assert.ok(escaped?.answer)
  assert.equal(escaped.taken, 11)
  const afterEscape = escaped.answer({ characters: [warlock], melee: true, roll: falls() })
  assert.ok(afterEscape.characters[0].conditions?.some((c) => c.id === "invisible"))

  // L14 Bewitching Magic restores a Steps of the Fey use and grants Warlock level + CHA Temp HP on Enchantment/Illusion cast
  const spent = { ...warlock, featureUses: { "archfey-patron-steps-of-the-fey": 2 } }
  const bewitched = afterClassCast({
    caster: spent,
    spell: spell("dominate-person"),
    slot: 5,
    item: false,
    harm: [],
    characters: [spent],
    roll: falls(),
  })
  assert.equal(bewitched.characters[0].featureUses?.["archfey-patron-steps-of-the-fey"], 1)
  assert.equal(bewitched.characters[0].tempHitPoints, 14 + Math.max(1, derived14.abilityModifiers.cha))
})

test("Duskblade Patron (Warlock L3–L14): Hexed Warrior, Duskblade's Curse, Umbral Aegis, Armor of Hexes, Master of Hexes", () => {
  const sheet14 = buildHero("warlock", 14, "duskblade-patron", ["longsword"])
  const derived14 = deriveSheet(sheet14)
  assert.ok(derived14.armorTraining.includes("medium") && derived14.armorTraining.includes("shields"))
  assert.ok(derived14.resistances.includes("necrotic"))
  assert.ok(derived14.alwaysPrepared.includes("shield") && derived14.alwaysPrepared.includes("hex") && derived14.alwaysPrepared.includes("banishment"))

  const warlock = makeActor("db14", "Corvus", sheet14, { hitPoints: 50 })
  // L3 Hexed Warrior uses CHA for melee weapon attack & damage
  const sword = attacksOf(warlock).find((a) => a.id === "longsword")!
  assert.equal(sword.bonus, derived14.proficiencyBonus + derived14.abilityModifiers.cha)

  // L3 Duskblade's Curse adds +PB damage on weapon & spell hits
  const foe = makeFoe()
  const cursed = useBonusAction({ characters: [warlock, foe], actorId: "db14", feature: "duskblade-patron-duskblade-curse", target: "ogre", roll: falls() })
  assert.ok(cursed.use)
  const [afterCurseWarlock, cursedFoe] = cursed.characters
  const roll = rollAttack({ attacker: afterCurseWarlock, target: cursedFoe, weapon: "longsword", dice: [15], mode: "normal", roll: falls() })
  const blow = landBlow({ attacker: afterCurseWarlock, target: cursedFoe, roll: falls(6), turnOf: "db14" }, roll)
  assert.ok(blow.features.includes("Duskblade's Curse"))
  assert.ok(classSpellHits({ caster: afterCurseWarlock, spell: spell("eldritch-blast"), target: cursedFoe }).some((h) => h.bonus === derived14.proficiencyBonus))

  // L10 Armor of Hexes turns cursed foe's hit into a miss on d6 >= 4
  const enemyHit = rollAttack({ attacker: cursedFoe, target: afterCurseWarlock, weapon: "greatclub", dice: [18], mode: "normal", roll: falls() })
  const hexed = reactionRule("duskblade-patron-armor-of-hexes")?.onAttackRoll?.({
    characters: [afterCurseWarlock, cursedFoe],
    attacker: cursedFoe,
    rolled: enemyHit,
    hit: "Ogre hits",
    roll: falls(5),
    ask: () => true,
  })
  assert.ok(hexed)
  assert.equal(hexed.rolled.roll.hit, false)

  // L3/L6/L14 Felling cursed foe heals Warlock + grants Umbral Aegis Temp HP + reclaims Duskblade's Curse!
  const felled = afterFelled({
    before: [afterCurseWarlock, cursedFoe],
    after: [afterCurseWarlock, { ...cursedFoe, hitPoints: 0, dead: true }],
    by: "db14",
  })
  const expectedGain = 14 + Math.max(1, derived14.abilityModifiers.cha)
  assert.equal(felled.characters[0].hitPoints, 50 + expectedGain)
  assert.equal(felled.characters[0].tempHitPoints, expectedGain)
  assert.equal(usesLeft(felled.characters[0], "duskblade-patron-duskblade-curse"), 1)
})

// ── WIZARD: Abjurer & Diviner ────────────────────────────────────────────────

test("Abjurer (Wizard L3–L14): Abjuration Lore, Arcane Ward, Projected Ward, Spell Breaker, Spell Resistance", () => {
  const sheet14 = buildHero("wizard", 14, "abjurer")
  const derived14 = deriveSheet(sheet14)
  assert.ok(derived14.alwaysPrepared.includes("counterspell") && derived14.alwaysPrepared.includes("dispel-magic") && derived14.alwaysPrepared.includes("wall-of-force"))
  assert.ok(derived14.resistances.includes("cold") && derived14.resistances.includes("fire") && derived14.resistances.includes("force") && derived14.resistances.includes("lightning"))

  const wizard = makeActor("ab14", "Aurelia", sheet14)
  assert.ok(classConcentrationModes(wizard).some((m) => m.mode === "advantage"))
  assert.ok(classCheckModes(wizard, { kind: "save", ability: "wis" }).some((m) => m.mode === "advantage"))

  // L3 Arcane Ward weaves Temp HP equal to 2× Wizard level + INT on Abjuration cast
  const maxWard = 2 * 14 + Math.max(1, derived14.abilityModifiers.int)
  const warded = afterClassCast({
    caster: wizard,
    spell: spell("counterspell"),
    slot: 3,
    item: false,
    harm: [],
    characters: [wizard],
    roll: falls(),
  })
  const active = warded.characters[0]
  assert.equal(active.tempHitPoints, maxWard)

  // L6 Projected Ward absorbs damage for an ally within 30 ft using the Abjurer's Temp HP
  const ally = makeActor("a1", "Mira", buildHero("fighter", 5, "tactician"), { position: { x: 15, y: 0 } })
  const projected = reactionRule("abjurer-projected-ward")?.onAnyDamage?.({
    characters: [active, ally],
    target: ally,
    attacker: makeFoe(),
    taken: 20,
    hit: "Ogre hits for 20",
    ask: () => true,
    types: ["bludgeoning"],
    roll: falls(),
  })
  assert.ok(projected)
  assert.equal(projected.taken, 0)
  assert.equal(projected.characters[0].tempHitPoints, maxWard - 20)
})

test("Diviner (Wizard L3–L14): Divination Lore, Portent (save/check/attack/enemy), Expert Divination, Third Eye, Greater Portent", () => {
  const sheet14 = buildHero("wizard", 14, "diviner")
  const derived14 = deriveSheet(sheet14)
  assert.ok(derived14.alwaysPrepared.includes("augury") && derived14.alwaysPrepared.includes("clairvoyance") && derived14.alwaysPrepared.includes("scrying"))
  assert.ok(derived14.senses.some((s) => s.type === "darkvision" && s.range >= 60))
  assert.equal(featureUseCount(sheet14, "diviner-portent"), 3)

  const wizard = makeActor("dv14", "Orin", sheet14, { spellSlots: [2, 1, 1] })
  assert.equal(classInitiativeAdvantage(wizard), true)
  assert.ok(classCheckModes(wizard, { kind: "skill", skill: "perception" }).some((m) => m.mode === "advantage"))
  assert.ok(seesRules().some((fn) => fn(wizard, makeFoe())?.includes("Third Eye")))

  // L3 Portent rescues a failed save, a failed check, a missed attack, and foils an enemy hit
  const saveRes = rescuedSave({
    character: wizard,
    ability: "con",
    result: { dice: [3], natural: 3, bonus: 2, total: 5, dc: 18, success: false, mode: "normal" },
    stakes: { damage: 25 },
    d20: falls(),
  })
  assert.ok(saveRes && saveRes.feature === "diviner-portent" && saveRes.result.success && saveRes.result.natural === 18)

  const checkRes = rescuedCheck({
    character: wizard,
    check: { kind: "skill", skill: "arcana" },
    result: { dice: [2], natural: 2, bonus: 10, total: 12, dc: 20, success: false, mode: "normal" },
    roll: falls(),
  })
  assert.ok(checkRes && checkRes.result.success && checkRes.result.natural === 18)

  const atkRes = attackRescued({
    attacker: wizard,
    target: makeFoe(),
    roll: { dice: [2], natural: 2, bonus: 5, total: 7, armorClass: 18, hit: false, critical: false, fumble: false, mode: "normal" },
    extra: 0,
    d20: falls(),
  })
  assert.ok(atkRes && atkRes.feature === "diviner-portent" && atkRes.roll.hit)

  const foe = makeFoe()
  const foeHit = rollAttack({ attacker: foe, target: wizard, weapon: "greatclub", dice: [15], mode: "normal", roll: falls() })
  const foiled = reactionRule("diviner-portent")?.onAttackRoll?.({
    characters: [wizard, foe],
    attacker: foe,
    rolled: foeHit,
    hit: "Ogre hits",
    roll: falls(),
    ask: () => true,
  })
  assert.ok(foiled)
  assert.equal(foiled.rolled.roll.hit, false)
  assert.equal(foiled.rolled.roll.natural, 2)

  // L6 Expert Divination recovers an expended lower-level slot when casting a level 2+ Divination spell
  const divined = afterClassCast({
    caster: wizard,
    spell: spell("clairvoyance"),
    slot: 3,
    item: false,
    harm: [],
    characters: [wizard],
    roll: falls(),
  })
  assert.deepEqual(divined.characters[0].spellSlots, [2, 0, 1])
})
