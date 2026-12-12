"use client"

// The rules of making a hero, for the creator's screen. They load on first use, in their own chunk, so a page that
// never opens the creator does not carry the rules data.

import type { CreationChoices, CreationOptions, CreationPick, Described } from "@d20/gm-core/sheet/create"
import type { Named } from "@d20/gm-core/sheet/level-up"
import type { AbilityScores } from "@d20/gm-core/sheet/sheet"
import type { Sheet } from "@d20/gm-core/sheet/sheet"
import type { SheetView } from "@d20/gm-core/sheet/view"
import { useEffect, useState } from "react"

type AbilityId = keyof AbilityScores

export type HeroRulesKit = {
  /** The classes, species and backgrounds a hero can be made from, each with an in-play mechanical summary. */
  menu: { classes: Described[]; species: Described[]; backgrounds: Described[] }
  /** What a class, species and background ask the player to choose. */
  options: (pick: CreationPick) => CreationOptions
  /** Choices that need no player. */
  auto: (pick: CreationPick) => CreationChoices
  /** Roll six ability scores (4d6 drop lowest, sorted high to low). */
  rollAbilityArray: () => number[]
  /** Assign six scores onto abilities in the class's suggested priority order. */
  assignAbilityArray: (values: readonly number[], classId: CreationPick["class"]) => AbilityScores
  /** Total SRD point-buy cost of six base ability scores, or undefined if any score is out of range. */
  pointBuyCost: (scores: AbilityScores) => number | undefined
  /** The hero those choices make, as the sheet shows it, or what stops it. */
  build: (pick: CreationPick, choices: CreationChoices) => { sheet: Sheet; gear: string[]; view: SheetView } | { problems: string[] }
  /** A class's spells of one level, for a feat that takes spells from a list. */
  listSpells: (classId: string, level: number) => Named[]
  /** A line of the rules on a choice, to show beside it. Each answers undefined for what it does not know. */
  about: {
    class: (id: string) => string | undefined
    species: (id: string) => string | undefined
    background: (id: string) => string | undefined
    equipment: (id: string) => string | undefined
    language: (id: string) => string | undefined
    skill: (id: string) => { ability: AbilityId; text: string } | undefined
    feat: (id: string) => string | undefined
    spell: (id: string) => string | undefined
    weapon: (id: string) => string | undefined
    feature: (id: string) => string | undefined
    option: (featureId: string, optionId: string) => string | undefined
    trait: (speciesId: string, traitName: string) => string | undefined
    /** The abilities a class leans on most. */
    primary: (classId: string) => AbilityId[]
  }
}

/** The rules kit. Null while it loads. */
export function useHeroRules(): HeroRulesKit | null {
  const [kit, setKit] = useState<HeroRulesKit | null>(null)
  useEffect(() => {
    let live = true
    Promise.all([import("@d20/gm-core/sheet/create"), import("@d20/gm-core/sheet/level-up"), import("@d20/gm-core/sheet/view"), import("@d20/gm-core/sheet/about")])
      .then(([create, levels, view, about]) => {
        if (!live) return
        setKit({
          menu: create.creationMenu(),
          options: create.creationOptions,
          auto: create.autoCreate,
          rollAbilityArray: () => create.rollAbilityArray(),
          assignAbilityArray: create.assignAbilityArray,
          pointBuyCost: create.pointBuyCost,
          build: (pick, choices) => {
            const made = create.createSheet(pick, choices)
            return "problems" in made ? made : { ...made, view: view.sheetView(made.sheet) }
          },
          listSpells: (classId, level) => levels.listSpells(classId, level, level).map(levels.spellNamed),
          about: {
            class: about.aboutClass,
            species: about.aboutSpecies,
            background: about.aboutBackground,
            equipment: about.aboutEquipment,
            language: about.aboutLanguage,
            skill: about.aboutSkill,
            feat: about.aboutFeat,
            spell: about.aboutSpell,
            weapon: about.aboutWeapon,
            feature: about.aboutFeature,
            option: about.aboutOption,
            trait: about.aboutTrait,
            primary: about.primaryAbilities,
          },
        })
      })
      .catch(() => {
        if (live) setKit(null)
      })
    return () => {
      live = false
    }
  }, [])
  return kit
}
