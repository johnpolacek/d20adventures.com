"use client"

import { useState } from "react"
import type { HeroDraft } from "@/apps/desktop/runtime/heroes"
import { HeroCreator } from "@/apps/desktop/src/hero-creator"
import { playerArtNote } from "@d20/gm-core/host/figures"

const WELCOME = {
  races: ["Human", "Elf", "Dwarf", "Half-Elf", "Halfling", "Gnome", "Half-Orc", "Dragonborn", "Goliath", "Orc", "Tiefling"],
  archetypes: ["Fighter", "Barbarian", "Rogue", "Wizard", "Sorcerer", "Cleric", "Paladin", "Bard", "Ranger", "Monk", "Druid", "Warlock"],
}
const HOOKS = ["Bringing an offering to the Church of Valkara.", "Looking for work as a caravan guard.", "Following a debt that fled to the city."]

// `inline` shows it as the website's lobby does, on the page. Without it, it opens as the desktop app's dialog.
// `art` adds the note a hosted table that paints its heroes shows on the last step.
export function HeroCreatorLab({ inline, art }: { inline?: boolean; art?: boolean }) {
  const [busy, setBusy] = useState(false)
  const [said, setSaid] = useState("")
  const [round, setRound] = useState(0)
  return (
    <div className={inline ? "relative mx-auto min-h-screen max-w-5xl bg-background px-4 pt-28 pb-8 text-white" : "relative min-h-screen bg-background text-white"}>
      <HeroCreator
        key={round}
        inline={inline}
        options={WELCOME}
        adventure={{ id: "welcome-to-kordavos", hooks: HOOKS }}
        figures={false}
        artNote={art ? playerArtNote("paint", "hi3d") : undefined}
        busy={busy}
        onDraft={async (idea, making) => {
          setBusy(true)
          const { buildHero } = await import("@d20/gm-core/character/hero-make")
          const built = buildHero(making)
          await new Promise((done) => setTimeout(done, 500))
          setBusy(false)
          if ("problems" in built) {
            setSaid(built.problems.join("; "))
            return undefined
          }
          return {
            ...built.record,
            sheet: built.sheet,
            name: idea.name,
            gender: idea.gender,
            image: "",
            type: "pc",
            effects: [],
            appearance: "Lean and road-worn, with ink on the cuffs.",
            personality: "Patient until crossed.",
            background: "Raised in a river town by a ferryman who could not read.",
            motivation: "To find work that lasts longer than a season.",
            behavior: "Watches first, speaks second.",
            arrivals: { "welcome-to-kordavos": { reason: "Looking for work as a caravan guard.", intro: "A traveler waits a little apart, counting coins twice.", tell: "Counts coins twice." } },
          } as HeroDraft
        }}
        onSave={async (hero, making) => {
          setSaid(JSON.stringify({ name: hero.name, race: hero.race, archetype: hero.archetype, making }, null, 2))
          setRound((n) => n + 1)
          return true
        }}
        onClose={() => setRound((n) => n + 1)}
      />
      {said && <pre className="absolute bottom-2 left-2 z-alert max-h-40 max-w-[40rem] overflow-auto whitespace-pre-wrap bg-black/80 p-2 font-mono text-4xs text-white/80">{said}</pre>}
    </div>
  )
}
