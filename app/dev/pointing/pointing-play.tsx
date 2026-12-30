"use client"

import { takeStep } from "@d20/gm-core/services/hero-step"
import { adrift, carried, type DriftRule, driftOn } from "@d20/gm-core/sheet/drift"
import { type Stepping, stepper } from "@d20/gm-core/sheet/step"
import type { TurnCharacter } from "@d20/gm-core/types/adventure"
import { Button } from "@d20/ui/button"
import { useMemo, useRef, useState } from "react"
import type { Save } from "@/apps/desktop/runtime/store"
import { useScenes } from "@/apps/desktop/src/stage-data"
import { StagePlay } from "@/apps/desktop/src/stage-play"
import { type FloorView, floorFromView } from "@/components/floorplan/view"
import type { Fighter } from "../combat-awareness/cast"

type Turn = Save["turns"][number]
const FEET = 1 / 0.3048

export function PointingPlay({ view, rule, cast, hero, fight, at }: { view: FloorView; rule?: DriftRule; cast: Fighter[]; hero: string; fight: boolean; at?: [number, number] }) {
  const floor = useMemo(() => ({ ...floorFromView(view), places: view.places }), [view])
  const [turn, setTurn] = useState<Turn>(
    () =>
      ({
        _id: "pointing",
        adventureId: "pointing",
        encounterId: view.encounterId,
        title: "Battle on the Boat",
        order: 1,
        updatedAt: 0,
        ...(fight ? { mode: "combat" } : {}),
        story: [{ kind: "narration", by: { step: "intro" }, text: "The tug rocks against the pier. Lamplight spills from its open windows onto the black water." }],
        characters: cast
          .filter((c) => fight || c.type === "pc")
          .map((c) => ({
            ...c,
            ...(c.id === hero ? { initiative: 30, ...(at ? { position: { x: at[0] * FEET, y: at[1] * FEET } } : {}) } : {}),
            ...(c.type === "pc" && c.id !== hero ? { isComplete: true } : {}),
          })),
      }) as unknown as Turn
  )
  const [before, setBefore] = useState<Turn[]>([])
  const live = useRef(turn)
  live.current = turn
  const [problem, setProblem] = useState<string | null>(null)
  const scenes = useScenes("repo")
  const save = useMemo<Save>(
    () =>
      ({
        version: 1,
        provider: "claude",
        rolls: {},
        adventure: { _id: "pointing", title: "Covert Cargo", settingId: "realm-of-myr", planId: "covert-cargo", playerIds: [], currentTurnId: turn._id, currentEncounterId: turn.encounterId, status: "active", discoveries: [], entityUpdates: [], openThreads: [], resolvedThreadIds: [] },
        turns: [...before, turn],
      }) as unknown as Save,
    [before, turn]
  )
  const driftARound = () => {
    if (!rule || !floor.vessel) return
    const now = live.current
    const drift = driftOn(rule, floor.vessel, now.drift)
    const step = { x: drift.x - (now.drift?.x ?? 0), y: drift.y - (now.drift?.y ?? 0) }
    setBefore((was) => [...was, now])
    setTurn({
      ...now,
      _id: `pointing-${drift.rounds}`,
      order: (now.order ?? 0) + 1,
      drift,
      characters: carried(now.characters as TurnCharacter[], adrift(floor, now.drift), adrift(floor, drift), step),
      story: [{ kind: "narration", by: { step: "round" }, text: now.drift ? "The current carries the tug on down the river." : "The line parts, and the tug swings off the pier into the stream." }],
    } as unknown as Turn)
  }
  if (!scenes) return null
  return (
    <div className="fixed inset-0 z-screen">
      <style>{"nextjs-portal{display:none}"}</style>
      {rule && (
        <Button size="sm" variant="outline" className="absolute right-3 top-28 z-overlay" onClick={driftARound}>
          Drift a Round
        </Button>
      )}
      <StagePlay
        save={save}
        busy={false}
        art={{}}
        floor={floor}
        controls={(c) => c.type === "pc"}
        overlay={false}
        problem={problem}
        home={{ onClick: () => {} }}
        onReply={async () => false}
        onRoll={async () => false}
        onContinue={() => {}}
        onError={(m) => setProblem(m)}
        onStep={async (_turnId, heroId, command) => {
          const now = live.current
          const characters = now.characters as TurnCharacter[]
          const me = characters.find((c) => c.id === heroId) as unknown as Stepping
          const { floor: ground, step } = stepper({ floor: adrift(floor, now.drift), hero: me, others: characters.filter((c) => c.id !== heroId) as unknown as Stepping[], fight, encounterId: now.encounterId })
          const made = step(command)
          if (!made.ok) return false
          const taken = takeStep({ characters, heroId, step: made, fight, floor: ground, encounterId: now.encounterId, lighting: floor.lighting, turn: now as Parameters<typeof takeStep>[0]["turn"] })
          setTurn({ ...now, characters: taken.characters, story: [...now.story, ...taken.beats], updatedAt: (now.updatedAt ?? 0) + 1 } as unknown as Turn)
          return true
        }}
      />
    </div>
  )
}
