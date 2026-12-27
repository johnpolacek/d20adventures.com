"use client"

import { CharacterCard } from "@d20/ui/stage/character-card"
import { Pill } from "@d20/ui/stage/hud"
import { PartyPanel } from "@d20/ui/stage/party-panel"
import { useState } from "react"
import { served } from "@/lib/served"

const party = [
  { id: "branka", name: "Branka Stoneveil", role: "Dwarf Fighter", level: 1, standing: { kind: "hero", hitPoints: 12, maximum: 12, armorClass: 18 } },
  { id: "cassia", name: "Cassia Verane", role: "Human Wizard", level: 1, standing: { kind: "hero", hitPoints: 5, maximum: 8, armorClass: 12 } },
] as const

export function PartyDemo() {
  const [name, setName] = useState("The Lantern Keepers")
  const [tab, setTab] = useState<"party" | "pack">("party")
  const [open, setOpen] = useState(true)
  const [id, setId] = useState("")
  const heroes = party.map((hero) => ({ ...hero, portrait: served(`/stage/fixtures/welcome-to-kordavos/${hero.id}-portrait.jpg`), controlled: true, copper: 300 }))
  const hero = heroes.find((h) => h.id === id)
  return (
    <div className="relative h-[560px] rounded-md bg-black/60">
      <Pill className="m-2" onClick={() => { setOpen(true); setId(""); setTab("party") }}>Party</Pill>
      {hero ? (
        <CharacterCard compact info={hero} onClose={() => setId("")} />
      ) : open && (
        <PartyPanel
          compact
          name={name}
          onName={async (value) => { setName(value); return true }}
          tab={tab}
          onTab={setTab}
          party={heroes}
          heroes={heroes}
          pack={{ copper: 730 }}
          turnId="cassia"
          onSheet={setId}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  )
}
