import type { AbilityId, Size } from "@d20/srd"
import { abilityById } from "@d20/srd/abilities"
import { classById } from "@d20/srd/classes"
import { equipmentById } from "@d20/srd/equipment"
import { featById } from "@d20/srd/feats"
import { languageById } from "@d20/srd/languages"
import { skillById } from "@d20/srd/skills"
import { spellById } from "@d20/srd/spells"
import { weaponMasteryById } from "@d20/srd/weapon-masteries"
import { backgroundById } from "./house-backgrounds"
import { speciesById } from "./house-species"
import { classFeatureById, subclassById } from "./house-subclasses"

/**
 * What every character-creation choice does in play, in concise player-facing words: classes, species, backgrounds,
 * skills, feats, spells, weapons, tools/gear, class features and their options, species traits, sizes, and languages.
 * Each answers undefined for an id it does not know.
 */

// The sentence a feat with named benefits opens on, which says nothing of what it does.
const OPENER = "You gain the following benefits."

/** The first sentence of rules text. */
export function brief(text: string | undefined): string | undefined {
  const first = text?.split("\n")[0].match(/^.*?[.!?](?=\s|$)/)?.[0] ?? text?.split("\n")[0]
  return first?.trim() || undefined
}

const titled = (word: string) => word.charAt(0).toUpperCase() + word.slice(1)
const abilityName = (id: AbilityId) => abilityById.get(id)?.name ?? titled(id)

const LANGUAGE_NOTES: Record<string, string> = {
  common: "Standard language spoken across cities, roads, and trade ports.",
  "common-sign-language": "Standard silent hand-sign language used across settled lands.",
  draconic: "Standard language of dragons, dragonborn clans, and ancient arcane lore.",
  dwarvish: "Standard language of dwarven strongholds, smiths, and mountain clans.",
  elvish: "Standard language of elven groves, ancient songs, and courtly letters.",
  giant: "Standard language of giants, goliaths, and highland tribes.",
  gnomish: "Standard language of gnomish tinkerers, burrows, and inventors.",
  goblin: "Standard language of goblins, hobgoblins, and bugbears.",
  halfling: "Standard language of halfling homesteads and river folk.",
  orc: "Standard language of orcish clans and northern warbands.",
  abyssal: "Rare language of demons and the Abyss.",
  celestial: "Rare language of angels and the Upper Planes.",
  "deep-speech": "Rare language of aberrations and the Underdark.",
  druidic: "Rare secret language of druidic circles.",
  infernal: "Rare language of devils and fiendish pacts.",
  primordial: "Rare elemental language covering Aquan, Auran, Ignan, and Terran.",
  sylvan: "Rare language of the Feywild and woodland spirits.",
  "thieves-cant": "Rare coded jargon and hidden signs used by rogues and smugglers.",
  undercommon: "Rare trade tongue of subterranean realms.",
}

const TOOL_KIND_LABELS: Record<string, string> = {
  "artisans-tools": "Artisan’s Tools (choose one)",
  "gaming-set": "Gaming Set (choose one)",
  "musical-instrument": "Musical Instrument (choose one)",
}

/** What a class does in play: Hit Die, key abilities, armor/spellcasting role, and level 1 features. */
export function aboutClass(id: string): string | undefined {
  const cls = classById.get(id as never)
  if (!cls) return undefined
  const key = primaryAbilities(id).map(abilityName).join(" / ")
  const parts = [`d${cls.hitDie} Hit Die`, key ? `Key: ${key}` : undefined]
  if (cls.spellcasting) {
    parts.push(`Spellcasting (${abilityName(cls.spellcasting.ability)})`)
  }
  const armor = cls.armor ?? []
  if (armor.includes("heavy")) parts.push("Heavy armor")
  else if (armor.includes("medium")) parts.push(armor.includes("shields") ? "Medium armor & Shields" : "Medium armor")
  else if (armor.includes("light")) parts.push("Light armor")
  const level1 = (cls.levels[0]?.features ?? [])
    .map((fid) => classFeatureById.get(fid)?.name)
    .filter((name): name is string => !!name)
  if (level1.length) parts.push(`Lv 1: ${level1.join(", ")}`)
  return `${parts.filter(Boolean).join(" · ")}.`
}

/** What a species gives in play: size, speed, senses, resistances, and signature traits. */
export function aboutSpecies(id: string): string | undefined {
  const species = speciesById.get(id)
  if (!species) return undefined
  const sizes = species.sizes.map((s) => s.size).join(" or ")
  const darkvision = species.traits.flatMap((t) => t.senses ?? []).find((s) => s.type === "darkvision")
  const traits = species.traits
    .filter((t) => (t.level ?? 1) <= 5 && t.name !== "Darkvision")
    .map((t) => (t.level && t.level > 1 ? `${t.name} (Lv ${t.level})` : t.name))
  const parts = [sizes, `${species.speed} ft speed`, darkvision ? `Darkvision ${darkvision.range} ft` : undefined, traits.length ? traits.join(", ") : undefined]
  return `${parts.filter(Boolean).join(" · ")}.`
}

/** What a background gives in play: ability boosts, Origin feat, two skills, and tool proficiency. */
export function aboutBackground(id: string): string | undefined {
  const bg = backgroundById.get(id)
  if (!bg) return undefined
  const scores = bg.abilityScores.map(abilityName).join(", ")
  const feat = bg.feat.id ? featById.get(bg.feat.id)?.name : undefined
  const featLabel = feat ? (bg.feat.spellList ? `${feat} (${titled(bg.feat.spellList)})` : feat) : undefined
  const skills = bg.skills.map((s) => skillById.get(s)?.name ?? titled(s)).join(", ")
  const tool =
    "tool" in bg.toolProficiency
      ? (equipmentById.get(bg.toolProficiency.tool)?.name ?? bg.toolProficiency.tool)
      : (TOOL_KIND_LABELS[bg.toolProficiency.oneOfKind] ?? equipmentById.get(bg.toolProficiency.oneOfKind)?.name ?? bg.toolProficiency.oneOfKind)
  return `+2/+1 to ${scores} · Feat: ${featLabel ?? "Origin"} · Skills: ${skills} · Tool: ${tool}.`
}

/** What a size choice means in play. */
export function aboutSize(size: Size): string {
  return size === "Small"
    ? "Compact stature (about 2–4 ft). Occupies a 5-foot space, can ride Medium mounts, and squeezes through smaller spaces."
    : "Standard stature (about 4–7 ft). Occupies a 5-foot space and handles Heavy weapons without size penalty."
}

/** What an ability score generation method does. */
export function aboutScoreMethod(method: "standard-array" | "point-buy" | "rolled"): string {
  if (method === "point-buy") return "Spend up to 27 points across base scores 8–15 (14 costs 7, 15 costs 9) before background bonuses."
  if (method === "rolled") return "Roll 4d6 and drop the lowest die six times, then assign each total (3–18) once before background bonuses."
  return "Place the six fixed SRD scores (15, 14, 13, 12, 10, 8) once each before background bonuses."
}

/** What a language is in play. */
export function aboutLanguage(id: string): string | undefined {
  const lang = languageById.get(id)
  if (!lang) return undefined
  return LANGUAGE_NOTES[id] ?? `${titled(lang.rarity)} language used for speech, inscriptions, and negotiations.`
}

/** What a tool, focus, weapon, armor, or gear item does in play. */
export function aboutEquipment(id: string): string | undefined {
  const entry = equipmentById.get(id)
  if (!entry) return id === "spellbook" ? "Holds your prepared and ritual Wizard spells; add new spells as you level or find scrolls." : undefined
  if (entry.kind === "tool") {
    const ab = entry.ability ? abilityName(entry.ability) : undefined
    const uses = (entry.utilize ?? [])
      .slice(0, 2)
      .map((u) => `${u.action} (DC ${u.dc})`)
      .join("; ")
    return [ab ? `${ab} tool` : "Tool", uses ? `Utilize: ${uses}` : "Adds Proficiency Bonus to checks with this tool (Advantage if paired with a proficient skill)"].join(" · ") + "."
  }
  if (entry.kind === "focus") {
    const kind = entry.focus ? `${titled(entry.focus)} spellcasting focus` : "Spellcasting focus"
    const extra = entry.alsoQuarterstaff ? " (also usable as a Quarterstaff)" : ""
    return `${kind}${extra} — replaces non-costly material components when casting spells.`
  }
  if (entry.kind === "weapon") {
    const dmg = entry.damage ? `${entry.damage.dice} ${entry.damage.type}` : "Weapon"
    const mastery = entry.mastery ? weaponMasteryById.get(entry.mastery) : undefined
    return mastery ? `${dmg} · Mastery ${mastery.name}: ${brief(mastery.description) ?? ""}`.trim() : `${dmg} ${entry.attackType} weapon.`
  }
  if (entry.kind === "armor") {
    if (entry.category === "shield") return "Shield · +2 Armor Class while wielded."
    const dex = entry.addsDexModifier ? (entry.dexModifierCap !== undefined ? ` + Dex (max +${entry.dexModifierCap})` : " + Dex") : ""
    return `${titled(entry.category)} armor · AC ${entry.baseAc ?? 10}${dex}.`
  }
  return brief("description" in entry ? entry.description : undefined) ?? `${entry.name} for adventuring use.`
}

/** The ability a skill is rolled with, and what it is used for. */
export function aboutSkill(id: string): { ability: AbilityId; text: string } | undefined {
  const skill = skillById.get(id as never)
  return skill && { ability: skill.ability, text: skill.exampleUses }
}

/** What a feat gives: its own description, or the first sentence of its first two named benefits. */
export function aboutFeat(id: string): string | undefined {
  const feat = featById.get(id)
  if (!feat) return undefined
  const lead = feat.text && feat.text !== OPENER ? brief(feat.text) : undefined
  const benefits = (feat.benefits ?? [])
    .slice(0, 2)
    .map((benefit) => brief(benefit.text))
    .filter((line): line is string => !!line)
  return [lead, ...(lead ? [] : benefits)].filter(Boolean).join(" ") || undefined
}

/** A spell's school and kind, then what it does: "Divination cantrip, Concentration. You touch a willing creature…" */
export function aboutSpell(id: string): string | undefined {
  const spell = spellById.get(id)
  if (!spell) return undefined
  const kind = `${titled(spell.school)} ${spell.level === 0 ? "cantrip" : `level ${spell.level}`}`
  const marks = [spell.ritual && "Ritual", spell.duration.concentration && "Concentration"].filter(Boolean)
  return `${[kind, ...marks].join(", ")}. ${brief(spell.description) ?? ""}`.trim()
}

/** The mastery property of a weapon, by the weapon's id: "Sap. If you hit a creature with this weapon…" */
export function aboutWeapon(id: string): string | undefined {
  const weapon = equipmentById.get(id)
  const mastery = weapon && "mastery" in weapon && weapon.mastery ? weaponMasteryById.get(weapon.mastery) : undefined
  return mastery && `${mastery.name}. ${brief(mastery.description) ?? ""}`.trim()
}

/** What a subclass is. */
export function aboutSubclass(id: string): string | undefined {
  const sub = subclassById.get(id)
  if (!sub) return undefined
  return `${sub.tagline}. ${brief(sub.description) ?? ""}`.trim()
}

/** What a class feature is. */
export function aboutFeature(id: string): string | undefined {
  return brief(classFeatureById.get(id)?.description)
}

/** An option of a class feature: its own description, or the feat's / spell's where the feature offers them. */
export function aboutOption(featureId: string, optionId: string): string | undefined {
  const option = classFeatureById.get(featureId)?.options?.find((each) => each.id === optionId)
  return option ? brief(option.description) : (aboutFeat(optionId) ?? aboutSpell(optionId))
}

/** A species trait, by its name: a Human's "Skillful". */
export function aboutTrait(speciesId: string, traitName: string): string | undefined {
  return brief(speciesById.get(speciesId)?.traits.find((trait) => trait.name === traitName)?.text)
}

/** The abilities a class leans on most. */
export function primaryAbilities(classId: string): AbilityId[] {
  const primary = classById.get(classId as never)?.primaryAbility
  return primary ? [...("all" in primary ? primary.all : primary.any)] : []
}
