"use client"

// The parts of a roll under its verdict, shared by the roll card, the narration, the journal and the site's turn view:
// damage as the dice fell, what a check or save hurt or healed, the conditions it gave or ended, and a dying hero's
// Death Saving Throws. And a feature used, as a small entry of its own. Then what a roll in the middle of the stage is
// made of (./roll-ceremony): the veil over the place, the embers round the die, the sum and the banner. Each part is
// seen, not read: the caller's screen-reader sentence (./roll-view) says it all.

import { useRef } from "react"
import { gsap, prefersReducedMotion, useGSAP } from "../motion"
import { cn } from "../utils"
import { eyebrow } from "./hud"
import { conditionSentence, type DamageView, type DeathSavesView, type FeatureView, featureSpeech, type HarmView, harmSentence, type RollView, rollTerms, takenDiffers } from "./roll-view"
import { ROLL_FAILURE, ROLL_SUCCESS } from "./roll-tones"

// A damage type as the engine keeps it, "piercing", in title case for the screen.
const titled = (word: string) => word.charAt(0).toUpperCase() + word.slice(1)

const SUCCESS = ROLL_SUCCESS
const FAILURE = ROLL_FAILURE

// Each die as it fell, its flat bonus, the damage type, and the sum.
function DiceSum({ dice, bonus, type, total, compact }: { dice: number[]; bonus: number; type?: string; total: number; compact: boolean }) {
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-1 tabular-nums">
      {dice.map((d, i) => (
        <span
          key={i}
          className={cn(
            "inline-grid place-items-center self-center rounded-hud border border-brass/35 bg-black/35 font-serif font-semibold leading-none text-accent-soft",
            compact ? "h-4 min-w-4 px-0.5 text-4xs" : "h-5 min-w-5 px-1 text-2xs"
          )}
        >
          {d}
        </span>
      ))}
      {bonus !== 0 && (
        <span>
          <span className="text-muted-foreground">{bonus < 0 ? "−" : "+"}</span> {Math.abs(bonus)}
        </span>
      )}
      <span className="text-muted-foreground">=</span>
      <span className="font-semibold text-accent">{total}</span>
      {type && <span className="text-muted-foreground italic">{type}</span>}
    </span>
  )
}

const line = (compact: boolean) => cn("flex flex-wrap items-baseline gap-x-2 gap-y-0.5 font-serif text-foreground", compact ? "text-3xs" : "text-xs")

function DamageLines({ damage, compact }: { damage: DamageView[]; compact: boolean }) {
  return (
    <>
      {damage.map((d, i) => (
        <div key={i} className={line(compact)}>
          <DiceSum dice={d.dice} bonus={d.bonus} type={`${titled(d.type)} Damage`} total={d.total} compact={compact} />
        </div>
      ))}
    </>
  )
}

export function HarmLines({ harm, compact }: { harm: HarmView[]; compact: boolean }) {
  return (
    <>
      {harm.map((h, i) => (
        <div key={i} className={line(compact)}>
          {h.dice.length > 0 && <DiceSum dice={h.dice} bonus={h.bonus} type={h.type && titled(h.type)} total={h.dice.reduce((n, d) => n + d, 0) + h.bonus} compact={compact} />}
          <span style={{ color: h.kind === "healing" ? SUCCESS : FAILURE }}>{harmSentence(h)}</span>
        </div>
      ))}
    </>
  )
}

/** Three marks for successes and three for failures, labelled unless `label` is false. */
export function DeathSaveMarks({ saves, compact = false, label = true }: { saves: DeathSavesView; compact?: boolean; label?: boolean }) {
  const marks = (count: number, tone: string, name: string) => (
    <span className="inline-flex items-center gap-1">
      {label && <span className={cn(eyebrow, "text-muted-foreground", compact && "text-4xs")}>{name}</span>}
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className={cn("inline-block rotate-45 border transition-[background-color,box-shadow] duration-150", compact ? "h-1.5 w-1.5" : "h-2 w-2")}
          style={{ borderColor: tone, backgroundColor: i < count ? tone : "transparent", boxShadow: i < count ? `0 0 6px ${tone}66` : undefined }}
        />
      ))}
    </span>
  )
  return (
    <span className={cn("inline-flex items-center", !label ? "gap-1.5" : compact ? "gap-2" : "gap-3")}>
      {marks(saves.successes, SUCCESS, "Successes")}
      {marks(saves.failures, FAILURE, "Failures")}
    </span>
  )
}

/** Everything under a roll's verdict: the damage of a hit, what the target lost, harm, conditions, and saves. */
export function RollDetails({ roll, compact = false, className }: { roll: RollView; compact?: boolean; className?: string }) {
  const damage = roll.success ? (roll.damage ?? []) : []
  const lost = roll.success && takenDiffers(roll)
  const harm = roll.harm ?? []
  const conditions = roll.conditions ?? []
  if (!damage.length && !lost && !harm.length && !conditions.length) return null
  return (
    <div aria-hidden="true" className={cn("flex flex-col", compact ? "gap-0.5" : "gap-1", className)}>
      <DamageLines damage={damage} compact={compact} />
      {lost && (
        <div className={line(compact)}>
          <span style={{ color: FAILURE }}>{harmSentence({ target: roll.target ?? "", kind: "damage", dice: [], bonus: 0, amount: roll.taken ?? 0 })}</span>
        </div>
      )}
      <HarmLines harm={harm} compact={compact} />
      {conditions.map((c, i) => (
        <div key={i} className={cn(line(compact), "italic")}>
          {conditionSentence(c, roll.check)}
        </div>
      ))}
    </div>
  )
}

/**
 * A class feature used or a spell cast with no roll of the user's: its name, who used it and on whom, and the dice it
 * rolled. One that names no single target and rolled nothing shows the engine's sentence under its name, so a spell
 * on several or a utility spell still reads whole.
 */
export function FeatureEntry({ feature, compact = false, className }: { feature: FeatureView; compact?: boolean; className?: string }) {
  return (
    <div className={cn("rounded-hud border border-l-2 border-brass/20 border-l-accent bg-black/30", compact ? "px-2 py-1.5" : "px-3 py-2", className)}>
      <span className="sr-only">{featureSpeech(feature)}</span>
      <div aria-hidden="true">
        <div className={cn(eyebrow, "truncate")}>
          {feature.character} · {feature.name}
          {feature.target ? ` → ${feature.target}` : ""}
        </div>
        {feature.harm && feature.harm.length > 0 ? (
          <div className={cn("flex flex-col", compact ? "mt-0.5 gap-0.5" : "mt-1 gap-1")}>
            <HarmLines harm={feature.harm} compact={compact} />
          </div>
        ) : (
          feature.text &&
          (!feature.target || feature.name === "Alarm" || feature.name === "Witness") && (
            <div className={cn(line(compact), "italic", compact ? "mt-0.5" : "mt-1")}>{feature.text}</div>
          )
        )}
      </div>
    </div>
  )
}

/** The dark a roll is read against. `deep` is while the die is in the air: darker, and the place behind it blurred. */
export function RollVeil({ deep }: { deep: boolean }) {
  return (
    // A little past the stage's edges, which the entrance would otherwise show.
    <div aria-hidden="true" className="pointer-events-none absolute -inset-3">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,#000000c7_0%,#00000094_50%,#0000004d_100%)]" />
      {/* Out of sight it is hidden, not only clear, so the browser stops blurring the stage under it. */}
      <div
        className={cn(
          "absolute inset-0 bg-background/45 backdrop-blur-md [transition-property:opacity,visibility] ease-out motion-reduce:transition-none",
          deep ? "visible opacity-100 duration-300" : "invisible opacity-0 duration-700"
        )}
      />
    </div>
  )
}

const EMBERS = 28
// Each ember has a place of its own, the same every roll: turned by the golden angle, so no two leave together.
const ember = (i: number) => ({ turn: i * 2.39996, near: 0.4 + (i % 3) * 0.05, far: 0.68 + ((i * 7) % 10) * 0.045, late: ((i * 5) % 11) / 11, size: i % 4 === 0 ? 6 : i % 2 ? 4 : 3 })

/**
 * Gold embers round a die `size` px across. `aloft`, they are stirred up round it and rise as it turns. `scattered`, they
 * are thrown out as it lands, and die away. Nothing with reduced motion.
 */
export function RollEmbers({ flight, size, tone }: { flight: "still" | "aloft" | "scattered"; size: number; /** Their colour, when it is not the die's own gold. */ tone?: string }) {
  const root = useRef<HTMLDivElement>(null)
  useGSAP(
    () => {
      if (flight === "still" || prefersReducedMotion()) return
      gsap.utils.toArray<HTMLElement>("[data-ember]", root.current).forEach((el, i) => {
        const { turn, near, far, late } = ember(i)
        const at = (angle: number, reach: number, rise = 0) => ({ x: Math.cos(angle) * size * reach, y: Math.sin(angle) * size * reach * 0.92 - rise * size })
        if (flight === "aloft") {
          const seconds = 0.9 + late * 0.5
          gsap
            .timeline({ repeat: -1, delay: late * 0.45 })
            .fromTo(el, { ...at(turn, near), scale: 0.5 }, { ...at(turn + 0.8, far, 0.16), scale: 1, duration: seconds, ease: "sine.out" }, 0)
            .fromTo(el, { autoAlpha: 0 }, { autoAlpha: 0.95, duration: seconds * 0.3, ease: "power1.out" }, 0)
            .to(el, { autoAlpha: 0, duration: seconds * 0.55, ease: "power1.in" }, seconds * 0.45)
        } else {
          const seconds = 1.1 + late * 0.9
          gsap.fromTo(el, { ...at(turn, near), scale: 1.1 }, { ...at(turn + 0.25, far * 1.35, -0.06), scale: 0.4, duration: seconds, ease: "power3.out" })
          gsap.fromTo(el, { autoAlpha: 1 }, { autoAlpha: 0, duration: seconds, ease: "power2.in" })
        }
      })
    },
    { dependencies: [flight, size], scope: root, revertOnUpdate: true }
  )
  return (
    <div ref={root} aria-hidden="true" className="pointer-events-none absolute top-1/2 left-1/2 size-0 text-accent" style={tone ? { color: tone } : undefined}>
      {Array.from({ length: EMBERS }, (_, i) => {
        const wide = ember(i).size
        return <span key={i} data-ember className="invisible absolute rotate-45 bg-current opacity-0 shadow-[0_0_8px_currentColor]" style={{ width: wide, height: wide, left: -wide / 2, top: -wide / 2 }} />
      })}
    </div>
  )
}

type Room = { compact?: boolean; short?: boolean }

/** A roll's number, large, and under it what was added to the die. `sum` is the number as it counts up. */
export function RollSum({ roll, sum, landed, compact, short }: { roll: RollView; sum?: number; landed: boolean } & Room) {
  const terms = rollTerms(roll)
  return (
    <div className="flex flex-col items-center tabular-nums">
      <div className={cn("relative grid place-items-center", compact ? "h-9" : short ? "h-14" : "h-20")}>
        {!landed && <span className={cn(eyebrow, "absolute whitespace-nowrap", !compact && "text-3xs")}>{(roll.dice?.length ?? 1) > 1 ? "The Dice Are Cast" : "The Die Is Cast"}</span>}
        <span data-roll="count" className={cn("inline-block", !landed && "invisible")}>
          <span data-roll="total" className={cn("inline-block font-serif leading-none font-bold text-accent", compact ? "text-2xl" : short ? "text-4xl" : "text-6xl")}>
            {sum}
          </span>
        </span>
      </div>
      <div className={cn("flex flex-wrap items-baseline justify-center gap-x-2 font-serif text-soft-foreground", compact ? "min-h-4 text-2xs" : "min-h-6 text-sm")}>
        {terms.length > 0 && (
          <>
            <span data-late="term" className="font-semibold text-foreground">
              {roll.natural}
            </span>
            {terms.map((t, i) => (
              <span key={i} data-late="term">
                <span data-roll="join" className="inline-block whitespace-nowrap">
                  <span className="text-muted-foreground">{t.amount < 0 ? "\u2212" : "+"}</span> <span className="font-semibold text-foreground">{Math.abs(t.amount)}</span> {t.from}
                </span>
              </span>
            ))}
          </>
        )}
      </div>
    </div>
  )
}

/** How a roll came out, across a lit band, and by how much. `long` is for the longest of the words, Critical Hit. */
export function RollBanner({ word, margin, tone, golden, long, compact, short }: { word: string; margin: string; tone: string; golden: boolean; long?: boolean } & Room) {
  const line = { background: `linear-gradient(90deg, transparent, ${tone} 30%, ${tone} 70%, transparent)` }
  return (
    <>
      <div className={cn("relative mx-auto grid w-full max-w-[520px] place-items-center", compact ? "h-7" : short ? "mt-1 h-10" : "mt-2.5 h-14")}>
        <span data-late="after" className="absolute inset-0">
          <span data-rule className="absolute inset-0" style={{ background: `linear-gradient(90deg, transparent, ${tone}2b 28%, ${tone}2b 72%, transparent)` }} />
          <span data-rule className="absolute inset-x-0 top-0 h-px opacity-70" style={line} />
          <span data-rule className="absolute inset-x-0 bottom-0 h-px opacity-70" style={line} />
        </span>
        <span
          data-late="verdict"
          className={cn("relative inline-block font-display font-bold tracking-wide whitespace-nowrap uppercase", compact ? "text-base" : short ? "text-2xl" : long ? "text-3xl" : "text-4xl")}
          style={{ color: tone, textShadow: `0 0 22px ${tone}8c, 0 1px 10px #000` }}
        >
          {word}
          {golden && <Glint>{word}</Glint>}
        </span>
      </div>
      <div data-late="after" className={cn("font-serif text-soft-foreground italic", compact ? "min-h-4 text-3xs leading-4" : "mt-1 min-h-5 text-sm leading-5")}>
        {margin}
      </div>
    </>
  )
}

/** The glint that crosses a gold verdict: the same words in white, lit through a narrow band. */
export function Glint({ children }: { children: string }) {
  return (
    <span
      data-roll="sheen"
      aria-hidden="true"
      className="pointer-events-none invisible absolute inset-0 bg-[linear-gradient(100deg,transparent_42%,#fff_50%,transparent_58%)] bg-[length:250%_100%] bg-clip-text bg-no-repeat text-transparent opacity-0 [text-shadow:none]"
    >
      {children}
    </span>
  )
}
