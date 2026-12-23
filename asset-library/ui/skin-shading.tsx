import { applySkinScatter, createSkinSwitch, SKIN_TRIAL } from "@d20/stage/figures/skin-scatter"
import { Button } from "@d20/ui/button"
import { type RefObject, useEffect, useRef, useState } from "react"
import type * as THREE from "three"

const VIEWS = ["off", "on", "mask"] as const
type View = (typeof VIEWS)[number]

// Compares the trial of soft shade on bare skin with the figure as it ships. It shows only at an address that asks for
// it: &skin=off, &skin=on or &skin=mask.
export function useSkinShading(room: RefObject<{ figure: THREE.Object3D | null } | null>, figureRev: number, id: string, initial?: string) {
  const asked = VIEWS.find((v) => v === initial)
  const trial = !!asked && SKIN_TRIAL.has(id)
  const [view, setView] = useState<View>(asked ?? "off")
  const made = useRef(new WeakMap<THREE.Object3D, ReturnType<typeof applySkinScatter>>())

  useEffect(() => {
    const figure = room.current?.figure
    if (!figure || !trial) return
    let skin = made.current.get(figure)
    if (!skin) made.current.set(figure, (skin = applySkinScatter(figure, createSkinSwitch())))
    skin.set(view === "on", view === "mask")
  }, [room, figureRev, trial, view])

  const controls = trial ? (
    <div className="flex items-center gap-1" role="group" aria-label="Skin shading">
      <span className="w-10 opacity-60">Skin</span>
      {VIEWS.map((v) => (
        <Button key={v} variant="plain" className={view === v ? "up-lib-pill is-on" : "up-lib-pill"} aria-pressed={view === v} onClick={() => setView(v)}>
          {{ off: "Before", on: "After", mask: "Mask" }[v]}
        </Button>
      ))}
    </div>
  ) : null

  return { view: trial ? view : undefined, controls }
}
