"use client"

// The hero on their pedestal, live in 3D: @d20/stage/pedestal in the page. Nothing of three.js loads until this is on
// a screen that can show it. Where it cannot, `onStanding` says so and the page shows the hero's portrait instead.

import type { HeroPedestal, PedestalHero } from "@d20/stage/pedestal"
import { useEffect, useRef, useState } from "react"
import { prefersReducedMotion } from "../motion"
import { cn } from "../utils"

/** Whether the hero stands there: still on the way, there, or never to come on this device. */
export type Standing3D = "coming" | "there" | "none"

export function HeroFigure({ hero, others = [], name, onStanding, className }: { hero?: PedestalHero; others?: readonly PedestalHero[]; name: string; onStanding: (standing: Standing3D) => void; className?: string }) {
  const host = useRef<HTMLDivElement>(null)
  const [pedestal, setPedestal] = useState<HeroPedestal | null>(null)
  const [there, setThere] = useState(false)
  const tell = useRef(onStanding)
  tell.current = onStanding
  const rest = useRef(others)
  rest.current = others

  useEffect(() => {
    let live = true
    let made: HeroPedestal | null = null
    const none = () => {
      if (!live) return
      setPedestal(null)
      setThere(false)
      tell.current("none")
    }
    import("@d20/stage/pedestal")
      .then(({ HeroPedestal, pedestalSupported }) => {
        if (!live || !host.current) return
        if (!pedestalSupported()) return none()
        made = new HeroPedestal(host.current, { still: prefersReducedMotion(), onLost: none })
        setPedestal(made)
      })
      .catch((error: unknown) => {
        console.warn("[hero-figure] showing the portrait:", error)
        none()
      })
    return () => {
      live = false
      made?.dispose()
    }
  }, [])

  const { id, folder, height } = hero ?? {}
  useEffect(() => {
    if (!pedestal) return
    if (!id || !folder || !height) {
      setThere(false)
      tell.current("none")
      return
    }
    let live = true
    tell.current("coming")
    pedestal
      .show({ id, folder, height })
      .then((shown) => {
        if (!live || !shown) return
        setThere(true)
        tell.current("there")
        // The rest one at a time, so the next hero is ready when asked for and this one was not kept waiting.
        return rest.current.reduce((before, other) => before.then(() => (live ? pedestal.warm(other) : undefined)), Promise.resolve())
      })
      .catch((error: unknown) => {
        console.warn(`[hero-figure] no figure for ${id}:`, error)
        if (!live) return
        setThere(false)
        tell.current("none")
      })
    return () => {
      live = false
    }
  }, [pedestal, id, folder, height])

  return (
    <div
      ref={host}
      role="img"
      aria-hidden={!there}
      aria-label={`${name} on a carved pedestal. Drag to turn.`}
      className={cn("cursor-grab transition-opacity duration-500 motion-reduce:transition-none active:cursor-grabbing", there ? "opacity-100" : "pointer-events-none opacity-0", className)}
    />
  )
}
