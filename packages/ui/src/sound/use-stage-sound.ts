"use client"

import type { AmbienceBed, Stage } from "@d20/stage"
import { useEffect } from "react"
import { setAmbience, setAmbienceMix } from "./ambience"
import { audioDiag } from "./diag"
import { setReverb } from "./engine"
import { effectSound, preloadFx } from "./fx"
import { reverbSpaceFor } from "./reverb"

// Near the water the river comes up and the land's beds go back; up the bank among the trees it is the other way about.
// `water` is 1 at the water's edge and 0 from 15 metres off.
const nearWater = (water: number) => {
  const land = 1.15 - 0.35 * water
  return { river: 0.45 + 0.85 * water, wind: land, night: land, birds: land, dawn: land }
}

// A stage's sound: its set's ambience while it is shown, and its effects as they play. Ambience goes quiet when the
// stage goes. `on` false keeps the stage silent, as a preview should be.
export function useStageSound(stage: Stage | null, on = true) {
  useEffect(() => {
    if (!stage || !on) return
    preloadFx(stage.cast)
    const initial = stage.staging?.ambience ?? stage.set.ambience ?? []
    setAmbience(initial)
    const space = reverbSpaceFor(initial)
    setReverb(space)
    audioDiag("stage.sound", { action: "mount", beds: initial, reverb: space })
    // A room with beds of its own takes over until the camera leaves.
    const off = stage.listen((e) => {
      if (e.type === "room") {
        const beds = (e.ambience ?? initial) as AmbienceBed[]
        const nextSpace = reverbSpaceFor(beds)
        audioDiag("stage.sound", { action: "room", beds, reverb: nextSpace })
        setAmbience(beds)
        setReverb(nextSpace)
      } else if (e.type === "place") setAmbienceMix(nearWater(e.water))
      else effectSound(e, space === "open" && stage.outdoors)
    })
    return () => {
      audioDiag("stage.sound", { action: "unmount", beds: initial })
      off()
      setAmbienceMix({})
      setAmbience([])
      setReverb("open")
    }
  }, [stage, on])
}
