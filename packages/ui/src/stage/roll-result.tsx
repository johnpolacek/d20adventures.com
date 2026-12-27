"use client"

// A dice roll, in the narration as the hero of its paragraph and on the card where the player makes it. The die takes
// the centre, over a pool of light: each face carries its number, and it tumbles and comes to rest on the one rolled,
// with a ring thrown out as it lands. The modifier and the total follow against the DC, or an attack's Armor Class,
// and the verdict slams in under them, with what the roll did. A roll with Advantage or Disadvantage throws two dice:
// the one kept stays lit and the other dims. A Critical Hit turns the kept die gold, with rays behind it, and its
// verdict is given weight: it falls from further, the die flashes and jumps as it lands, a gold ring goes out, the
// rules draw away from the words, and one glint crosses them. Then it is still. A 20 on the die that succeeds takes
// the same gold on a check, a save or a Death Saving Throw (`isGolden`). A 1 that fails chars the die (`isCharred`). A 20
// that still fails has no look of its own. A Death Saving Throw shows the hero's saves as marks. A die a lasting
// spell adds or takes away is a term of its own, named for the spell: + 3 Bless, − 2 Bane.
// A roll still to make turns slowly and says what the die has to show, and the dice are the button that makes it.
// The timing is ./use-roll-play. On a screen too short for all that, the die sits to the left of its words, and a compact
// roll is that at a smaller size. A roll that takes the middle of the stage is laid out by ./roll-ceremony.

import { Fragment, useState } from "react"
import { Button } from "../button"
import { Presence } from "../presence"
import { Tip } from "../tooltip"
import { cn, formatStatParts } from "../utils"
import { AutoRollFill, useAutoRoll } from "./auto-roll"
import { Portrait } from "./frame"
import { eyebrow, useShort } from "./hud"
import { RollDie } from "./roll-die"
import { QUICK, ROLL_AT, type RollPace } from "./roll-pace"
import { DeathSaveMarks, Glint, RollDetails } from "./roll-parts"
import { againstLabel, askSpeech, isCritical, isGolden, marginText, modeName, type RollAsk, type RollView, rollHeading, rollNeed, rollSpeech, verdictOf } from "./roll-view"
import { ROLL_WAITING } from "./roll-tones"
import { useRollPlay } from "./use-roll-play"

const HOLD = 0.9
export const ROLL_SECONDS = ROLL_AT.verdict + HOLD

/** How long a roll is on show at its pace. A Death Saving Throw is never quick, and a roll that takes the gold is
 *  quick only until its die lands. */
export function rollSeconds(roll: Pick<RollView, "kind" | "success" | "critical"> & { natural?: number }, pace: RollPace = "full") {
  if (pace === "full" || roll.kind === "death") return ROLL_SECONDS
  return isGolden(roll) ? ROLL_AT.land / QUICK + ROLL_SECONDS - ROLL_AT.land : ROLL_SECONDS / QUICK
}

// The light under a die still to land.
const WAITING = ROLL_WAITING

// `onRoll` makes a roll still to make, and `onVerdict` hears when the verdict is in. An `auto` roll makes itself if
// the player leaves it alone.
export function RollResult({
  roll,
  compact = false,
  pace = "full",
  auto = false,
  onRoll,
  onVerdict,
}: {
  roll: RollView | RollAsk
  compact?: boolean
  pace?: RollPace
  auto?: boolean
  onRoll?: () => void
  onVerdict?: () => void
}) {
  // The die beside its words, not over them: a compact roll, and any roll on a short screen.
  const short = useShort()
  const row = compact || short
  const play = useRollPlay({ roll, pace, onVerdict })
  const { root, skip, made, dice, kept, golden, landed, verdictIn, tone } = play
  const natural = made?.natural
  const crit = made ? isCritical(made) : false
  // A roll the player made here keeps its modifier in view from the start.
  const [asked] = useState(!made)
  const verdict = made ? verdictOf(made) : ""
  const margin = made ? marginText(made) : ""
  const two = dice.length > 1
  const size = two ? (compact ? 56 : row ? 84 : 104) : compact ? 72 : row ? 112 : 132
  const mod = roll.modifier ?? 0
  const inspired = made?.inspired
  const adds = made?.adds ?? []
  const first = roll.character.split(" ")[0]
  const need = made ? null : rollNeed(roll)
  const waiting = !made && Boolean(onRoll)
  const filling = useAutoRoll(waiting && auto, () => onRoll?.())
  // A Death Saving Throw's marks: the saves so far before the roll, and after it once the verdict is in.
  const saves = roll.kind === "death" ? (made ? (verdictIn ? made.deathSaves : undefined) : roll.deathSaves) : undefined
  // A `late` term arrives with the total.
  const term = (sign: string, n: number, label?: string, late = true, tip?: string) => (
    <Tip label={tip}>
      <span data-late={late ? "term" : undefined}>
        <span className={cn("text-muted-foreground", compact ? "text-sm" : "text-base")}>{sign}</span>
        <span className={cn("ml-2", compact ? "text-base" : "text-xl", label && "text-accent")}>{n}</span>
        {label && <span className={cn(eyebrow, "ml-1 align-middle text-muted-foreground", compact && "text-4xs")}>{label}</span>}
      </span>
    </Tip>
  )
  // Who rolls what, and what gives the roll Advantage or Disadvantage.
  const heading = (
    <>
      <div className={cn("flex items-center gap-2", row ? eyebrow : "justify-center font-serif text-sm leading-[1.4] text-foreground")}>
        {roll.portrait && <Portrait src={roll.portrait} name={first} className="h-7 w-6" initialsClass="text-4xs" />}
        <span className={cn("line-clamp-2", row && "leading-[1.5]")}>{rollHeading(roll, first)}</span>
      </div>
      {roll.mode && (
        <div className={cn("truncate font-serif text-muted-foreground italic", compact ? "text-3xs" : row ? "mt-1 text-xs" : "mt-0.5 text-xs")}>
          <span className="font-semibold text-accent not-italic">{modeName(roll.mode)}</span>
          {roll.reasons?.length ? ` · ${roll.reasons.join(", ")}` : ""}
        </div>
      )}
    </>
  )

  return (
    <div ref={root} onClick={skip} className={cn("flex", compact ? "items-center gap-3" : row ? "items-center gap-5" : "flex-col items-center text-center")}>
      {made && <span className="sr-only">{rollSpeech(made)}</span>}
      {!row && (
        <div className="max-w-full" aria-hidden="true">
          {heading}
        </div>
      )}
      {/* The dice, each over its pool of light, which takes the verdict's colour under the one kept. Before the roll they are the button. */}
      <Button
        variant="plain"
        type="button"
        onClick={onRoll}
        disabled={!onRoll || Boolean(made)}
        aria-label={made ? undefined : `Roll ${two ? "two d20s" : "the d20"} for ${first}'s ${askSpeech(roll)}`}
        aria-hidden={made ? true : undefined}
        className={cn("relative flex shrink-0 justify-center disabled:cursor-default", compact ? "gap-1" : row ? "gap-2" : "mt-1 gap-3", waiting && "transition-transform enabled:hover:scale-105", made && "pointer-events-none")}
      >
        {waiting && auto && <AutoRollFill filling={filling} />}
        {dice.map((_, i) => {
          const dropped = landed && two && i !== kept
          const lit = landed && !dropped
          const glow = lit && (row || golden) ? `drop-shadow(0 0 ${golden ? 22 : 12}px ${tone}${golden ? "cc" : "80"})` : !made && row ? "drop-shadow(0 0 12px #e3b67c40)" : undefined
          return (
            <span key={i} className={cn("relative transition-[opacity,filter] duration-500", dropped && "opacity-35 grayscale")} style={{ width: size, height: row ? size : size + 18 }}>
              {!row && (
                <>
                  <span
                    className="absolute bottom-0 left-1/2 h-10 -translate-x-1/2 rounded-[50%] transition-[background] duration-500"
                    style={{ width: size * 1.5, background: `radial-gradient(closest-side, ${lit ? `${tone}8c` : `${WAITING}40`}, transparent)` }}
                  />
                  <span className="absolute bottom-2.5 left-1/2 h-4 -translate-x-1/2 rounded-[50%] bg-[radial-gradient(closest-side,#000d,transparent)]" style={{ width: size * 0.8 }} />
                </>
              )}
              <RollDie play={play} index={i} size={size} waiting={waiting} glow={glow} />
            </span>
          )
        })}
        <Presence show={waiting} motion="fade" initial={false} asChild>
          <span className={cn(eyebrow, "pointer-events-none absolute inset-x-0", compact ? "-bottom-2.5 text-4xs" : row ? "-bottom-3.5" : "bottom-0.5 text-3xs")}>Roll</span>
        </Presence>
      </Button>

      <div className={cn("min-w-0", row ? "flex-1" : "w-full")} aria-hidden="true">
        {row && heading}
        {/* Before the roll, what the die has to show. After it: natural + modifier + an Inspiration die + the dice of
            lasting spells = total. Both against the DC or the Armor Class. */}
        <div
          className={cn(
            "flex gap-2 font-serif font-semibold tabular-nums text-foreground",
            compact ? "mt-0.5 items-baseline" : row ? "mt-1.5 items-baseline" : "min-h-11 flex-wrap items-baseline justify-center gap-y-0"
          )}
        >
          {need ? (
            <Tip label={formatStatParts(roll.modifierParts, true)}>
              <span className={cn("font-normal", compact ? "text-2xs" : "text-sm")}>
                Roll <span className={cn("mx-0.5 font-bold text-accent", compact ? "text-base" : "text-xl")}>{need.number}</span> {need.words}
              </span>
            </Tip>
          ) : (
            <>
              <span className={cn(compact ? "text-base" : "text-xl", !landed && "opacity-30")}>{landed ? natural : "?"}</span>
              {roll.modifier !== undefined && term(mod < 0 ? "−" : "+", Math.abs(mod), undefined, !asked, formatStatParts(roll.modifierParts, true))}
              {inspired !== undefined && term("+", inspired, "Inspiration")}
              {adds.map((a, i) => (
                <Fragment key={i}>{term(a.amount < 0 ? "−" : "+", Math.abs(a.amount), a.from)}</Fragment>
              ))}
              <span data-late="term">
                <span className={cn("text-muted-foreground", compact ? "text-sm" : "text-base")}>=</span>
                <span data-roll="total" className={cn("ml-2 inline-block font-bold text-accent", compact ? "text-2xl" : "text-4xl")}>
                  {play.sum}
                </span>
              </span>
            </>
          )}
          <span
            className={cn(
              "shrink-0 self-center rounded-sm border border-foreground/25 font-sans font-normal tracking-label text-muted-foreground uppercase",
              compact ? "ml-auto px-1.5 py-0.5 text-4xs" : row ? "ml-auto px-2 py-1 text-4xs" : "ml-1.5 px-2 py-1 text-4xs"
            )}
          >
            {againstLabel(roll.kind)} <span className={cn("font-serif font-semibold tracking-normal text-foreground", compact ? "text-xs" : "text-base")}>{roll.dc}</span>
          </span>
        </div>
        {/* The verdict, slammed in between two rules, and by how much the roll made or missed its number. Silent until the die has landed. */}
        {made && (
          <>
            <div className={cn("flex items-center", compact ? "mt-1 gap-3" : row ? "mt-2 gap-3" : "h-10 justify-center gap-3.5")}>
              {!row && <span data-late="after" data-rule className="h-px w-12 shrink origin-right" style={{ background: `linear-gradient(90deg, transparent, ${tone})` }} />}
              <span
                data-late="verdict"
                className={cn("relative inline-block shrink-0 whitespace-nowrap font-display font-bold tracking-wide uppercase", compact ? "text-xs" : row ? "text-base" : crit ? "text-xl" : "text-2xl")}
                style={{ color: tone, textShadow: `0 0 ${row ? 10 : 20}px ${tone}8c` }}
              >
                {verdict}
                {golden && <Glint>{verdict}</Glint>}
              </span>
              {!row && <span data-late="after" data-rule className="h-px w-12 shrink origin-left" style={{ background: `linear-gradient(270deg, transparent, ${tone})` }} />}
              {row && margin && <span data-late="after" className={cn("min-w-0 truncate font-serif text-muted-foreground italic", compact ? "text-3xs" : "text-xs")}>{margin}</span>}
            </div>
            {!row && <div data-late="after" className="min-h-[18px] font-serif text-xs leading-[18px] text-muted-foreground italic">{margin}</div>}
          </>
        )}
        {saves && (
          <div className={cn("flex", compact ? "mt-1" : row ? "mt-2" : "mt-2 justify-center")}>
            <DeathSaveMarks saves={saves} compact={compact} />
          </div>
        )}
        {made && verdictIn && <RollDetails roll={made} compact={compact} className={cn("enter-fade", compact ? "mt-1" : row ? "mt-2" : "mt-1.5 items-center")} />}
      </div>
    </div>
  )
}
