import { STAGE_EXPOSURE } from "@d20/stage/render/exposure"
import { Button } from "@d20/ui/button"
import { type RefObject, useEffect, useState } from "react"
import * as THREE from "three"

// Call after the room's setup effect. Changing tone mapping keeps the same renderer, orbit and pose.
export function useToneMapping(room: RefObject<{ renderer: THREE.WebGLRenderer } | null>, initial?: string) {
  const [aces, setAces] = useState(initial === "aces")
  useEffect(() => {
    if (!room.current) return
    const { renderer } = room.current
    renderer.toneMapping = aces ? THREE.ACESFilmicToneMapping : THREE.AgXToneMapping
    renderer.toneMappingExposure = aces ? 1 : STAGE_EXPOSURE
  }, [room, aces])
  const controls = (
    <div className="flex items-center gap-1" role="group" aria-label="Tone mapping">
      <span className="w-10 opacity-60">Tone</span>
      {[true, false].map((before) => (
        <Button key={String(before)} variant="plain" className={aces === before ? "up-lib-pill is-on" : "up-lib-pill"} aria-pressed={aces === before} onClick={() => setAces(before)}>
          {before ? "ACES" : "AgX"}
        </Button>
      ))}
    </div>
  )
  return { aces, controls }
}
