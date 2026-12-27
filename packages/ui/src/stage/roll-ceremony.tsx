"use client"

// The roll that takes the middle of the stage: a check, a save, a Death Saving Throw, or the attack that opens an
// encounter (`takesStage` in ./roll-pace). The stage dims behind it, and once the die is thrown it blurs, so there is
// only the die to look at. Who rolls, what, and against what stand over it. It waits turning, and is the button that
// throws it. Thrown, it flies up through a stir of embers and comes down on its number, which is set large under it. The
// modifier's parts join the number, which counts up to the total, and a banner says how it came out.
//
// Its timing is the card's (./use-roll-play), at the card's pace. Skip, or a tap anywhere, cuts it short while it plays.
// After the verdict the blur lifts and the stage can be reached again while the GM answers. Reduced motion shows the
// result at once, with no throw, no embers and no Skip.
//
// The die never moves for what is written round it: it has the middle row to itself, the heading grows up from it and
// everything else grows down.

import { type ReactNode, useEffect, useState } from "react"
import { Button } from "../button"
import { prefersReducedMotion } from "../motion"
import { ArrowRight } from "../pen-icons"
import { Presence, Swap } from "../presence"
import { Tip } from "../tooltip"
import { cn, formatStatParts } from "../utils"
import { AutoRollFill, useAutoRoll } from "./auto-roll"
import { BrassRule, Portrait } from "./frame"
import { eyebrow, Pill, useMedia, useShort } from "./hud"
import { RollDie } from "./roll-die"
import type { RollPace } from "./roll-pace"
import { DeathSaveMarks, RollBanner, RollDetails, RollEmbers, RollSum, RollVeil } from "./roll-parts"
import { ROLL_WAITING } from "./roll-tones"
import { againstLabel, askSpeech, isCritical, marginText, modeName, type RollAsk, type RollView, rollBonus, rollHeading, rollNeed, rollSpeech, verdictOf } from "./roll-view"
import { useRollPlay } from "./use-roll-play"

// How long the verdict has the blurred stage to itself, in milliseconds, before the place comes back. Continue or a second
// chance keeps the stage back until it is answered.
const LINGER = 1500

export function RollCeremony({
  roll,
  title,
  prompt,
  compact = false,
  pace = "full",
  auto = false,
  working = false,
  help,
  onRoll,
  onVerdict,
  children,
}: {
  roll: RollView | RollAsk
  /** What kind of roll it is, over the heading: "Attack Roll". */
  title: string
  /** What the GM asks for, in a sentence. */
  prompt?: string
  compact?: boolean
  pace?: RollPace
  /** The roll makes itself if the player leaves it alone. */
  auto?: boolean
  /** Nothing after the verdict waits on the player, as while the GM answers. */
  working?: boolean
  /** Help the roll can take before it is made. */
  help?: ReactNode
  onRoll?: () => void
  onVerdict?: () => void
  /** What follows the verdict: the GM at work, Continue, a second chance. */
  children?: ReactNode
}) {
  const short = useShort()
  // Between a short window and a tall one the die is smaller and stands a little higher, so the verdict's last line fits.
  const middling = useMedia("(max-height: 840px)") && !short
  const tall = !compact && !short
  const [lifted, setLifted] = useState(false)
  const play = useRollPlay({ roll, pace, onVerdict })
  const { root, skip, made, dice, kept, golden, landed, verdictIn, tone } = play
  useEffect(() => {
    if (!verdictIn) setLifted(false)
    if (!verdictIn || !working) return
    const timer = setTimeout(() => setLifted(true), prefersReducedMotion() ? 0 : LINGER)
    return () => clearTimeout(timer)
  }, [verdictIn, working])
  const playing = Boolean(made) && !verdictIn
  const waiting = !made && Boolean(onRoll)
  const filling = useAutoRoll(waiting && auto, () => onRoll?.())
  const two = dice.length > 1
  const size = compact ? (two ? 92 : 118) : short ? (two ? 128 : 168) : middling ? (two ? 160 : 192) : two ? 184 : 248
  const first = roll.character.split(" ")[0]
  const need = made ? null : rollNeed(roll)
  const bonus = rollBonus(roll)
  const heading = rollHeading(roll, first)
  const saves = roll.kind === "death" ? (made ? (verdictIn ? made.deathSaves : undefined) : roll.deathSaves) : undefined
  return (
    <>
      <RollVeil deep={Boolean(made) && !lifted} />
      {/* A tap anywhere does what Skip does, which the keyboard can reach. */}
      <div
        ref={root}
        onClick={skip}
        className={cn("absolute inset-0 grid grid-cols-1 justify-items-center px-4 text-center", compact ? "grid-rows-[minmax(0,.62fr)_auto_minmax(0,1fr)]" : middling ? "grid-rows-[minmax(0,.7fr)_auto_minmax(0,1fr)]" : "grid-rows-[minmax(0,.86fr)_auto_minmax(0,1fr)]", playing && "pointer-events-auto cursor-pointer")}
      >
        {made && <span className="sr-only">{rollSpeech(made)}</span>}
        <div aria-hidden="true" className={cn("flex max-w-[min(720px,100%)] flex-col items-center self-end [text-shadow:0_1px_12px_#000]", compact ? "pb-1.5" : short ? "pb-3" : "pb-6")}>
          {tall && !middling && roll.portrait && <Portrait src={roll.portrait} name={first} lit className="mb-3 h-[68px] w-[58px]" />}
          {!compact && <div className={eyebrow}>{title}</div>}
          <div className={cn("line-clamp-2 font-display leading-tight text-balance text-brass-pale", compact ? "text-lg" : short ? "mt-1 text-2xl" : heading.length > 26 ? "mt-1.5 text-3xl" : "mt-1.5 text-4xl")}>{heading}</div>
          <Tip label={formatStatParts(roll.modifierParts, true)}>
            <div className={cn("font-sans tabular-nums text-soft-foreground", compact ? "text-2xs" : "mt-1.5 text-sm", !made && "pointer-events-auto")}>
              <span className="font-semibold text-foreground">
                {againstLabel(roll.kind)} {roll.dc}
              </span>
              {bonus && ` · ${bonus}`}
              {roll.mode && (
                <>
                  {" · "}
                  <span className="text-accent">{modeName(roll.mode)}</span>
                </>
              )}
            </div>
          </Tip>
          {roll.mode && Boolean(roll.reasons?.length) && !compact && <div className="mt-0.5 font-serif text-xs text-muted-foreground italic">{roll.reasons?.join(", ")}</div>}
          {prompt && !compact && <p className="mt-2 max-w-[480px] font-serif text-sm leading-[1.5] text-foreground">{prompt}</p>}
          {roll.kind === "death" && (
            // Its room is kept while the die is in the air, so the heading stays where it is.
            <div className={cn(compact ? "mt-0.5 min-h-3" : "mt-2 min-h-5")}>{saves && <DeathSaveMarks saves={saves} compact={compact} />}</div>
          )}
          {!compact && <BrassRule className={cn("w-72 max-w-full", short ? "mt-2.5" : "mt-4")} />}
        </div>

        {/* The dice, in the middle of the stage over their own light. Before the roll they are the button. */}
        <div className="relative">
          <span
            data-roll="pool"
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-1/2 aspect-square -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{ width: size * 2.3, background: `radial-gradient(closest-side, ${landed ? tone : ROLL_WAITING}3d, ${landed ? tone : ROLL_WAITING}12 55%, transparent)` }}
          />
          <RollEmbers flight={!made ? "still" : landed ? "scattered" : "aloft"} size={size * (two ? 1.4 : 1)} tone={golden && landed ? tone : undefined} />
          <Button
            variant="plain"
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              onRoll?.()
            }}
            disabled={!onRoll || Boolean(made)}
            aria-label={made ? undefined : `Roll ${two ? "two d20s" : "the d20"} for ${first}'s ${askSpeech(roll)}`}
            aria-hidden={made ? true : undefined}
            className={cn(
              "relative flex justify-center rounded-full disabled:cursor-default",
              compact ? "gap-2" : "gap-5",
              waiting && "pointer-events-auto transition-transform duration-200 ease-snap focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent enabled:hover:scale-105 enabled:active:scale-100",
              made && "pointer-events-none"
            )}
          >
            {waiting && auto && <AutoRollFill filling={filling} />}
            <span data-roll="toss" className={cn("flex", compact ? "gap-2" : "gap-5")}>
              {dice.map((_, i) => (
                <span key={i} className={cn("relative block transition-[opacity,filter] duration-500", landed && two && i !== kept && "opacity-35 grayscale")} style={{ width: size, height: size }}>
                  <RollDie
                    play={play}
                    index={i}
                    size={size}
                    waiting={waiting}
                    glow={landed && i === kept ? `drop-shadow(0 0 ${golden ? 34 : 20}px ${tone}${golden ? "b0" : "59"})` : undefined}
                    raysClass={tall ? "-inset-24" : "-inset-12"}
                  />
                </span>
              ))}
            </span>
          </Button>
        </div>

        <div className={cn("flex w-full max-w-[640px] flex-col items-center self-start [text-shadow:0_1px_10px_#000]", compact ? "pt-0.5" : short ? "pt-1" : "pt-4")}>
          {made ? (
            <>
              <div aria-hidden="true" className="w-full">
                <RollSum roll={made} sum={play.sum} landed={landed} compact={compact} short={short} />
                <RollBanner word={verdictOf(made)} margin={marginText(made)} tone={tone} golden={golden} long={isCritical(made)} compact={compact} short={short} />
                {verdictIn && <RollDetails roll={made} compact={compact} className={cn("enter-fade items-center", compact ? "mt-0.5" : "mt-1.5")} />}
              </div>
              <div className={cn("grid place-items-center", compact ? "mt-1 min-h-8" : short ? "mt-2 min-h-11" : "mt-4 min-h-11", verdictIn && "pointer-events-auto")}>
                <Swap id={verdictIn ? "after" : "skip"}>
                  {verdictIn ? (
                    children
                  ) : (
                    <Pill
                      className={cn("pointer-events-auto gap-2 text-brass-pale [text-shadow:none]", compact ? "px-5" : "min-h-9 px-7 text-sm")}
                      onClick={(e) => {
                        e.stopPropagation()
                        skip()
                      }}
                    >
                      Skip
                      <ArrowRight aria-hidden="true" className="size-4" />
                    </Pill>
                  )}
                </Swap>
              </div>
            </>
          ) : (
            <>
              <Presence show={waiting} motion="fade" initial={false} asChild>
                <span aria-hidden="true" className={cn(eyebrow, "block", !compact && "text-2xs")}>
                  Roll
                </span>
              </Presence>
              {need && (
                <div aria-hidden="true" className={cn("font-serif tabular-nums text-foreground", compact ? "text-xs" : "mt-1.5 text-base")}>
                  Roll <span className={cn("mx-0.5 font-bold text-accent", compact ? "text-lg" : "text-3xl")}>{need.number}</span> {need.words}
                </div>
              )}
              <div className="pointer-events-auto [text-shadow:none]">{help}</div>
            </>
          )}
        </div>
      </div>
    </>
  )
}
