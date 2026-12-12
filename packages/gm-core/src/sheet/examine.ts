import type { AbilityId, DamageTypeId } from "@d20/srd"
import { abilityById } from "@d20/srd/abilities"
import { conditionById } from "@d20/srd/conditions"
import { damageTypeById } from "@d20/srd/damage-types"
import { conditionWord, spellWord } from "../utils/condition-label"
import { isDead, isDown } from "../utils/turn-actors"
import type { StatPart } from "./derive"
import { type Attack, attackBonusParts, attacksOf, defensesAgainst, UNARMED_STRIKE } from "./attack"
import { attackable, attackRequirement, type InScene } from "./attack-roll"
import { blockOf } from "./blocks"
import { type Check, checkBonus, combineModes, type RollMode } from "./check"
import { withAdvantageBarred } from "./class-rules"
import { checkModesFrom, conditionsOf, criticalWhenHit, exhaustionOf, saveFailedBy } from "./conditions"
import { difficultyExamineLines } from "./difficulty"
import { criticalFrom } from "./feature-rules"
import { hitOdds, percentOf, saveOdds } from "./hit-odds"
import type { Lighting } from "./sight"
import { attackReach, type Floor, feetBetween, isNear } from "./space"
import { attackModesFromSpells, rollAdds, saveBonusFor, saveModesFor } from "./spell-effects"
import { rangeFeet } from "./spell-space"
import { type KnownSpell, spellAttackModes, spellcastingFor, spellsOf } from "./spells"
import { combatStatsOf } from "./stat-block"

/**
 * What a player learns by examining a creature, as Baldur's Gate 3 shows it: its Armor Class, what it shrugs off, what
 * afflicts it, and the odds the hero looking has of landing a blow. An NPC's hit points are not here: the screen shows
 * its wound word. Nothing is rolled, and every number is the one the engine would use for the roll itself.
 */

/** One thing on a creature that changes how it fights: a condition with its rule, what a turn's action left, a lasting spell. */
export type ExamineMark = { id: string; name: string; kind: "condition" | "effect" | "spell"; /** A condition's rule, a line for each effect. */ rule?: string[] }

/** The odds of one thing the hero looking could do to the creature. */
export type ExamineOdds = {
  /** The weapon, the stat block's action, or the spell: "Longbow", "Fire Bolt". */
  name: string
  kind: "attack" | "save"
  /**
   * Why it cannot be done from here, where it cannot: "Out Of Reach", "Total Cover". One only too far away keeps its
   * odds, as they would be from close enough.
   */
  barred?: string
  /** The chance it lands, as a whole percent: the attack hits, or the save fails. */
  percent?: number
  /** The chance of a Critical Hit, as a whole percent. An attack only. */
  critical?: number
  /** The lowest face of the die that is a Critical Hit: 20, a Champion's 19, or every face that hits one who is Paralyzed and near. */
  criticalFrom?: number
  /** What is added to the d20: the attack bonus, or the target's bonus to its save. */
  bonus?: number
  /** Named parts that sum to a hero's attack bonus. */
  bonusParts?: StatPart[]
  /** What the d20 is thrown against: the Armor Class with its cover, or the spell save DC. */
  against?: number
  /** The ability a save is made with: "Dexterity". */
  ability?: string
  /** The lowest face of the attacker's die that hits, or of the target's die that saves. */
  needs?: number
  /**
   * With a spell's dice on the attack roll (Bless, Bane), `needs` is the face that hits however they fall, and this
   * is the lowest face that hits when they fall well. The spells are named in `adds`.
   */
  mayFrom?: number
  adds?: string[]
  mode?: RollMode
  /** What gives the Advantage or Disadvantage, and cover: "Prone", "Long Range", "Half Cover". */
  reasons?: string[]
}

export type Examine = {
  /** Left out for one with no sheet or stat block. */
  armorClass?: number
  /** Where the Armor Class comes from: "Chain Mail", "Owlbear". */
  armorFrom?: string
  /** A stat block's size and kind of creature: "Large Monstrosity". */
  creature?: string
  immunities: string[]
  resistances: string[]
  vulnerabilities: string[]
  marks: ExamineMark[]
  /** How far the creature stands from the hero looking, in feet, where both stand somewhere. */
  feet?: number
  /** The best the hero looking can do first, then their other way of attacking. None for an ally, or with no one looking. */
  odds: ExamineOdds[]
  /** Transparent difficulty modifiers active on this creature, omitted when unmodified (Balanced). */
  difficultyNotes?: string[]
}

const titled = (word: string) => word.charAt(0).toUpperCase() + word.slice(1)
const typeName = (id: DamageTypeId) => damageTypeById.get(id)?.name ?? titled(id)
// Every damage type at once, as Petrified gives, is said in two words.
const typeNames = (ids: readonly DamageTypeId[] | undefined) => (!ids?.length ? [] : ids.length >= damageTypeById.size ? ["All Damage"] : [...new Set(ids)].map(typeName))

/** What afflicts a creature, in the order the screen says it: conditions, what a turn's actions left, lasting spells. */
function marksOf(target: InScene): ExamineMark[] {
  const marks: ExamineMark[] = []
  const add = (mark: ExamineMark) => {
    if (!marks.some((held) => held.name === mark.name)) marks.push(mark)
  }
  for (const id of conditionsOf(target)) {
    const rule = conditionById.get(id)?.effects?.map((effect) => `${effect.name}. ${effect.text}`)
    const level = id === "exhaustion" ? exhaustionOf(target) : 0
    add({ id, name: `${conditionById.get(id)?.name ?? conditionWord(id)}${level ? ` ${level}` : ""}`, kind: "condition", ...(rule?.length ? { rule } : {}) })
  }
  for (const effect of target.turnEffects ?? []) add({ id: effect.id, name: conditionWord(effect.id), kind: "effect" })
  for (const effect of target.spellEffects ?? []) add({ id: effect.spell, name: spellWord(effect.spell), kind: "spell" })
  return marks
}

// The mean of the odds over every way the dice a spell adds to an attack roll can fall (Bless, Bane): the engine's own
// reading of them, thrown each way in turn.
function withRollAdds(
  viewer: InScene,
  spell: boolean,
  odds: (added: number) => { hit: number; critical: number; needs: number }
): { hit: number; critical: number; needs: number; mayFrom?: number; adds?: string[] } {
  const sides: number[] = []
  const names = rollAdds(viewer, "attack-rolls", (size) => (sides.push(size), 1), undefined, { spell }).map((add) => add.from)
  const adds = names.length ? { adds: names } : {}
  const ways = sides.reduce((product, size) => product * size, 1)
  // More dice than anything in the rules adds: read them at their middle.
  if (!sides.length || ways > 4096) {
    const flat = rollAdds(viewer, "attack-rolls", (size) => (size + 1) / 2, undefined, { spell }).reduce((sum, add) => sum + add.amount, 0)
    return { ...odds(Math.round(flat)), ...adds }
  }
  let hit = 0
  let critical = 0
  let needs = 0
  let mayFrom = 20
  for (let way = 0; way < ways; way++) {
    let rest = way
    const fall = sides.map((size) => {
      const face = (rest % size) + 1
      rest = Math.floor(rest / size)
      return face
    })
    const one = odds(rollAdds(viewer, "attack-rolls", () => fall.shift() ?? 1, undefined, { spell }).reduce((sum, add) => sum + add.amount, 0))
    hit += one.hit
    critical += one.critical
    needs = Math.max(needs, one.needs)
    mayFrom = Math.min(mayFrom, one.needs)
  }
  return { hit: hit / ways, critical: critical / ways, needs, ...(mayFrom < needs ? { mayFrom } : {}), ...adds }
}

type Scene = { present: readonly InScene[]; floor?: Floor; lighting?: Lighting }

function attackOdds(viewer: InScene, target: InScene, attack: Attack, scene: Scene): ExamineOdds {
  const made = attackRequirement({ character: viewer, target, attack, ...scene })
  if ("ruling" in made) {
    const barred = { name: attack.name, kind: "attack" as const, barred: made.ruling.name }
    // One only too far away is shown the odds from close enough: the same attack with no floor to measure.
    const feet = scene.floor ? feetBetween(viewer, target) : undefined
    const far = feet !== undefined && attackReach({ distance: feet, reach: attack.reach, range: attack.range }) === "out"
    return far ? { ...attackOdds(viewer, target, attack, { ...scene, floor: undefined }), barred: made.ruling.name } : barred
  }
  const { roll } = made
  const mode = roll.mode ?? "normal"
  const from = criticalFrom(viewer)
  const odds = withRollAdds(viewer, false, (added) => hitOdds({ bonus: roll.modifier + added, armorClass: roll.difficulty, mode, criticalFrom: from }))
  // A hit from within 5 feet on one who is Paralyzed or Unconscious is a Critical Hit.
  const always = criticalWhenHit(target, isNear(viewer, target, attack.kind))
  const cover = roll.attack.cover === "half" ? "Half Cover" : roll.attack.cover === "three-quarters" ? "Three-Quarters Cover" : undefined
  const reasons = [...(roll.reasons ?? []), ...(cover ? [cover] : [])]
  const parts = attackBonusParts(viewer, attack)
  return {
    name: attack.name,
    kind: "attack",
    percent: percentOf(odds.hit),
    critical: percentOf(always ? odds.hit : odds.critical),
    criticalFrom: always ? (odds.mayFrom ?? odds.needs) : from,
    bonus: roll.modifier,
    ...(parts?.length ? { bonusParts: parts } : {}),
    against: roll.difficulty,
    needs: odds.needs,
    ...(odds.mayFrom === undefined ? {} : { mayFrom: odds.mayFrom }),
    ...(odds.adds ? { adds: odds.adds } : {}),
    mode,
    ...(reasons.length ? { reasons } : {}),
  }
}

// A spell out of its range of the target, where both stand on a floor.
const outOfRange = (viewer: InScene, target: InScene, known: KnownSpell): boolean => {
  const feet = feetBetween(viewer, target)
  const range = rangeFeet(known.spell.range)
  return feet !== undefined && range !== undefined && feet > range
}

function spellAttackOdds(viewer: InScene, target: InScene, known: KnownSpell, scene: Scene): ExamineOdds | undefined {
  const { spell } = known
  const casting = spellcastingFor(viewer, spell.id)
  const armorClass = combatStatsOf(target)?.armorClass
  if (!casting || armorClass === undefined) return undefined
  if (outOfRange(viewer, target, known)) return { name: spell.name, kind: "attack", barred: "Out Of Range" }
  const found = [...spellAttackModes(viewer, target, spell, scene.present, scene.lighting), ...attackModesFromSpells(viewer, target)]
  const { picked, typed, barred } = withAdvantageBarred(target, "normal", found)
  const mode = combineModes([picked, ...typed.map((source) => source.mode)])
  const odds = withRollAdds(viewer, true, (added) => hitOdds({ bonus: casting.attackBonus + added, armorClass, mode }))
  const reasons = [...typed.map((source) => source.from), ...(barred ? [barred] : [])]
  const always = criticalWhenHit(target, isNear(viewer, target, spell.attack ?? "ranged"))
  return {
    name: spell.name,
    kind: "attack",
    percent: percentOf(odds.hit),
    critical: percentOf(always ? odds.hit : odds.critical),
    criticalFrom: always ? (odds.mayFrom ?? odds.needs) : 20,
    bonus: casting.attackBonus,
    against: armorClass,
    needs: odds.needs,
    ...(odds.mayFrom === undefined ? {} : { mayFrom: odds.mayFrom }),
    ...(odds.adds ? { adds: odds.adds } : {}),
    mode,
    ...(reasons.length ? { reasons } : {}),
  }
}

function spellSaveOdds(viewer: InScene, target: InScene, known: KnownSpell, scene: Scene): ExamineOdds | undefined {
  const { spell } = known
  const save = spell.saves?.find((entry) => entry.when === "initial")
  const casting = spellcastingFor(viewer, spell.id)
  if (!save || !casting) return undefined
  if (outOfRange(viewer, target, known)) return { name: spell.name, kind: "save", barred: "Out Of Range" }
  const ability: AbilityId = save.ability
  const check: Check = { kind: "save", ability }
  const abilityName = abilityById.get(ability)?.name ?? ability.toUpperCase()
  const dc = typeof save.dc === "number" ? save.dc : casting.saveDc
  // A condition that fails the save outright: Paralyzed against a Dexterity save.
  const failed = saveFailedBy(target, check)
  if (failed) return { name: spell.name, kind: "save", percent: 100, against: dc, ability: abilityName, mode: "normal", reasons: [failed] }
  const found = [...checkModesFrom(target, check, scene.present, scene.lighting), ...saveModesFor(target, check)]
  const mode = combineModes(found.map((source) => source.mode))
  const bonus = checkBonus(target, check) + saveBonusFor(target, check)
  const odds = saveOdds({ dc, bonus, mode })
  return {
    name: spell.name,
    kind: "save",
    percent: percentOf(odds.fail),
    bonus,
    against: dc,
    ability: abilityName,
    needs: odds.needs,
    mode,
    ...(found.length ? { reasons: [...new Set(found.map((source) => source.from))] } : {}),
  }
}

// The best of a list of odds: one that can be done from here over one that cannot, then the likeliest to land.
const best = (odds: readonly ExamineOdds[]): ExamineOdds | undefined => [...odds].sort((a, b) => Number(!!a.barred) - Number(!!b.barred) || (b.percent ?? 0) - (a.percent ?? 0))[0]

/**
 * The odds the hero looking has against the creature: their best weapon from where they stand, and their best cantrip
 * that deals damage, the likelier of the two first. A hero with a weapon is not shown their Unarmed Strike.
 */
function oddsFor(viewer: InScene, target: InScene, scene: Scene): ExamineOdds[] {
  const attacks = attacksOf(viewer)
  const armed = attacks.filter((attack) => attack.id !== UNARMED_STRIKE)
  const weapon = best((armed.length ? armed : attacks).map((attack) => attackOdds(viewer, target, attack, scene)))
  const cantrips = viewer.sheet ? spellsOf(viewer).filter((known) => known.cantrip && known.spell.damage?.length) : []
  const spell = best(cantrips.flatMap((known) => (known.spell.attack ? (spellAttackOdds(viewer, target, known, scene) ?? []) : (spellSaveOdds(viewer, target, known, scene) ?? []))))
  const both = [weapon, spell].filter((odds): odds is ExamineOdds => !!odds)
  const first = best(both)
  return first ? [first, ...both.filter((odds) => odds !== first)] : []
}

// A floor with nothing on it, for a scene whose floor the caller does not hold: distances and the creatures in the
// way are still read, and walls are not.
const OPEN: Floor = { solids: [], doors: [] }

/**
 * A creature examined. `viewer` is the hero whose odds are wanted, most often the one whose turn it is. They get none
 * against themselves, an ally, a bystander, or one already down. With no `floor`, where both stand somewhere, reach,
 * range and the creatures between them still count, and the cover of walls does not: the roll itself counts it.
 */
export function examineOf(args: { target: InScene; viewer?: InScene; present: readonly InScene[]; floor?: Floor; lighting?: Lighting }): Examine {
  const { target, viewer } = args
  const feet = viewer && viewer.id !== target.id ? feetBetween(viewer, target) : undefined
  const floor = args.floor ?? (feet !== undefined ? OPEN : undefined)
  const stats = combatStatsOf(target)
  // The kind of creature is said only of one whose stat block is named, or whose shape a spell changed: an NPC with
  // neither fights as a Commoner, and is whoever the story says they are.
  const monster = !target.sheet && target.type === "npc" && (target.statBlock || target.shape) ? blockOf(target) : undefined
  const defenses = defensesAgainst(target, viewer)
  const fights = !!viewer && !!stats && viewer.id !== target.id && !isDead(viewer) && !isDown(viewer) && attackable(viewer, target)
  const difficultyNotes = difficultyExamineLines(target, { monster })
  return {
    ...(stats ? { armorClass: stats.armorClass, armorFrom: stats.from } : {}),
    ...(monster ? { creature: `${target.size ?? monster.size[0]} ${titled(monster.type)}` } : {}),
    immunities: typeNames(defenses.immunities),
    resistances: typeNames(defenses.resistances),
    vulnerabilities: typeNames(defenses.vulnerabilities),
    marks: marksOf(target),
    ...(feet !== undefined ? { feet: Math.round(feet) } : {}),
    odds: fights && viewer ? oddsFor(viewer, target, { present: args.present, floor, lighting: args.lighting }) : [],
    ...(difficultyNotes.length ? { difficultyNotes } : {}),
  }
}
