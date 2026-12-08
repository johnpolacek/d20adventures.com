"use client"

// A roll the player leaves alone makes itself. The die waits a moment, then its button fills from left to right, and
// the roll is thrown when the fill is full. A tap first throws it at once.

import { useEffect, useRef, useState } from "react"
import { cn } from "../utils"

// How long the button waits before it starts to fill, and how long the fill takes, in milliseconds.
export const AUTO_ROLL_WAIT = 2000
export const AUTO_ROLL_FILL = 4000

/** Whether the button is filling. `roll` is called once the fill is full, unless `active` turns false first. */
export function useAutoRoll(active: boolean, roll: () => void) {
  const [filling, setFilling] = useState(false)
  const rollRef = useRef(roll)
  rollRef.current = roll
  useEffect(() => {
    setFilling(false)
    if (!active) return
    const start = setTimeout(() => setFilling(true), AUTO_ROLL_WAIT)
    const fire = setTimeout(() => rollRef.current(), AUTO_ROLL_WAIT + AUTO_ROLL_FILL)
    return () => {
      clearTimeout(start)
      clearTimeout(fire)
    }
  }, [active])
  return active && filling
}

/** The fill, laid behind the dice inside their button. */
export function AutoRollFill({ filling, className }: { filling: boolean; className?: string }) {
  return (
    <span aria-hidden="true" className={cn("pointer-events-none absolute -inset-1.5 overflow-hidden rounded-full", className)}>
      <span
        className="absolute inset-0 origin-left bg-accent/20 ease-linear"
        style={{ transform: `scaleX(${filling ? 1 : 0})`, transitionProperty: "transform", transitionDuration: filling ? `${AUTO_ROLL_FILL}ms` : "0ms" }}
      />
    </span>
  )
}
