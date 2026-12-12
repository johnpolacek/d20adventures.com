import type { AbilityId, ConditionId, DamageTypeId, SkillId } from "@d20/srd"
import { abilities } from "@d20/srd/abilities"
import { conditions } from "@d20/srd/conditions"
import { damageTypes } from "@d20/srd/damage-types"
import { equipment } from "@d20/srd/equipment"
import { monsterById } from "@d20/srd/monsters"
import type { MagicItem } from "@d20/srd/schema/magic-items"
import { skills } from "@d20/srd/skills"
import { spellById } from "@d20/srd/spells"
import type { Check } from "./check"
import { isActive, itemOf } from "./items"
import { classLevelOf } from "./multiclass"
import type { OwnedItem, Sheet } from "./sheet"
import type { SpellEffect } from "./turn-effect"

/**
 * The standing effects of a magic item that its typed data has no field for, read from its text sentence by sentence
 * (`readItem`), and what the hero's working items give by them. Only an effect that holds while the item is worn or
 * held, and attuned where it needs Attunement, is read: nothing activated, nothing with charges or uses, nothing cast.
 *
 * A sentence is read only when every clause of it is one the reader knows, word for word, after a lead such as "While
 * you wear these boots," or a trail such as "while wearing this ring". Any other sentence is told to the game master,
 * and once a sentence that is told opens a list (a colon, "the following"), every sentence after it is told too, since
 * what follows may hold only for a kind of the item or under a condition (a Ring of Elemental Command's plane, a Belt
 * of Dwarvenkind's wearer who is no dwarf). A consumable item is drunk or read, never worn, so none of it is read.
 *
 * Each effect goes where the engine keeps that kind of thing for a hero:
 *
 * - Resistance and Immunity to damage: ./derive `resistances` and `immunities`, which ./attack `defensesOf` reads. A
 *   Ring or Armor of Resistance gives the type the GM chose, kept on the entry as `damageType`.
 * - Immunity to a condition: ./conditions `immuneTo`, which `withCondition` asks.
 * - A set ability score (Gauntlets of Ogre Power's 19, a Belt of Giant Strength's typed score) and a raised one: the
 *   scores ./derive works from, so the modifier and all that follows from it move with it.
 * - Speed: a walking Speed the item raises to, and a Swim or Climb Speed, in ./derive.
 * - Senses: ./derive `senses`. Goggles of Night lengthen a Darkvision the hero has by 60 feet.
 * - Advantage on a skill's checks and on Initiative: ./check `sheetModes` and ./initiative `rollInitiative`.
 * - Advantage on saving throws against spells, or to avoid or end a condition: ./spells `rollSave` and ./spell-effects
 *   `saveModesFor`.
 * - Bracers of Defense's typed 2 to Armor Class with no armor and no Shield: ./items `itemBonus`.
 * - Bracers of Archery's training with the Longbow and Shortbow and 2 to their damage: ./attack.
 */

export type SaveAgainst = "spells" | "magic" | ConditionId

export type ItemEffect =
  | { kind: "resistance"; types: DamageTypeId[] }
  /** Resistance to the one type the GM chooses from `options`, kept on the owned entry. */
  | { kind: "chosen-resistance"; options: DamageTypeId[] }
  | { kind: "immunity"; types: DamageTypeId[] }
  | { kind: "condition-immunity"; conditions: ConditionId[] }
  /** The score is this while the item works, unless the hero's own is higher. "variant" is the variant's typed Strength. */
  | { kind: "score"; ability: AbilityId; score: number | "variant" }
  /** The score rises by `by`, to no more than `maximum`. */
  | { kind: "raise"; ability: AbilityId; by: number; maximum: number }
  /** The walking Speed is this many feet unless it is already higher. */
  | { kind: "walk"; feet: number }
  /** Heavy Armor whose Strength the hero lacks does not slow them. */
  | { kind: "unslowed" }
  /** A Swim or Climb Speed of so many feet, or "walk" for one equal to the walking Speed. */
  | { kind: "speed"; mode: "swim" | "climb"; feet: number | "walk" }
  /** A sense out to `range` feet. `lengthens` is how far it lengthens one of that sense the hero already has. */
  | { kind: "sense"; type: "darkvision" | "truesight" | "blindsight" | "tremorsense"; range: number; lengthens?: number }
  | { kind: "check-advantage"; skill: SkillId }
  | { kind: "initiative-advantage" }
  | { kind: "save-advantage"; against: SaveAgainst }
  /** A bonus to Armor Class while the hero wears no armor and carries no Shield. */
  | { kind: "unarmored-armor-class"; value: number }
  /** Training with these weapons, by equipment id, and a bonus to their damage rolls. */
  | { kind: "weapons"; weapons: string[]; damage: number }
  /** Any Critical Hit against the wearer becomes a normal hit (Adamantine Armor). */
  | { kind: "no-crits" }
  /** Armor imposes no Stealth Disadvantage and has no Strength requirement (Mithral Armor). */
  | { kind: "mithral-armor" }
  /** Wearer is considered trained with the worn armor (Elven Chain). */
  | { kind: "armor-proficiency" }
  /** Unarmored base Armor Class formula `base + Dex` while wearing no armor (Robe of the Archmagi). */
  | { kind: "unarmored-ac-base"; base: number }
  /** Spell attack rolls against the wearer have Disadvantage (Spellguard Shield). */
  | { kind: "spell-attack-disadvantage" }
  /** Immunity to damage from a named spell (Brooch of Shielding's Magic Missile). */
  | { kind: "spell-immunity"; spell: string }
  /** Ignore Half Cover on spell attack rolls (Wand of the War Mage). */
  | { kind: "ignore-half-cover-spells" }
  /** Wisdom (Perception) checks made to perceive the wearer have Disadvantage (Cloak of Elvenkind). */
  | { kind: "perception-disadvantage-against" }
  /** Difficult Terrain does not cost extra movement (Ring of Free Action). */
  | { kind: "ignore-difficult-terrain" }
  /** Magic cannot reduce Speeds or inflict listed conditions (Ring of Free Action). */
  | { kind: "magic-condition-immunity"; conditions: ConditionId[] }
  /** Take no damage from falling (Ring of Feather Falling). */
  | { kind: "no-fall-damage" }
  /** Reduce incoming damage of `type` by `dice` (Ring of Warmth). */
  | { kind: "damage-reduction"; type: DamageTypeId; dice: string }
  /** Steps make no sound (Boots of Elvenkind). */
  | { kind: "silent-steps" }
  /** Once per turn jump up to `feet` spending `cost` ft of movement (Boots of Striding and Springing). */
  | { kind: "jump-boost"; feet: number; cost: number }
  /** Immune to extreme cold temperatures of 0°F or lower (Boots of the Winterlands, Ring of Warmth). */
  | { kind: "cold-weather-immune" }
  /** Ignore Difficult Terrain of a specific kind, e.g. ice or snow (Boots of the Winterlands). */
  | { kind: "ignore-difficult-terrain-kind"; terrain: "ice-or-snow" }
  /** Can breathe underwater (Cloak of the Manta Ray). */
  | { kind: "water-breathing" }
  /** Can breathe normally in any environment (Necklace of Adaptation). */
  | { kind: "breathe-anywhere" }
  /** Move across vertical surfaces and ceilings hands-free (Slippers of Spider Climbing). */
  | { kind: "spider-climb" }
  /** Make out distant details in clear visibility (Eyes of the Eagle). */
  | { kind: "eagle-vision" }
  /** Conditional bonus to a skill's checks (Gloves of Swimming and Climbing: +5 Athletics to climb or swim). */
  | { kind: "conditional-skill-bonus"; skill: SkillId; value: number; when: string }
  /** Attack rolls against the wearer have Disadvantage; suppressed on damage or Speed 0 (Cloak of Displacement). */
  | { kind: "attack-disadvantage-against"; suppressedOnDamage?: true; suppressedAtZeroSpeed?: true }
  /** Change Death Saving Throw rolls below `floor` to `floor` (Periapt of Wound Closure). */
  | { kind: "death-save-floor"; floor: number }
  /** Double Hit Points restored when rolling a Hit Point Die (Periapt of Wound Closure). */
  | { kind: "double-hit-dice-healing" }
  /** Regain `dice` HP every 10 minutes while at 1+ HP (Ring of Regeneration). */
  | { kind: "regen-per-10min"; dice: string }
  /** Regain flat `amount` HP at the end of each hour while at 1+ HP (Ioun Stone of Regeneration). */
  | { kind: "regen-per-hour"; amount: number }
  /** Cannot be targeted by Divination spells or perceived via scrying sensors (Amulet of Proof against Detection and Location). */
  | { kind: "divination-immunity" }
  /** Immune to magic that reads thoughts, detects lies, or reveals alignment/type (Ring of Mind Shielding). */
  | { kind: "mind-shielding" }
  /** Grants knowledge of a language (Belt of Dwarvenkind: Dwarvish). */
  | { kind: "language"; language: string }
  /** Advantage on a skill under a specific social/situational condition (Belt of Dwarvenkind: Persuasion with dwarves). */
  | { kind: "conditional-advantage"; skill: SkillId; when: string }
  /** Light/Daylight spell triggers Blinded condition with Con save (Robe of Eyes drawback). */
  | { kind: "light-blindness"; lightDc: number; daylightDc: number }
  /** Wearer does not need to eat or drink (Ioun Stone of Sustenance). */
  | { kind: "no-food-or-drink" }
  /** Awakens wearer and nearby allies from natural sleep when combat begins (Weapon of Warning). */
  | { kind: "wake-on-combat" }
  /** Aura of Magic Resistance around wielder (Holy Avenger: 10 ft, or 30 ft at Paladin level 17+). */
  | { kind: "magic-resistance-aura"; radius: number; highLevelRadius?: number }
  /** Hit Point maximum increases by `perLevel` per character level (Berserker Axe). */
  | { kind: "hp-per-level"; perLevel: number }
  /** Increases Strength granted by Belt of Giant Strength or Gauntlets of Ogre Power by `bonus`, up to `maximum` (Hammer of Thunderbolts). */
  | { kind: "might-of-giants"; bonus: number; maximum: number }
  /** Vulnerability to listed damage types (Armor of Vulnerability curse). */
  | { kind: "vulnerability"; types: DamageTypeId[] }
  /** Extra AC against ranged attacks (Arrow-Catching Shield: +2). */
  | { kind: "ranged-armor-class"; value: number }
  /** Resistance to damage from attacks made with Ranged weapons (Shield of Missile Attraction). */
  | { kind: "ranged-weapon-resistance" }
  /** Unarmed Strike upgrade: die, damage type, and attack/damage bonus (Demon Armor: 1d8 Slashing, +1/+1). */
  | { kind: "unarmed-upgrade"; dice: string; type: DamageTypeId; bonus: number }
  /** Advantage on saving throws against Dragon breath weapons (Dragon Scale Mail). */
  | { kind: "dragon-breath-save-advantage" }

/** Optional species restriction on an effect read from text (e.g. Belt of Dwarvenkind's non-dwarf benefits). */
export type GatedItemEffect = ItemEffect & { speciesGate?: "not-dwarf" }

/** What the reader made of an item's text: the effects it read, and the sentences it did not, which are told. */
export type ItemReading = { effects: GatedItemEffect[]; told: string[] }

const byName = <T extends { id: string; name: string }>(list: readonly T[]) => new Map(list.map((entry) => [entry.name.toLowerCase(), entry.id]))
const DAMAGE_TYPES = byName(damageTypes)
const CONDITIONS = byName(conditions)
const ABILITIES = byName(abilities)
const SKILLS = new Map(skills.map((skill) => [skill.name.toLowerCase(), skill]))
const WEAPONS = byName(equipment.filter((entry) => entry.kind === "weapon"))

const ABILITY = "(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma)"
// Who wears or holds what, after "While" or "while": "you wear these boots", "wearing this ring", "holding this Shield".
// The thing worn is at most three words, none of which starts a condition, so "the cloak in an area of Dim Light" is not one.
const WORN = "(?:you wear|wearing|you hold|holding) (?:it|them|(?:this|these|the)(?: (?!in\\b|on\\b|while\\b|if\\b|when\\b|at\\b|during\\b|under\\b)[A-Za-z-]+){1,3})"
const LEAD = new RegExp(`^(?:In addition, )?While ${WORN}, `, "i")
const TRAIL = new RegExp(` while ${WORN}$`)
const ABILITY_ID = (name: string) => ABILITIES.get(name.toLowerCase()) as AbilityId

// "Fire", "Bludgeoning, Piercing, and Slashing", "Poison and Psychic", "Bludgeoning, Piercing, or Slashing": every
// name a damage type, or none.
function damageList(words: string): DamageTypeId[] | undefined {
  const names = words.split(/,? (?:and|or) |, /)
  const types = names.map((name) => DAMAGE_TYPES.get(name.trim().toLowerCase()))
  return types.every(Boolean) ? (types as DamageTypeId[]) : undefined
}

// "Dexterity (Stealth) checks", "Initiative rolls", "Wisdom (Perception) checks": a skill's checks with its own ability.
function advantageOn(words: string): ItemEffect[] | undefined {
  const parts = words.split(/ and (?:on )?/)
  const effects: ItemEffect[] = []
  for (const part of parts) {
    if (part === "Initiative rolls") {
      effects.push({ kind: "initiative-advantage" })
      continue
    }
    const found = new RegExp(`^${ABILITY} \\(([A-Za-z ]+)\\) checks$`).exec(part)
    const skill = found && SKILLS.get(found[2].toLowerCase())
    if (!found || !skill || skill.ability !== ABILITY_ID(found[1])) return undefined
    effects.push({ kind: "check-advantage", skill: skill.id as SkillId })
  }
  return effects
}

/** The damage types a choice of the item may be: its table's damage types, the types its sentence lists, or every type. */
function tableTypes(item: MagicItem): DamageTypeId[] {
  const column = item.tables?.[0]?.columns.findIndex((name) => name === "Damage Type" || name === "Resistance") ?? -1
  if (column < 0) return damageTypes.map((type) => type.id as DamageTypeId)
  return [...new Set((item.tables?.[0]?.rows ?? []).map((row) => DAMAGE_TYPES.get(row.cells[column]?.toLowerCase() ?? "") as DamageTypeId))].filter(Boolean)
}

// One clause of a standing sentence, with its lead and trail taken off: "you have Resistance to Fire damage". The
// effects it gives, or none when it is not one the reader knows.
function readClause(clause: string, item: MagicItem): ItemEffect[] | undefined {
  const text = clause.replace(/^(you|your) /i, (word) => word.toLowerCase()).replace(/^you also /, "you ")
  let found: RegExpExecArray | null
  if (/^you have Resistance to one (?:damage type|type of damage)(?: determined by the kind of dragon that provided the scales \(see the accompanying table\))?$/.test(text))
    return [{ kind: "chosen-resistance", options: tableTypes(item) }]
  if ((found = /^you have Resistance to one of the following damage types: (.+)$/.exec(text))) {
    const options = damageList(found[1])
    return options && [{ kind: "chosen-resistance", options }]
  }
  if ((found = /^you have Resistance to (.+) damage$/.exec(text))) {
    const types = damageList(found[1])
    return types && [{ kind: "resistance", types }]
  }
  if ((found = /^you have Immunity to (?:the (\w+) condition and )?(.+) damage$/.exec(text))) {
    const types = damageList(found[2])
    const condition = found[1] && CONDITIONS.get(found[1].toLowerCase())
    if (!types || (found[1] && !condition)) return undefined
    return [...(condition ? [{ kind: "condition-immunity" as const, conditions: [condition as ConditionId] }] : []), { kind: "immunity", types }]
  }
  if ((found = /^you have Immunity to the (\w+) condition$/.exec(text))) {
    const condition = CONDITIONS.get(found[1].toLowerCase())
    return condition ? [{ kind: "condition-immunity", conditions: [condition as ConditionId] }] : undefined
  }
  if ((found = new RegExp(`^your ${ABILITY} is (\\d+)$`).exec(text))) return [{ kind: "score", ability: ABILITY_ID(found[1]), score: Number(found[2]) }]
  if ((found = new RegExp(`^your ${ABILITY} changes to a score granted by the \\w+$`).exec(text)))
    return item.variants?.every((variant) => variant.strength !== undefined) && found[1] === "Strength" ? [{ kind: "score", ability: "str", score: "variant" }] : undefined
  if ((found = new RegExp(`^your ${ABILITY} increases by (\\d+), to a maximum of (\\d+)$`).exec(text)))
    return [{ kind: "raise", ability: ABILITY_ID(found[1]), by: Number(found[2]), maximum: Number(found[3]) }]
  if ((found = /^your Speed becomes (\d+) feet unless your Speed is higher$/.exec(text))) return [{ kind: "walk", feet: Number(found[1]) }]
  if (text === "your Speed isn’t reduced by you carrying weight in excess of your carrying capacity or wearing Heavy Armor") return [{ kind: "unslowed" }]
  if ((found = /^you have an? (Swim|Climb) Speed of (\d+) feet$/.exec(text))) return [{ kind: "speed", mode: found[1].toLowerCase() as "swim", feet: Number(found[2]) }]
  if ((found = /^you have an? (Swim|Climb) Speed(?: and an? (Swim|Climb) Speed)? equal to your Speed$/.exec(text)))
    return found
      .slice(1)
      .filter(Boolean)
      .map((mode) => ({ kind: "speed", mode: mode.toLowerCase() as "swim", feet: "walk" }))
  if ((found = /^you have (Darkvision|Truesight|Blindsight|Tremorsense) (?:out to|with a range of) (\d+) feet$/.exec(text)))
    return [{ kind: "sense", type: found[1].toLowerCase() as "darkvision", range: Number(found[2]) }]
  if ((found = /^you have (Darkvision|Truesight|Blindsight|Tremorsense) and (Darkvision|Truesight|Blindsight|Tremorsense), both with a range of (\d+) feet$/.exec(text)))
    return [found[1], found[2]].map((type) => ({ kind: "sense", type: type.toLowerCase() as "darkvision", range: Number(found?.[3]) }))
  if ((found = /^you have Advantage on saving throws (?:made |you make )?to avoid or end the (\w+) condition$/.exec(text))) {
    const condition = CONDITIONS.get(found[1].toLowerCase())
    return condition ? [{ kind: "save-advantage", against: condition as ConditionId }] : undefined
  }
  if ((found = /^you have Advantage on saving throws against spells( and other magical effects)?$/.exec(text))) return [{ kind: "save-advantage", against: found[1] ? "magic" : "spells" }]
  if (text === "spell attack rolls have Disadvantage against you") return [{ kind: "spell-attack-disadvantage" }]
  if (text === "you have Immunity to damage from the Magic Missile spell") return [{ kind: "spell-immunity", spell: "magic-missile" }]
  if (text === "you ignore Half Cover when making a spell attack roll") return [{ kind: "ignore-half-cover-spells" }]
  if (text === "Wisdom (Perception) checks made to perceive you have Disadvantage") return [{ kind: "perception-disadvantage-against" }]
  if (text === "Difficult Terrain doesn’t cost you extra movement") return [{ kind: "ignore-difficult-terrain" }]
  if (text === "magic can neither reduce any of your Speeds nor cause you to have the Paralyzed or Restrained condition")
    return [{ kind: "magic-condition-immunity", conditions: ["paralyzed", "restrained"] }]
  if (text === "your steps make no sound, regardless of the surface you are moving across") return [{ kind: "silent-steps" }]
  if (text === "you can breathe underwater") return [{ kind: "water-breathing" }]
  if (text === "you can breathe normally in any environment") return [{ kind: "breathe-anywhere" }]
  if (text === "you have Resistance to Cold damage and can tolerate temperatures of 0 degrees Fahrenheit or lower without any additional protection")
    return [{ kind: "resistance", types: ["cold"] }, { kind: "cold-weather-immune" }]
  if (text === "you ignore Difficult Terrain created by ice or snow") return [{ kind: "ignore-difficult-terrain-kind", terrain: "ice-or-snow" }]
  if (text === "you and everything you wear and carry are unharmed by temperatures of 0 degrees Fahrenheit or lower") return [{ kind: "cold-weather-immune" }]
  if (text === "you have Advantage on Wisdom (Perception) checks that rely on sight") return [{ kind: "check-advantage", skill: "perception" }]
  if (text === "you have Advantage on Charisma (Persuasion) checks made to interact with dwarves and duergar")
    return [{ kind: "conditional-advantage", skill: "persuasion", when: "interacting with dwarves and duergar" }]
  if (text === "you know Dwarvish") return [{ kind: "language", language: "dwarvish" }]
  if (text === "you can’t be targeted by Divination spells or perceived through magical scrying sensors unless you allow it") return [{ kind: "divination-immunity" }]
  if (text === "you gain a +5 bonus to Strength (Athletics) checks made to climb or swim")
    return [{ kind: "conditional-skill-bonus", skill: "athletics", value: 5, when: "climb-or-swim" }]
  if (text === "you can move up, down, and across vertical surfaces and along ceilings, while leaving your hands free") return [{ kind: "spider-climb" }]
  if ((found = /^you have Advantage on (.+)$/.exec(text))) return advantageOn(found[1])
  return undefined
}

// A typed Armor Class bonus that holds under a condition the sheet can judge, by the data's words for it.
const JUDGED_ARMOR_CLASS = new Set(["if you are wearing no armor and using no Shield"])

// Sentences that state no rule, by their exact words: what the item looks like.
const NO_RULE = new Set([
  "This delicate silver chain has a brilliant-cut black gem pendant.",
  "The Shield is emblazoned with a symbol of an eye.",
  "This suit of armor is reinforced with adamantine, one of the hardest substances in existence.",
  "Mithral is a light, flexible metal.",
  "Armor made of this substance can be worn under normal clothes.",
  "This elegant garment is made from exquisite cloth and adorned with runes.",
  "These furred boots are snug and feel warm.",
  "These crystal lenses fit over the eyes.",
  "This robe is adorned with eyelike patterns.",
  "These gloves are imperceptible while worn.",
  "In addition, while attuned to the belt, you have a 50 percent chance each day at dawn of growing a full beard if you can grow one, or a thicker beard if you already have one.",
  "However, the slippers don’t allow you to move this way on a slippery surface, such as one covered by ice or oil.",
  "If you lose a body part, the ring causes the missing part to regrow and return to full functionality after 1d6 + 1 days if you have at least 1 Hit Point the whole time.",
  "Creatures can telepathically communicate with you only if you allow it.",
  "If you die while wearing the ring, your soul enters it, unless it already houses a soul.",
  "You can remain in the ring or depart for the afterlife.",
  "As long as your soul is in the ring, you can telepathically communicate with any creature wearing it.",
  "A wearer can’t prevent this telepathic communication.",
  "In freezing temperatures, the weapon sheds Bright Light in a 10-foot radius and Dim Light for an additional 10 feet.",
  "This benefit doesn’t wake a subject from magically induced sleep.",
  "As long as this weapon is within your reach and you are attuned to it, you and allies within 30 feet of you gain the following benefits.",
])
// The sentence that opens a list of properties: "This rod has the following properties."
const PROPERTIES = /^This \w+ has the following properties\.$/

// A property's name standing as its own sentence: "Cold Resistance.", "All-Around Vision.".
const HEADING = /^[A-Z][\w’'-]*(?: (?:of|the|and|[A-Z][\w’'-]*)){0,3}\.$/
// The sentence that opens a list of benefits: "While wearing them, you gain the following benefits."
const BENEFITS = new RegExp(`^(?:While ${WORN}, )?you gain (?:the following|these) benefits(?: while ${WORN})?(?:: [A-Z][\\w’'-]*(?: [A-Z][\\w’'-]*)*)?\\.$`, "i")
// The sentence that says the GM chooses the type an item resists, after the one that gives the Resistance.
const CHOSEN =
  /^(?:The gemstone in the ring indicates the type, which the GM chooses or determines randomly by rolling on the following table|The GM chooses the type or determines it randomly(?: by rolling on the following table)?)\.$/
// The sentence after a set score: the item does nothing for one whose own score is as high.
const FLOOR = new RegExp(
  `^(?:They have|It has|The item has) no effect on you if your ${ABILITY} (?:is (\\d+) or higher without (?:them|it)|without the \\w+ is equal to or greater than the \\w+’s score)\\.$`
)
// The sentence after a score the variants type: "The type of giant determines the score (see the table below)."
const BY_VARIANT = /^The type of \w+ determines the score \(see the table below\)\.$/
// "you have proficiency with the Longbow and Shortbow, and you gain a +2 bonus to damage rolls made with such weapons"
const WEAPONS_CLAUSE = /^you have proficiency with the (.+?), and you gain a \+(\d+) bonus to damage rolls made with such weapons$/

// A sentence's body, with its lead or trail taken off, and whether it had a lead. None for one said of no one who wears
// the item ("In an area of Dim Light", "As long as the helm has at least one ruby").
function bodyOf(sentence: string): { body: string; led: boolean } | undefined {
  const plain = sentence.replace(/^In addition, (?=you |your |while )/, "").replace(/\.$/, "")
  const body = plain.replace(LEAD, "").replace(TRAIL, "")
  const led = LEAD.test(plain)
  return led || /^(?:you|your) /i.test(body) ? { body, led } : undefined
}

type SentenceReading = { effects: ItemEffect[]; whole: boolean; lengthens?: number }
const unread: SentenceReading = { effects: [], whole: false }

// One sentence: the effects of the clauses read, and whether every clause was. `last` is what the sentence before gave.
function readSentence(sentence: string, item: MagicItem, last: ItemEffect[] | undefined): SentenceReading {
  const said = (holds: boolean | undefined): SentenceReading => (holds ? { effects: [], whole: true } : unread)
  if (NO_RULE.has(sentence) || HEADING.test(sentence) || BENEFITS.test(sentence) || PROPERTIES.test(sentence)) return said(true)
  if (sentence === "While you’re wearing it, any Critical Hit against you becomes a normal hit.")
    return { effects: [{ kind: "no-crits" }], whole: true }
  if (sentence === "If the armor normally imposes Disadvantage on Dexterity (Stealth) checks or has a Strength requirement, the mithral version of the armor doesn’t.")
    return { effects: [{ kind: "mithral-armor" }], whole: true }
  if (sentence === "You are considered trained with this armor even if you lack training with Medium or Heavy armor.")
    return { effects: [{ kind: "armor-proficiency" }], whole: true }
  const unarmoredBase = /^If you aren’t wearing armor, your base Armor Class is (\d+) plus your Dexterity modifier\.$/.exec(sentence)
  if (unarmoredBase) return { effects: [{ kind: "unarmored-ac-base", base: Number(unarmoredBase[1]) }], whole: true }
  if (sentence === "When you fall while wearing this ring, you descend 60 feet per round and take no damage from falling.")
    return { effects: [{ kind: "no-fall-damage" }], whole: true }
  const dmgReduce = /^If you take ([A-Za-z]+) damage while wearing this ring, the ring reduces the damage you take by (\d+d\d+)\.$/.exec(sentence)
  if (dmgReduce) {
    const type = DAMAGE_TYPES.get(dmgReduce[1].toLowerCase()) as DamageTypeId | undefined
    if (type) return { effects: [{ kind: "damage-reduction", type, dice: dmgReduce[2] }], whole: true }
  }
  if (sentence === "While you wear this ring, Difficult Terrain doesn’t cost you extra movement.")
    return { effects: [{ kind: "ignore-difficult-terrain" }], whole: true }
  if (sentence === "In addition, magic can neither reduce any of your Speeds nor cause you to have the Paralyzed or Restrained condition.")
    return { effects: [{ kind: "magic-condition-immunity", conditions: ["paralyzed", "restrained"] }], whole: true }
  if (sentence === "While you wear these light shoes, you can move up, down, and across vertical surfaces and along ceilings, while leaving your hands free.")
    return { effects: [{ kind: "spider-climb" }], whole: true }
  if (sentence === "In addition, you ignore Half Cover when making a spell attack roll.")
    return { effects: [{ kind: "ignore-half-cover-spells" }], whole: true }
  if (sentence === "Once on each of your turns, you can jump up to 30 feet by spending only 10 feet of movement.")
    return { effects: [{ kind: "jump-boost", feet: 30, cost: 10 }], whole: true }
  if (sentence === "In conditions of clear visibility, you can make out details of even extremely distant creatures and objects as small as 2 feet across.")
    return { effects: [{ kind: "eagle-vision" }], whole: true }
  if (
    sentence ===
    "While wearing them, your vision improves significantly out to a range of 1 foot, granting you Darkvision within that range and Advantage on Intelligence (Investigation) checks made to examine something within that range."
  )
    return { effects: [{ kind: "sense", type: "darkvision", range: 1 }, { kind: "check-advantage", skill: "investigation" }], whole: true }
  if (
    sentence ===
    "While you wear this cloak, it magically projects an illusion that makes you appear to be standing in a place near your actual location, causing any creature to have Disadvantage on attack rolls against you."
  )
    return { effects: [{ kind: "attack-disadvantage-against", suppressedOnDamage: true, suppressedAtZeroSpeed: true }], whole: true }
  if (sentence === "If you take damage, the property ceases to function until the start of your next turn." || sentence === "This property is suppressed while your Speed is 0.")
    return said(last?.some((effect) => effect.kind === "attack-disadvantage-against"))
  if (sentence === "Whenever you make a Death Saving Throw, you can change a roll of 9 or lower to a 10, turning a failed save into a successful one.")
    return { effects: [{ kind: "death-save-floor", floor: 10 }], whole: true }
  if (sentence === "Whenever you roll a Hit Point Die to regain Hit Points, double the number of Hit Points it restores.")
    return { effects: [{ kind: "double-hit-dice-healing" }], whole: true }
  if (sentence === "While wearing this ring, you regain 1d6 Hit Points every 10 minutes if you have at least 1 Hit Point.")
    return { effects: [{ kind: "regen-per-10min", dice: "1d6" }], whole: true }
  if (sentence === "While wearing this ring, you are immune to magic that allows other creatures to read your thoughts, determine whether you are lying, know your alignment, or know your creature type.")
    return { effects: [{ kind: "mind-shielding" }], whole: true }
  if (sentence === "The robe gives you Advantage on Wisdom (Perception) checks that rely on sight.")
    return { effects: [{ kind: "check-advantage", skill: "perception" }], whole: true }
  if (sentence === "A Light spell cast on the robe or a Daylight spell cast within 5 feet of the robe gives you the Blinded condition for 1 minute.")
    return { effects: [{ kind: "light-blindness", lightDc: 11, daylightDc: 15 }], whole: true }
  if (sentence === "At the end of each of your turns, you make a Constitution saving throw (DC 11 for Light or DC 15 for Daylight), ending the condition on yourself on a success.")
    return said(last?.some((effect) => effect.kind === "light-blindness"))
  if (sentence === "The weapon magically awakens each subject who is sleeping naturally when combat begins.")
    return { effects: [{ kind: "wake-on-combat" }], whole: true }
  if (sentence === "Each subject has Advantage on its Initiative rolls.")
    return { effects: [{ kind: "initiative-advantage" }], whole: true }
  if (sentence === "While you hold the drawn weapon, it creates a 10-foot Emanation originating from you.")
    return { effects: [{ kind: "magic-resistance-aura", radius: 10, highLevelRadius: 30 }], whole: true }
  if (sentence === "You and all creatures Friendly to you in the Emanation have Advantage on saving throws against spells and other magical effects.")
    return { effects: [{ kind: "save-advantage", against: "magic" }], whole: true }
  if (sentence === "If you have 17 or more levels in the Paladin class, the size of the Emanation increases to 30 feet.")
    return said(last?.some((effect) => effect.kind === "save-advantage" || effect.kind === "magic-resistance-aura"))
  if (sentence === "In addition, while you are attuned to this weapon, your Hit Point maximum increases by 1 for each level you have attained.")
    return { effects: [{ kind: "hp-per-level", perLevel: 1 }], whole: true }
  if (sentence === "While you are attuned to this magic weapon, your Strength is 20 unless your Strength is already equal to or greater than that score.")
    return { effects: [{ kind: "score", ability: "str", score: 20 }], whole: true }
  if (sentence === "The Strength score bestowed by your Belt of Giant Strength or Gauntlets of Ogre Power increases by 4, to a maximum of 30.")
    return { effects: [{ kind: "might-of-giants", bonus: 4, maximum: 30 }], whole: true }
  if (sentence === "While holding this weapon, you have Advantage on Dexterity (Acrobatics) checks.")
    return { effects: [{ kind: "check-advantage", skill: "acrobatics" }], whole: true }
  if (CHOSEN.test(sentence)) return said(last?.some((effect) => effect.kind === "chosen-resistance"))
  const floor = FLOOR.exec(sentence)
  if (floor) {
    const score = last?.find((effect) => effect.kind === "score")
    return said(score?.kind === "score" && score.ability === ABILITY_ID(floor[1]) && (floor[2] === undefined ? score.score === "variant" : score.score === Number(floor[2])))
  }
  if (BY_VARIANT.test(sentence)) return said(last?.some((effect) => effect.kind === "score" && effect.score === "variant"))
  const lengthens = /^If you already have Darkvision, wearing the \w+ increases its range by (\d+) feet\.$/.exec(sentence)
  if (lengthens) return last?.some((effect) => effect.kind === "sense" && effect.type === "darkvision") ? { effects: [], whole: true, lengthens: Number(lengthens[1]) } : unread
  const typed = item.conditionalBonuses?.find((bonus) => bonus.text === sentence)
  if (typed?.to === "armor-class" && JUDGED_ARMOR_CLASS.has(typed.appliesWhen)) return { effects: [{ kind: "unarmored-armor-class", value: typed.value }], whole: true }
  const found = bodyOf(sentence)
  if (!found) return unread
  const weapons = WEAPONS_CLAUSE.exec(found.body.replace(/^You /, "you "))
  if (weapons) {
    const ids = weapons[1].split(/ and (?:the )?/).map((name) => WEAPONS.get(name.toLowerCase()))
    return ids.every(Boolean) ? { effects: [{ kind: "weapons", weapons: ids as string[], damage: Number(weapons[2]) }], whole: true } : unread
  }
  // Clauses are joined by "and" before "you" or "your", or before a lowercase word after a comma ("and spell attack
  // rolls have"): a list of names ("Piercing, and Slashing") is never split.
  const clauses = found.body.split(/,? and (?=you |your )|, and (?=[a-z])|, (?=you |your )/)
  // Without a lead, a clause that does not begin with "you" or "your" is not said of the one who wears the item.
  const effects: ItemEffect[] = []
  let whole = true
  for (const clause of clauses) {
    const read = found.led || /^(?:you|your) /i.test(clause) ? readClause(clause, item) : undefined
    if (read) effects.push(...read)
    else whole = false
  }
  return { effects, whole }
}

const readings = new Map<string, ItemReading>()

/**
 * An item's standing effects read from its text, and the sentences told: each one with a clause the reader does not
 * know, whole. A set score's sentence is read only with the one after it that says the item does nothing for a higher
 * score.
 */
export function readItem(item: MagicItem): ItemReading {
  const known = readings.get(item.id)
  if (known) return known
  const sentences = (
    item.description
      .replace(/\s+/g, " ")
      .trim()
      .match(/[^.!?]+[.!?]+(?=\s|$)/g) ?? []
  ).map((sentence) => sentence.trim())
  let effects: GatedItemEffect[] = []
  const told: string[] = []
  let last: ItemEffect[] | undefined
  let closed = !!item.consumable
  let speciesGate: "not-dwarf" | undefined
  for (const sentence of sentences) {
    if (!closed && sentence.startsWith("If you aren’t a dwarf or duergar, you gain the following additional benefits while wearing the belt:")) {
      speciesGate = "not-dwarf"
      continue
    }
    const read = closed ? unread : readSentence(sentence, item, last)
    effects.push(...read.effects.map((effect) => (speciesGate ? { ...effect, speciesGate } : effect)))
    if (read.lengthens) effects = effects.map((effect) => (effect.kind === "sense" && effect.type === "darkvision" ? { ...effect, lengthens: read.lengthens } : effect))
    // A sentence that says no more than the one before it (a score's floor, the GM's choice) keeps what that one gave.
    last = !read.whole ? undefined : read.effects.length ? read.effects : last
    if (read.whole) continue
    told.push(sentence)
    // A list opened by a sentence the reader does not know may hold only for a kind of the item or under a condition.
    if (/:|the following/.test(sentence)) closed = true
  }
  // A set score without the sentence that spares a higher one is not read (unless the sentence itself states "unless your ... is already equal to or greater").
  const scored = effects.some((effect) => effect.kind === "score")
  const floored =
    sentences.some((sentence) => FLOOR.test(sentence.trim())) ||
    sentences.some((sentence) => /unless your \w+ is already equal to or greater than that score\.$/.test(sentence.trim()))
  const reading = scored && !floored ? { effects: effects.filter((effect) => effect.kind !== "score"), told: [...told] } : { effects, told }
  readings.set(item.id, reading)
  return reading
}

const IOUN_STONE_EFFECTS: Readonly<Record<string, ItemEffect[]>> = {
  Agility: [{ kind: "raise", ability: "dex", by: 2, maximum: 20 }],
  Awareness: [{ kind: "initiative-advantage" }, { kind: "check-advantage", skill: "perception" }],
  Fortitude: [{ kind: "raise", ability: "con", by: 2, maximum: 20 }],
  Insight: [{ kind: "raise", ability: "wis", by: 2, maximum: 20 }],
  Intellect: [{ kind: "raise", ability: "int", by: 2, maximum: 20 }],
  Leadership: [{ kind: "raise", ability: "cha", by: 2, maximum: 20 }],
  Regeneration: [{ kind: "regen-per-hour", amount: 15 }],
  Strength: [{ kind: "raise", ability: "str", by: 2, maximum: 20 }],
  Sustenance: [{ kind: "no-food-or-drink" }],
}

const NAMED_ITEM_EFFECTS: Readonly<Record<string, ItemEffect[]>> = {
  "quarterstaff-of-the-acrobat": [{ kind: "check-advantage", skill: "acrobatics" }],
  "hammer-of-thunderbolts": [{ kind: "might-of-giants", bonus: 4, maximum: 30 }],
  "arrow-catching-shield": [{ kind: "ranged-armor-class", value: 2 }],
  "demon-armor": [
    { kind: "language", language: "abyssal" },
    { kind: "unarmed-upgrade", dice: "1d8", type: "slashing", bonus: 1 },
  ],
  "dragon-scale-mail": [{ kind: "dragon-breath-save-advantage" }],
  "shield-of-missile-attraction": [{ kind: "ranged-weapon-resistance" }],
  "staff-of-the-magi": [{ kind: "save-advantage", against: "spells" }],
  "cloak-of-arachnida": [{ kind: "resistance", types: ["poison"] }, { kind: "speed", mode: "climb", feet: "walk" }, { kind: "spider-climb" }],
  "ring-of-spell-turning": [{ kind: "save-advantage", against: "spells" }],
  "scarab-of-protection": [{ kind: "save-advantage", against: "spells" }],
}

const BPS: readonly DamageTypeId[] = ["bludgeoning", "piercing", "slashing"]

/**
 * What an owned item gives by its text, whether or not it works now: a variant's typed score in place of "variant", and
 * a chosen Resistance as the type the entry keeps. A chosen Resistance with no type kept gives nothing.
 */
export function effectsOf(owned: OwnedItem): GatedItemEffect[] {
  const found = itemOf(owned)
  if (!found) return []
  if (found.item.id === "ioun-stone" && owned.variant && IOUN_STONE_EFFECTS[owned.variant]) {
    return IOUN_STONE_EFFECTS[owned.variant]
  }
  const extra = [...(NAMED_ITEM_EFFECTS[found.item.id] ?? [])]
  // Armor of Vulnerability: Resistance to one of Bludgeoning/Piercing/Slashing, Vulnerability to the other two.
  if (found.item.id === "armor-of-vulnerability" && owned.damageType && BPS.includes(owned.damageType)) {
    extra.push({ kind: "vulnerability", types: BPS.filter((t) => t !== owned.damageType) })
  }
  // Helm of Brilliance: Ruby Resistance gives Fire Resistance while at least one ruby remains.
  if (found.item.id === "helm-of-brilliance" && (owned.used?.rubies ?? 0) < 20) {
    extra.push({ kind: "resistance", types: ["fire"] })
  }
  // Ring of Elemental Command: Elemental Focus properties by linked plane (Air, Earth, Fire, Water).
  if (found.item.id === "ring-of-elemental-command") {
    const plane = owned.variant?.toLowerCase()
    if (plane === "air") extra.push({ kind: "language", language: "auran" }, { kind: "resistance", types: ["lightning"] })
    else if (plane === "earth") extra.push({ kind: "language", language: "terran" }, { kind: "resistance", types: ["acid"] }, { kind: "ignore-difficult-terrain" })
    else if (plane === "fire") extra.push({ kind: "language", language: "ignan" }, { kind: "immunity", types: ["fire"] })
    else if (plane === "water") extra.push({ kind: "language", language: "aquan" }, { kind: "speed", mode: "swim", feet: 60 }, { kind: "water-breathing" })
  }
  return [
    ...readItem(found.item).effects.flatMap((effect): GatedItemEffect[] => {
      if (effect.kind === "score" && effect.score === "variant") return found.variant?.strength ? [{ ...effect, score: found.variant.strength }] : []
      if (effect.kind === "chosen-resistance") return owned.damageType && effect.options.includes(owned.damageType) ? [{ kind: "resistance", types: [owned.damageType] }] : []
      return [effect]
    }),
    ...extra,
  ]
}

/** The effects of the hero's working items, each with the item's name. */
export function standingEffects(sheet: Sheet): { effect: ItemEffect; from: string }[] {
  return (sheet.items ?? [])
    .filter((owned) => isActive(sheet, owned))
    .flatMap((owned) =>
      effectsOf(owned)
        .filter((effect) => !(effect.speciesGate === "not-dwarf" && sheet.species === "dwarf"))
        .map((effect) => ({ effect, from: itemOf(owned)?.item.name ?? owned.id }))
    )
}

const kinds = <K extends ItemEffect["kind"]>(sheet: Sheet, kind: K) =>
  standingEffects(sheet).flatMap((entry) => (entry.effect.kind === kind ? [entry as { effect: Extract<ItemEffect, { kind: K }>; from: string }] : []))

/**
 * The ability scores the hero's items leave: a set score where it is higher than the hero's own, and a raise up to its
 * maximum. Gauntlets of Ogre Power make a Strength of 10 into 19, and leave one of 20 as it is.
 */
export function scoresWithItems(sheet: Sheet): Record<AbilityId, number> {
  const scores = { ...sheet.abilityScores }
  for (const { effect } of kinds(sheet, "raise")) scores[effect.ability] = Math.max(scores[effect.ability], Math.min(effect.maximum, scores[effect.ability] + effect.by))
  const might = kinds(sheet, "might-of-giants")[0]?.effect
  const hasGiantGear =
    !!might &&
    (sheet.items ?? []).some(
      (owned) => (owned.id === "belt-of-giant-strength" || owned.id === "gauntlets-of-ogre-power") && isActive(sheet, owned)
    )
  for (const { effect } of kinds(sheet, "score")) {
    if (typeof effect.score !== "number") continue
    const boosted = effect.ability === "str" && hasGiantGear && might ? Math.min(might.maximum, effect.score + might.bonus) : effect.score
    scores[effect.ability] = Math.max(scores[effect.ability], boosted)
  }
  return scores
}

/**
 * The hero's ability scores with their items, and the parts that sum to each: a raise adds its own part, and a set
 * score that beats the hero's own replaces the parts with the item's name and score.
 */
export function scorePartsWithItems(
  sheet: Sheet,
  base: Record<AbilityId, { score: number; parts: { from: string; value: number }[] }>
): Record<AbilityId, { score: number; parts: { from: string; value: number }[] }> {
  const out = Object.fromEntries(
    (Object.keys(base) as AbilityId[]).map((ability) => [ability, { score: base[ability].score, parts: [...base[ability].parts] }])
  ) as Record<AbilityId, { score: number; parts: { from: string; value: number }[] }>
  for (const { effect, from } of kinds(sheet, "raise")) {
    const entry = out[effect.ability]
    const next = Math.max(entry.score, Math.min(effect.maximum, entry.score + effect.by))
    if (next > entry.score) {
      entry.parts.push({ from, value: next - entry.score })
      entry.score = next
    }
  }
  const mightEntry = kinds(sheet, "might-of-giants")[0]
  const hasGiantGear =
    !!mightEntry &&
    (sheet.items ?? []).some(
      (owned) => (owned.id === "belt-of-giant-strength" || owned.id === "gauntlets-of-ogre-power") && isActive(sheet, owned)
    )
  for (const { effect, from } of kinds(sheet, "score")) {
    if (typeof effect.score !== "number") continue
    const entry = out[effect.ability]
    const boosted = effect.ability === "str" && hasGiantGear && mightEntry ? Math.min(mightEntry.effect.maximum, effect.score + mightEntry.effect.bonus) : effect.score
    if (boosted > entry.score) {
      entry.score = boosted
      entry.parts =
        boosted > effect.score && mightEntry
          ? [{ from, value: effect.score }, { from: mightEntry.from, value: boosted - effect.score }]
          : [{ from, value: effect.score }]
    }
  }
  return out
}

/** The damage types the hero's items give Resistance to. */
export const itemResistances = (sheet: Sheet): DamageTypeId[] => kinds(sheet, "resistance").flatMap(({ effect }) => effect.types)

/** The damage types the hero's items give Immunity to. */
export const itemImmunities = (sheet: Sheet): DamageTypeId[] => kinds(sheet, "immunity").flatMap(({ effect }) => effect.types)

/** The damage types the hero's cursed items give Vulnerability to (Armor of Vulnerability). */
export const itemVulnerabilities = (sheet: Sheet | undefined): DamageTypeId[] => (sheet ? kinds(sheet, "vulnerability").flatMap(({ effect }) => effect.types) : [])

/** Extra Armor Class against ranged attacks (Arrow-Catching Shield: +2). */
export const itemRangedArmorClass = (sheet: Sheet | undefined): number => (sheet ? kinds(sheet, "ranged-armor-class").reduce((sum, { effect }) => sum + effect.value, 0) : 0)

/** Whether a held item grants Resistance to damage from attacks made with Ranged weapons (Shield of Missile Attraction). */
export const itemResistsRangedWeapons = (sheet: Sheet | undefined): boolean => !!sheet && kinds(sheet, "ranged-weapon-resistance").length > 0

/** Unarmed Strike upgrade from worn items (Demon Armor: 1d8 Slashing, +1 attack & damage). */
export const itemUnarmedUpgrade = (sheet: Sheet | undefined): { dice: string; type: DamageTypeId; bonus: number } | undefined =>
  sheet ? kinds(sheet, "unarmed-upgrade")[0]?.effect : undefined

/** Whether a worn item grants Advantage on saves vs Dragon breath weapons (Dragon Scale Mail). */
export const itemDragonBreathSaveAdvantage = (sheet: Sheet | undefined): boolean => !!sheet && kinds(sheet, "dragon-breath-save-advantage").length > 0

/** The conditions the hero's items give Immunity to: a Periapt of Proof against Poison's Poisoned. */
export const itemConditionImmunities = (sheet: Sheet): ConditionId[] => kinds(sheet, "condition-immunity").flatMap(({ effect }) => effect.conditions)

/** The senses the hero's items give, each with how far it lengthens one the hero already has. */
export const itemSenses = (sheet: Sheet) => kinds(sheet, "sense").map(({ effect }) => effect)

/** Temporary senses granted by activated magic items (Gem of Seeing: Truesight 120 ft). */
export function itemActiveSenses(character: { spellEffects?: readonly SpellEffect[] } | undefined): { type: "truesight" | "darkvision" | "blindsight" | "tremorsense"; range: number }[] {
  const out: { type: "truesight" | "darkvision" | "blindsight" | "tremorsense"; range: number }[] = []
  if (character?.spellEffects?.some((e) => e.spell === "item:gem-of-seeing:truesight")) {
    out.push({ type: "truesight", range: 120 })
  }
  return out
}

/**
 * The hero's walking Speed with their items: raised to the most any item gives unless it is higher, and with no slowing
 * by Heavy Armor where an item says so. `own` is the Speed without them and `slowed` the feet heavy armor takes off.
 */
export function walkWithItems(sheet: Sheet, own: number, slowed: number): number {
  const unslowed = kinds(sheet, "unslowed").length > 0
  return Math.max(own - (unslowed ? 0 : slowed), ...kinds(sheet, "walk").map(({ effect }) => effect.feet))
}

/** The hero's walking Speed with their items, and the parts that sum to it. */
export function walkWithItemsParts(sheet: Sheet, ownParts: readonly { from: string; value: number }[], slowed: number): { speed: number; parts: { from: string; value: number }[] } {
  const unslowed = kinds(sheet, "unslowed").length > 0
  const parts = slowed && !unslowed ? [...ownParts, { from: "Heavy Armor", value: -slowed }] : [...ownParts]
  let speed = parts.reduce((sum, part) => sum + part.value, 0)
  let floor: { from: string; feet: number } | undefined
  for (const { effect, from } of kinds(sheet, "walk")) {
    if (effect.feet > speed && (!floor || effect.feet > floor.feet)) floor = { from, feet: effect.feet }
  }
  if (floor) return { speed: floor.feet, parts: [{ from: floor.from, value: floor.feet }] }
  return { speed, parts }
}

/** The Swim and Climb Speeds the hero's items give, at a walking Speed: the most of each. */
export function speedsWithItems(sheet: Sheet, walk: number): { swim?: number; climb?: number } {
  const speeds: { swim?: number; climb?: number } = {}
  for (const { effect } of kinds(sheet, "speed")) speeds[effect.mode] = Math.max(speeds[effect.mode] ?? 0, effect.feet === "walk" ? walk : effect.feet)
  return speeds
}

/** What the hero's items add to Armor Class as the sheet stands: Bracers of Defense's 2 with no armor and no Shield. */
export const itemArmorClassParts = (sheet: Sheet): { from: string; value: number }[] =>
  sheet.armor || sheet.shield ? [] : kinds(sheet, "unarmored-armor-class").filter(({ effect }) => effect.value !== 0).map(({ effect, from }) => ({ from, value: effect.value }))

/** What the hero's items add to Armor Class as the sheet stands: Bracers of Defense's 2 with no armor and no Shield. */
export const itemArmorClass = (sheet: Sheet): number => itemArmorClassParts(sheet).reduce((sum, part) => sum + part.value, 0)

/** Whether the hero's items train them with a weapon, by equipment id: Bracers of Archery's Longbow and Shortbow. */
export const itemTrainsWith = (sheet: Sheet, weaponId: string): boolean => kinds(sheet, "weapons").some(({ effect }) => effect.weapons.includes(weaponId))

/** What the hero's items add to the damage rolls of a weapon, by equipment id: Bracers of Archery's 2 with a Longbow. */
export const itemWeaponDamage = (sheet: Sheet, weaponId: string): number => kinds(sheet, "weapons").reduce((sum, { effect }) => sum + (effect.weapons.includes(weaponId) ? effect.damage : 0), 0)

/** Whether a worn item turns Critical Hits against the wearer into normal hits (Adamantine Armor). */
export const itemBlocksCrits = (sheet: Sheet | undefined): boolean => !!sheet && kinds(sheet, "no-crits").length > 0

/** Whether the hero's worn armor is Mithral (no Stealth Disadvantage, no Strength requirement). */
export const itemIsMithralArmor = (sheet: Sheet | undefined): boolean => !!sheet && kinds(sheet, "mithral-armor").length > 0

/** Whether a worn magic armor grants training with itself (Elven Chain). */
export const itemGrantsArmorProficiency = (sheet: Sheet | undefined): boolean => !!sheet && kinds(sheet, "armor-proficiency").length > 0

/** Unarmored base Armor Class formulas granted by worn items (Robe of the Archmagi: 15 + Dex). */
export const itemUnarmoredAcBase = (sheet: Sheet): { from: string; base: number }[] =>
  kinds(sheet, "unarmored-ac-base").map(({ effect, from }) => ({ from, base: effect.base }))

/** Disadvantage on spell attack rolls against the wearer (Spellguard Shield). */
export const itemSpellDefenseModes = (sheet: Sheet | undefined): { mode: "disadvantage"; from: string }[] =>
  sheet ? kinds(sheet, "spell-attack-disadvantage").map(({ from }) => ({ mode: "disadvantage" as const, from })) : []

/** Whether a worn item grants immunity to a spell (Brooch of Shielding vs Magic Missile, Amulet of Proof against Detection and Location vs Divination, Ring of Mind Shielding vs thought/lie spells). */
export const itemWardsSpell = (sheet: Sheet | undefined, spellId: string): boolean => {
  if (!sheet) return false
  if (kinds(sheet, "spell-immunity").some(({ effect }) => effect.spell === spellId)) return true
  if (kinds(sheet, "divination-immunity").length > 0 && spellById.get(spellId)?.school === "divination") return true
  if (kinds(sheet, "mind-shielding").length > 0 && (spellId === "detect-thoughts" || spellId === "zone-of-truth")) return true
  return false
}

/** Whether a held item lets the wearer ignore Half Cover on spell attack rolls (Wand of the War Mage). */
export const itemIgnoresHalfCoverSpells = (sheet: Sheet | undefined): boolean => !!sheet && kinds(sheet, "ignore-half-cover-spells").length > 0

/** Disadvantage on Perception checks to perceive the wearer (Cloak of Elvenkind). */
export const itemPerceptionDisadvantageAgainst = (sheet: Sheet | undefined): { mode: "disadvantage"; from: string }[] =>
  sheet ? kinds(sheet, "perception-disadvantage-against").map(({ from }) => ({ mode: "disadvantage" as const, from })) : []

/** Whether a worn item prevents Difficult Terrain from costing extra movement (Ring of Free Action). */
export const itemIgnoresDifficultTerrain = (sheet: Sheet | undefined): boolean => !!sheet && kinds(sheet, "ignore-difficult-terrain").length > 0

/** Conditions that magic cannot inflict on the wearer (Ring of Free Action: Paralyzed, Restrained). */
export const itemMagicConditionImmunities = (sheet: Sheet | undefined): ConditionId[] =>
  sheet ? kinds(sheet, "magic-condition-immunity").flatMap(({ effect }) => effect.conditions) : []

/** Whether a worn item prevents falling damage (Ring of Feather Falling). */
export const itemBlocksFallDamage = (sheet: Sheet | undefined): boolean => !!sheet && kinds(sheet, "no-fall-damage").length > 0

/** Incoming damage reductions granted by worn items (Ring of Warmth: -2d8 Cold). */
export const itemDamageReductions = (sheet: Sheet | undefined): { from: string; type: DamageTypeId; dice: string }[] =>
  sheet ? kinds(sheet, "damage-reduction").map(({ effect, from }) => ({ from, type: effect.type, dice: effect.dice })) : []

const ZERO_SPEED_CONDITIONS = new Set<ConditionId>(["grappled", "paralyzed", "petrified", "restrained", "stunned", "unconscious"])

/** Disadvantage on attack rolls against a wearer of Cloak of Displacement (suppressed when Speed is 0 or after taking damage until start of next turn). */
export function itemAttackDefenseModes(target: {
  sheet?: Sheet
  conditions?: readonly { id: ConditionId }[]
  turnEffects?: readonly { id: string }[]
  spellEffects?: readonly SpellEffect[]
}): { mode: "disadvantage"; from: string }[] {
  const out: { mode: "disadvantage"; from: string }[] = []
  if (target.spellEffects?.some((e) => e.spell === "item:robe-of-scintillating-colors:active")) {
    out.push({ mode: "disadvantage", from: "Robe of Scintillating Colors" })
  }
  if (!target.sheet) return out
  for (const { effect, from } of kinds(target.sheet, "attack-disadvantage-against")) {
    if (effect.suppressedAtZeroSpeed && target.conditions?.some((c) => ZERO_SPEED_CONDITIONS.has(c.id))) continue
    if (effect.suppressedOnDamage && target.turnEffects?.some((e) => e.id === "cloak-of-displacement:suppressed")) continue
    out.push({ mode: "disadvantage", from })
  }
  return out
}

/** Walking speed multiplier from active magic items (Boots of Speed: 2x). */
export const itemActiveSpeedMultiplier = (character: { spellEffects?: readonly SpellEffect[] } | undefined): number =>
  character?.spellEffects?.some((e) => e.spell === "item:boots-of-speed:active") ? 2 : 1

/** Minimum Death Saving Throw die value granted by worn items (Periapt of Wound Closure: 10). */
export const itemDeathSaveFloor = (sheet: Sheet | undefined): number | undefined => {
  if (!sheet) return undefined
  const floors = kinds(sheet, "death-save-floor").map(({ effect }) => effect.floor)
  return floors.length ? Math.max(...floors) : undefined
}

/** Whether a worn item doubles Hit Points restored by Hit Point Dice (Periapt of Wound Closure). */
export const itemDoublesHitDiceHealing = (sheet: Sheet | undefined): boolean => !!sheet && kinds(sheet, "double-hit-dice-healing").length > 0

/** Regeneration dice per 10 minutes while at 1+ HP (Ring of Regeneration: 1d6). */
export const itemRegenPer10Min = (sheet: Sheet | undefined): string[] => (sheet ? kinds(sheet, "regen-per-10min").map(({ effect }) => effect.dice) : [])

/** Flat regeneration HP per hour while at 1+ HP (Ioun Stone of Regeneration: 15). */
export const itemRegenPerHour = (sheet: Sheet | undefined): number => (sheet ? kinds(sheet, "regen-per-hour").reduce((sum, { effect }) => sum + effect.amount, 0) : 0)

/** Whether a worn item lets the wearer breathe underwater or in any environment (Cloak of the Manta Ray, Necklace of Adaptation). */
export const itemBreathesUnderwater = (sheet: Sheet | undefined): boolean =>
  !!sheet && (kinds(sheet, "water-breathing").length > 0 || kinds(sheet, "breathe-anywhere").length > 0)

/** Whether a worn item protects from extreme cold temperatures (Boots of the Winterlands, Ring of Warmth). */
export const itemColdWeatherImmune = (sheet: Sheet | undefined): boolean => !!sheet && kinds(sheet, "cold-weather-immune").length > 0

/** Languages granted by worn items (Belt of Dwarvenkind: Dwarvish). */
export const itemLanguages = (sheet: Sheet | undefined): string[] => (sheet ? kinds(sheet, "language").map(({ effect }) => effect.language) : [])

/** Conditional bonus to a skill granted by worn items (Gloves of Swimming and Climbing: +5 Athletics to climb or swim). */
export const itemConditionalSkillBonuses = (sheet: Sheet | undefined, skill: SkillId): { from: string; value: number; when: string }[] =>
  sheet ? kinds(sheet, "conditional-skill-bonus").filter(({ effect }) => effect.skill === skill).map(({ effect, from }) => ({ from, value: effect.value, when: effect.when })) : []

/** Hit Point maximum increases from attuned items (Berserker Axe: +1 per level). */
export const itemHitPointParts = (sheet: Sheet): { from: string; value: number }[] =>
  kinds(sheet, "hp-per-level").map(({ effect, from }) => ({ from, value: effect.perLevel * sheet.level }))

/** Attack roll Advantage/Disadvantage from magic weapons and items (Oathbow, Berserker Axe, Demon Armor, Ring of Elemental Command, Candle of Invocation). */
export function itemAttackOffenseModes(
  attacker: { sheet?: Sheet; spellEffects?: readonly SpellEffect[] },
  target: { id?: string; statBlock?: string; dead?: true },
  attack: { id: string }
): { mode: "advantage" | "disadvantage"; from: string }[] {
  const sheet = attacker.sheet
  if (!sheet) return []
  const out: { mode: "advantage" | "disadvantage"; from: string }[] = []
  // Candle of Invocation: Advantage on D20 Tests while within its 30-ft Dim Light.
  if (attacker.spellEffects?.some((e) => e.spell === "item:candle-of-invocation:lit")) {
    out.push({ mode: "advantage", from: "Candle of Invocation" })
  }
  // Ring of Elemental Command: Elemental Bane gives Advantage on attack rolls against Elementals.
  const elemRing = (sheet.items ?? []).some((owned) => owned.id === "ring-of-elemental-command" && isActive(sheet, owned))
  if (elemRing && target.statBlock && monsterById.get(target.statBlock)?.type.toLowerCase() === "elemental") {
    out.push({ mode: "advantage", from: "Ring of Elemental Command" })
  }
  // Berserker Axe: Disadvantage on attack rolls with weapons other than the Berserker Axe.
  const berserker = (sheet.items ?? []).find((owned) => owned.id === "berserker-axe" && owned.attuned)
  if (berserker && berserker.base && berserker.base !== attack.id) {
    out.push({ mode: "disadvantage", from: "Berserker Axe" })
  }
  // Oathbow: Advantage against sworn enemy with the Oathbow; Disadvantage with other weapons while sworn enemy lives.
  const sworn = attacker.spellEffects?.find((e) => e.spell === "item:oathbow:sworn" && e.choice)
  const oathbow = (sheet.items ?? []).find((owned) => owned.id === "oathbow" && isActive(sheet, owned))
  if (sworn?.choice && oathbow) {
    if (oathbow.base === attack.id && target.id === sworn.choice) {
      out.push({ mode: "advantage", from: "Oathbow" })
    } else if (oathbow.base !== attack.id) {
      out.push({ mode: "disadvantage", from: "Oathbow" })
    }
  }
  // Demon Armor: Disadvantage on attack rolls against demons.
  const demonArmor = (sheet.items ?? []).some((owned) => owned.id === "demon-armor" && isActive(sheet, owned))
  if (demonArmor && target.id && /demon|balor|glabrezu|hezrou|marilith|nalfeshnee|quasit|vrock|dretch/i.test(target.id)) {
    out.push({ mode: "disadvantage", from: "Demon Armor" })
  }
  return out
}

/** Active temporary ability modifier overrides from drunk potions / activated items (e.g. Potion of Giant Strength). */
export function abilityModifiersWithItemEffects(
  character: { spellEffects?: readonly SpellEffect[] } | undefined,
  base: Record<AbilityId, number>
): Record<AbilityId, number> {
  const giant = character?.spellEffects?.find((effect) => effect.spell === "potion-of-giant-strength" && typeof effect.amount === "number")
  if (!giant?.amount) return base
  const mod = Math.floor((giant.amount - 10) / 2)
  return mod > base.str ? { ...base, str: mod } : base
}

/** Active temporary damage resistances from drunk potions / activated items (e.g. Potion of Gaseous Form). */
export function itemActiveResistances(character: { spellEffects?: readonly SpellEffect[] } | undefined): DamageTypeId[] {
  const out: DamageTypeId[] = []
  for (const effect of character?.spellEffects ?? []) {
    if (effect.spell === "gaseous-form") out.push("bludgeoning", "piercing", "slashing")
  }
  return out
}

/** Active temporary damage immunities from activated magic items (e.g. Armor of Invulnerability). */
export function itemActiveImmunities(character: { spellEffects?: readonly SpellEffect[] } | undefined): DamageTypeId[] {
  const out: DamageTypeId[] = []
  for (const effect of character?.spellEffects ?? []) {
    if (effect.spell === "item:armor-of-invulnerability") out.push("bludgeoning", "piercing", "slashing")
  }
  return out
}

/** Active temporary condition immunities from drunk potions / activated items (e.g. Gaseous Form's Prone immunity). */
export function itemActiveConditionImmunities(character: { spellEffects?: readonly SpellEffect[] } | undefined): ConditionId[] {
  const out: ConditionId[] = []
  for (const effect of character?.spellEffects ?? []) {
    if (effect.spell === "gaseous-form") out.push("prone")
  }
  return out
}

/** Active temporary Fly Speed from drunk potions / activated items (Gaseous Form 10 ft, Winged Boots, Wings of Flying, Broom of Flying, Ring of Elemental Command Air). */
export function itemActiveFlySpeed(character: { sheet?: Sheet; spellEffects?: readonly SpellEffect[] } | undefined): number | undefined {
  const speeds: number[] = []
  for (const effect of character?.spellEffects ?? []) {
    if (effect.spell === "gaseous-form") speeds.push(10)
    else if (effect.spell === "potion-of-flying" && typeof effect.amount === "number") speeds.push(effect.amount)
    else if (effect.spell === "item:fly" && typeof effect.amount === "number") speeds.push(effect.amount)
  }
  const sheet = character?.sheet
  if (sheet && (sheet.items ?? []).some((owned) => owned.id === "ring-of-elemental-command" && owned.variant?.toLowerCase() === "air" && isActive(sheet, owned))) {
    speeds.push(30)
  }
  return speeds.length ? Math.max(...speeds) : undefined
}

/** Advantage the hero's items give an ability check with a skill, each with the item: a Cloak of Elvenkind's on Stealth. */
export function itemCheckModes(sheet: Sheet | undefined, check: Check): { mode: "advantage"; from: string }[] {
  if (!sheet || check.kind !== "skill") return []
  return kinds(sheet, "check-advantage").flatMap(({ effect, from }) => (effect.skill === check.skill ? [{ mode: "advantage" as const, from }] : []))
}

/** Whether the hero's items give Advantage on Initiative: a Sentinel Shield. */
export const itemInitiativeAdvantage = (sheet: Sheet | undefined): boolean => !!sheet && kinds(sheet, "initiative-advantage").length > 0

/**
 * Advantage the hero's items give a saving throw, each with the item. `against` names the conditions it is made to
 * avoid or end (a Periapt of Health's Poisoned). `from` is what forces it: a spell, which a Mantle of Spell Resistance
 * and a Robe of the Archmagi answer, another magical effect, which only the Robe does, or anything else, which neither does.
 */
export function itemSaveModes(sheet: Sheet | undefined, against: readonly ConditionId[] = [], from: "spell" | "magic" | "other" = "other"): { mode: "advantage"; from: string }[] {
  if (!sheet) return []
  return kinds(sheet, "save-advantage").flatMap(({ effect, from: item }) => {
    const applies = effect.against === "spells" ? from === "spell" : effect.against === "magic" ? from !== "other" : against.includes(effect.against)
    return applies ? [{ mode: "advantage" as const, from: item }] : []
  })
}

/** Magic Resistance aura radius granted by active items (Holy Avenger: 10 ft, or 30 ft at Paladin level 17+). */
export function itemMagicResistanceAura(sheet: Sheet | undefined): { radius: number; from: string } | undefined {
  if (!sheet) return undefined
  const auras = kinds(sheet, "magic-resistance-aura")
  if (!auras.length) return undefined
  const paladinLevel = classLevelOf(sheet, "paladin")
  let best: { radius: number; from: string } | undefined
  for (const { effect, from } of auras) {
    const radius = effect.highLevelRadius && paladinLevel >= 17 ? effect.highLevelRadius : effect.radius
    if (!best || radius > best.radius) best = { radius, from }
  }
  return best
}

/** Disadvantage on Strength and Constitution checks/saves inflicted by Staff of Withering (`item:staff-of-withering:withered`). */
export function itemWitheredModes(
  character: { spellEffects?: readonly SpellEffect[] } | undefined,
  ability: AbilityId
): { mode: "disadvantage"; from: string }[] {
  if (!character?.spellEffects?.some((e) => e.spell === "item:staff-of-withering:withered")) return []
  return ability === "str" || ability === "con" ? [{ mode: "disadvantage", from: "Staff of Withering" }] : []
}

const titled = (id: string) => id.replace(/(^|-)([a-z])/g, (_, dash: string, letter: string) => (dash ? " " : "") + letter.toUpperCase())
const listed = (words: readonly string[]) => (words.length > 1 ? `${words.slice(0, -1).join(", ")} and ${words.at(-1)}` : (words[0] ?? ""))
const nameOf = (list: readonly { id: string; name: string }[], id: string) => list.find((entry) => entry.id === id)?.name ?? titled(id)

// One effect in a few plain words.
function effectWord(effect: ItemEffect): string {
  switch (effect.kind) {
    case "resistance":
      return `Resistance to ${listed(effect.types.map(titled))}`
    case "chosen-resistance":
      return "Resistance to one damage type, not yet chosen"
    case "immunity":
      return `Immunity to ${listed(effect.types.map(titled))} Damage`
    case "condition-immunity":
      return `Immunity to ${listed(effect.conditions.map(titled))}`
    case "score":
      return `${nameOf(abilities, effect.ability)} ${effect.score}`
    case "raise":
      return `+${effect.by} to ${nameOf(abilities, effect.ability)}, to ${effect.maximum}`
    case "walk":
      return `Speed ${effect.feet} ft`
    case "unslowed":
      return "No Slowing by Heavy Armor"
    case "speed":
      return effect.feet === "walk" ? `${titled(effect.mode)} Speed equal to Speed` : `${titled(effect.mode)} Speed ${effect.feet} ft`
    case "sense":
      return effect.lengthens ? `${titled(effect.type)} ${effect.range} ft, or ${effect.lengthens} ft more` : `${titled(effect.type)} ${effect.range} ft`
    case "check-advantage":
      return `Advantage on ${nameOf(skills, effect.skill)} Checks`
    case "initiative-advantage":
      return "Advantage on Initiative"
    case "save-advantage":
      return `Advantage on Saving Throws ${effect.against === "spells" ? "against Spells" : effect.against === "magic" ? "against Spells and Magical Effects" : `against ${titled(effect.against)}`}`
    case "unarmored-armor-class":
      return `+${effect.value} to Armor Class with No Armor or Shield`
    case "weapons":
      return `Training with the ${listed(effect.weapons.map((id) => nameOf(equipment, id)))}, +${effect.damage} to Their Damage Rolls`
    case "no-crits":
      return "Critical Hits Become Normal Hits"
    case "mithral-armor":
      return "No Stealth Disadvantage or Strength Requirement"
    case "armor-proficiency":
      return "Trained with This Armor"
    case "unarmored-ac-base":
      return `Base Armor Class ${effect.base} + Dexterity Unarmored`
    case "spell-attack-disadvantage":
      return "Disadvantage on Spell Attacks Against You"
    case "spell-immunity":
      return `Immunity to ${titled(effect.spell)}`
    case "ignore-half-cover-spells":
      return "Ignore Half Cover on Spell Attacks"
    case "perception-disadvantage-against":
      return "Disadvantage on Perception Checks to Perceive You"
    case "ignore-difficult-terrain":
      return "Ignore Difficult Terrain"
    case "magic-condition-immunity":
      return `Magic Cannot Inflict ${listed(effect.conditions.map(titled))}`
    case "no-fall-damage":
      return "No Falling Damage"
    case "damage-reduction":
      return `Reduce ${titled(effect.type)} Damage by ${effect.dice}`
    case "silent-steps":
      return "Silent Steps"
    case "jump-boost":
      return `Jump up to ${effect.feet} ft for ${effect.cost} ft of Movement`
    case "cold-weather-immune":
      return "Unharmed by Extreme Cold"
    case "ignore-difficult-terrain-kind":
      return "Ignore Ice and Snow Difficult Terrain"
    case "water-breathing":
      return "Breathe Underwater"
    case "breathe-anywhere":
      return "Breathe in Any Environment"
    case "spider-climb":
      return "Move Across Vertical Surfaces and Ceilings"
    case "eagle-vision":
      return "Keen Distant Sight"
    case "conditional-skill-bonus":
      return `+${effect.value} to ${nameOf(skills, effect.skill)} (${effect.when})`
    case "attack-disadvantage-against":
      return "Disadvantage on Attacks Against You"
    case "death-save-floor":
      return `Death Saves Below ${effect.floor} Count as ${effect.floor}`
    case "double-hit-dice-healing":
      return "Double Hit Point Die Healing"
    case "regen-per-10min":
      return `Regain ${effect.dice} HP per 10 Minutes`
    case "regen-per-hour":
      return `Regain ${effect.amount} HP per Hour`
    case "divination-immunity":
      return "Untargetable by Divination Spells"
    case "mind-shielding":
      return "Immune to Thought-Reading and Lie Detection"
    case "language":
      return `Know ${titled(effect.language)}`
    case "conditional-advantage":
      return `Advantage on ${nameOf(skills, effect.skill)} (${effect.when})`
    case "light-blindness":
      return `Light/Daylight Blindness (DC ${effect.lightDc}/${effect.daylightDc} Con)`
    case "no-food-or-drink":
      return "No Need to Eat or Drink"
    case "wake-on-combat":
      return "Awakens Sleeping Allies at Combat Start"
    case "magic-resistance-aura":
      return `${effect.radius}-ft Magic Resistance Aura`
    case "hp-per-level":
      return `+${effect.perLevel} Hit Point Maximum per Level`
    case "might-of-giants":
      return `+${effect.bonus} to Giant Strength Item (max ${effect.maximum})`
    case "vulnerability":
      return `Vulnerability to ${listed(effect.types.map(titled))} Damage`
    case "ranged-armor-class":
      return `+${effect.value} AC vs Ranged Attacks`
    case "ranged-weapon-resistance":
      return "Resistance to Ranged Weapon Damage"
    case "unarmed-upgrade":
      return `Unarmed Strikes ${effect.dice} ${titled(effect.type)}, +${effect.bonus} to Hit and Damage`
    case "dragon-breath-save-advantage":
      return "Advantage on Saves vs Dragon Breath Weapons"
  }
}

/** What an owned item gives by its text, in a few plain words: "Strength 19", "Resistance to Fire". None when it gives nothing read. */
export function effectWords(owned: OwnedItem): string | undefined {
  const found = itemOf(owned)
  if (!found) return undefined
  const effects = effectsOf(owned)
  // A chosen Resistance with no type kept is named as not chosen.
  const unchosen = readItem(found.item).effects.filter((effect) => effect.kind === "chosen-resistance" && !effects.some((given) => given.kind === "resistance"))
  const words = [...effects, ...unchosen].map(effectWord)
  return words.length ? words.join(", ") : undefined
}

/**
 * Why an owned item's chosen damage type is wrong: one the item needs and the entry lacks, one it does not offer, or one
 * on an item that takes none.
 */
export function damageTypeProblem(owned: OwnedItem): string | undefined {
  const found = itemOf(owned)
  if (!found) return undefined
  const chosen =
    found.item.id === "potion-of-resistance"
      ? { kind: "chosen-resistance" as const, options: tableTypes(found.item) }
      : readItem(found.item).effects.find((effect) => effect.kind === "chosen-resistance")
  const name = found.item.name
  if (!chosen) return owned.damageType ? `${name} takes no damage type` : undefined
  if (!owned.damageType) return `${name} gives Resistance to one damage type the GM chooses, and the sheet names none`
  return chosen.options.includes(owned.damageType) ? undefined : `${name} gives Resistance to one of ${listed(chosen.options.map(titled))}, and not ${titled(owned.damageType)}`
}

/**
 * The words of an item's text the game master is told, where the reader settles what the game runs of it: the sentences
 * it did not read, whole, within about 300 characters. None for an item it reads nothing of, or every sentence of.
 */
export function toldText(item: MagicItem): string | undefined {
  const { effects, told } = readItem(item)
  if (!effects.length || !told.length) return undefined
  let line = ""
  for (const sentence of told) {
    if (line && line.length + sentence.length > 300) break
    line += `${line ? " " : ""}${sentence}`
  }
  return line
}
