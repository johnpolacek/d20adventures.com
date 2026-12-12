import type { AbilityId, ConditionId, DamageTypeId, Size } from "@d20/srd"
import type { Area, Monster, MonsterFeature } from "@d20/srd/schema/monsters"
import { isDead } from "../utils/turn-actors"
import { actionId, type DamagePart, damageTaken, defensesOf, rollDamage } from "./attack"
import { blockOf } from "./blocks"
import type { BonusAction, BonusActionRule } from "./class-rules"
import type { ConditionSpan } from "./condition-entry"
import { conditionName, hasCondition, withCondition, withoutCondition } from "./conditions"
import { afterHarm, type DeathRules, enduredWords, type Fate, wardedWords, withDamage } from "./death"
import { adjustSaveDcForDifficulty, type DifficultyMode } from "./difficulty"
import { shovedTo } from "./floor-areas"
import type { ConditionChange, Harm } from "./harm"
import { hitPointsOf } from "./hit-points"
import { noLargerThan } from "./hit-riders"
import { legendaryResistanceWords, withLegendaryResistanceSpent } from "./legendary-resistance"
import { hasImmune24h, removeTurnEffects, upsertTurnEffect } from "./monster-effects"
import { typesTaken } from "./monster-traits"
import { damageOnSave, rescueWords, withRescueSpent } from "./save-rules"
import { shapeOf } from "./shape"
import { areEnemies } from "./sides"
import { coverBonus, type Floor, moveToward, type Point, sizeOf } from "./space"
import { applySpellDamageReduction } from "./spell-effects"
import { type Cast, type Castee, rollSave, type SaveRoll, spellById } from "./spells"
import { creatureTypeOf } from "./spell-mechanics/enchantments"
import { applySpecialSaveOutcome, type BlockSpecial, executeSpecialBlockAction, readSpecialBlockAction, type SpecialBlockAction } from "./stat-block-specials"
import type { TurnEffect } from "./turn-effect"

/**
 * What a stat block gives its creature beyond its attacks and its Spellcasting, read off the block: the Bonus Actions
 * that take an action of a turn (Cunning Action, Nimble Escape), and the actions that are no attack roll but a save
 * (a breath weapon), with an area or one target, a Recharge or uses a day. The stat block is an NPC's own, or the
 * Beast's a hero holds with Wild Shape: "Your game statistics are replaced by the Beast's stat block" (SRD 5.2.1, p. 42),
 * and its actions and Bonus Actions are among them.
 *
 * The data types an action's save, its DC, its area, its damage and its conditions, and every number is taken from
 * there. Its text is read too, by a strict reader that leaves an action unread, with the reason, when any word is left
 * over: how far one target may be, how long a condition lasts, and that nothing else rides the action. A Bonus Action
 * that casts spells is the block's spells (./spells `spellsOf`), and one that takes actions is read from its words.
 *
 * Uses are kept in the character's `featureUses`, under the feature's printed name. "Recharge 5–6" is one use, spent
 * when used and restored on a d6 roll of 5 or 6 as each of the creature's turns starts (`recharged`). "2/Day" is two,
 * restored by a Long Rest (./rest).
 */

/** The actions of a turn a stat block's Bonus Action may take. */
export const BONUS_TAKES = ["dash", "disengage", "hide"] as const
export type BonusTake = (typeof BONUS_TAKES)[number]

/** A Bonus Action of a stat block, as read: the actions it takes, the spells it casts, a save action, or a specialized monster Bonus Action. */
export type BlockBonus =
  | { feature: MonsterFeature; takes: BonusTake[]; both?: true; needsDimOrDark?: true }
  | { feature: MonsterFeature; casts: string[] }
  | { feature: MonsterFeature; saveAction: BlockAction }
  | { feature: MonsterFeature; teleport: number; note?: string }
  | { feature: MonsterFeature; jump: number }
  | { feature: MonsterFeature; shapeShift: { forms: string[]; vampire?: true } }
  | { feature: MonsterFeature; charge: { half?: true; swim?: true; burrow?: true } }
  | { feature: MonsterFeature; rampage: { attack: string } }
  | { feature: MonsterFeature; reel: { feet: number; range: number } }
  | { feature: MonsterFeature; warCry: { thpDice: string } }
  | { feature: MonsterFeature; swoop: true }
  | { feature: MonsterFeature; prowl: true }
  | { feature: MonsterFeature; bubbleDash: true }
  | { feature: MonsterFeature; toggleEffect: { effectId: string; onFact: string; offFact: string; note: string } }
  | { feature: MonsterFeature; vanish: true }

/** One of a stat block's actions that is a save or special ability, as read. */
export type BlockAction = {
  /** Its id on the read's menu: the name in lower case with dashes, "poison-breath". */
  id: string
  name: string
  ability?: AbilityId
  dc?: number
  /** Where it falls: an area of the creature's own (a Cone, a Line, an Emanation), or an area or one creature at a range. */
  area?: Area
  /** Only enemies are affected by the area (Planetar's Holy Burst, Rakshasa's Baleful Command). */
  selective?: true
  /** Target must be able to see the actor (Doppelganger's Unsettling Visage, Ghost's Horrific Visage). */
  requiresSight?: true
  /** Creature types that are excluded or automatically succeed (Lich's Disrupt Life on Undead, Vrock's Stunning Screech on Demons). */
  exemptTypes?: string[]
  /** Only these creature types are eligible targets (Harpy Luring Song on Humanoid/Giant, Ghost Possession on Humanoid). */
  onlyTypes?: string[]
  /** How far from the creature its one target, or its area's centre, may be, in feet. */
  range?: number
  /** Target must be this size or smaller (Constrictor Snake's Constrict, Bugbear Stalker's Quick Grapple). */
  maxSize?: Size
  /** Target must currently be Grappled by the actor (Glabrezu's Pummel, Otyugh's Tentacle Slam). */
  grappledByActor?: true
  /** Target is in the actor's own space or destination space (Air Elemental Whirlwind, Bulette Deadly Leap). */
  inSpace?: true
  /** Affects multiple targets even without a printed Area (Bulette Deadly Leap, Kraken Fling). */
  multiTarget?: true
  /** Target must currently have this condition (Elephant/Gorgon/Mammoth's Trample on a Prone target). */
  targetCondition?: ConditionId
  /** The damage a failed save takes, rolled once for all. */
  damage: DamagePart[]
  /** Half of it on a success. Otherwise a success takes none. */
  half: boolean
  /** Forced push straight away from the actor on a failed save, in feet (Bronze Dragons' Repulsion Breath, Air Elemental Whirlwind). */
  push?: number
  /** Forced push straight away from the actor on a successful save, in feet (Bulette's Deadly Leap). */
  successPush?: number
  /** Forced pull straight toward the actor on a failed save, in feet (Chain Devil's Conjure Infernal Chain). */
  pull?: { feet: number; maxSize?: Size }
  /** Leap distance before the save (Bulette's Deadly Leap). */
  leapBefore?: number
  /** Throw distance for a Grappled creature before the save (Kraken's Fling). */
  throwRange?: number
  /** The conditions a failed save gives, each with how long it lasts. */
  conditions: {
    condition: ConditionId
    span?: ConditionSpan
    lasts: "target" | "source" | "until-source" | "own"
    escapeDc?: number
    maxSize?: Size
    whileGrappled?: true
  }[]
  /** "Recharge 5–6": the d6 rolls that restore its one use. */
  recharge?: { min: number; max: number }
  /** Uses a day, or until a rest. */
  uses?: number
  /** Specialized SRD 5.2.1 mechanic beyond simple save + damage + condition. */
  special?: BlockSpecial
  /** Human-readable one-line summary for GM prompts when specialized. */
  summary?: string
}

/** A stat block's action read, or why it is not. None for an attack, a Multiattack or Spellcasting, which are read elsewhere. */
export type ActionRead = BlockAction | { unread: string } | undefined

const ABILITY_WORDS: Record<string, AbilityId> = { Strength: "str", Dexterity: "dex", Constitution: "con", Intelligence: "int", Wisdom: "wis", Charisma: "cha" }
// The creature as its text names it: "the dragon", "the bandit", "the spy".
const SUBJECT = "[Tt]he [a-z][a-z' -]*?"
const TAKES_WORDS: Record<string, BonusTake> = { Dash: "dash", Disengage: "disengage", Hide: "hide" }

/** A stat block's Bonus Action, read from its words, or why it is not. */
export function readBlockBonus(feature: MonsterFeature): BlockBonus | { unread: string } {
  const text = feature.text.replace(/[’‘]/g, "'")
  const spells = feature.spellcasting?.spells
  if (spells?.length) {
    if (feature.spellcasting?.appliesWhen) return { unread: "a casting gated by words" }
    return { feature, casts: spells.map((spell) => spell.id) }
  }
  if (feature.saves && !feature.attack) {
    const parsed = readBlockAction(feature)
    if (parsed && !("unread" in parsed)) return { feature, saveAction: parsed }
    return { unread: "a Bonus Action with a save, an attack or damage" }
  }
  if (feature.saves || feature.attack || feature.damage) return { unread: "a Bonus Action with a save, an attack or damage" }
  const teleportMatch = new RegExp(`^${SUBJECT} teleports(?: itself or a willing demon within 10 feet of itself)? up to (\\d+) feet to an unoccupied space (?:it|${SUBJECT.replace("[Tt]", "t")}) can see\\.$`).exec(text)
  if (teleportMatch) return { feature, teleport: Number(teleportMatch[1]) }
  const treeStride = /^If within 5 feet of a Large or bigger tree, the dryad teleports to an unoccupied space within 5 feet of a second Large or bigger tree that is within (\d+) feet of the previous tree\.$/.exec(text)
  if (treeStride) return { feature, teleport: Number(treeStride[1]), note: "Requires a Large or bigger tree within 5 feet at origin and destination." }
  const jumpMatch = new RegExp(`^${SUBJECT} jumps up to (\\d+) feet by spending 10 feet of movement\\.$`).exec(text)
  if (jumpMatch) return { feature, jump: Number(jumpMatch[1]) }
  if (feature.name === "Shape-Shift" && /shape-shifts/i.test(text)) {
    const forms: string[] = []
    for (const word of ["bat", "mist", "humanoid", "object", "hybrid", "bear", "boar", "rat", "tiger", "wolf"]) {
      if (new RegExp(`\\b${word}\\b`, "i").test(text)) forms.push(word)
    }
    return { feature, shapeShift: { forms: forms.length ? forms : ["alternate"], ...(text.includes("sunlight or running water") ? { vampire: true as const } : {}) } }
  }
  const reelMatch = /^The ettercap pulls one creature within (\d+) feet of itself that is Restrained by its Web Strand up to (\d+) feet straight toward itself\.$/.exec(text)
  if (reelMatch) return { feature, reel: { range: Number(reelMatch[1]), feet: Number(reelMatch[2]) } }
  const warCryMatch = /^The giant or one creature of its choice that can see or hear it gains \d+ \((\d+d\d+(?: [+-] \d+)?)\) Temporary Hit Points and has Advantage on attack rolls until the start of the giant's next turn\.$/.exec(text)
  if (warCryMatch) return { feature, warCry: { thpDice: warCryMatch[1] } }
  const rampageMatch = /^Immediately after dealing damage to a creature that (?:was|is) already Bloodied, the [a-z]+ (?:can move|moves) up to half its Speed, and it makes one ([A-Z][a-z]+) attack\.$/.exec(text)
  if (rampageMatch) return { feature, rampage: { attack: actionId(rampageMatch[1]) } }
  if (/^While underwater, the seahorse moves up to half its Swim Speed without provoking Opportunity Attacks\.$/.test(text)) {
    return { feature, bubbleDash: true }
  }
  if (/^The magmin sets itself ablaze or extinguishes its flames\./.test(text)) {
    return {
      feature,
      toggleEffect: {
        effectId: "ignited-illumination",
        onFact: "sets itself ablaze (10-ft Bright Light + 10-ft Dim Light)",
        offFact: "extinguishes its flames",
        note: "Toggles Bright Light (10 ft) and Dim Light (+10 ft).",
      },
    }
  }
  if (/^The spider teleports from the Material Plane to the Ethereal Plane or vice versa\.$/.test(text)) {
    return {
      feature,
      toggleEffect: {
        effectId: "ethereal",
        onFact: "shifts from the Material Plane to the Ethereal Plane",
        offFact: "returns from the Ethereal Plane to the Material Plane",
        note: "Teleports between the Material Plane and the Ethereal Plane.",
      },
    }
  }
  if (/^If the roc has a creature Grappled, the roc flies up to half its Fly Speed without provoking Opportunity Attacks and drops that creature\.$/.test(text)) {
    return { feature, swoop: true }
  }
  if (/^The sahuagin swims up to its Swim Speed straight toward an enemy it can see\.$/.test(text)) {
    return { feature, charge: { swim: true } }
  }
  if (/^The troll moves up to half its Speed straight toward an enemy it can see\.$/.test(text)) {
    return { feature, charge: { half: true } }
  }
  if (/^The xorn moves up to its Speed or Burrow Speed straight toward an enemy it can sense\.$/.test(text)) {
    return { feature, charge: { burrow: true } }
  }
  if (/^While in Dim Light or Darkness, the shadow takes the Hide action\.$/.test(text)) {
    return { feature, takes: ["hide"], needsDimOrDark: true }
  }
  if (/^The weretiger moves up to its Speed without provoking Opportunity Attacks\. At the end of this movement, the weretiger can take the Hide action\.$/.test(text)) {
    return { feature, prowl: true }
  }
  if (/^The wisp and its light have the Invisible condition until the wisp's Concentration ends on this effect/.test(text)) {
    return { feature, vanish: true }
  }
  const bothTaken = new RegExp(`^${SUBJECT} takes the (Dash|Disengage|Hide) and (Dash|Disengage|Hide) actions\\.$`).exec(text)
  if (bothTaken) {
    return { feature, takes: [TAKES_WORDS[bothTaken[1]], TAKES_WORDS[bothTaken[2]]], both: true }
  }
  const taken = new RegExp(`^${SUBJECT} takes the (Dash|Disengage|Hide)((?:(?:,? or |, )(?:Dash|Disengage|Hide))*) action\\.$`).exec(text)
  if (!taken) return { unread: "a Bonus Action that takes no action of a turn" }
  const names = [taken[1], ...taken[2].split(/,? or |, /).filter(Boolean)]
  return { feature, takes: names.map((name) => TAKES_WORDS[name]) }
}

// "until the end of its next turn", "until the end of the dragon’s next turn", "until the start of the ghost’s next turn", or "for 1 minute".
const SPAN = `(?: (?:until the (end|start) of (its|${SUBJECT}[’']s) next turn|(for 1 minute)))?`
const COND_WORD = "([A-Z][a-z]+)"
const CONDITION = `the target has the ${COND_WORD}(?: and ${COND_WORD})? conditions?(?: \\(escape DC (\\d+)\\))?${SPAN}`
const SIZE_WORD = "(Tiny|Small|Medium|Large|Huge|Gargantuan)"
const EXEMPT_SINGULAR: Record<string, string> = {
  undead: "undead",
  construct: "construct",
  fiend: "fiend",
  fey: "fey",
  celestial: "celestial",
  aberration: "aberration",
  elemental: "elemental",
  dragon: "dragon",
  demons: "fiend",
  devils: "fiend",
  fiends: "fiend",
  constructs: "construct",
  celestials: "celestial",
}

/**
 * One of a stat block's actions, read. An action that is a save is read when its words are only these, with the
 * numbers the data types:
 *
 * "<Ability> Saving Throw: DC <n>, <who>. Failure: <damage>, and the target has the <condition> condition until …. Success: Half damage."
 *
 * <who> is "each creature in a 15-foot Cone", "in a 30-foot-long, 5-foot-wide Line", "in a 10-foot Emanation
 * originating from the …", "in a 10-foot-radius Sphere centered on a point within 30 feet", or "one creature (the …
 * can see) within 60 feet". The damage and the condition may each stand alone. A word left over leaves it unread.
 */
export function readBlockAction(feature: MonsterFeature): ActionRead {
  if (feature.attack || feature.name === "Multiattack" || feature.spellcasting) return undefined
  const standard = readStandardBlockAction(feature)
  if (standard && !("unread" in standard)) return standard
  const special = readSpecialBlockAction(feature)
  if (special) return special
  return standard
}

function readStandardBlockAction(feature: MonsterFeature): ActionRead {
  if (!feature.saves) return { unread: "no save and no attack" }
  if (feature.saves.length > 1) return { unread: "more than one save" }
  if (feature.note) return { unread: "a note on its use" }
  const [save] = feature.saves
  if (save.appliesWhen || save.alsoSelf || save.oncePerTurn || save.failureBy || save.firstFailure || save.failureOrSuccess || save.label) return { unread: "a save with stages, gates or a margin" }
  const damage = feature.damage ?? []
  if (damage.some((part) => part.on !== "failure" || part.save !== 0 || !part.type || part.timing || part.appliesWhen || part.unless || part.self || part.label || part.alternativeTo !== undefined))
    return { unread: "damage that is not dealt on the failed save alone" }
  const linked = feature.conditions ?? []
  const allowedConditionWhen = (when: string | undefined) =>
    !when || when === "until the grapple ends" || new RegExp(`^If the target is a ${SIZE_WORD} or smaller creature$`).test(when)
  if (linked.some((link) => link.on !== "failure" || link.save !== 0 || !allowedConditionWhen(link.appliesWhen) || link.unless || link.self || link.label || link.insteadOfDamage))
    return { unread: "a condition that is not given on the failed save alone" }
  let uses: number | undefined
  if (feature.uses) {
    if (typeof feature.uses.count !== "number" || feature.uses.countInLair || (feature.uses.recharge !== "long-rest" && feature.uses.recharge !== "short-or-long-rest"))
      return { unread: "uses the engine does not count" }
    uses = feature.uses.count
  }

  // Optional setup sentence before the Saving Throw (Boulder Toss, Conjure Infernal Chain, Deadly Leap, Fling).
  let body = feature.text
  let preambleRange: number | undefined
  let leapBefore: number | undefined
  let throwRange: number | undefined
  let throwMaxSize: Size | undefined
  const hurl = new RegExp(`^${SUBJECT} hurls a boulder at a point it can see within (\\d+) feet\\.\\s+`).exec(body)
  if (hurl) {
    preambleRange = Number(hurl[1])
    body = body.slice(hurl[0].length)
  }
  const conjureChain = new RegExp(`^${SUBJECT} conjures a fiery chain to bind a creature\\.\\s+`).exec(body)
  if (conjureChain) {
    body = body.slice(conjureChain[0].length)
  }
  const deadlyLeap = new RegExp(`^${SUBJECT} spends 5 feet of movement to jump to a space within (\\d+) feet that contains one or more ${SIZE_WORD} or smaller creatures\\.\\s+`).exec(body)
  if (deadlyLeap) {
    leapBefore = Number(deadlyLeap[1])
    body = body.slice(deadlyLeap[0].length)
  }
  const fling = new RegExp(`^${SUBJECT} throws a ${SIZE_WORD} or smaller creature Grappled by it to a space it can see within (\\d+) feet of itself that isn[’']t in the air\\.\\s+`).exec(body)
  if (fling) {
    throwMaxSize = fling[1] as Size
    throwRange = Number(fling[2])
    body = body.slice(fling[0].length)
  }

  const sentence =
    /^(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) Saving Throw: DC (\d+), (.+?)\. Failure: (.+?)(?: Success: (Half damage(?: only)?|Half damage, and the target is pushed (\d+) feet straight away from [^.]+|The chain disappears)\.)?$/.exec(
      body
    )
  if (!sentence) return { unread: "words beyond a save, its failure and its success" }
  const [, abilityWord, dcWord, who, failure, success, successPushWord] = sentence
  const successPush = successPushWord ? Number(successPushWord) : undefined
  const hasHalfSuccess = !!success && success.startsWith("Half damage")
  if (ABILITY_WORDS[abilityWord] !== save.ability || Number(dcWord) !== save.dc) return { unread: "the words and the data disagree on the save" }
  if (hasHalfSuccess !== !!save.halfOnSuccess) return { unread: "the words and the data disagree on a success" }
  if (save.success && !success) return { unread: "a success that does more than halve the damage" }

  // Who makes the save.
  const area = feature.area
  let range: number | undefined = preambleRange
  let selective: true | undefined
  let requiresSight: true | undefined
  let exemptTypes: string[] | undefined
  let maxSize: Size | undefined = throwMaxSize
  let grappledByActor: true | undefined
  let inSpace: true | undefined
  let multiTarget: true | undefined
  let targetCondition: ConditionId | undefined
  let cleanWho = who
  const autoExempt = /\s+\((undead|demons|devils|fiends|constructs|celestials) succeed automatically\)$/i.exec(cleanWho)
  if (autoExempt) {
    const mapped = EXEMPT_SINGULAR[autoExempt[1].toLowerCase()]
    if (mapped) exemptTypes = [mapped]
    cleanWho = cleanWho.slice(0, autoExempt.index)
  }
  const sightSuffix = new RegExp(` that can see (?:it|${SUBJECT.replace("[Tt]", "t")})$`).exec(cleanWho)
  if (sightSuffix) {
    requiresSight = true
    cleanWho = cleanWho.slice(0, sightSuffix.index)
  }
  const notTypeClause = / that isn[’']t an? (Undead|Construct|Fiend|Fey|Celestial|Aberration|Elemental|Dragon)(?= in an? )/.exec(cleanWho)
  if (notTypeClause) {
    const mapped = EXEMPT_SINGULAR[notTypeClause[1].toLowerCase()]
    if (mapped) exemptTypes = [...(exemptTypes ?? []), mapped]
    cleanWho = cleanWho.replace(notTypeClause[0], "")
  }
  const whoPrefix = "each (creature|enemy)(?: and each object that isn[’']t being worn or carried)?"
  const sizes = {
    cone: new RegExp(`^${whoPrefix} in an? (\\d+)-foot Cone$`),
    line: new RegExp(`^${whoPrefix} in an? (\\d+)-foot-long, (\\d+)-foot-wide Line$`),
    emanation: new RegExp(`^${whoPrefix} in an? (\\d+)-foot Emanation originating from ${SUBJECT}$`),
    sphere: new RegExp(`^${whoPrefix} in an? (\\d+)-foot-radius Sphere centered on (?:a point(?: ${SUBJECT.replace("[Tt]", "t")} can see)? within (\\d+) feet|that point)$`),
    cylinder: new RegExp(`^${whoPrefix} in an? (\\d+)-foot-radius, (\\d+)-foot-high Cylinder originating from a point(?: ${SUBJECT.replace("[Tt]", "t")} can see)? within (\\d+) feet$`),
  }
  if (area) {
    if (area.shape === "cube") return { unread: "an area the engine does not measure" }
    const shaped = sizes[area.shape].exec(cleanWho)
    if (!shaped || Number(shaped[2]) !== area.size) return { unread: "who makes the save, in words the reader does not know" }
    if (area.shape === "line" && Number(shaped[3]) !== area.width) return { unread: "who makes the save, in words the reader does not know" }
    if (area.shape === "cylinder" && area.height !== undefined && Number(shaped[3]) !== area.height) return { unread: "who makes the save, in words the reader does not know" }
    if (shaped[1] === "enemy" || area.selective) selective = true
    if (area.shape === "sphere" && shaped[3]) range = Number(shaped[3])
    if (area.shape === "cylinder") range = Number(shaped[4])
  } else {
    const grappled = new RegExp(`^(?:one|each) creature Grappled by ${SUBJECT.replace("[Tt]", "t")}$`).exec(cleanWho)
    const proneTarget = /^one creature within (\d+) feet that has the Prone condition$/.exec(cleanWho)
    const inSpaceSized = new RegExp(`^one ${SIZE_WORD} or smaller creature in ${SUBJECT.replace("[Tt]", "t")}[’']s space$`).exec(cleanWho)
    const inDestSpace = new RegExp(`^each creature in ${SUBJECT.replace("[Tt]", "t")}[’']s destination space$`).exec(cleanWho)
    const thrownAndDest = /^the creature thrown and each creature in the destination space$/.exec(cleanWho)
    const sized = new RegExp(`^one ${SIZE_WORD} or smaller creature(?: ${SUBJECT.replace("[Tt]", "t")} can see)? within (\\d+) feet$`).exec(cleanWho)
    const one =
      new RegExp(`^one creature(?: ${SUBJECT.replace("[Tt]", "t")} can see)? within (\\d+) feet$`).exec(cleanWho) ??
      new RegExp(`^one creature within (\\d+) feet that ${SUBJECT.replace("[Tt]", "t")} can see$`).exec(cleanWho)
    if (grappled) {
      grappledByActor = true
    } else if (proneTarget) {
      range = Number(proneTarget[1])
      targetCondition = "prone"
    } else if (inSpaceSized) {
      maxSize = inSpaceSized[1] as Size
      inSpace = true
      range = 5
    } else if (inDestSpace && leapBefore !== undefined) {
      inSpace = true
      multiTarget = true
      range = leapBefore
    } else if (thrownAndDest && throwRange !== undefined) {
      multiTarget = true
      range = throwRange
    } else if (sized) {
      maxSize = sized[1] as Size
      range = Number(sized[2])
    } else if (one) {
      range = Number(one[1])
    } else {
      return { unread: "who makes the save, in words the reader does not know" }
    }
  }

  // What a failure does: 1–2 damage rolls, a condition (or two), push (+ optional prone), constrict, size-gated prone, chain pull, etc.
  if (damage.length > 2) return { unread: "more than two damage rolls" }
  const singleDamageWords = "(\\d+) \\((\\d+d\\d+(?: [+-] \\d+)?)\\) ([A-Z][a-z]+) damage"
  const damageWords = `${singleDamageWords}(?: plus ${singleDamageWords})?`
  const pushClause = `the target is pushed up to (\\d+) feet straight away from ${SUBJECT.replace("[Tt]", "t")}( and has the Prone condition)?`
  const pushOnly = new RegExp(`^${pushClause.replace("the target", "The target")}\\.$`).exec(failure)
  const damagePush = new RegExp(`^${damageWords}, and ${pushClause}\\.$`).exec(failure)
  const constrictMatch = new RegExp(
    `^${damageWords}\\. The target has the Grappled condition \\(escape DC (\\d+)\\), and it has the Restrained condition until the grapple ends\\.$`
  ).exec(failure)
  const sizedProneMatch = new RegExp(`^${damageWords}\\. If the target is a ${SIZE_WORD} or smaller creature, it has the Prone condition\\.$`).exec(failure)
  const chainPullMatch = new RegExp(
    `^${damageWords}, and the target has the Restrained condition until the end of ${SUBJECT.replace("[Tt]", "t")}[’']s next turn, at which point the chain disappears\\. If the target is ${SIZE_WORD} or smaller, ${SUBJECT.replace("[Tt]", "t")} moves the target up to (\\d+) feet straight toward itself\\.$`
  ).exec(failure)
  let push: number | undefined
  let pull: { feet: number; maxSize?: Size } | undefined
  const conditions: BlockAction["conditions"] = []
  const verifyDamage = (words: RegExpExecArray): string | undefined => {
    const parsed: { avg: number; dice: string; type: string }[] = [{ avg: Number(words[1]), dice: words[2], type: words[3].toLowerCase() }]
    if (words[4]) parsed.push({ avg: Number(words[4]), dice: words[5], type: words[6].toLowerCase() })
    if (parsed.length !== damage.length) return "the words and the data disagree on the damage"
    for (let i = 0; i < parsed.length; i++) {
      if (parsed[i].dice !== damage[i].dice || parsed[i].type !== damage[i].type || parsed[i].avg !== damage[i].average) return "the words and the data disagree on the damage"
    }
    return undefined
  }
  if (pushOnly) {
    if (damage.length > 0) return { unread: "the words and the data disagree on the failure" }
    const hasProne = !!pushOnly[2]
    if (hasProne ? linked.length !== 1 || linked[0].condition !== "prone" : linked.length !== 0) return { unread: "the words and the data disagree on the failure" }
    push = Number(pushOnly[1])
    if (hasProne) conditions.push({ condition: "prone", lasts: "own" })
  } else if (damagePush) {
    const bad = verifyDamage(damagePush)
    if (bad) return { unread: bad }
    const hasProne = !!damagePush[8]
    if (hasProne ? linked.length !== 1 || linked[0].condition !== "prone" : linked.length !== 0) return { unread: "the words and the data disagree on the failure" }
    push = Number(damagePush[7])
    if (hasProne) conditions.push({ condition: "prone", lasts: "own" })
  } else if (constrictMatch) {
    const bad = verifyDamage(constrictMatch)
    if (bad) return { unread: bad }
    const escapeDc = Number(constrictMatch[7])
    if (linked.length !== 2 || linked[0].condition !== "grappled" || linked[1].condition !== "restrained") return { unread: "the words and the data disagree on the failure" }
    conditions.push({ condition: "grappled", lasts: "own", escapeDc }, { condition: "restrained", lasts: "own", whileGrappled: true })
  } else if (sizedProneMatch) {
    const bad = verifyDamage(sizedProneMatch)
    if (bad) return { unread: bad }
    if (linked.length !== 1 || linked[0].condition !== "prone") return { unread: "the words and the data disagree on the failure" }
    conditions.push({ condition: "prone", lasts: "own", maxSize: sizedProneMatch[7] as Size })
  } else if (chainPullMatch) {
    const bad = verifyDamage(chainPullMatch)
    if (bad) return { unread: bad }
    if (linked.length !== 1 || linked[0].condition !== "restrained") return { unread: "the words and the data disagree on the failure" }
    conditions.push({ condition: "restrained", span: "turn", lasts: "source" })
    pull = { feet: Number(chainPullMatch[8]), maxSize: chainPullMatch[7] as Size }
  } else {
    const shapes: { pattern: RegExp; damage: boolean; condition: boolean }[] = [
      { pattern: new RegExp(`^${damageWords}\\.$`), damage: true, condition: false },
      { pattern: new RegExp(`^${damageWords}, and ${CONDITION}\\.$`), damage: true, condition: true },
      { pattern: new RegExp(`^${CONDITION.replace("the target", "The target")}\\.$`), damage: false, condition: true },
    ]
    const shape = shapes.find((entry) => entry.pattern.test(failure))
    if (!shape) return { unread: "a failure the reader does not know" }
    const words = shape.pattern.exec(failure) as RegExpExecArray
    if (shape.damage !== (damage.length > 0)) return { unread: "the words and the data disagree on the failure" }
    if (shape.damage) {
      const bad = verifyDamage(words)
      if (bad) return { unread: bad }
    }
    if (shape.condition) {
      const at = shape.damage ? 7 : 1
      const [named1, named2, escapeWord, edge, whose, forMinute] = [words[at], words[at + 1], words[at + 2], words[at + 3], words[at + 4], words[at + 5]]
      const parsedNames = [named1, named2].filter(Boolean).map((w) => w.toLowerCase())
      if (parsedNames.length !== linked.length) return { unread: "the words and the data disagree on the failure" }
      for (let i = 0; i < parsedNames.length; i++) {
        const link = linked[i]
        if (parsedNames[i] !== link.condition) return { unread: "the words and the data disagree on the condition" }
        const escapeDc = escapeWord ? Number(escapeWord) : undefined
        // With no end in the words, only Prone or Grappled (escape DC N) or "for 1 minute" which the engine keeps.
        if (!edge && !forMinute && link.condition !== "prone" && !(link.condition === "grappled" && escapeDc !== undefined)) return { unread: "a condition with no end the engine keeps" }
        const lasts = forMinute ? "own" : !edge ? "own" : whose === "its" ? (edge === "end" ? "target" : undefined) : edge === "end" ? "source" : "until-source"
        if (!lasts) return { unread: "a condition that ends as its bearer's turn starts" }
        conditions.push({
          condition: link.condition,
          ...(forMinute ? { span: "minute" as const } : edge ? { span: "turn" as const } : {}),
          lasts,
          ...(escapeDc !== undefined ? { escapeDc } : {}),
        })
      }
    } else if (linked.length !== 0) {
      return { unread: "the words and the data disagree on the failure" }
    }
  }
  return {
    id: actionId(feature.name),
    name: feature.name,
    ability: save.ability,
    dc: save.dc,
    ...(area ? { area } : {}),
    ...(selective ? { selective } : {}),
    ...(requiresSight ? { requiresSight } : {}),
    ...(exemptTypes?.length ? { exemptTypes } : {}),
    ...(range !== undefined ? { range } : {}),
    ...(maxSize ? { maxSize } : {}),
    ...(grappledByActor ? { grappledByActor } : {}),
    ...(inSpace ? { inSpace } : {}),
    ...(multiTarget ? { multiTarget } : {}),
    ...(targetCondition ? { targetCondition } : {}),
    damage: damage.flatMap((part) => (part.dice ? [{ dice: part.dice, type: part.type as DamageTypeId }] : [])),
    half: !!save.halfOnSuccess,
    ...(push !== undefined ? { push } : {}),
    ...(successPush !== undefined ? { successPush } : {}),
    ...(pull ? { pull } : {}),
    ...(leapBefore !== undefined ? { leapBefore } : {}),
    ...(throwRange !== undefined ? { throwRange } : {}),
    conditions,
    ...(feature.rechargeRoll ? { recharge: feature.rechargeRoll } : {}),
    ...(uses ? { uses } : {}),
  }
}

type Blocked = {
  type?: string
  sheet?: unknown
  statBlock?: string
  shape?: { form: string; hours: number }
  hitPoints?: number
  healthPercent?: number
  dead?: true
  conditions?: readonly { id: string }[]
}

/** The stat block a character acts by: the Beast's a hero holds, or an NPC's own. A hero in their own shape has none. */
export function statBlockOf(character: Blocked): Monster | undefined {
  const shape = shapeOf(character as Parameters<typeof shapeOf>[0])
  if (shape) return shape
  if (character.sheet || character.type !== "npc") return undefined
  return blockOf(character)
}

type Using = Blocked & { featureUses?: Record<string, number> }

/** A save action with what is left of its uses: none spent and none to come back for one with a Recharge. */
export type ReadyAction = BlockAction & { left?: number }

/** The save actions a character's stat block gives it that it can take now: a Recharge not spent, a use a day left. */
export function blockActionsOf(character: Using): ReadyAction[] {
  const monster = statBlockOf(character)
  return (monster?.actions ?? []).flatMap((feature): ReadyAction[] => {
    const read = readBlockAction(feature)
    if (!read || "unread" in read) return []
    const used = character.featureUses?.[read.name] ?? 0
    if (read.recharge) return used > 0 ? [] : [read]
    if (read.uses) return used >= read.uses ? [] : [{ ...read, left: read.uses - used }]
    return [read]
  })
}

/** A stat block's Bonus Actions (Dash/Disengage/Hide, Dash+Disengage, or save Bonus Actions like Trample and Quick Grapple), as the read's menu offers them, each with its rule. */
export function blockBonusActions(character: Using): { action: BonusAction; rule: BonusActionRule }[] {
  const monster = statBlockOf(character)
  return (monster?.bonusActions ?? []).flatMap((feature): { action: BonusAction; rule: BonusActionRule }[] => {
    const read = readBlockBonus(feature)
    if ("saveAction" in read) {
      const saveAction = read.saveAction
      const used = character.featureUses?.[saveAction.name] ?? 0
      if (saveAction.recharge && used > 0) return []
      const left = saveAction.uses ? Math.max(0, saveAction.uses - used) : undefined
      if (left === 0) return []
      const id = saveAction.id
      const rule: BonusActionRule = {
        id,
        feature: feature.name,
        name: feature.name,
        targeted: true,
        note: `${feature.name} is a Bonus Action save: ${blockActionWords(saveAction)}.`,
        use: ({ characters, actor, target, roll }) => {
          if (!target) return { characters }
          const res = useBlockAction({
            characters: characters as unknown as Acting[],
            actorId: actor.id,
            action: id,
            actionData: saveAction,
            targets: [target],
            d20: () => roll(20),
            roll,
          })
          return {
            characters: res.characters as unknown as typeof characters,
            ...(res.facts.length
              ? {
                  use: {
                    feature: id,
                    name: feature.name,
                    target,
                    fact: res.facts.join(" "),
                    ...(res.harm.length ? { harm: res.harm } : {}),
                  },
                }
              : {}),
          }
        },
      }
      return [{ action: { id, name: feature.name, targeted: true, ...(saveAction.uses ? { uses: saveAction.uses, left } : {}) }, rule }]
    }
    if ("teleport" in read) {
      const id = actionId(feature.name)
      const rule: BonusActionRule = {
        id,
        feature: feature.name,
        name: feature.name,
        note: `${feature.name} teleports up to ${read.teleport} feet to an unoccupied space it can see as a Bonus Action.`,
        disengages: () => true,
        use: ({ characters, actor }) => ({
          characters,
          use: { feature: id, name: feature.name, fact: `${actor.name} uses ${feature.name} to teleport up to ${read.teleport} feet as a Bonus Action.` },
        }),
      }
      return [{ action: { id, name: feature.name, targeted: false }, rule }]
    }
    if ("jump" in read) {
      const id = actionId(feature.name)
      const rule: BonusActionRule = {
        id,
        feature: feature.name,
        name: feature.name,
        note: `${feature.name} jumps up to ${read.jump} feet by spending 10 feet of movement as a Bonus Action.`,
        use: ({ characters, actor }) => ({
          characters,
          use: { feature: id, name: feature.name, fact: `${actor.name} uses ${feature.name} to leap up to ${read.jump} feet as a Bonus Action.` },
        }),
      }
      return [{ action: { id, name: feature.name, targeted: false }, rule }]
    }
    if ("shapeShift" in read) {
      const id = actionId(feature.name)
      const rule: BonusActionRule = {
        id,
        feature: feature.name,
        name: feature.name,
        note: `${feature.name} transforms into ${read.shapeShift.forms.join(" / ")} form or returns to its true form as a Bonus Action.`,
        use: ({ characters, actor }) => {
          const live = characters.find((c) => c.id === actor.id) as unknown as Acting | undefined
          if (!live) return { characters }
          const shifted = live.turnEffects?.some((e) => e.id.startsWith("shape-shift:"))
          const next = shifted
            ? removeTurnEffects(live, (e) => e.id.startsWith("shape-shift:"))
            : upsertTurnEffect(live, { id: `shape-shift:${read.shapeShift.forms[0] ?? "alternate"}:same`, by: actor.id, turns: 2 }, (e) => e.id.startsWith("shape-shift:"))
          return {
            characters: characters.map((c) => (c.id === actor.id ? (next as unknown as typeof c) : c)),
            use: {
              feature: id,
              name: feature.name,
              fact: shifted ? `${actor.name} returns to its true form as a Bonus Action.` : `${actor.name} shape-shifts into ${read.shapeShift.forms[0] ?? "alternate"} form as a Bonus Action.`,
            },
          }
        },
      }
      return [{ action: { id, name: feature.name, targeted: false }, rule }]
    }
    if ("charge" in read) {
      const id = actionId(feature.name)
      const moveDesc = read.charge.swim ? "up to its Swim Speed" : read.charge.half ? "up to half its Speed" : "up to its Speed or Burrow Speed"
      const rule: BonusActionRule = {
        id,
        feature: feature.name,
        name: feature.name,
        dash: true,
        note: `${feature.name} moves ${moveDesc} straight toward an enemy as a Bonus Action.`,
        use: ({ characters, actor }) => ({
          characters,
          use: { feature: id, name: feature.name, fact: `${actor.name} uses ${feature.name} to surge ${moveDesc} straight toward its foe.` },
        }),
      }
      return [{ action: { id, name: feature.name, targeted: false }, rule }]
    }
    if ("rampage" in read) {
      const id = actionId(feature.name)
      const rule: BonusActionRule = {
        id,
        feature: feature.name,
        name: feature.name,
        note: `${feature.name} triggers after damaging a Bloodied creature: moves up to half its Speed and makes one ${read.rampage.attack} attack.`,
        use: ({ characters, actor }) => ({
          characters,
          use: { feature: id, name: feature.name, fact: `${actor.name} enters a Rampage, moving up to half its Speed and making a follow-up ${read.rampage.attack} attack.` },
        }),
      }
      return [{ action: { id, name: feature.name, targeted: false }, rule }]
    }
    if ("reel" in read) {
      const id = actionId(feature.name)
      const rule: BonusActionRule = {
        id,
        feature: feature.name,
        name: feature.name,
        targeted: true,
        note: `${feature.name} pulls one Restrained creature within ${read.reel.range} feet up to ${read.reel.feet} feet straight toward itself.`,
        use: ({ characters, actor, target }) => {
          const liveActor = characters.find((c) => c.id === actor.id) as unknown as Acting | undefined
          const liveTarget = characters.find((c) => c.id === target) as unknown as Acting | undefined
          if (!liveActor || !liveTarget || !hasCondition(liveTarget, "restrained")) return { characters }
          let nextTarget = liveTarget
          if (liveActor.position && liveTarget.position) {
            nextTarget = { ...liveTarget, position: moveToward(liveTarget.position, liveActor.position, read.reel.feet, 5).at }
          }
          return {
            characters: characters.map((c) => (c.id === liveTarget.id ? (nextTarget as unknown as typeof c) : c)),
            use: { feature: id, name: feature.name, target, fact: `${actor.name} reels ${liveTarget.name} up to ${read.reel.feet} feet straight toward itself.` },
          }
        },
      }
      return [{ action: { id, name: feature.name, targeted: true }, rule }]
    }
    if ("warCry" in read) {
      const id = actionId(feature.name)
      const used = character.featureUses?.[feature.name] ?? 0
      const maxUses = typeof feature.uses?.count === "number" ? feature.uses.count : undefined
      const left = maxUses !== undefined ? Math.max(0, maxUses - used) : undefined
      if (left === 0) return []
      const rule: BonusActionRule = {
        id,
        feature: feature.name,
        name: feature.name,
        targeted: true,
        note: `${feature.name} grants ${read.warCry.thpDice} Temporary Hit Points and Advantage on attack rolls until the start of the giant's next turn.`,
        use: ({ characters, actor, target, roll }) => {
          const targetId = target ?? actor.id
          const liveTarget = characters.find((c) => c.id === targetId) as unknown as (Acting & { tempHitPoints?: number }) | undefined
          if (!liveTarget) return { characters }
          const thp = rollDamage([{ dice: read.warCry.thpDice, type: "force" }], roll).total
          const buffed = upsertTurnEffect(
            { ...liveTarget, tempHitPoints: Math.max(liveTarget.tempHitPoints ?? 0, thp) },
            { id: "war-cry-adv", by: actor.id, turns: 2 }
          )
          const updated = characters.map((c) => {
            let next = c.id === targetId ? (buffed as unknown as typeof c) : c
            if (maxUses !== undefined && c.id === actor.id) {
              const cur = (next as unknown as Acting).featureUses ?? {}
              next = { ...next, featureUses: { ...cur, [feature.name]: (cur[feature.name] ?? 0) + 1 } }
            }
            return next
          })
          return {
            characters: updated,
            use: {
              feature: id,
              name: feature.name,
              target: targetId,
              fact: `${actor.name} unleashes a War Cry: ${liveTarget.name} gains ${thp} Temporary Hit Points and Advantage on attack rolls until the start of ${actor.name}'s next turn.`,
            },
          }
        },
      }
      return [{ action: { id, name: feature.name, targeted: true, ...(maxUses !== undefined ? { uses: maxUses, left } : {}) }, rule }]
    }
    if ("swoop" in read) {
      const id = actionId(feature.name)
      const rule: BonusActionRule = {
        id,
        feature: feature.name,
        name: feature.name,
        disengages: () => true,
        note: `${feature.name} flies up to half its Fly Speed without provoking Opportunity Attacks and drops a Grappled creature.`,
        use: ({ characters, actor }) => {
          const grappled = characters.find((c) => (c.conditions ?? []).some((cond) => cond.id === "grappled" && cond.source === actor.id))
          if (!grappled) return { characters }
          const dropped = withoutCondition(grappled as unknown as Acting, "grappled").character
          return {
            characters: characters.map((c) => (c.id === grappled.id ? (dropped as unknown as typeof c) : c)),
            use: {
              feature: id,
              name: feature.name,
              target: grappled.id,
              fact: `${actor.name} swoops up to half its Fly Speed without provoking Opportunity Attacks and drops ${grappled.name}.`,
            },
          }
        },
      }
      return [{ action: { id, name: feature.name, targeted: false }, rule }]
    }
    if ("prowl" in read) {
      const id = actionId(feature.name)
      const rule: BonusActionRule = {
        id,
        feature: feature.name,
        name: feature.name,
        disengages: () => true,
        follow: "hide",
        note: `${feature.name} moves up to its Speed without provoking Opportunity Attacks and can take the Hide action at the end.`,
        use: ({ characters, actor }) => ({
          characters,
          use: { feature: id, name: feature.name, fact: `${actor.name} prowls up to its Speed without provoking Opportunity Attacks and slips into hiding.` },
        }),
      }
      return [{ action: { id, name: feature.name, targeted: false }, rule }]
    }
    if ("bubbleDash" in read) {
      const id = actionId(feature.name)
      const rule: BonusActionRule = {
        id,
        feature: feature.name,
        name: feature.name,
        disengages: () => true,
        note: `${feature.name} moves up to half its Swim Speed underwater without provoking Opportunity Attacks.`,
        use: ({ characters, actor }) => ({
          characters,
          use: { feature: id, name: feature.name, fact: `${actor.name} uses ${feature.name} underwater without provoking Opportunity Attacks.` },
        }),
      }
      return [{ action: { id, name: feature.name, targeted: false }, rule }]
    }
    if ("toggleEffect" in read) {
      const id = actionId(feature.name)
      const cfg = read.toggleEffect
      const rule: BonusActionRule = {
        id,
        feature: feature.name,
        name: feature.name,
        disengages: () => cfg.effectId === "ethereal",
        note: `${feature.name}: ${cfg.note}`,
        use: ({ characters, actor }) => {
          const live = characters.find((c) => c.id === actor.id) as unknown as Acting | undefined
          if (!live) return { characters }
          const active = live.turnEffects?.some((e) => e.id === cfg.effectId)
          const next = active ? removeTurnEffects(live, (e) => e.id === cfg.effectId) : upsertTurnEffect(live, { id: cfg.effectId, by: actor.id, turns: 2 })
          return {
            characters: characters.map((c) => (c.id === actor.id ? (next as unknown as typeof c) : c)),
            use: { feature: id, name: feature.name, fact: `${actor.name} ${active ? cfg.offFact : cfg.onFact} as a Bonus Action.` },
          }
        },
      }
      return [{ action: { id, name: feature.name, targeted: false }, rule }]
    }
    if ("vanish" in read) {
      const id = actionId(feature.name)
      const rule: BonusActionRule = {
        id,
        feature: feature.name,
        name: feature.name,
        note: `${feature.name} grants the Invisible condition until Concentration ends or after making an attack or using Consume Life.`,
        use: ({ characters, actor }) => {
          const live = characters.find((c) => c.id === actor.id) as unknown as Acting | undefined
          if (!live) return { characters }
          const inv = withCondition(live, { id: "invisible", source: actor.id, span: "lasting" }, { acted: !!live.isComplete, present: characters as unknown as Acting[] }).character
          const next = { ...inv, concentration: { spell: "vanish" } }
          return {
            characters: characters.map((c) => (c.id === actor.id ? (next as unknown as typeof c) : c)),
            use: { feature: id, name: feature.name, fact: `${actor.name} vanishes, becoming Invisible (Concentration).` },
          }
        },
      }
      return [{ action: { id, name: feature.name, targeted: false }, rule }]
    }
    if (!("takes" in read)) return []
    if (read.both) {
      const id = actionId(feature.name)
      const name = feature.name
      const hasDash = read.takes.includes("dash")
      const hasDisengage = read.takes.includes("disengage")
      const rule: BonusActionRule = {
        id,
        feature: feature.name,
        name,
        note: `${feature.name} takes both ${read.takes.map((t) => TAKE_NAMES[t]).join(" and ")} as a Bonus Action.`,
        ...(hasDash ? { dash: true as const } : {}),
        ...(hasDisengage ? { disengages: () => true } : {}),
        use: ({ characters, actor }) => ({
          characters,
          use: { feature: id, name: feature.name, fact: `${actor.name} takes the ${read.takes.map((t) => TAKE_NAMES[t]).join(" and ")} actions as a Bonus Action.` },
        }),
      }
      return [{ action: { id, name, targeted: false }, rule }]
    }
    return read.takes.map((take) => {
      const id = `${actionId(feature.name)}-${take}`
      const name = `${feature.name}: ${TAKE_NAMES[take]}`
      const rule: BonusActionRule = {
        id,
        feature: feature.name,
        name,
        note: `${feature.name} is ${listed(read.takes.map((each) => `a ${TAKE_NAMES[each]}`))} taken as a Bonus Action, beside the action: ${listed(read.takes.map((each) => TAKE_USES[each]))}.`,
        ...(take === "dash" ? { dash: true as const } : take === "disengage" ? { disengages: () => true } : { follow: "hide" }),
        use: ({ characters, actor }) => ({ characters, use: { feature: id, name: feature.name, fact: `${actor.name} takes the ${TAKE_NAMES[take]} action as a Bonus Action.` } }),
      }
      return { action: { id, name, targeted: false }, rule }
    })
  })
}

const TAKE_NAMES: Record<BonusTake, string> = { dash: "Dash", disengage: "Disengage", hide: "Hide" }
const TAKE_USES: Record<BonusTake, string> = { dash: "a dash before a strike", disengage: "slipping away after it", hide: "ducking out of sight after a shot" }
const listed = (items: readonly string[]) => (items.length > 1 ? `${items.slice(0, -1).join(", ")} or ${items.at(-1)}` : (items[0] ?? ""))

/** The rule of one of a character's stat block Bonus Actions, by its id on the menu. */
export const blockBonusRule = (character: Using, id: string | undefined): BonusActionRule | undefined => blockBonusActions(character).find((entry) => entry.action.id === id)?.rule

/** A character as its turn starts: each spent Recharge rolls a d6, and one in its range is restored. */
export function recharged<T extends Using>(character: T, roll: (sides: number) => number): T {
  const monster = statBlockOf(character)
  if (!monster || isDead(character) || !character.featureUses) return character
  let uses = character.featureUses
  for (const feature of [...(monster.actions ?? []), ...(monster.bonusActions ?? [])]) {
    const range = feature.rechargeRoll
    if (!range || !uses[feature.name]) continue
    const die = roll(6)
    if (!Number.isInteger(die) || die < 1 || die > 6) throw new Error(`${die} is not a d6 roll.`)
    if (die < range.min || die > range.max) continue
    const { [feature.name]: _, ...rest } = uses
    uses = rest
  }
  if (uses === character.featureUses) return character
  const { featureUses: _, ...rest } = character
  return (Object.keys(uses).length ? { ...rest, featureUses: uses } : rest) as T
}

/** An action in one plain line, for the model that writes the turn and for the read. */
export function blockActionWords(action: BlockAction): string {
  const uses = action.recharge
    ? `. Once used, it comes back only on a d6 roll of ${action.recharge.min === action.recharge.max ? action.recharge.min : `${action.recharge.min} or more`} as a later turn starts`
    : ""
  if (action.summary) return `${action.summary}${uses}`
  if (!action.ability || action.dc === undefined) return `${action.name}${uses}`
  const ability = { str: "Strength", dex: "Dexterity", con: "Constitution", int: "Intelligence", wis: "Wisdom", cha: "Charisma" }[action.ability]
  const eachWord = action.selective ? "each enemy" : "each creature"
  const who = action.area
    ? action.area.shape === "line"
      ? `${eachWord} in a ${action.area.size}-foot line, ${action.area.width} feet wide, from it`
      : action.area.shape === "sphere"
        ? `${eachWord} within ${action.area.size} feet of a point up to ${action.range} feet away`
        : action.area.shape === "cylinder"
          ? `${eachWord} in a ${action.area.size}-foot-radius cylinder up to ${action.range} feet away`
          : action.area.shape === "emanation"
            ? `${eachWord} within ${action.area.size} feet of it`
            : `${eachWord} in a ${action.area.size}-foot cone from it`
    : action.grappledByActor
      ? "a creature it has Grappled"
      : `${action.maxSize ? `one ${action.maxSize} or smaller creature` : "one creature"}${action.targetCondition ? ` that is ${conditionName(action.targetCondition)}` : ""} within ${action.range} feet`
  const failed = [
    ...action.damage.map((part) => `${part.dice} ${part.type} damage`),
    ...(action.push ? [`pushed up to ${action.push} feet away`] : []),
    ...action.conditions.map((entry) => `${conditionName(entry.condition)}${entry.escapeDc ? ` (escape DC ${entry.escapeDc})` : entry.span ? " for a turn" : ""}`),
  ].join(" and ")
  const success = action.damage.length ? (action.half ? ", half the damage on a success" : ", nothing on a success") : ""
  return `${who} makes a DC ${action.dc} ${ability} save, taking ${failed} on a failure${success}${uses}`
}

// How one stands after the action's harm, in words for the game master.
function standing(character: Castee, fate: Fate | undefined): string {
  if (fate === "dies") return `${character.name} dies.`
  if (fate === "killed") return `${character.name} is killed outright.`
  if (fate === "stable") return `${character.name} is Unconscious and Stable, out of the fight.`
  if (fate === "endures") return enduredWords(character.name, character)
  if (fate === "warded") return wardedWords(character.name)
  if (fate === "dying") return `${character.name} is at 0 hit points, Unconscious and dying.`
  const hitPoints = hitPointsOf(character)
  if (hitPoints?.current === 0) return `${character.name} is at 0 hit points and down, not dead.`
  return hitPoints ? `${character.name} has ${hitPoints.current} of ${hitPoints.maximum} hit points${hitPoints.current * 2 <= hitPoints.maximum ? " and is Bloodied" : ""}.` : ""
}

type Acting = Castee & { featureUses?: Record<string, number>; statBlock?: string; shape?: { form: string; hours: number }; position?: Point; turnEffects?: readonly TurnEffect[] }

export function useBlockAction<T extends Acting>(args: {
  characters: readonly T[]
  actorId: string
  action: string
  /** Optional pre-resolved BlockAction (used by Bonus Action save abilities). */
  actionData?: BlockAction
  targets: readonly string[]
  cover?: Record<string, "half" | "three-quarters">
  floor?: Floor
  d20: () => number
  roll: (sides: number) => number
  rules?: DeathRules
  difficulty?: DifficultyMode
}): Cast<T> & { problem?: string; name: string } {
  let characters = [...args.characters]
  const actor = characters.find((character) => character.id === args.actorId)
  const action = args.actionData ?? (actor ? blockActionsOf(actor).find((entry) => entry.id === args.action) : undefined)
  const none = (problem: string) => ({ characters, targets: [], saves: [], harm: [], conditions: [], facts: [], problem, name: action?.name ?? args.action })
  if (!actor || !action) return none(`${actor?.name ?? "This character"} cannot use that now.`)
  if (
    action.special &&
    (!action.ability ||
      action.dc === undefined ||
      action.special.kind === "roar-sequence" ||
      action.special.kind === "life-drain" ||
      action.special.kind === "hp-threshold" ||
      action.special.kind === "consume-life" ||
      action.special.kind === "possession" ||
      action.special.kind === "rust-antennae" ||
      action.special.kind === "heart-sight")
  ) {
    const adjustedSpecial = action.dc !== undefined ? { ...action, dc: adjustSaveDcForDifficulty(action.dc, actor, args.difficulty) } : action
    return executeSpecialBlockAction({
      characters,
      actorId: args.actorId,
      action: adjustedSpecial as SpecialBlockAction,
      targets: args.targets,
      cover: args.cover,
      floor: args.floor,
      d20: args.d20,
      roll: args.roll,
      rules: args.rules,
      difficulty: args.difficulty,
    })
  }
  const saveAbility = action.ability!
  const saveDc = adjustSaveDcForDifficulty(action.dc!, actor, args.difficulty)
  const find = (id: string) => characters.find((character) => character.id === id)
  const put = (after: T) => {
    characters = characters.map((character) => (character.id === after.id ? after : character))
  }
  const eligible = (id: string) => {
    if (id === actor.id) return false
    const t = find(id)
    if (!t || isDead(t)) return false
    if (action.selective && !areEnemies(actor, t)) return false
    if (action.requiresSight && hasCondition(t, "blinded")) return false
    if (action.exemptTypes?.includes(creatureTypeOf(t))) return false
    if (action.onlyTypes && !action.onlyTypes.includes(creatureTypeOf(t))) return false
    if (action.maxSize && !noLargerThan(t, action.maxSize)) return false
    if (action.grappledByActor && !(t.conditions ?? []).some((c) => c.id === "grappled" && c.source === actor.id)) return false
    if (action.targetCondition && !hasCondition(t, action.targetCondition)) return false
    if (action.special?.kind === "immune-24h" && hasImmune24h(t, actor.id, action.special.slug)) return false
    if (action.special?.kind === "luring-song" && hasImmune24h(t, actor.id, "luring-song")) return false
    if (action.special?.kind === "weakening-breath" && t.turnEffects?.some((e) => e.id.startsWith("weakening-breath:"))) return false
    return true
  }
  const targets = [...new Set(args.targets)].filter(eligible).slice(0, action.area || action.grappledByActor || action.multiTarget ? undefined : 1)
  const saves: SaveRoll[] = []
  const harm: Harm[] = []
  const conditions: ConditionChange[] = []
  const facts: string[] = []
  const rolled = action.damage.length ? rollDamage(action.damage, args.roll) : undefined
  for (const id of targets) {
    const target = find(id) as T
    // What failing would cost, for a Legendary creature's choice to succeed: the conditions, and the damage beyond what
    // a success still takes.
    const full = rolled ? damageTaken(rolled, defensesOf(target)) : 0
    const stakes = { conditions: action.conditions.map((entry) => entry.condition), damage: full - (action.half ? Math.floor(full / 2) : 0) }
    // A breath and its like are not magic, so Magic Resistance gives nothing against them.
    const thrown = rollSave({
      target,
      ability: saveAbility,
      dc: saveDc,
      d20: args.d20,
      roll: args.roll,
      characters,
      by: actor,
      cover: saveAbility === "dex" ? coverBonus(args.cover?.[id] ?? "none") : 0,
      against: action.conditions.map((entry) => entry.condition),
      stakes,
      magical: false,
    })
    saves.push(thrown)
    // A Legendary creature that chose to succeed has spent a use of Legendary Resistance, told before the rest.
    if (thrown.legendary) {
      const spent = withLegendaryResistanceSpent(target)
      put(spent)
      facts.push(legendaryResistanceWords(target.name, spent))
    }
    if (thrown.rescued) {
      put(withRescueSpent(find(thrown.rescued.by ?? id) ?? target, thrown.rescued))
      facts.push(rescueWords(target.name, thrown.rescued, thrown))
    }
    const verdict = `${target.name} ${thrown.success ? "SUCCEEDS on" : "FAILS"} the ${ABILITY_NAMES[saveAbility]} saving throw against ${actor.name}'s ${action.name} (${thrown.total} against DC ${saveDc})`
    let words = `${verdict}.`
    // All, half or none, as the save and Evasion leave it (./save-rules).
    const settled = (taken: number) => damageOnSave(target, { ability: saveAbility, success: thrown.success, half: action.half }, taken)
    const evaded = rolled ? settled(0).evaded : undefined
    if (rolled && (!thrown.success || action.half) && !(thrown.success && evaded)) {
      const defenses = defensesOf(target)
      const raw = settled(damageTaken(rolled, defenses)).amount
      const shielded = applySpellDamageReduction(find(id) as T, [...new Set(rolled.parts.map((each) => each.type))], raw, args.roll)
      const amount = shielded.amount
      const struck = withDamage(shielded.target, amount, { rules: args.rules, types: typesTaken(rolled, defenses) })
      put(afterHarm(struck.character))
      const [part] = rolled.parts
      harm.push({ target: id, kind: "damage", dice: part?.dice ?? [], sides: part?.sides, bonus: part?.bonus ?? 0, type: part?.type, amount })
      words = `${verdict} and takes ${amount} ${part?.type ?? ""} damage${evaded ? `, halved by ${evaded}` : ""}. ${standing(find(id) as T, struck.fate)}`
    } else if (rolled) words = `${verdict} and takes no damage${evaded ? ` (${evaded})` : ""}.`
    facts.push(words.replace("  ", " "))
    if (thrown.success) {
      if (action.successPush) {
        const now = find(id) as T
        if (!now.dead && actor.position && now.position) {
          put({ ...now, position: shovedTo(args.floor, characters, now.position, actor.position, action.successPush) })
        }
        facts.push(`${now.name} is pushed ${action.successPush} feet away from ${actor.name}.`)
      }
      applySpecialSaveOutcome({ actor, target: find(id) as T, action: { ...action, dc: saveDc }, thrown, put, facts, conditions, present: characters })
      continue
    }
    // Kraken Fling releases the grapple on the thrown creature.
    if (action.throwRange) {
      const now = find(id) as T
      if ((now.conditions ?? []).some((c) => c.id === "grappled" && c.source === actor.id)) {
        put(withoutCondition(now, "grappled").character)
      }
    }
    // Forced push straight away from the actor (e.g. Bronze Dragon's Repulsion Breath, Air Elemental's Whirlwind).
    if (action.push) {
      const now = find(id) as T
      if (!now.dead && actor.position && now.position) {
        const pushedAt = shovedTo(args.floor, characters, now.position, actor.position, action.push)
        put({ ...now, position: pushedAt })
        facts.push(`${now.name} is pushed up to ${action.push} feet away from ${actor.name}.`)
      } else if (!now.dead) {
        facts.push(`${now.name} is pushed up to ${action.push} feet away from ${actor.name}.`)
      }
    }
    // Forced pull straight toward the actor (e.g. Chain Devil's Conjure Infernal Chain).
    if (action.pull) {
      const now = find(id) as T
      if (!now.dead && (!action.pull.maxSize || noLargerThan(now, action.pull.maxSize))) {
        if (actor.position && now.position) {
          const pulled = moveToward(now.position, actor.position, action.pull.feet, 5)
          put({ ...now, position: pulled.at })
        }
        facts.push(`${actor.name} pulls ${now.name} up to ${action.pull.feet} feet straight toward itself.`)
      }
    }
    for (const entry of action.conditions) {
      const now = find(id) as T
      if (now.dead) continue
      if (entry.maxSize && !noLargerThan(now, entry.maxSize)) continue
      // Until the end of the target's next turn, or the end or start of the creature's own: the engine counts a turn by
      // the rounds that begin, and the creature is taking its turn now.
      const acted = entry.lasts === "target" ? !!now.isComplete : entry.lasts === "source"
      const given = withCondition(
        now,
        {
          id: entry.condition,
          source: actor.id,
          ...(entry.span ? { span: entry.span } : {}),
          ...(entry.escapeDc !== undefined ? { dc: entry.escapeDc } : {}),
          ...(entry.whileGrappled ? { attack: action.id } : entry.condition === "grappled" ? { attack: action.id } : {}),
        },
        { acted, present: characters }
      )
      if (!given.given) {
        facts.push(`${now.name} cannot be ${conditionName(entry.condition)} and is not.`)
        continue
      }
      put(afterHarm(given.character))
      conditions.push({ target: id, condition: entry.condition })
      facts.push(`${now.name} is now ${conditionName(entry.condition)}.`)
    }
    applySpecialSaveOutcome({ actor, target: find(id) as T, action: { ...action, dc: saveDc }, thrown, put, facts, conditions, present: characters })
  }
  if (!targets.length) facts.push(`${actor.name}'s ${action.name} catches no one.`)
  // The use is spent: a Recharge until it rolls back, a use a day until a rest.
  if (action.recharge || action.uses) {
    const user = find(actor.id) as T
    put({ ...user, featureUses: { ...user.featureUses, [action.name]: (user.featureUses?.[action.name] ?? 0) + 1 } })
  }
  return { characters, targets, saves, harm, conditions, facts, name: action.name }
}

/** A stat block's save action as the turn's reading names it (`RequiredFeature`), resolved as a class feature used as the action is. */
export function resolveBlockAction<T extends Acting>(args: {
  characters: T[]
  actorId: string
  feature: { id: string; targets: string[]; cover?: Record<string, "half" | "three-quarters"> }
  floor?: Floor
  d20: () => number
  roll: (sides: number) => number
  rules?: DeathRules
  difficulty?: DifficultyMode
}): Cast<T> & { problem?: string; name: string } {
  return useBlockAction({ ...args, action: args.feature.id, targets: args.feature.targets, cover: args.feature.cover, floor: args.floor })
}

const ABILITY_NAMES: Record<AbilityId, string> = { str: "Strength", dex: "Dexterity", con: "Constitution", int: "Intelligence", wis: "Wisdom", cha: "Charisma" }

/**
 * What a character's stat block lets it do this turn, one plain line each, for the model that writes an NPC's turn:
 * its attacks and Multiattack, the save actions ready now, and the Bonus Actions the engine runs. A breath not yet
 * recharged is not listed. None for a character with no stat block named.
 */
export function statBlockLines(character: Using & { featureUses?: Record<string, number> }): string[] {
  if (!character.statBlock && !character.shape) return []
  const monster = statBlockOf(character)
  if (!monster) return []
  const lines: string[] = []
  for (const feature of monster.actions ?? []) {
    if (feature.name === "Multiattack") lines.push(`Multiattack: ${feature.text.replace(/\n/g, " ")}`)
    else if (feature.attack) {
      const { kind, reach, range } = feature.attack
      const where = [reach !== undefined ? `reach ${reach} feet` : "", range ? `range ${range.normal}${range.long ? `/${range.long}` : ""} feet` : ""].filter(Boolean).join(" or ")
      lines.push(`${feature.name}: a ${kind === "melee-or-ranged" ? "melee or ranged" : kind} attack, ${where}.`)
    }
  }
  for (const action of blockActionsOf(character)) lines.push(`${action.name}${action.left !== undefined ? ` (${action.left} left)` : ""}: ${blockActionWords(action)}.`)
  for (const feature of monster.bonusActions ?? []) {
    const read = readBlockBonus(feature)
    if ("takes" in read)
      lines.push(
        `${feature.name}, a Bonus Action: the ${read.both ? read.takes.map((take) => TAKE_NAMES[take]).join(" and ") : listed(read.takes.map((take) => TAKE_NAMES[take]))} ${read.both ? "actions" : "action"}, beside its action.`
      )
    if ("saveAction" in read) {
      const used = character.featureUses?.[read.saveAction.name] ?? 0
      const ready = (!read.saveAction.recharge || used === 0) && (!read.saveAction.uses || used < read.saveAction.uses)
      if (ready) lines.push(`${feature.name}, a Bonus Action: ${blockActionWords(read.saveAction)}.`)
    }
    if ("casts" in read) {
      const count = typeof feature.uses?.count === "number" ? feature.uses.count : undefined
      const left = count === undefined ? undefined : Math.max(0, count - (character.featureUses?.[feature.name] ?? 0))
      if (left !== 0) lines.push(`${feature.name}, a Bonus Action${left !== undefined ? ` (${left} left)` : ""}: casts ${listed(read.casts.map((id) => spellName(id)))}.`)
    }
    if ("teleport" in read) lines.push(`${feature.name}, a Bonus Action: teleports up to ${read.teleport} feet.`)
    if ("jump" in read) lines.push(`${feature.name}, a Bonus Action: jumps up to ${read.jump} feet for 10 feet of movement.`)
    if ("shapeShift" in read) lines.push(`${feature.name}, a Bonus Action: shape-shifts (${read.shapeShift.forms.join(", ")} or true form).`)
    if ("charge" in read) lines.push(`${feature.name}, a Bonus Action: moves straight toward an enemy.`)
    if ("rampage" in read) lines.push(`${feature.name}, a Bonus Action: after damaging a Bloodied foe, moves half Speed and makes a ${read.rampage.attack} attack.`)
    if ("reel" in read) lines.push(`${feature.name}, a Bonus Action: reels a Restrained creature up to ${read.reel.feet} feet closer.`)
    if ("warCry" in read) lines.push(`${feature.name}, a Bonus Action: grants ${read.warCry.thpDice} Temporary HP and Advantage on attacks.`)
    if ("swoop" in read) lines.push(`${feature.name}, a Bonus Action: flies half Fly Speed without OA and drops a Grappled creature.`)
    if ("prowl" in read) lines.push(`${feature.name}, a Bonus Action: moves up to Speed without OA and can Hide.`)
    if ("bubbleDash" in read) lines.push(`${feature.name}, a Bonus Action: moves half Swim Speed underwater without OA.`)
    if ("toggleEffect" in read) lines.push(`${feature.name}, a Bonus Action: ${read.toggleEffect.note}`)
    if ("vanish" in read) lines.push(`${feature.name}, a Bonus Action: becomes Invisible (Concentration).`)
  }
  return lines
}

const spellName = (id: string) => spellById.get(id)?.name ?? id
