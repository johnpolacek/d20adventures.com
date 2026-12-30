"use client"

// Moving by pointing at the scene, for /ui (@d20/ui/stage/steps): the switches by the action card, the line at the
// pointer, the rolls over a hero's head and the marks on windows. The facts are written out here: the game reads its own
// from the rules (@d20/gm-core/sheet/step).

import { LeapMark, StepBar, type StepFacts, StepReadout, StepRolls } from "@d20/ui/stage/steps"
import { useState } from "react"

const STEPS: StepFacts[] = [
  { ok: true, how: "walk", feet: 20, rolls: [], dangers: [], threats: [] },
  { ok: true, how: "walk", feet: 30, short: true, rolls: [], dangers: ["Ends in the Water"], threats: ["Reinhard"] },
  { ok: true, how: "walk", feet: 15, rolls: ["Stealth"], spends: "Bonus Action", dangers: [], threats: [] },
  { ok: true, how: "jump", feet: 12, rolls: ["Athletics DC 10"], dangers: ["Water"], threats: [] },
  { ok: true, how: "jump", feet: 30, takesAll: true, rolls: [], dangers: [], threats: [] },
  { ok: false, reason: "No way there." },
]

export function StepsDemo() {
  const [move, setMove] = useState(true)
  const [jump, setJump] = useState(false)
  const [sneak, setSneak] = useState(false)
  const [lit, setLit] = useState<string | null>(null)
  const bar = { move, jump, sneak, onMove: () => setMove((on) => !on), onJump: () => setJump((on) => !on), onSneak: () => setSneak((on) => !on) }
  return (
    <div className="flex w-full flex-wrap items-start gap-10 bg-background p-5">
      <div className="flex flex-col items-start gap-4">
        <StepBar {...bar} />
        <StepBar {...bar} compact />
        <StepBar {...bar} disabled />
      </div>
      <div className="flex flex-col items-start gap-2">
        {STEPS.map((step, i) => (
          <StepReadout key={i} step={step} />
        ))}
      </div>
      <div className="flex flex-col items-start gap-5">
        <StepRolls
          news={[
            { key: "hide", text: "Stealth", roll: "17 / DC 15", good: true },
            { key: "leap", text: "Athletics", roll: "8 / DC 10", good: false },
            { key: "seen", text: "Silas notices Poppen." },
          ]}
        />
        <div className="flex items-center gap-2">
          <LeapMark label="Port Window" lit={lit === "port"} onHover={(over) => setLit(over ? "port" : null)} onClick={() => {}} />
          <LeapMark label="Bow Window" lit onHover={() => {}} onClick={() => {}} />
          <LeapMark label="Far Window" lit={false} refused="Too far to jump." onHover={() => {}} onClick={() => {}} />
        </div>
      </div>
    </div>
  )
}
