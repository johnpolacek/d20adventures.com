import { applyFigureHair, type FigureHairController } from "@d20/stage/figures/hair"
import { Button } from "@d20/ui/button"
import { type RefObject, useEffect, useRef, useState } from "react"
import type * as THREE from "three"

// Attaches flow-aligned Kajiya-Kay hair shading to figures that carry baked hair attributes and
// toggles Before / After via uniform without recompiling or disturbing camera, pose or tone.
export function useHairShading(room: RefObject<{ figure: THREE.Object3D | null } | null>, figureRev: number, initial?: string) {
  const [before, setBefore] = useState(initial === "before")
  const [hasHair, setHasHair] = useState(false)
  const controllers = useRef(new WeakMap<THREE.Object3D, FigureHairController>())

  useEffect(() => {
    const figure = room.current?.figure
    if (!figure) {
      setHasHair(false)
      return
    }
    let ctrl = controllers.current.get(figure)
    if (!ctrl) {
      ctrl = applyFigureHair(figure, { enabled: !before }, figure.userData.hair)
      controllers.current.set(figure, ctrl)
    } else {
      ctrl.setEnabled(!before)
    }
    setHasHair(ctrl.hasHair)
  }, [room, figureRev, before])

  const controls = hasHair ? (
    <div className="flex items-center gap-1" role="group" aria-label="Hair shading">
      <span className="w-10 opacity-60">Hair</span>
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

  return { before, hasHair, controls }
}
