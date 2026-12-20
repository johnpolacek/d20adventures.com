"use client"

// The Tactics Lens's parts for /ui (@d20/ui/stage/tactics): the turn strip that sits by the views in a fight, a tag as
// one hangs over a figure, and the list that opens beside the stage. The facts here are written out, in the shape the
// rules give them (@d20/gm-core/sheet/awareness): the game reads its own from the fight.

import type { TargetFacts, TurnFacts } from "@d20/gm-core/sheet/awareness"
import { TacticsRail, TacticsTag, TurnStrip } from "@d20/ui/stage/tactics"
import { useState } from "react"

const TURN: TurnFacts = { heroId: "thalbern", hero: "Thalbern", speed: 30, left: 15, dashLeft: 45, actionUsed: false, bonusUsed: true, reactionOpen: true, concentration: "Hunter’s Mark" }
const TARGETS: TargetFacts[] = [
  {
    id: "reinhard",
    name: "Reinhard",
    foe: true,
    feet: 21,
    marks: [{ name: "Hunter’s Mark", kind: "spell", by: "You", mine: true }],
    cover: "half",
    odds: [{ name: "Longbow", kind: "attack", percent: 60 }],
    tone: "ready",
    verdict: "In Range",
    notes: ["Longbow, 60% to hit.", "Half cover: +2 to their Armor Class."],
  },
  {
    id: "silas",
    name: "Silas",
    foe: true,
    feet: 40,
    marks: [{ name: "Charmed", kind: "condition" }],
    cover: "none",
    odds: [{ name: "Shortsword", kind: "attack", percent: 55, barred: "Out Of Reach" }],
    approach: { feet: 35, path: [], threats: [{ name: "Reinhard", at: { x: 0, y: 0 } }], needs: "dash", blocked: false },
    tone: "far",
    verdict: "Too Far To Strike This Turn",
    notes: ["It is a 35 ft walk, and you have 15 ft left.", "Leaving Reinhard’s reach lets them strike at you first."],
  },
  { id: "lyra", name: "Lyra Silvanus", foe: false, feet: 18, marks: [], odds: [], tone: "ally", verdict: "Ally", notes: [] },
]

export function TacticsDemo() {
  const [lens, setLens] = useState(true)
  const [chosen, setChosen] = useState<string | null>("reinhard")
  const [looked, setLooked] = useState<string | null>(null)
  return (
    <div className="flex w-full flex-wrap items-start gap-8 bg-background p-5">
      <div className="flex flex-col items-start gap-5">
        <TurnStrip turn={TURN} on="Reinhard" onShow={() => setChosen("reinhard")} lens={lens} onLens={() => setLens((on) => !on)} />
        <TurnStrip turn={{ ...TURN, left: 0, actionUsed: true, reactionOpen: false, concentration: undefined }} lens={false} onLens={() => {}} compact />
        <div className="flex flex-col items-start gap-2">
          {TARGETS.map((t) => (
            <TacticsTag key={t.id} target={t} strong={t.id === (looked ?? chosen)} onChoose={() => setChosen(t.id)} onHover={(over) => setLooked(over ? t.id : null)} />
          ))}
        </div>
      </div>
      {lens && <TacticsRail targets={TARGETS} portraits={{}} open={looked ?? chosen} chosen={chosen} onChoose={(id) => setChosen((was) => (was === id ? null : id))} onHover={setLooked} />}
    </div>
  )
}
