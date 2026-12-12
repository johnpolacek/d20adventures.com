import type { AbilityId, ClassId, DamageTypeId } from "@d20/srd"
import { classById } from "@d20/srd/classes"
import { equipmentById } from "@d20/srd/equipment"
import { magicItemRules } from "@d20/srd/magic-item-rules"
import { magicItemById } from "@d20/srd/magic-items"
import type { Bonus, MagicItem, MagicItemVariant } from "@d20/srd/schema/magic-items"
import { skillById } from "@d20/srd/skills"
import { spellById } from "@d20/srd/spells"
import { hasFeature } from "./feature-rules"
import { damageTypeProblem, effectWords, itemArmorClassParts, readItem, toldText } from "./item-effects"
import { chargesOf, itemUseProblems, itemUseWords, usedParts } from "./item-use"
import { classLevels } from "./multiclass"
import type { OwnedItem, Sheet } from "./sheet"

type BonusTarget = Bonus["to"]

/**
 * Magic items a hero owns, by the SRD 5.2.1, as pure functions: what each is, whether it works now, the bonuses the
 * engine adds for it, Attunement and its limit, and the words the sheet and the game master are given.
 *
 * An item works while it is worn or wielded, and while the hero is attuned to it where it needs Attunement. A magic
 * weapon, armor or Shield is wielded or worn when the sheet's `weapons`, `armor` or `shield` holds its base equipment:
 * the magic one stands in place of the plain one, by that one path. Other items are worn whenever they are owned.
 *
 * The engine adds an item's typed bonuses to Armor Class, saving throws, ability checks, Initiative, spell attack rolls
 * and spell save DC, and a magic weapon's to its attack and damage rolls. What else an item does is told to the game
 * master by its text and changes no number. A potion's count and a wand's charges are kept on its entry when they come.
 */

const attunementRule = magicItemRules.find((rule) => rule.kind === "attunement")
/** "You can be attuned to no more than three magic items at a time." */
export const ATTUNEMENT_LIMIT = attunementRule && "maxItems" in attunementRule ? attunementRule.maxItems : 3
/**
 * The class features that raise how many magic items a hero can be attuned to at once, and to how many: a Thief's Use
 * Magic Device, "You can attune to up to four magic items at once." The data types no number, so it is the text's.
 */
const ATTUNEMENT_RAISED: Readonly<Record<string, number>> = { "thief-use-magic-device": 4 }
/** How many magic items a hero can be attuned to at once: three, or more where a class feature raises it. */
export const attunementLimitOf = (sheet: Sheet): number =>
  Math.max(ATTUNEMENT_LIMIT, ...Object.entries(ATTUNEMENT_RAISED).flatMap(([feature, limit]) => (hasFeature({ sheet }, feature) ? [limit] : [])))

/** The item an entry names, with the variant it is where the item comes in several. None for an id the SRD lacks. */
export function itemOf(owned: OwnedItem): { item: MagicItem; variant?: MagicItemVariant } | undefined {
  const item = magicItemById.get(owned.id)
  if (!item) return undefined
  let variant = item.variants?.find((v) => v.name === owned.variant)
  if (!variant && owned.id === "spell-scroll" && owned.variant) {
    const spell = spellById.get(owned.variant)
    if (spell) variant = item.variants?.find((v) => v.spellLevel === spell.level)
  }
  return { item, variant }
}

/**
 * An owned item's name: "Longsword +1", "Shield +2", "Wand of the War Mage +1", "Flame Tongue (Longsword)",
 * "Potion of Healing (greater)", "Feather Token (Anchor)", "Spell Scroll (Fireball)".
 */
export function itemName(owned: OwnedItem): string {
  const found = itemOf(owned)
  if (!found) return owned.id
  const { item } = found
  if (owned.id === "spell-scroll" && owned.variant) {
    const spell = spellById.get(owned.variant)
    if (spell) return `${item.name} (${spell.name})`
  }
  const base = owned.base ? equipmentById.get(owned.base)?.name : undefined
  if (owned.variant && /^\+\d$/.test(owned.variant)) {
    const stem = item.name.replace(/, \+1, \+2, or \+3$/, "")
    return `${base && ["Weapon", "Armor", "Shield", "Ammunition"].includes(stem) ? base : stem} ${owned.variant}`
  }
  if (owned.variant) return owned.variant.includes(" of ") ? owned.variant : `${item.name} (${owned.variant})`
  return base && base !== item.name ? `${item.name} (${base})` : item.name
}

/** Whether an item asks for Attunement before its magic works. */
export const needsAttunement = (owned: OwnedItem): boolean => !!magicItemById.get(owned.id)?.attunement

// The equipment kind an item's base must be: ammunition, a weapon, or armor (a Shield among it).
const baseKind = (item: MagicItem) => (item.base?.any?.includes("ammunition") ? "ammunition" : item.category === "weapon" ? "weapon" : "armor")

/** Whether an item is a magic weapon a hero attacks with: one built on a weapon. Ammunition is not. */
const isWeapon = (item: MagicItem) => !!item.base && baseKind(item) === "weapon"

/**
 * Whether an owned item is worn or wielded: a magic weapon whose base is among the sheet's weapons, magic armor whose
 * base is the armor worn, a magic Shield while the sheet carries a Shield. Any other item is worn while owned.
 */
export function isWorn(sheet: Sheet, owned: OwnedItem): boolean {
  const item = magicItemById.get(owned.id)
  if (!item?.base || !owned.base) return true
  const entry = equipmentById.get(owned.base)
  if (entry?.kind === "weapon") return (sheet.weapons ?? []).includes(owned.base)
  if (entry?.kind === "armor") return entry.category === "shield" ? !!sheet.shield : sheet.armor === owned.base
  return true
}

/** Whether an owned item's magic works now: it is worn or wielded, and attuned where it needs Attunement. */
export const isActive = (sheet: Sheet, owned: OwnedItem): boolean => !!itemOf(owned) && (!needsAttunement(owned) || !!owned.attuned) && isWorn(sheet, owned)

/** The bonus targets the engine adds an item's bonus to. Attack and damage rolls count only for a magic weapon. */
const RUN_TARGETS = new Set<string>(["armor-class", "saving-throws", "ability-checks", "initiative", "spell-attack-rolls", "spell-save-dc", "proficiency-bonus"])
const runs = (item: MagicItem, to: BonusTarget): boolean =>
  RUN_TARGETS.has(to) || (to.endsWith("-checks") && skillById.has(to.slice(0, -7))) || ((to === "attack-rolls" || to === "damage-rolls") && isWeapon(item))

// An item's plain bonuses: its variant's, or its own. None where the data marks its bonuses as not fully typed (Defender).
function typedBonuses(item: MagicItem, variant: MagicItemVariant | undefined): { to: BonusTarget; value: number }[] {
  if (item.untyped?.includes("bonuses")) return []
  return variant?.bonuses ?? item.bonuses ?? item.variants?.[0]?.bonuses ?? []
}

/** The bonuses of an owned item the engine adds, whether or not the item works now. */
export function bonusesRun(owned: OwnedItem): { to: BonusTarget; value: number }[] {
  const found = itemOf(owned)
  return found ? typedBonuses(found.item, found.variant).filter((bonus) => runs(found.item, bonus.to)) : []
}

/**
 * Each working item's bonus to a roll or number, with the item's name, other than a magic weapon's own attack and
 * damage rolls: a Ring of Protection's +1 to Armor Class and saving throws, Plate Armor +1's +1, Bracers of Defense's +2.
 */
export function itemBonusParts(sheet: Sheet, to: BonusTarget): { from: string; value: number }[] {
  if (to === "attack-rolls" || to === "damage-rolls") return []
  const typed = (sheet.items ?? [])
    .filter((owned) => isActive(sheet, owned))
    .flatMap((owned) => {
      const value = bonusesRun(owned).reduce((total, bonus) => total + (bonus.to === to ? bonus.value : 0), 0)
      return value !== 0 ? [{ from: itemName(owned), value }] : []
    })
  return to === "armor-class" ? [...typed, ...itemArmorClassParts(sheet)] : typed
}

/**
 * What the hero's working items add to a roll or number, other than a magic weapon's own attack and damage rolls:
 * a Ring of Protection's 1 to Armor Class and to every saving throw, Plate Armor +1's 1 to Armor Class, a Stone of Good
 * Luck's 1 to ability checks.
 */
export function itemBonus(sheet: Sheet, to: BonusTarget): number {
  return itemBonusParts(sheet, to).reduce((sum, part) => sum + part.value, 0)
}

export type MagicWeaponExtraDamage = {
  dice: string
  type: DamageTypeId | "weapon"
  /** If set, applies only against targets whose SRD monster type (lowercased) is in this list (e.g. ["dragon"]). */
  vsTypes?: string[]
  /** Applies only on ranged attacks (Dwarven Thrower). */
  rangedOnly?: true
  /** Applies only while this spellEffect id is active on the attacker (Flame Tongue ablaze). */
  whenActive?: string
}

export type MagicWeaponNat20 = {
  amount?: number
  type: DamageTypeId
  /** Higher flat amount against listed creature types (Mace of Smiting: 14 vs Construct, 7 otherwise). */
  vsTypes?: string[]
  vsTypeAmount?: number
  /** Excluded creature types (Sword of Life Stealing: Construct, Undead). */
  excludeTypes?: string[]
  /** Attacker gains Temporary HP equal to this damage taken (Sword of Life Stealing). */
  tempHpFromDamage?: true
  /** Inflicts this many Exhaustion levels (Sword of Sharpness: 1). */
  exhaustion?: number
  /** Destroys matching creature types if at or below `maxHp` HP after damage (Mace of Smiting: Construct <= 25). */
  destroyVsTypesAtOrBelow?: { vsTypes: string[]; maxHp: number }
  /** Vorpal Sword: decapitates/kills creature if vulnerable (not Slashing-immune & no Legendary Resistance), else deals `amount` extra Slashing. */
  decapitateOrExtra?: number
  /** Save-or-slay on nat 20 (Nine Lives Stealer DC 15 Con if <100 HP, Hammer of Thunderbolts Giant's Bane DC 17 Con vs Giant). */
  saveOrSlay?: { ability: AbilityId; dc: number; maxHp?: number; vsTypes?: string[]; excludeTypes?: string[]; requiresItem?: string[] }
}

export type MagicWeaponHitSave = {
  ability: AbilityId
  dc: number
  vsTypes?: string[]
  maxHpAfter?: number
  onFail: "prone" | "block-healing" | "destroy" | "poison-2d10"
  onSuccess?: "frightened"
  whenActive?: string
}

export type MagicWeaponProfile = {
  id: string
  name: string
  attack: number
  damage: number
  extraDamage: MagicWeaponExtraDamage[]
  retype?: DamageTypeId
  finesse?: true
  /** Additional weapon proficiency ids that qualify the wielder (Sun Blade: Shortsword). */
  altProficiencies?: string[]
  thrown?: { normal: number; long: number; returns?: true }
  ignoresResistance?: DamageTypeId
  vsTypeBonus?: { vsTypes: string[]; attackDelta: number; damageDelta: number }
  onNat20?: MagicWeaponNat20
  hitSave?: MagicWeaponHitSave
}

const CREATURE_TYPES = ["aberration", "beast", "celestial", "construct", "dragon", "elemental", "fey", "fiend", "giant", "humanoid", "monstrosity", "ooze", "plant", "undead"] as const

function weaponExtraDamageOf(item: MagicItem): MagicWeaponExtraDamage[] {
  if (!isWeapon(item)) return []
  if (item.id === "flame-tongue") return [{ dice: "2d6", type: "fire", whenActive: "item:flame-tongue:ablaze" }]
  if (item.id === "thunderous-greatclub") return [{ dice: "1d8", type: "thunder" }]
  if (item.id === "dwarven-thrower") {
    return [
      { dice: "1d8", type: "force", rangedOnly: true },
      { dice: "1d8", type: "force", rangedOnly: true, vsTypes: ["giant"] },
    ]
  }
  if (!item.damage?.length) return []
  const out: MagicWeaponExtraDamage[] = []
  for (const entry of item.damage) {
    if (entry.role !== "extra" || !entry.dice || entry.charges) continue
    if (!entry.appliesWhen) {
      out.push({ dice: entry.dice, type: entry.type as DamageTypeId | "weapon" })
      continue
    }
    const lower = entry.appliesWhen.toLowerCase()
    const matched = CREATURE_TYPES.filter((ct) => new RegExp(`\\b${ct}s?\\b`).test(lower))
    if (matched.length && !lower.includes("20") && !lower.includes("ablaze") && !lower.includes("ranged")) {
      out.push({ dice: entry.dice, type: entry.type as DamageTypeId | "weapon", vsTypes: matched })
    }
  }
  return out
}

const WEAPON_PROFILES: Readonly<Record<string, Omit<MagicWeaponProfile, "id" | "name" | "attack" | "damage" | "extraDamage">>> = {
  "dagger-of-venom": { hitSave: { ability: "con", dc: 15, onFail: "poison-2d10", whenActive: "item:dagger-of-venom:coated" } },
  "dwarven-thrower": { thrown: { normal: 20, long: 60, returns: true } },
  "energy-bow": { retype: "force" },
  "giant-slayer": { hitSave: { ability: "str", dc: 15, vsTypes: ["giant"], onFail: "prone" } },
  "hammer-of-thunderbolts": {
    onNat20: {
      type: "bludgeoning",
      saveOrSlay: { ability: "con", dc: 17, vsTypes: ["giant"], requiresItem: ["belt-of-giant-strength", "gauntlets-of-ogre-power"] },
    },
  },
  "mace-of-disruption": { hitSave: { ability: "wis", dc: 15, vsTypes: ["fiend", "undead"], maxHpAfter: 25, onFail: "destroy", onSuccess: "frightened" } },
  "mace-of-smiting": {
    vsTypeBonus: { vsTypes: ["construct"], attackDelta: 2, damageDelta: 2 },
    onNat20: { amount: 7, type: "bludgeoning", vsTypes: ["construct"], vsTypeAmount: 14, destroyVsTypesAtOrBelow: { vsTypes: ["construct"], maxHp: 25 } },
  },
  "nine-lives-stealer": {
    onNat20: {
      type: "necrotic",
      saveOrSlay: { ability: "con", dc: 15, maxHp: 99, excludeTypes: ["construct", "undead"] },
    },
  },
  "quarterstaff-of-the-acrobat": { thrown: { normal: 30, long: 120, returns: true } },
  "sun-blade": { retype: "radiant", finesse: true, altProficiencies: ["shortsword"] },
  "sword-of-life-stealing": { onNat20: { amount: 15, type: "necrotic", excludeTypes: ["construct", "undead"], tempHpFromDamage: true } },
  "sword-of-sharpness": { onNat20: { amount: 14, type: "slashing", exhaustion: 1 } },
  "sword-of-wounding": { hitSave: { ability: "con", dc: 15, onFail: "block-healing" } },
  "vorpal-sword": { ignoresResistance: "slashing", onNat20: { amount: 30, type: "slashing", decapitateOrExtra: 30 } },
}

/** Staffs & Rods that can be wielded as a magic Quarterstaff or Mace (no `base` field in SRD JSON). */
const WEAPON_STAFFS_AND_RODS: Readonly<Record<string, { base: string; bonus: number }>> = {
  "staff-of-power": { base: "quarterstaff", bonus: 2 },
  "staff-of-striking": { base: "quarterstaff", bonus: 3 },
  "staff-of-the-magi": { base: "quarterstaff", bonus: 2 },
  "staff-of-the-woodlands": { base: "quarterstaff", bonus: 2 },
  "staff-of-thunder-and-lightning": { base: "quarterstaff", bonus: 2 },
  "staff-of-withering": { base: "quarterstaff", bonus: 0 },
  "rod-of-lordly-might": { base: "mace", bonus: 3 },
}

/**
 * The working magic weapon a hero wields as one of their weapons, by its equipment id, with its name, its bonuses to
 * attack and damage rolls, and any engine-run extra hit damage, nat-20 riders, or hit saves.
 * None for a plain weapon.
 */
export function magicWeaponOf(sheet: Sheet, weaponId: string): MagicWeaponProfile | undefined {
  const owned = (sheet.items ?? []).find((entry) => {
    const item = magicItemById.get(entry.id)
    if (!item || !isActive(sheet, entry)) return false
    if (entry.base === weaponId && isWeapon(item)) return true
    const staffOrRod = WEAPON_STAFFS_AND_RODS[entry.id]
    return !!staffOrRod && staffOrRod.base === weaponId
  })
  if (!owned) return undefined
  const item = magicItemById.get(owned.id)!
  const staffOrRod = WEAPON_STAFFS_AND_RODS[item.id]
  const bonus = (to: BonusTarget) => {
    if (item.id === "defender" && (to === "attack-rolls" || to === "damage-rolls")) return 3
    if (staffOrRod && (to === "attack-rolls" || to === "damage-rolls")) return staffOrRod.bonus
    return bonusesRun(owned).reduce((sum, each) => sum + (each.to === to ? each.value : 0), 0)
  }
  return {
    id: item.id,
    name: itemName(owned),
    attack: bonus("attack-rolls"),
    damage: bonus("damage-rolls"),
    extraDamage: weaponExtraDamageOf(item),
    ...WEAPON_PROFILES[item.id],
  }
}

export type MagicAmmoProfile = {
  id: string
  name: string
  attack: number
  damage: number
  slaying?: { creatureType: string; dc: number; dice: string; type: DamageTypeId }
}

/**
 * Active magic ammunition matching a ranged weapon's ammunition type (`arrows`, `bolts`, etc.):
 * Ammunition +1/+2/+3 or Ammunition of Slaying.
 */
export function magicAmmoOf(sheet: Sheet, weaponId: string): MagicAmmoProfile | undefined {
  const weapon = equipmentById.get(weaponId)
  if (weapon?.kind !== "weapon" || !weapon.ammunition) return undefined
  const ammoId = weapon.ammunition
  for (const owned of sheet.items ?? []) {
    if (owned.base !== ammoId || !isActive(sheet, owned)) continue
    if (owned.id === "ammunition-1-2-or-3") {
      const found = itemOf(owned)
      const val = found?.variant?.bonuses?.find((b) => b.to === "attack-rolls")?.value ?? 1
      return { id: owned.id, name: itemName(owned), attack: val, damage: val }
    }
    if (owned.id === "ammunition-of-slaying" && owned.creatureType) {
      return {
        id: owned.id,
        name: itemName(owned),
        attack: 0,
        damage: 0,
        slaying: { creatureType: owned.creatureType.toLowerCase(), dc: 17, dice: "6d10", type: "force" },
      }
    }
  }
  return undefined
}

/** Magic weapons, ammunition, armor, and shields whose full mechanics are run by `magicWeaponOf` / `magicAmmoOf` / `item-effects` + `strike`. */
const ENGINE_RUN_WEAPONS = new Set([
  "ammunition-1-2-or-3",
  "ammunition-of-slaying",
  "armor-of-vulnerability",
  "berserker-axe",
  "demon-armor",
  "dwarven-thrower",
  "giant-slayer",
  "holy-avenger",
  "mace-of-disruption",
  "mace-of-smiting",
  "nine-lives-stealer",
  "shield-of-missile-attraction",
  "staff-of-fire",
  "staff-of-frost",
  "sword-of-life-stealing",
  "sword-of-sharpness",
  "sword-of-wounding",
  "vorpal-sword",
])

/** Whether every effect of an item is a bonus the engine adds: the fields beyond them hold effects it does not run. */
const OTHER_EFFECTS = ["conditionalBonuses", "charges", "saves", "checks", "damage", "spells", "spellEffects", "uses", "statBlocks", "tables", "activation", "untyped", "cursed", "consumable"] as const

/**
 * Items whose typed fields are only bonuses/extra damage, and whose text gives them more.
 */
const MORE_IN_TEXT = new Set<string>([])

/**
 * How much of an item the engine runs. "run": every effect is run by the engine (Weapon +1, Ring of Protection,
 * Vicious Weapon, Dragon Slayer, Adamantine Armor, Robe of the Archmagi). "partly run": some effects run and the game
 * master is told the rest. "told": the game master is told it all by its text, and it changes no number (Bag of Holding).
 */
export function itemLabel(item: MagicItem): "run" | "partly run" | "told" {
  if (ENGINE_RUN_WEAPONS.has(item.id)) return "run"
  // A potion drunk, and an item's spells cast with its charges and uses, are labelled by what the engine runs of them
  // (./item-use), and the rest of the item by what follows, without the fields they account for.
  const used = usedParts(item)
  if (used) {
    if (used.complete) return used.label
    const rest = Object.fromEntries(Object.entries(item).filter(([key]) => !used.fields.includes(key as keyof MagicItem))) as MagicItem
    const more = ["bonuses", "variants", ...OTHER_EFFECTS].some((field) => rest[field as keyof MagicItem] !== undefined) || MORE_IN_TEXT.has(item.id) || readItem(item).effects.length > 0
    const labels = [used.label, ...(more ? [itemLabel(rest)] : [])]
    return labels.every((label) => label === "run") ? "run" : labels.every((label) => label === "told") ? "told" : "partly run"
  }
  const bonuses = typedBonuses(item, undefined)
  const ran = bonuses.filter((bonus) => runs(item, bonus.to))
  const weaponExtras = weaponExtraDamageOf(item)
  const allDamageRun = !!item.damage?.length && weaponExtras.length === item.damage.length
  const read = readItem(item)
  // An item with no typed bonus whose text gives standing effects (./item-effects) or weapon extra damage is run in full
  // when every effect is accounted for: Gauntlets of Ogre Power, Adamantine Armor, Vicious Weapon.
  if (!ran.length && !weaponExtras.length && read.effects.length) return read.told.length ? "partly run" : "run"
  if (!ran.length && !weaponExtras.length) return "told"
  const remainingOther = OTHER_EFFECTS.filter((field) => !(field === "damage" && allDamageRun))
  const more =
    ran.length < bonuses.length ||
    MORE_IN_TEXT.has(item.id) ||
    remainingOther.some((field) => item[field] !== undefined) ||
    (item.variants ?? []).some((variant) => Object.keys(variant).some((key) => !["name", "rarity", "bonuses"].includes(key))) ||
    (weaponExtras.length > 0 && !allDamageRun)
  return more ? "partly run" : "run"
}

const TARGET_WORDS: Partial<Record<string, string>> = {
  "armor-class": "Armor Class",
  "attack-rolls": "Attack Rolls",
  "damage-rolls": "Damage Rolls",
  "saving-throws": "Saving Throws",
  "ability-checks": "Ability Checks",
  initiative: "Initiative",
  "spell-attack-rolls": "Spell Attack Rolls",
  "spell-save-dc": "Spell Save DC",
  "proficiency-bonus": "Proficiency Bonus",
}
const targetWords = (to: string) => TARGET_WORDS[to] ?? `${skillById.get(to.replace(/-checks$/, ""))?.name ?? to} Checks`

/** An owned item's bonuses the engine adds, in words: "+1 to Armor Class and Saving Throws". None when it adds none. */
export function bonusWords(owned: OwnedItem): string | undefined {
  const byValue = new Map<number, string[]>()
  for (const bonus of bonusesRun(owned)) byValue.set(bonus.value, [...(byValue.get(bonus.value) ?? []), targetWords(bonus.to)])
  const parts = [...byValue].map(([value, targets]) => `${value < 0 ? "−" : "+"}${Math.abs(value)} to ${targets.length > 1 ? `${targets.slice(0, -1).join(", ")} and ${targets.at(-1)}` : targets[0]}`)
  return parts.length ? parts.join(", ") : undefined
}

/** Whether a sheet's hero can cast a spell by their traits or features, as the SRD's "a Spellcaster" asks for Attunement. */
export type Caster = { spellcaster: boolean }

/** Why a hero cannot attune to an item, by what its data types: a class, or a spellcaster. None when they can. */
export function prerequisiteProblem(sheet: Sheet, item: MagicItem, caster: Caster): string | undefined {
  const attunement = item.attunement
  if (attunement?.classes && !classLevels(sheet).some((entry) => attunement.classes!.includes(entry.id))) {
    const held = classLevels(sheet)
      .map((entry) => classById.get(entry.id)?.name ?? entry.id)
      .join(" / ")
    return `${item.name} is attuned only by ${attunement.restriction ?? attunement.classes.join(", ")}, and ${held} is not one`
  }
  if (attunement?.spellcaster && !caster.spellcaster) return `${item.name} is attuned only by a Spellcaster, and the hero casts no spell by their traits or features`
  return undefined
}

// Whether a base fits an item's base: its kind, the named equipment, the kinds it allows, and those it leaves out.
function baseProblem(item: MagicItem, baseId: string): string | undefined {
  const entry = equipmentById.get(baseId)
  const spec = item.base
  if (!spec) return `${item.name} is built on no other item, so takes no base`
  if (!entry) return `"${baseId}" is not equipment`
  const kind = baseKind(item)
  const fitsKind = (any: string) => {
    if (any === "ammunition") return entry.kind === "ammunition"
    if (entry.kind === "weapon") return any === "melee" ? entry.attackType === "melee" : entry.category === any
    return entry.kind === "armor" && entry.category === any
  }
  if (entry.kind !== kind || (spec.items && !spec.items.includes(baseId)) || spec.except?.includes(baseId) || (spec.any && !spec.any.some(fitsKind)))
    return `${entry.name} is not an item ${item.name} can be`
  return undefined
}

/**
 * What is wrong with an item entry on its own: an item the SRD lacks, a version it does not come in, and a base that
 * does not fit it or is missing.
 */
const OPTIONAL_TABLE_VARIANTS: Readonly<Record<string, readonly string[]>> = {
  "ring-of-elemental-command": ["Air", "Earth", "Fire", "Water"],
  "bag-of-tricks": ["Gray", "Rust", "Tan"],
  "elemental-gem": ["Air", "Earth", "Fire", "Water", "Blue sapphire", "Emerald", "Red corundum", "Yellow diamond"],
}

export function entryProblems(owned: Pick<OwnedItem, "id" | "variant" | "base">): string[] {
  const item = magicItemById.get(owned.id)
  if (!item) return [`"${owned.id}" is not a magic item`]
  const problems: string[] = []
  const validScrollSpell = owned.id === "spell-scroll" && Boolean(owned.variant && spellById.has(owned.variant))
  const validTableVariant = Boolean(owned.variant && OPTIONAL_TABLE_VARIANTS[owned.id]?.includes(owned.variant))
  if (item.variants && !validScrollSpell && !item.variants.some((variant) => variant.name === owned.variant))
    problems.push(`${item.name} comes as ${item.variants.map((variant) => variant.name).join(", ")}, and the sheet names ${owned.variant ? `"${owned.variant}"` : "none"}`)
  if (!item.variants && owned.variant && !validTableVariant) problems.push(`${item.name} comes in one version only`)
  if (item.base && !owned.base) problems.push(`${item.name} needs the item it is, such as a Longsword or Plate Armor`)
  if (owned.base) {
    const wrong = baseProblem(item, owned.base)
    if (wrong) problems.push(wrong)
  }
  return problems
}

/**
 * What is wrong with the magic items on a sheet: an item the SRD lacks, a version it does not come in, a base that
 * does not fit it or is missing, Attunement on an item that needs none, more than the hero's limit attuned (three, or four with Use Magic Device), two copies of one
 * item attuned, an attunement whose prerequisite the hero does not meet, and two items standing for one weapon,
 * armor or Shield the sheet holds.
 */
export function itemProblems(sheet: Sheet, caster: Caster): string[] {
  const problems: string[] = []
  const items = sheet.items ?? []
  for (const owned of items) {
    const item = magicItemById.get(owned.id)
    problems.push(...entryProblems(owned))
    if (!item) continue
    if (owned.attuned && !item.attunement) problems.push(`${item.name} needs no Attunement`)
    const damageType = damageTypeProblem(owned)
    if (damageType) problems.push(damageType)
    if (owned.attuned) {
      const unmet = prerequisiteProblem(sheet, item, caster)
      if (unmet) problems.push(unmet)
    }
  }
  const attuned = items.filter((owned) => owned.attuned)
  const limit = attunementLimitOf(sheet)
  if (attuned.length > limit) problems.push(`the hero is attuned to ${attuned.length} magic items, and can be attuned to no more than ${limit}`)
  if (new Set(attuned.map((owned) => owned.id)).size < attuned.length) problems.push("the hero is attuned to two copies of one magic item")
  const worn = items.filter((owned) => owned.base && magicItemById.get(owned.id)?.base && isWorn(sheet, owned) && baseKind(magicItemById.get(owned.id) as MagicItem) !== "ammunition")
  if (new Set(worn.map((owned) => owned.base)).size < worn.length) problems.push("two magic items stand for one weapon, armor or Shield the sheet holds")
  // What the sheet keeps of the items used: counts, charges and uses (./item-use).
  problems.push(...itemUseProblems(sheet))
  return problems
}

/**
 * Attuning to an owned item, by its place in the sheet's items. Attunement takes a Short Rest spent with the item, so
 * this is made only as one ends. The sheet attuned, or why it cannot be: the item needs no Attunement or is attuned
 * already, as many items are attuned as the hero can hold, a copy of it is attuned, or its prerequisite is not met.
 */
export function attune(sheet: Sheet, index: number, caster: Caster): { sheet: Sheet } | { problem: string } {
  const owned = sheet.items?.[index]
  const item = owned && magicItemById.get(owned.id)
  if (!owned || !item) return { problem: "The hero owns no such item." }
  const name = itemName(owned)
  if (!item.attunement) return { problem: `${name} needs no Attunement.` }
  if (owned.attuned) return { problem: `The hero is already attuned to ${name}.` }
  const attuned = (sheet.items ?? []).filter((entry) => entry.attuned)
  const limit = attunementLimitOf(sheet)
  if (attuned.length >= limit) return { problem: `The hero is attuned to ${limit} magic items already, and must end an Attunement first.` }
  if (attuned.some((entry) => entry.id === owned.id)) return { problem: `The hero is already attuned to another ${item.name}.` }
  const unmet = prerequisiteProblem(sheet, item, caster)
  if (unmet) return { problem: `${unmet}.` }
  return { sheet: { ...sheet, items: (sheet.items ?? []).map((entry, at) => (at === index ? { ...entry, attuned: true as const } : entry)) } }
}

/**
 * Ending Attunement to an owned item, by its place in the sheet's items: by the hero's choice at any time, unless the
 * item is cursed, or always where `by` is "death". The sheet with it ended, or why it cannot be.
 */
export function endAttunement(sheet: Sheet, index: number, by: "choice" | "death" = "choice"): { sheet: Sheet } | { problem: string } {
  const owned = sheet.items?.[index]
  if (!owned?.attuned) return { problem: "The hero is not attuned to that item." }
  if (by === "choice" && magicItemById.get(owned.id)?.cursed) return { problem: `${itemName(owned)} is cursed, and its Attunement cannot be ended by choice.` }
  return {
    sheet: {
      ...sheet,
      items: (sheet.items ?? []).map((entry, at) => {
        if (at !== index) return entry
        const { attuned: _, ...kept } = entry
        return kept
      }),
    },
  }
}

/**
 * What a Short Rest does for Attunement. A hero attunes to one item a Short Rest, since the rest is spent focused on
 * only that item: the first they own, in the order owned, that needs Attunement and can be attuned now. The sheet
 * after, and the item's name where one was attuned.
 */
export function attuneOnShortRest(sheet: Sheet, caster: Caster): { sheet: Sheet; attuned?: string } {
  const items = sheet.items ?? []
  for (let index = 0; index < items.length; index++) {
    if (items[index].attuned || !needsAttunement(items[index])) continue
    const done = attune(sheet, index, caster)
    if ("sheet" in done) return { sheet: done.sheet, attuned: itemName(items[index]) }
  }
  return { sheet }
}

/** An owned item as the sheet shows it. `attuned` is left out of an item that needs no Attunement. */
export type ItemView = {
  name: string
  /** The bonuses the engine adds for it, in words: "+1 to Armor Class and Saving Throws". */
  gives?: string
  /** Its rarity and kind, for an item the engine adds nothing for: "Uncommon Wondrous Item". */
  kind: string
  attuned?: boolean
  /** A magic weapon, armor or Shield the hero does not hold or wear now. */
  unworn?: true
  /** How many of a consumable the hero holds, where more than one. */
  count?: number
  /** An item's charges: how many it has and how many are left. */
  charges?: { left: number; max: number }
}

const titled = (id: string) => id.replace(/(^|-)([a-z])/g, (_, dash: string, letter: string) => (dash ? " " : "") + letter.toUpperCase())

/** The hero's magic items as the sheet shows them, in the order owned. */
export function itemViews(sheet: Sheet): ItemView[] {
  return (sheet.items ?? []).flatMap((owned) => {
    const found = itemOf(owned)
    if (!found) return []
    const gives = [bonusWords(owned), effectWords(owned)].filter(Boolean).join(", ") || undefined
    const rarity = found.variant?.rarity ?? found.item.rarity
    return [
      {
        name: itemName(owned),
        ...(gives ? { gives } : {}),
        kind: `${titled(rarity)} ${titled(found.item.category)}`,
        ...(needsAttunement(owned) ? { attuned: !!owned.attuned } : {}),
        ...(isWorn(sheet, owned) ? {} : { unworn: true as const }),
        ...(owned.count ? { count: owned.count } : {}),
        ...(chargesOf(owned) ? { charges: chargesOf(owned) } : {}),
      },
    ]
  })
}

/** An item's text, cut to whole sentences within about 300 characters, for the game master. */
export function textLine(item: MagicItem): string {
  const flat = item.description.replace(/\s+/g, " ").trim()
  const sentences = flat.match(/[^.!?]+[.!?]+(\s|$)/g) ?? [flat]
  let line = ""
  for (const sentence of sentences) {
    if (line && line.length + sentence.length > 300) break
    line += sentence
  }
  return line.trim()
}

/**
 * The hero's magic items for the game master, one line each: the item, whether it works now, the bonuses the game
 * adds, and for what the game does not run, a line of the item's text, so the story can use it.
 */
export function itemWords(sheet: Sheet): string[] {
  return (sheet.items ?? []).flatMap((owned) => {
    const found = itemOf(owned)
    if (!found) return []
    const state =
      needsAttunement(owned) && !owned.attuned
        ? "not attuned, so its magic does not work"
        : !isWorn(sheet, owned)
          ? "not held or worn, so its magic does not work"
          : needsAttunement(owned)
            ? "attuned"
            : ""
    const gives = [bonusWords(owned), effectWords(owned)].filter(Boolean).join(", ") || undefined
    const adds = gives ? ` ${isActive(sheet, owned) ? "The game adds" : "Once it works, the game adds"} ${gives}.` : ""
    const label = itemLabel(found.item)
    const told =
      label === "told"
        ? `The game does not run it, so it changes no number. Its text: "${textLine(found.item)}"`
        : label === "partly run"
          ? `The game runs nothing more of it. Its text: "${(typedBonuses(found.item, undefined).some((bonus) => runs(found.item, bonus.to)) ? undefined : toldText(found.item)) ?? textLine(found.item)}"`
          : ""
    // What the game runs of its use: a potion's count and what drinking it does, charges left, spells cast (./item-use).
    const use = itemUseWords(sheet, owned)
    return [`${itemName(owned)}${state ? `, ${state}` : ""}.${use ? ` ${use}` : ""}${adds}${told ? ` ${told}` : ""}`]
  })
}
