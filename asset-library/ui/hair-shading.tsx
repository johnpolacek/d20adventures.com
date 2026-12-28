import type { AppliedFinish } from "@d20/stage/figures/finish"
import { applyFigureHair, type FigureHairController } from "@d20/stage/figures/hair"
import { Button } from "@d20/ui/button"
import { type RefObject, useEffect, useRef, useState } from "react"
import type * as THREE from "three"

// Attaches flow-aligned Kajiya-Kay hair shading to figures that carry baked hair attributes and
// toggles Before / After via uniform without recompiling or disturbing camera, pose or tone. A figure with a finish of
// its own (finish.ts) switches its cloth, metal, leather and loose hair too, and F does it: B is for its versions.
export function useHairShading(room: RefObject<{ figure: THREE.Object3D | null } | null>, figureRev: number, initial?: string) {
  const [before, setBefore] = useState(initial === "before")
  const [hasHair, setHasHair] = useState(false)
  const [finished, setFinished] = useState(initial === "before")
  const controllers = useRef(new WeakMap<THREE.Object3D, FigureHairController>())

  useEffect(() => {
    const figure = room.current?.figure
    if (!figure) {
      setHasHair(false)
      return
    }
    const finish = figure.userData.finish as AppliedFinish | null | undefined
    let ctrl = controllers.current.get(figure)
    if (!ctrl) {
      ctrl = applyFigureHair(figure, { enabled: !before }, finish?.hair)
      controllers.current.set(figure, ctrl)
    } else {
      ctrl.setEnabled(!before)
    }
    finish?.show(!before)
    setHasHair(ctrl.hasHair)
    setFinished(!!finish)
  }, [room, figureRev, before])

  useEffect(() => {
    if (!finished) return
    const swap = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "f" || e.repeat || e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement | null)?.closest?.("input, textarea, select, [contenteditable]")) return
      setBefore((old) => !old)
    }
    window.addEventListener("keydown", swap)
    return () => window.removeEventListener("keydown", swap)
  }, [finished])
  const label = finished ? "Finish" : "Hair"

  const controls = hasHair || finished ? (
    <div className="flex items-center gap-1" role="group" aria-label={finished ? "Finish" : "Hair shading"}>
      <span className="w-10 opacity-60">{label}</span>
      {[true, false].map((isBefore) => (
        <Button
          key={String(isBefore)}
          variant="plain"
          className={before === isBefore ? "up-lib-pill is-on" : "up-lib-pill"}
          aria-pressed={before === isBefore}
          onClick={() => setBefore(isBefore)}
        >
          {isBefore ? "Before" : "After"}
        </Button>
      ))}
    </div>
  ) : null

  return { before, hasHair, finished, controls }
}
