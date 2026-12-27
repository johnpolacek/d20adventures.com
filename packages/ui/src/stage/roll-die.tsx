"use client"

// One die of a roll, with what happens to it: the ring that beats out while it waits, the ring thrown out as it lands,
// and the rays, the flash and the ring of a roll that takes the gold. Of two, the one not kept dims.

import { cn } from "../utils"
import { D20Solid } from "./d20"
import type { RollPlay } from "./use-roll-play"

export function RollDie({ play, index, size, waiting, glow, raysClass = "-inset-6" }: { play: RollPlay; index: number; size: number; waiting: boolean; /** A light round the die itself, as a CSS filter. */ glow?: string; raysClass?: string }) {
  const { made, dice, kept, golden, charred, verdictIn, landed, tumble, seconds, tone } = play
  const face = dice[index]
  const lit = landed && !(dice.length > 1 && index !== kept)
  const gold = golden && lit
  const box = { width: size, height: size }
  return (
    <>
      {gold && verdictIn && <span data-roll="rays" className={cn("roll-rays absolute rounded-full", raysClass)} />}
      {waiting && <span className="roll-pulse pointer-events-none absolute top-0 left-0 rounded-full border border-accent/55" style={box} />}
      {made && index === kept && <span data-late="shock" className="pointer-events-none invisible absolute top-0 left-0 rounded-full border-2 opacity-0" style={{ ...box, borderColor: tone }} />}
      {/* The gold flash and ring, out of sight until the verdict. */}
      {gold && (
        <>
          <span data-roll="flash" className="pointer-events-none invisible absolute top-0 left-0 rounded-full bg-[radial-gradient(closest-side,#fff7dc,#ffd88acc_45%,transparent)] opacity-0" style={box} />
          <span data-roll="ring" className="pointer-events-none invisible absolute top-0 left-0 rounded-full border border-roll-critical opacity-0" style={box} />
        </>
      )}
      <span data-roll={index === kept ? "kept" : undefined} className="absolute top-0 left-0 transition-[filter] duration-500" style={{ filter: `${glow ? `${glow} ` : ""}drop-shadow(0 3px 6px #000c)` }}>
        <D20Solid size={size} roll={tumble} seconds={seconds} tone={gold ? "gold" : charred && lit ? "char" : undefined} numbered face={face || undefined} idle={!made} landed={landed} />
      </span>
    </>
  )
}
