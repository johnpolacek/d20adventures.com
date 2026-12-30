"use client"

// The narrative, one paragraph at a time, in a panel that eases to each paragraph's height: the old text fades out, the
// panel resizes, and the new text fades in. A paragraph that is a dice roll shows the roll itself (see RollResult), and
// one that is a class feature used shows it as a small entry (see FeatureEntry). Dots mark the paragraph's place in the turn; the controls replay the turn,
// step back, move on (Continue when stepping through, the next paragraph when it plays itself), or skip to the end.
// Given a reading time, Continue fills darker as the time runs and then presses itself. Read aloud, it fills as the words are
// heard instead, and presses itself a moment after they end. Pause holds the turn, the words read aloud and the fill
// alike, and so does a click on the words. Stepping back pauses playback.
// Given the rounds around it, arrows by the heading step to the round before and after, and Back at the first paragraph
// goes on into the round before. A round read again from the past says so, with a way back to the one in play.

import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react"
import { Button, type ButtonProps, epicReducedButtonStyle } from "../button"
import { gsap, prefersReducedMotion, useGSAP } from "../motion"
import { Tip } from "../tooltip"
import { cn, entrance, type MotionProps } from "../utils"
import { Chevron, eyebrow, panel, seal } from "./hud"
import { FeatureEntry } from "./roll-parts"
import type { RollPace } from "./roll-pace"
import { RollResult } from "./roll-result"
import type { FeatureView, RollView } from "./roll-view"

// A paragraph gives way to the next under GSAP: the old words fade out, the panel eases to its new height, and the new
// words rise cleanly into place.
const SWAP_OUT = 0.14
const SWAP_IN = 0.22

function Control({ label, children, className, ...rest }: Omit<ButtonProps, "variant" | "size"> & { label: string; children: ReactNode }) {
  return (
    <Tip label={label}>
      <Button
        variant="plain"
        type="button"
        aria-label={label}
        className={cn(
          seal,
          "h-7 w-7 border-brass/45 text-foreground hover:border-accent enabled:active:scale-90 disabled:cursor-default disabled:opacity-35 [&_svg]:h-3 [&_svg]:w-3",
          className
        )}
        {...rest}
      >
        {children}
      </Button>
    </Tip>
  )
}

// A small arrow by the heading to the round before or after. Without a click there is no round there.
function RoundStep({ label, onClick, children }: { label: string; onClick?: () => void; children: ReactNode }) {
  return (
    <Tip label={label}>
      <Button
        variant="plain"
        type="button"
        aria-label={label}
        disabled={!onClick}
        onClick={onClick}
        className="grid h-5 w-5 place-items-center rounded-full text-foreground transition-[color,scale] duration-150 ease-snap hover:text-accent enabled:active:scale-90 disabled:cursor-default disabled:opacity-30 [&_svg]:h-2.5 [&_svg]:w-2.5"
      >
        <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          {children}
        </svg>
      </Button>
    </Tip>
  )
}

export function Narration({
  heading,
  badge,
  text,
  roll,
  rollPace,
  feature,
  index,
  count,
  hidden = false,
  compact = false,
  onReplay,
  onBack,
  onNext,
  onSkip,
  step = false,
  onContinue,
  autoMs,
  progress,
  paused: pausedProp,
  onPause,
  canBack = false,
  rounds,
  onNow,
  voice,
  className,
  style,
  onAnimationEnd,
}: MotionProps & {
  heading: string
  // Optional subtle tag in the heading row, e.g. "Private · Thalbern & Garlan" for an observing host.
  badge?: string
  text: string | undefined
  // The paragraph's dice roll, when it is one.
  roll?: RollView
  // How fast that roll plays. In full without it.
  rollPace?: RollPace
  // The paragraph's class feature used, when it is one.
  feature?: FeatureView
  index: number
  count: number
  hidden?: boolean
  compact?: boolean
  onReplay: () => void
  onBack: () => void
  onNext: () => void
  onSkip: () => void
  step?: boolean
  onContinue?: () => void
  // Time before Continue, measured from the verdict for rolls.
  autoMs?: number
  // How much of the paragraph the narrator has read, 0 to 1, for Continue to fill by. Its time then runs on from there.
  progress?: () => number
  // Whether the turn is paused, when the caller holds it.
  paused?: boolean
  onPause?: (paused: boolean) => void
  // Back is open at the first paragraph too, for a round before it.
  canBack?: boolean
  // The rounds before and after this one, each step there when there is one, and an optional position label ("1 / 6").
  rounds?: { label?: string; onPrev?: () => void; onNext?: () => void }
  // While a past round is read: back to the round in play.
  onNow?: () => void
  // The narrator's speaker, where there is a narrator to turn on and off. `status` is a voice on its way, in a few
  // words, shown by the heading.
  voice?: { on: boolean; status?: string | null; onToggle: () => void }
}) {
  const [shown, setShown] = useState(text)
  const [verdict, setVerdict] = useState<RollView>()
  const [shownRoll, setShownRoll] = useState(roll)
  const [shownPace, setShownPace] = useState(rollPace)
  const [shownFeature, setShownFeature] = useState(feature)
  // The heading changes with its paragraph, so a new encounter's title never sits over the last one's closing words.
  const [shownHeading, setShownHeading] = useState(heading)
  const [shownBadge, setShownBadge] = useState(badge)
  const [visible, setVisible] = useState(text !== undefined)
  const [swapTick, setSwapTick] = useState(0)
  const sectionRef = useRef<HTMLElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const mountedSwap = useRef(false)
  const swapped = useRef<unknown[]>([])
  // The fade out on its way. useGSAP leaves it running when the words change again, so the next change stops it here.
  const leaving = useRef<gsap.core.Tween | null>(null)
  useGSAP(
    () => {
      if (text === undefined) return
      // React runs effects twice in development. The second run would fade out the paragraph that has just come in, and
      // the fade in would cut that short, so its time never started.
      const now = [text, roll, rollPace, feature, heading, badge]
      if (mountedSwap.current && now.every((v, i) => v === swapped.current[i])) return
      leaving.current?.kill()
      const commit = () => {
        leaving.current = null
        swapped.current = now
        setShown(text)
        setShownRoll(roll)
        setShownPace(rollPace)
        setShownFeature(feature)
        setShownHeading(heading)
        setShownBadge(badge)
        setVisible(true)
        setSwapTick((n) => n + 1)
      }
      const el = bodyRef.current
      if (!mountedSwap.current || prefersReducedMotion() || !el) {
        mountedSwap.current = true
        commit()
        return
      }
      setVerdict(undefined)
      setVisible(false)
      // The words on screen are on their way out, so stepping straight back to them has to bring them in again.
      swapped.current = []
      leaving.current = gsap.to(el, {
        autoAlpha: 0,
        y: -3,
        duration: SWAP_OUT,
        ease: "power2.in",
        overwrite: "auto",
        onComplete: commit,
      })
      return () => {
        leaving.current?.kill()
      }
    },
    { dependencies: [text, roll, rollPace, feature, heading, badge], scope: sectionRef }
  )
  useGSAP(
    () => {
      const el = bodyRef.current
      if (!el || !visible) return
      if (prefersReducedMotion()) {
        gsap.set(el, { clearProps: "opacity,visibility,transform" })
        return
      }
      const tween = gsap.fromTo(
        el,
        { autoAlpha: 0, y: 4 },
        { autoAlpha: 1, y: 0, duration: SWAP_IN, ease: "power2.out", overwrite: "auto", clearProps: "opacity,visibility,transform" }
      )
      return () => {
        tween.kill()
      }
    },
    { dependencies: [swapTick, visible], scope: sectionRef }
  )

  const timed = step && (autoMs !== undefined || progress !== undefined)
  // The time runs only while the words are up, so a paragraph still fading in has not started.
  const running = timed && visible && !hidden && (!shownRoll || verdict === shownRoll)
  const [ownPause, setOwnPause] = useState(false)
  const paused = pausedProp ?? ownPause
  const setPaused = (p: boolean) => {
    setOwnPause(p)
    onPause?.(p)
  }
  const pausedRef = useRef(paused)
  pausedRef.current = paused
  const progressRef = useRef(progress)
  progressRef.current = progress
  const press = useRef(onContinue)
  press.current = onContinue
  const fill = useRef<HTMLSpanElement>(null)
  const sync = useRef<() => void>(undefined)
  useEffect(() => {
    const el = fill.current
    if (!running || !el) return
    // Read aloud, the fill follows the words until they end.
    if (autoMs === undefined) {
      let frame = 0
      const draw = () => {
        el.style.transform = `scaleX(${progressRef.current?.() ?? 0})`
        frame = requestAnimationFrame(draw)
      }
      draw()
      return () => {
        cancelAnimationFrame(frame)
        el.style.transform = "scaleX(0)"
      }
    }
    if (!el.animate) return
    const from = progressRef.current?.() ?? 0
    const run = el.animate([{ transform: `scaleX(${from})` }, { transform: "scaleX(1)" }], { duration: autoMs, fill: "forwards" })
    const finish = () => {
      if (!run.onfinish || pausedRef.current || document.hidden) return
      run.onfinish = null
      press.current?.()
    }
    run.onfinish = finish
    // A window out of sight holds the time too, so nothing is passed unread.
    const hold = () => {
      if (run.playState === "finished") return finish()
      if (pausedRef.current || document.hidden) run.pause()
      else run.play()
    }
    hold()
    sync.current = hold
    document.addEventListener("visibilitychange", hold)
    return () => {
      document.removeEventListener("visibilitychange", hold)
      sync.current = undefined
      run.onfinish = null
      run.cancel()
    }
  }, [running, autoMs, index, shown])
  useEffect(() => sync.current?.(), [paused])

  const inner = useRef<HTMLDivElement>(null)
  const measured = useRef(false)
  useLayoutEffect(() => {
    const el = inner.current
    const box = sectionRef.current
    if (!el || !box) return
    const syncHeight = () => {
      const target = el.offsetHeight + 2
      if (!measured.current || prefersReducedMotion()) {
        measured.current = true
        gsap.set(box, { height: target })
        return
      }
      gsap.to(box, { height: target, duration: 0.22, ease: "power2.out", overwrite: "auto" })
    }
    syncHeight()
    const ro = new ResizeObserver(syncHeight)
    ro.observe(el)
    return () => {
      ro.disconnect()
      gsap.killTweensOf(box, "height")
    }
  }, [])
  const hiddenPainted = useRef(false)
  useGSAP(
    () => {
      const box = sectionRef.current
      if (!box) return
      if (!hiddenPainted.current || prefersReducedMotion()) {
        hiddenPainted.current = true
        if (hidden) gsap.set(box, { autoAlpha: 0 })
        else gsap.set(box, { clearProps: "opacity,visibility" })
        return
      }
      const tween = gsap.to(box, {
        autoAlpha: hidden ? 0 : 1,
        duration: 0.18,
        ease: "power2.out",
        overwrite: "auto",
        ...(hidden ? {} : { clearProps: "opacity,visibility" }),
      })
      return () => {
        tween.kill()
      }
    },
    { dependencies: [hidden], scope: sectionRef }
  )

  return (
    <section
      ref={sectionRef}
      aria-live="polite"
      className={cn(
        panel,
        "overflow-hidden",
        hidden ? "pointer-events-none" : "pointer-events-auto",
        entrance("enter-rise", className)
      )}
      style={style}
      onAnimationEnd={onAnimationEnd}
    >
      <div ref={inner} className={compact ? "px-3 pt-2 pb-2" : "px-5 pt-4 pb-3"}>
        <div className={cn(eyebrow, "flex items-center gap-3 before:h-px before:w-6 before:bg-brass", compact ? "mb-1" : "mb-2")}>
          <span className="min-w-0 truncate">{shownHeading}</span>
          {shownBadge && (
            <span className="max-w-[48%] shrink-0 truncate rounded-hud border border-brass/45 bg-accent/10 px-1.5 py-0.5 font-sans text-4xs font-medium tracking-wide text-accent/90 uppercase">
              {shownBadge}
            </span>
          )}
          <span className="ml-auto flex shrink-0 items-center gap-2">
            {/* In the heading's row, so the controls below never move as it comes and goes. */}
            {voice?.status && (
              <span className="text-muted-foreground" role="status">
                {voice.status}
              </span>
            )}
            {paused && <span className="text-muted-foreground">Paused</span>}
            {onNow && (
              <Button
                variant="plain"
                type="button"
                className="text-accent underline-offset-2 hover:underline"
                onClick={onNow}
              >
                Return to Now
              </Button>
            )}
            {rounds && (
              <span className="flex items-center gap-1">
                <RoundStep
                  label="Previous Round"
                  onClick={
                    rounds.onPrev &&
                    (() => {
                      setPaused(true)
                      rounds.onPrev?.()
                    })
                  }
                >
                  <path d="M7.5 2.5 4 6l3.5 3.5" />
                </RoundStep>
                {rounds.label && <span className="tabular-nums text-foreground/75">{rounds.label}</span>}
                <RoundStep
                  label="Next Round"
                  onClick={
                    rounds.onNext &&
                    (() => {
                      setPaused(true)
                      rounds.onNext?.()
                    })
                  }
                >
                  <path d="M4.5 2.5 8 6 4.5 9.5" />
                </RoundStep>
              </span>
            )}
          </span>
        </div>
        <div ref={bodyRef} aria-live="polite" aria-atomic="true">
          {shownRoll ? (
            <div className={cn(compact ? "py-0.5" : "py-1")}>
              {visible && <RollResult key={`${index}-${shown}`} roll={shownRoll} compact={compact} pace={shownPace} onVerdict={() => setVerdict(shownRoll)} />}
            </div>
          ) : shownFeature ? (
            <div className={cn(compact ? "py-0.5" : "py-1")}>
              <FeatureEntry feature={shownFeature} compact={compact} />
            </div>
          ) : (
            <p
              className={cn(
                "font-serif text-foreground",
                compact ? "text-2xs leading-snug" : "text-sm leading-[1.65]",
                "cursor-pointer"
              )}
              onClick={() => setPaused(!paused)}
            >
              {shown}
            </p>
          )}
        </div>
        <div className={cn("flex items-center justify-between gap-3", compact ? "mt-1.5" : "mt-3")}>
          {/* Long narrations get smaller dots, so the row stays one line beside the controls. */}
          <div className={cn("flex min-w-0 flex-wrap", count > 6 ? "gap-[3px]" : "gap-1")} role="presentation">
            {Array.from({ length: count }, (_, i) => (
              <span key={i} className={cn("rounded-full transition-colors duration-150", count > 6 ? "h-1 w-1" : "h-1.5 w-1.5", i <= index ? "bg-accent" : "bg-foreground/20")} />
            ))}
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {voice && (
              <Control label={voice.on ? "Turn the Narrator Off" : "Turn the Narrator On"} aria-pressed={voice.on} onClick={voice.onToggle}>
                <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
                  <path d="M1.6 4.6h1.7l2.5-2.1v7L3.3 7.4H1.6z" />
                  {voice.on ? <path d="M7.6 4.4a2.3 2.3 0 0 1 0 3.2M9.1 3a4.3 4.3 0 0 1 0 6" /> : <path d="m7.9 4.6 2.6 2.8M10.5 4.6 7.9 7.4" />}
                </svg>
              </Control>
            )}
            <Control
              label="Replay the turn"
              onClick={() => {
                setPaused(true)
                onReplay()
              }}
            >
              <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
                <path d="M2.2 6a3.8 3.8 0 1 0 1.2-2.8" />
                <path d="M2 1.4v2.4h2.4" />
              </svg>
            </Control>
            <Control
              label={paused ? "Play" : "Pause"}
              aria-pressed={paused}
              onClick={() => setPaused(!paused)}
            >
              {paused ? (
                <svg viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
                  <path d="M3.5 2.2v7.6L9.6 6z" />
                </svg>
              ) : (
                <svg viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
                  <rect x="3" y="2.5" width="2" height="7" rx="0.5" />
                  <rect x="7" y="2.5" width="2" height="7" rx="0.5" />
                </svg>
              )}
            </Control>
            <Control
              label="Previous paragraph"
              onClick={() => {
                setPaused(true)
                onBack()
              }}
              disabled={index <= 0 && !canBack}
            >
              <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                <path d="M7.5 2.5 4 6l3.5 3.5" />
              </svg>
            </Control>
            {step ? (
              // Taller than the row: the negative margin keeps the row at its height.
              <Button
                variant="epic"
                size="xs"
                className={cn("relative ml-1 overflow-hidden", compact ? "px-4 py-0.5 text-3xs" : "-my-[3px] border-[3px] py-2 text-3xs/4")}
                style={compact ? undefined : epicReducedButtonStyle}
                onClick={() => {
                  setPaused(false)
                  onContinue?.()
                }}
              >
                {/* WebKit lets a moving layer spill past a rounded overflow-hidden parent, so the fill has a clip of its own. */}
                {timed && (
                  <span aria-hidden="true" className="pointer-events-none absolute inset-0 [clip-path:inset(0_round_9999px)]">
                    <span ref={fill} className="absolute inset-0 origin-left bg-black/30" style={{ transform: "scaleX(0)" }} />
                  </span>
                )}
                <span className="relative flex items-center gap-1.5">
                  Continue
                  <Chevron />
                </span>
              </Button>
            ) : (
              <Control
                label="Next paragraph"
                onClick={onNext}
              >
                <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                  <path d="M4.5 2.5 8 6 4.5 9.5" />
                </svg>
              </Control>
            )}
            <Control
              label="Skip to the End"
              onClick={onSkip}
            >
              <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                <path d="M2.5 2.5 6 6 2.5 9.5M6.5 2.5 10 6 6.5 9.5" />
              </svg>
            </Control>
          </div>
        </div>
      </div>
    </section>
  )
}
