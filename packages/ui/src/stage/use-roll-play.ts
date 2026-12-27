"use client"

// How a roll plays, for the card (./roll-result) and for the middle of the stage (./roll-ceremony), which lay it out in
// their own ways. It is one timeline: the die tumbles and lands, the modifier joins it, and the verdict slams in. A quick
// pace runs it faster, and `skip` cuts it short, first to the verdict and then to its end. Reduced motion shows the
// result at once.
//
// A layout marks its parts and the timeline finds them. `data-late` is out of sight until its moment: `shock` as the die
// lands, `term` with the total, `verdict` and `after` with the verdict. `data-roll` moves as it stands: `kept` is the die
// that counts, `total` the sum. The middle of the stage adds `toss`, the dice on their way up and down, `pool`, their
// light under them, `count`, the number as it lands, and `join`, each term as it is added.

import { useRef, useState } from "react"
import { gsap, prefersReducedMotion, useGSAP } from "../motion"
import { rattle, verdict as sound, type Verdict } from "../sound/dice"
import { criticalMoment } from "../sound/moments"
import { QUICK, ROLL_AT, type RollPace } from "./roll-pace"
import type { RollPhase } from "./roll-phase"
import { ROLL_CRITICAL, ROLL_FAILURE, ROLL_SUCCESS } from "./roll-tones"
import { isCharred, isGolden, type RollAsk, type RollView } from "./roll-view"

const { land: LAND, total: TOTAL, verdict: VERDICT } = ROLL_AT
// A tap this soon after the throw is the throw's own, not one to cut the roll short.
const TAP_AFTER = 0.25

export type RollPlay = ReturnType<typeof useRollPlay>

export function useRollPlay({ roll, pace = "full", onVerdict }: { roll: RollView | RollAsk; pace?: RollPace; onVerdict?: () => void }) {
  const made = "natural" in roll ? roll : null
  const natural = made?.natural
  const total = made?.total
  const dice = made ? (made.dice && made.dice.length > 1 ? made.dice : [made.natural]) : roll.mode ? [0, 0] : [0]
  const kept = made ? dice.indexOf(made.natural) : 0
  const diceKey = dice.join()
  // The gold look: a Critical Hit's, and a 20 that succeeds on any other roll. And the charred one, of a 1 that fails.
  const golden = made ? isGolden(made) : false
  const charred = made ? isCharred(made) : false
  const [phase, setPhase] = useState<RollPhase>("rolling")
  const [tumble, setTumble] = useState(0)
  const verdictRef = useRef(onVerdict)
  verdictRef.current = onVerdict
  // The verdict's cue, read when it sounds: the engine's answer can change a verdict made on the card.
  const cue = useRef<Verdict>("success")
  cue.current = golden ? "critical-success" : made?.success ? "success" : "failure"
  // The engine's answer can turn a roll thrown on the card gold, so this too is read as the die lands.
  const critNow = useRef(golden)
  critNow.current = golden
  const speed = pace === "quick" && roll.kind !== "death" ? QUICK : 1
  const root = useRef<HTMLDivElement>(null)
  const run = useRef<gsap.core.Timeline | null>(null)
  // The total counts up from the die to itself as it arrives.
  const [counted, setCounted] = useState<number>()
  useGSAP(
    () => {
      if (natural === undefined || total === undefined) return
      const done = () => {
        setPhase("verdict")
        sound(cue.current)
        if (critNow.current) criticalMoment()
        verdictRef.current?.()
      }
      // Nothing is hidden first, and the die shows its face itself when there is no tumble.
      if (prefersReducedMotion()) return done()
      setPhase("rolling")
      setTumble((k) => k + 1)
      const hush = rattle()
      const q = gsap.utils.selector(root)
      // What arrives later is out of sight until its moment.
      gsap.set(q("[data-late]"), { autoAlpha: 0 })
      const tl = gsap.timeline({ defaults: { overwrite: "auto", immediateRender: false } }).timeScale(speed)
      run.current = tl
      // Only the middle of the stage has these.
      const toss = q("[data-roll=toss]")
      const pool = q("[data-roll=pool]")
      const number = q("[data-roll=count]")
      const join = q("[data-roll=join]")
      if (toss.length) {
        // Thrown up toward the viewer, and down again to where they lay.
        tl.to(toss, { y: "-17%", scale: 1.14, duration: LAND * 0.44, ease: "power2.out" }, 0)
          .to(toss, { y: 0, scale: 1, duration: LAND * 0.56, ease: "power2.in" }, LAND * 0.44)
          .set(toss, { clearProps: "transform" }, LAND)
      }
      if (pool.length) tl.to(pool, { scale: 0.72, opacity: 0.55, duration: LAND * 0.44, ease: "power2.out" }, 0).to(pool, { scale: 1, opacity: 1, duration: LAND * 0.56, ease: "power2.in", clearProps: "opacity,transform" }, LAND * 0.44)
      tl.addLabel("land", LAND)
        .call(
          () => {
            setPhase("landed")
            hush()
            // A roll that takes the gold is given its full time from here.
            if (critNow.current) tl.timeScale(1)
          },
          [],
          "land"
        )
        .fromTo(q("[data-late=shock]"), { autoAlpha: 1, scale: 0.5 }, { autoAlpha: 0, scale: 2.1, duration: 0.55, ease: "power1.out", clearProps: "opacity,visibility,transform" }, "land")
        .fromTo(q("[data-roll=kept]"), { scale: 1.16 }, { scale: 1, duration: 0.34, ease: "back.out(2.6)", clearProps: "transform" }, "land")
      if (number.length) tl.fromTo(number, { scale: 1.7 }, { scale: 1, duration: 0.26, ease: "power3.out", clearProps: "transform" }, "land")
      const count = { n: natural }
      tl.addLabel("total", TOTAL)
        .call(() => setPhase("totalled"), [], "total")
        .to(q("[data-late=term]"), { autoAlpha: 1, duration: 0.3, ease: "power1.out", clearProps: "opacity,visibility" }, "total")
        .fromTo(q("[data-roll=total]"), { y: 6, scale: 0.9 }, { y: 0, scale: 1, duration: 0.35, ease: "back.out(1.7)", clearProps: "transform" }, "total")
        .to(count, { n: total, duration: 0.3, ease: "none", onUpdate: () => setCounted(Math.round(count.n)) }, "total")
      if (join.length) tl.fromTo(join, { x: 22 }, { x: 0, duration: 0.3, stagger: 0.05, ease: "power3.out", clearProps: "transform" }, "total")
      tl.addLabel("verdict", VERDICT)
        .call(done, [], "verdict")
        .fromTo(
          q("[data-late=verdict]"),
          // A gold verdict falls from further, read as it starts: the engine's answer can make one.
          { autoAlpha: 0, scale: () => (critNow.current ? 2.7 : 1.7), filter: () => (critNow.current ? "blur(9px)" : "blur(5px)") },
          { autoAlpha: 1, scale: 1, filter: "blur(0px)", duration: 0.4, ease: "back.out(1.7)", clearProps: "opacity,visibility,transform,filter" },
          "verdict"
        )
      const after = q("[data-late=after]")
      if (after.length) tl.to(after, { autoAlpha: 1, duration: 0.2, ease: "power1.out", clearProps: "opacity,visibility" }, "verdict")
      return () => {
        hush()
        run.current = null
      }
    },
    { dependencies: [natural, diceKey], scope: root, revertOnUpdate: true }
  )
  // The verdict of a roll that takes the gold. Rays fade in behind the die and turn a little way, slowing to a stop. As the words land
  // the die flashes gold and jumps, a ring goes out from it, the rules draw away from the words, and a glint crosses
  // them once. Each part is handed back to its own CSS as it comes to rest. With reduced motion the rays are there and
  // still, and nothing else moves.
  const verdictIn = phase === "verdict"
  const shining = golden && verdictIn
  useGSAP(
    () => {
      const q = gsap.utils.selector(root)
      const rays = q("[data-roll=rays]")
      if (!shining || !rays.length || prefersReducedMotion()) return
      gsap.from(rays, { autoAlpha: 0, duration: 1.4, ease: "power1.out" })
      gsap.to(rays, { rotation: 90, duration: 5, ease: "power1.out" })
      const tl = gsap.timeline()
      tl.fromTo(q("[data-roll=flash]"), { autoAlpha: 0, scale: 0.7 }, { autoAlpha: 1, scale: 1.15, duration: 0.09, ease: "power2.out" }, 0)
        .to(q("[data-roll=flash]"), { autoAlpha: 0, scale: 1.6, duration: 0.75, ease: "power2.out", clearProps: "opacity,visibility,transform" }, 0.09)
        .fromTo(q("[data-roll=ring]"), { autoAlpha: 0.9, scale: 0.7 }, { autoAlpha: 0, scale: 2.2, duration: 0.7, ease: "power2.out", clearProps: "opacity,visibility,transform" }, 0)
        // The die takes the blow: up, and down to rest with one small bounce.
        .fromTo(q("[data-roll=kept]"), { scale: 1.26 }, { scale: 1, duration: 0.55, ease: "elastic.out(1, 0.55)", clearProps: "transform" }, 0)
        .fromTo(q("[data-rule]"), { scaleX: 0 }, { scaleX: 1, duration: 0.6, ease: "expo.out", clearProps: "transform" }, 0.12)
        .fromTo(
          q("[data-roll=sheen]"),
          { autoAlpha: 1, backgroundPosition: "115% 0" },
          { backgroundPosition: "-15% 0", duration: 0.85, ease: "sine.inOut", clearProps: "opacity,visibility,backgroundPosition" },
          0.42
        )
    },
    { dependencies: [shining], scope: root, revertOnUpdate: true }
  )
  // A tap cuts the roll short: to the verdict, and a tap on the verdict to its end.
  const skip = () => {
    const tl = run.current
    if (!tl || tl.progress() === 1 || tl.time() < TAP_AFTER) return
    if (tl.time() < tl.labels.verdict) tl.seek("verdict", false)
    else tl.progress(1)
  }
  return {
    root,
    skip,
    made,
    dice,
    kept,
    golden,
    charred,
    phase,
    verdictIn,
    landed: phase !== "rolling",
    tumble,
    /** How long the die tumbles, in seconds. */
    seconds: LAND / speed,
    /** The sum as it stands: the die's own number, counting up to the total. */
    sum: verdictIn ? total : (counted ?? natural),
    /** The colour of the verdict. */
    tone: golden ? ROLL_CRITICAL : made?.success ? ROLL_SUCCESS : ROLL_FAILURE,
  }
}
