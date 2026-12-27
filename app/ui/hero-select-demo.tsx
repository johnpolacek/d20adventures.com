"use client"

import type { SheetView } from "@d20/gm-core/sheet/view"
import { Pill } from "@d20/ui/stage/hud"
import { HeroSelect, type SelectHero } from "@d20/ui/stage/hero-select"
import { useState } from "react"
import { served } from "@/lib/served"

const abilities = (scores: number[]) =>
  (["Strength", "Dexterity", "Constitution", "Intelligence", "Wisdom", "Charisma"] as const).map((name, i) => ({
    id: name.slice(0, 3).toLowerCase() as SheetView["abilities"][number]["id"],
    name,
    score: scores[i],
    modifier: Math.floor((scores[i] - 10) / 2),
  }))

const HEROES: SelectHero[] = [
  {
    id: "lyra",
    name: "Lyra Silvanus",
    title: "Asterian Arcanist",
    portrait: "/stage/fixtures/covert-cargo/lyra-portrait.jpg",
    figure: { id: "lyra", folder: "/asset-library/characters/lyra-scholar", height: 1.7 },
    about: "A scholar of old Valkaran relics, hired to say what is in the crate and not to ask who it belongs to.",
    stats: [
      { icon: "health", label: "Hit Points", value: "8" },
      { icon: "armor", label: "Armor Class", value: "12" },
      { icon: "speed", label: "Speed", value: "30 ft." },
      { icon: "magic", label: "Spell Save DC", value: "13" },
    ],
    abilities: abilities([8, 14, 13, 17, 12, 10]),
    gear: [{ id: "quarterstaff", name: "Quarterstaff", note: "+1 · 1d6 − 1 bludgeoning" }],
    highlights: [
      { id: "magic-missile", kind: "spell", name: "Magic Missile", tag: "Level 1 Evocation", facts: [{ label: "Range", value: "120 ft." }], about: "You create three glowing darts of magical force." },
      { id: "ritual-adept", kind: "feature", name: "Ritual Adept", tag: "Wizard Feature", facts: [], about: "You can cast any spell as a Ritual if that spell has the Ritual tag and the spell is in your spellbook." },
    ],
  },
  {
    id: "poppen",
    name: "Poppen Quickfoot",
    title: "Halfling Rogue",
    portrait: "/stage/fixtures/covert-cargo/poppen-portrait.jpg",
    figure: { id: "poppen", folder: "/asset-library/characters/poppen-hi3d-bright", height: 1.06 },
    about: "Quick hands, quicker feet, and a debt that will not wait for spring.",
    stats: [
      { icon: "health", label: "Hit Points", value: "9" },
      { icon: "armor", label: "Armor Class", value: "14" },
      { icon: "speed", label: "Speed", value: "30 ft." },
      { icon: "proficiency", label: "Proficiency", value: "+2" },
    ],
    abilities: abilities([8, 17, 12, 13, 10, 14]),
    gear: [{ id: "dagger", name: "Dagger", note: "+5 · 1d4 + 3 piercing" }],
    highlights: [
      { id: "dagger", kind: "melee", name: "Dagger", tag: "Melee Weapon", facts: [{ label: "To Hit", value: "+5" }, { label: "Damage", value: "1d4 + 3 piercing" }] },
      { id: "sneak-attack", kind: "feature", name: "Sneak Attack", tag: "Rogue Feature", facts: [], about: "Once per turn, you can deal an extra 1d6 damage to one creature you hit with an attack roll if you have Advantage." },
    ],
  },
]

export function HeroSelectDemo() {
  const [chosen, setChosen] = useState("lyra")
  // The figures are a megabyte each, so this page draws them only when asked.
  const [live, setLive] = useState(false)
  const heroes = HEROES.map((hero) => ({ ...hero, portrait: served(hero.portrait!), figure: live ? hero.figure : undefined }))
  return (
    <div className="grid gap-3">
      <Pill active={live} aria-pressed={live} className="justify-self-start" onClick={() => setLive((on) => !on)}>
        3D Figures
      </Pill>
      <HeroSelect title="Covert Cargo" heroes={heroes} chosen={chosen} onChoose={setChosen} onConfirm={() => {}} />
    </div>
  )
}
