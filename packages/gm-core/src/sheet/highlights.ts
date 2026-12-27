import { equipmentById } from "@d20/srd/equipment"
import { featById } from "@d20/srd/feats"
import { aboutFeat, aboutOption, aboutWeapon, brief } from "./about"
import { deriveSheet, keptChoiceOf } from "./derive"
import { classFeatureById } from "./house-subclasses"
import type { Sheet } from "./sheet"
import { type KnownSpell, spellsOf } from "./spells"
import { type SheetView, sheetView } from "./view"

/** One thing a hero does that sets them apart: what it is, its numbers, and a sentence on what it does. */
export type Highlight = {
  id: string
  kind: "melee" | "ranged" | "spell" | "feature"
  name: string
  /** What sort of thing it is: "Ranged Weapon", "Level 1 Abjuration". */
  tag: string
  facts: { label: string; value: string }[]
  about?: string
}

// Features that say only that the hero has spells or weapon properties, which the spells and weapons beside them show.
const SAID_BY_OTHERS = ["-spellcasting", "-pact-magic", "-weapon-mastery"]

const titled = (word: string) => word.replace(/(^|[\s-])([a-z])/g, (_, gap: string, letter: string) => (gap ? " " : "") + letter.toUpperCase())
const signed = (n: number) => (n < 0 ? `−${-n}` : `+${n}`)

type Spell = KnownSpell["spell"]

function rangeOf(spell: Spell): string {
  const { range } = spell
  if (range.kind === "feet") return `${range.distance} ft.`
  if (range.kind === "miles") return range.distance === 1 ? "1 Mile" : `${range.distance} Miles`
  return titled(range.kind)
}

// Rules text opens on a sentence of flavor as often as not, so a feature is told in its first two.
const SENTENCE = new Intl.Segmenter("en", { granularity: "sentence" })
const opening = (text: string | undefined) =>
  text &&
  [...SENTENCE.segment(text.replaceAll("\n", " "))]
    .slice(0, 2)
    .map((part) => part.segment)
    .join("")
    .trim()

function castOf(spell: Spell): string {
  const { unit, amount = 1 } = spell.castingTime
  if (unit !== "minute" && unit !== "hour") return titled(unit).replace("-", " ")
  return `${amount} ${titled(unit)}${amount === 1 ? "" : "s"}`
}

function weapons(sheet: Sheet, view: SheetView): Highlight[] {
  return view.gear.weapons.flatMap((held) => {
    const weapon = equipmentById.get(held.id)
    if (weapon?.kind !== "weapon") return []
    const reach = weapon.range ? `${weapon.range.normal} / ${weapon.range.long} ft.` : weapon.properties.includes("reach") ? "10 ft." : "5 ft."
    return [
      {
        id: held.id,
        kind: weapon.attackType,
        name: held.name,
        tag: `${titled(weapon.attackType)} Weapon`,
        facts: [
          { label: "To Hit", value: signed(held.bonus) },
          { label: "Damage", value: held.damage },
          { label: weapon.range ? "Range" : "Reach", value: reach },
        ],
        // A mastery is only theirs with a weapon they have mastered.
        about: sheet.weaponMasteries?.includes(held.id) ? aboutWeapon(held.id) : undefined,
      },
    ]
  })
}

function spells(sheet: Sheet): Highlight[] {
  return spellsOf({ type: "pc", sheet })
    .filter((entry) => entry.cantrip || entry.prepared)
    // Spells that cost a slot say more of a hero than ones cast at will, and ones that wound or heal the most.
    .sort((a, b) => Number(a.cantrip) - Number(b.cantrip) || Number(!(a.spell.damage || a.spell.healing)) - Number(!(b.spell.damage || b.spell.healing)))
    .map(({ spell }) => ({
      id: spell.id,
      kind: "spell" as const,
      name: spell.name,
      tag: spell.level === 0 ? `${titled(spell.school)} Cantrip` : `Level ${spell.level} ${titled(spell.school)}`,
      facts: [
        { label: "Cast", value: castOf(spell) },
        { label: "Range", value: rangeOf(spell) },
      ],
      about: brief(spell.description),
    }))
}

function features(sheet: Sheet, view: SheetView): Highlight[] {
  const derived = deriveSheet(sheet)
  const row = (id: string, name: string, tag: string, about?: string): Highlight => {
    // The sheet lists a feature with what was picked for it: "Fighting Style: Defense".
    const listed = view.features.find((feature) => feature.name === name || feature.name.startsWith(`${name}:`))
    const uses = listed?.uses
    return { id, kind: "feature", name: listed?.name ?? name, tag, facts: uses ? [{ label: uses.points ? "Points" : "Uses", value: String(uses.count) }, { label: "Back After", value: uses.recharge }] : [], about }
  }
  const fromClass = derived.classFeatures.flatMap((id) => {
    const feature = classFeatureById.get(id)
    if (!feature || SAID_BY_OTHERS.some((end) => id.endsWith(end))) return []
    const chosen = keptChoiceOf(sheet, id)
    return [row(id, feature.name, `${titled(feature.class)} Feature`, (chosen && aboutOption(id, chosen)) ?? opening(feature.description))]
  })
  const fromFeats = derived.feats.flatMap((id) => {
    const feat = featById.get(id)
    return feat?.category === "origin" ? [row(id, feat.name, "Origin Feat", feat.benefits?.length ? aboutFeat(id) : opening(feat.text))] : []
  })
  return [...fromClass, ...fromFeats]
}

/**
 * The few things that tell a player how a hero plays, for a page where they choose one: the weapon they lead with, then
 * features and spells by turns, up to `limit`. Every number is worked out from the sheet, as play works it out.
 */
export function heroHighlights(sheet: Sheet, limit = 6, view = sheetView(sheet)): Highlight[] {
  const [first, ...otherWeapons] = weapons(sheet, view)
  const [able, cast] = [features(sheet, view), spells(sheet)]
  const mixed = Array.from({ length: Math.max(able.length, cast.length) }, (_, i) => [able[i], cast[i]]).flat()
  return [first, ...mixed, ...otherWeapons].filter((one): one is Highlight => !!one).slice(0, limit)
}
