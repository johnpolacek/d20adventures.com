import { closeStock3DFigures, STOCK_3D_BY_ID, type Stock3DFigure } from "@d20/gm-core/host/figures"
import { heroHighlights } from "@d20/gm-core/sheet/highlights"
import { formatStatParts, type SheetView, sheetView } from "@d20/gm-core/sheet/view"
import { FIGURES } from "@d20/stage/sets"
import type { SelectHero, SelectStat } from "@d20/ui/stage/hero-select"
import { pictureAt } from "@/lib/images"
import type { PCTemplate } from "@/types/character"

// What the page that chooses a hero shows of each one, worked out on the server so the numbers are there from the
// first paint and the rules data stays out of the browser.

// A hero's own figure: the one their adventure casts them as, else the one another adventure does (Lyra and Poppen are
// cast by name in one and by id in another). A hero no adventure casts wears the shelf's figure, if one fits them best.
async function figureOf(hero: PCTemplate, adventure: string): Promise<Stock3DFigure | undefined> {
  const casts = await Promise.all([adventure, ...Object.keys(FIGURES).filter((id) => id !== adventure)].map((id) => FIGURES[id]?.()))
  const cast = casts.find((figures) => figures?.[hero.id])?.[hero.id]
  if (cast) return STOCK_3D_BY_ID[cast]
  const close = closeStock3DFigures(hero)
  return close.length === 1 ? close[0] : undefined
}

const signed = (n: number) => (n < 0 ? `−${-n}` : `+${n}`)

function statsOf(view: SheetView): SelectStat[] {
  const { breakdown, spellcasting } = view
  return [
    { icon: "health", label: "Hit Points", value: String(view.hitPoints.maximum), tip: formatStatParts(breakdown.hitPointMaximum) },
    { icon: "armor", label: "Armor Class", value: String(view.armorClass), tip: formatStatParts(breakdown.armorClass) },
    { icon: "initiative", label: "Initiative", value: signed(view.initiative), tip: formatStatParts(breakdown.initiative, true) },
    { icon: "speed", label: "Speed", value: `${view.speed} ft.`, tip: formatStatParts(breakdown.speed) },
    { icon: "perception", label: "Passive Perception", value: String(view.passivePerception), tip: formatStatParts(breakdown.passivePerception) },
    spellcasting
      ? { icon: "magic", label: "Spell Save DC", value: String(spellcasting.saveDc), tip: formatStatParts(breakdown.spellSaveDc) }
      : { icon: "proficiency", label: "Proficiency", value: signed(view.proficiencyBonus) },
  ]
}

function gearOf(view: SheetView): SelectHero["gear"] {
  const { armor, shield, weapons } = view.gear
  return [
    ...weapons.slice(0, 3).map((weapon) => ({ id: weapon.id, name: weapon.name, note: `${signed(weapon.bonus)} · ${weapon.damage}` })),
    ...(armor ? [{ id: armor.id, name: armor.name }] : []),
    ...(shield ? [{ id: "shield", name: "Shield", note: "+2 Armor Class" }] : []),
  ]
}

const NAMES = { str: "strength", dex: "dexterity", con: "constitution", int: "intelligence", wis: "wisdom", cha: "charisma" } as const

/** The premade heroes of an adventure, ready for `HeroSelect`. */
export async function selectHeroes(heroes: readonly PCTemplate[], adventure: string): Promise<SelectHero[]> {
  return Promise.all(
    heroes.map(async (hero) => {
      const figure = await figureOf(hero, adventure)
      const view = hero.sheet && sheetView(hero.sheet)
      return {
        id: hero.id,
        name: hero.name,
        title: [hero.race, hero.archetype].filter(Boolean).join(" "),
        portrait: hero.image ? pictureAt(hero.image, 90) : undefined,
        picture: hero.image ? pictureAt(hero.image, 400) : undefined,
        figure: figure && { id: hero.id, folder: figure.folder, height: figure.height },
        about: hero.background,
        stats: view ? statsOf(view) : [],
        abilities: view
          ? view.abilities.map(({ id, name, score, modifier }) => ({ id, name, score, modifier }))
          : Object.entries(NAMES).map(([id, name]) => ({ id, name: name[0].toUpperCase() + name.slice(1), score: hero.attributes[name], modifier: Math.floor((hero.attributes[name] - 10) / 2) })),
        gear: view ? gearOf(view) : (hero.equipment ?? []).slice(0, 4).map((item) => ({ id: item.name, name: item.name })),
        highlights: hero.sheet && view ? heroHighlights(hero.sheet, 6, view) : [],
      }
    })
  )
}
