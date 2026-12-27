import { weaponIds, weaponName, throwable, rangedWeapon } from "@d20/stage/figures/armory"
import { EFFECT_KINDS, ELEMENTS, type EffectKind, type Element } from "@d20/gm-core/story/beats"
import { spellSignature } from "@d20/gm-core/story/spell-visual"
import { spells } from "@d20/srd/spells"
import type { Fields } from "./types"

const schoolName = (school: string) => school[0].toUpperCase() + school.slice(1)
export const effectGroups = [
  ...new Set(spells.map((s) => schoolName(s.school)).sort()),
  "Sensing & Inspection",
  "Projectiles & Beams",
  "Auras & Areas",
  "Melee & Physical",
] as const
export type EffectCard = {
  kind: EffectKind
  group: (typeof effectGroups)[number]
  name: string
  description: string
  level?: number
  signature?: ReturnType<typeof spellSignature>
  spell?: string
  weapon?: string
  darts?: number
  element?: Element
  examples: string[]
}

const kinds: Record<EffectKind, [EffectCard["group"], string, Element?]> = {
  sense: ["Sensing & Inspection", "A low wave traces surfaces and leaves a hovering seal.", "arcane"],
  inspect: ["Sensing & Inspection", "Twin threads draw rune rings into alignment.", "arcane"],
  arrow: ["Projectiles & Beams", "An arrow, sling stone or thrown knife in flight."],
  bolt: ["Projectiles & Beams", "A bright spell flies from hand to target.", "arcane"],
  beam: ["Projectiles & Beams", "A sustained ray connects caster and target.", "lightning"],
  burst: ["Auras & Areas", "A flash expands into a ring of sparks.", "fire"],
  aura: ["Auras & Areas", "A luminous ward rises from a circle at the feet.", "radiant"],
  sparkles: ["Auras & Areas", "Motes gather and rise in a gentle spiral.", "nature"],
  mist: ["Auras & Areas", "A bank of smoke curls across the floor.", "shadow"],
  slash: ["Melee & Physical", "A sweeping cut leaves a crescent of light."],
  impact: ["Melee & Physical", "A close blow throws off sparks and debris."],
}
const variants = EFFECT_KINDS.map((kind): EffectCard => {
  const [group, description, element] = kinds[kind]
  return { kind, group, description, element, name: kind[0].toUpperCase() + kind.slice(1), examples: [] }
})

// Build both views from the SRD, so a new spell cannot silently disappear from the audit.
export const spellCoverage = spells.map(({ id, name, school, level, projectiles }) => {
  const signature = spellSignature(id)
  const base = variants.find((c) => c.kind === signature?.kind)
  const card: EffectCard | undefined =
    signature && base
      ? {
          kind: signature.kind,
          element: signature.element,
          signature,
          name,
          spell: id,
          group: schoolName(school),
          level,
          description: signature.description,
          examples: [],
          darts: signature.motion === "darts" ? projectiles?.count : undefined,
        }
      : undefined
  if (card && base && !card.darts) base.examples.push(name)
  const mapping: "explicit" | "missing" = card ? "explicit" : "missing"
  const keywords = [name, id, school, card?.kind, card?.element, level ? "level " + level : "cantrip", signature?.motion, signature?.mark]
    .join(" ")
    .toLowerCase()
  return { id, name, school, level, card, mapping, keywords }
})
const bySpell = new Map(spellCoverage.map((entry) => [entry.id, entry]))
export const effectCards: EffectCard[] = [...spellCoverage.flatMap((s) => s.card ?? []), ...variants]
export function matchesEffect(card: EffectCard, words: string) {
  if (!words) return true
  if (card.spell) return bySpell.get(card.spell)?.keywords.includes(words)
  return [card.name, card.kind, card.element, card.group].join(" ").toLowerCase().includes(words)
}

export function effectImage(card: EffectCard) {
  return `/effects/${card.spell ?? card.kind}.webp`
}

export const weaponCards: EffectCard[] = [
  ...weaponIds.map(id => [id === "dagger" ? "stab" : id, weaponName(id),
    rangedWeapon(id) ? "arrow" : ["quarterstaff", "warhammer", "flail", "mace", "morningstar", "club", "greatclub", "light-hammer", "maul"].includes(id) ? "impact" : "slash"]),
  ...weaponIds.filter(id => throwable(id) && !rangedWeapon(id)).map(id => [id === "dagger" ? "dagger" : "throw-" + id, "Thrown " + weaponName(id).toLowerCase(), "arrow"]),
  ["claw", "Claw", "slash"],
].map(([weapon, name, kind]) => ({ ...variants.find(c => c.kind === kind)!, name, weapon }))

export function effectCard(effect?: string, spell?: string, weapon?: string): EffectCard | undefined {
  return weaponCards.find(c => c.weapon === weapon) ?? (spell ? bySpell.get(spell)?.card : undefined) ?? variants.find(c => c.kind === effect)
}

export function effectElement(card: EffectCard, value?: string) {
  if (value === "steel" && !card.element) return undefined
  return ELEMENTS.find((e) => e === value) ?? card.element
}
/** What an address keeps of an effect: which it is, and its element when that is not its own. */
export function effectFields(card: EffectCard, element?: Element): Fields {
  const seen = { element: element === card.element ? undefined : (element ?? "steel") }
  return card.weapon ? { weapon: card.weapon, ...seen } : card.spell ? { spell: card.spell, ...seen } : { effect: card.kind, ...seen }
}
