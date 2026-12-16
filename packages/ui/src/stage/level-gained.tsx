"use client"

// A level gained, the one moment of a long game that is only good news. The stage dims, and a brass crest is drawn
// over it: a shield, laurels rising at its sides, three stars set above. The old level falls out of the shield and the
// new one lands in its place with a flash and a scatter of sparks, over rays that turn a little way and stop. The
// hero's name comes up under it. After a held beat it all goes, and the game is given back.
//
// It lies over the stage and takes no room. A tap ends it early. Reduced motion shows the crest still, with the new
// level on it, for a moment. `onDone` is called once either way.

import { useRef } from "react"
import { gsap, prefersReducedMotion, useGSAP } from "../motion"
import { levelGainedLand, levelGainedOpen } from "../sound/moments"
import { cn } from "../utils"
import { eyebrow } from "./hud"

// How long it holds once everything is in, in seconds, and how long the still crest stays with reduced motion.
const HOLD = 1.9
const STILL = 2.6
const SPARKS = 12

export function LevelGained({
  hero,
  level,
  kind,
  compact = false,
  onDone,
}: {
  /** The hero's name. */
  hero: string
  /** The level they have reached. */
  level: number
  /** What they are, said under the name: "Ranger". */
  kind?: string
  compact?: boolean
  onDone?: () => void
}) {
  const root = useRef<HTMLDivElement>(null)
  const run = useRef<gsap.core.Timeline | null>(null)
  const done = useRef(onDone)
  done.current = onDone
  useGSAP(
    () => {
      let told = false
      const finish = () => {
        if (told) return
        told = true
        done.current?.()
      }
      if (prefersReducedMotion()) {
        levelGainedLand()
        const wait = gsap.delayedCall(STILL, finish)
        return () => wait.kill()
      }
      const q = gsap.utils.selector(root)
      const tl = gsap.timeline({ defaults: { overwrite: "auto" }, onComplete: finish })
      run.current = tl
      tl.call(levelGainedOpen, [], 0.12)
        .from(q("[data-level=veil]"), { autoAlpha: 0, duration: 0.45, ease: "power1.out", clearProps: "opacity,visibility" }, 0)
        .from(q("[data-level=rays]"), { autoAlpha: 0, duration: 1.2, ease: "power1.out", clearProps: "opacity,visibility" }, 0.1)
        .to(q("[data-level=rays]"), { rotation: 70, duration: 4.2, ease: "power1.out" }, 0.1)
        // The shield is drawn by a pen that starts at its crown, and then filled.
        .fromTo(q("[data-level=line]"), { strokeDasharray: 1, strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.75, ease: "power2.inOut", stagger: 0.08, clearProps: "strokeDasharray,strokeDashoffset" }, 0.15)
        .from(q("[data-level=fill]"), { autoAlpha: 0, duration: 0.45, ease: "power1.out", clearProps: "opacity,visibility" }, 0.55)
        .from(q("[data-level=crest]"), { scale: 0.82, duration: 0.9, ease: "back.out(1.5)", clearProps: "transform" }, 0.15)
        // The laurels swing up from the shield's foot.
        .from(q("[data-level=laurel-left]"), { autoAlpha: 0, rotation: -26, svgOrigin: "100 196", duration: 0.65, ease: "back.out(1.6)", clearProps: "opacity,visibility,transform" }, 0.5)
        .from(q("[data-level=laurel-right]"), { autoAlpha: 0, rotation: 26, svgOrigin: "100 196", duration: 0.65, ease: "back.out(1.6)", clearProps: "opacity,visibility,transform" }, 0.5)
        .from(q("[data-level=star]"), { autoAlpha: 0, scale: 0, transformOrigin: "50% 50%", duration: 0.34, ease: "back.out(3)", stagger: 0.08, clearProps: "opacity,visibility,transform" }, 0.8)
        // The old level comes up with the shield's field, then falls away, and the new one lands where it was.
        .fromTo(q("[data-level=was]"), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3, ease: "power1.out" }, 0.5)
        .to(q("[data-level=was]"), { autoAlpha: 0, y: 22, duration: 0.24, ease: "power2.in", clearProps: "opacity,visibility,transform" }, 0.94)
        .call(levelGainedLand, [], 1.12)
        .from(q("[data-level=now]"), { autoAlpha: 0, scale: 2.3, filter: "blur(8px)", duration: 0.46, ease: "back.out(1.9)", clearProps: "opacity,visibility,transform,filter" }, 1.12)
        .fromTo(q("[data-level=flash]"), { autoAlpha: 0.95, scale: 0.5 }, { autoAlpha: 0, scale: 2.6, duration: 0.7, ease: "power2.out", immediateRender: false, clearProps: "opacity,visibility,transform" }, 1.14)
      // Sparks thrown out in a ring from behind the number, each a little further than the last.
      q("[data-level=spark]").forEach((spark, i) => {
        const turn = (i / SPARKS) * Math.PI * 2 - Math.PI / 2
        const reach = 96 + (i % 3) * 26
        tl.fromTo(
          spark,
          { autoAlpha: 1, x: 0, y: 0, scale: 1 },
          { autoAlpha: 0, x: Math.cos(turn) * reach, y: Math.sin(turn) * reach, scale: 0.3, duration: 0.85 + (i % 3) * 0.1, ease: "power2.out", immediateRender: false, clearProps: "opacity,visibility,transform" },
          1.14
        )
      })
      tl.from(q("[data-level=word]"), { autoAlpha: 0, y: 10, duration: 0.4, ease: "power2.out", stagger: 0.09, clearProps: "opacity,visibility,transform" }, 1.3)
        .addLabel("leave", 1.95 + HOLD)
        .to(q("[data-level=all]"), { autoAlpha: 0, scale: 0.97, duration: 0.32, ease: "power2.in" }, "leave")
        .to(q("[data-level=veil]"), { autoAlpha: 0, duration: 0.32, ease: "power1.in" }, "leave")
      return () => {
        run.current = null
      }
    },
    { dependencies: [hero, level], scope: root, revertOnUpdate: true }
  )
  // A tap goes to the end of the hold, and the crest leaves.
  const skip = () => {
    const tl = run.current
    if (!tl || tl.progress() === 1) return
    if (tl.time() < tl.labels.leave) tl.seek("leave", false)
    else tl.progress(1)
  }
  const size = compact ? 150 : 216
  return (
    <div ref={root} onClick={skip} role="status" className="absolute inset-0 z-panel grid cursor-pointer place-items-center overflow-clip">
      <span className="sr-only">
        Level gained. {hero} is now level {level}
        {kind ? `, ${kind}` : ""}.
      </span>
      <div data-level="veil" aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,#000000cc_0%,#000000a6_45%,#00000059_100%)]" />
      <div data-level="all" aria-hidden="true" className="relative flex flex-col items-center">
        <div data-level="crest" className="relative grid place-items-center" style={{ width: size, height: size * 1.08 }}>
          <span data-level="rays" className="roll-rays pointer-events-none absolute -inset-[38%] rounded-full" />
          <svg viewBox="0 0 200 216" fill="none" className="absolute inset-0 h-full w-full overflow-visible drop-shadow-[0_8px_24px_#000c]">
            <defs>
              <linearGradient id="level-brass" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#fbe7c9" />
                <stop offset=".45" stopColor="#e3b67c" />
                <stop offset="1" stopColor="#8a6a3c" />
              </linearGradient>
              <radialGradient id="level-field" cx=".5" cy=".38" r=".7">
                <stop offset="0" stopColor="#3a2a1c" />
                <stop offset="1" stopColor="#120c08" />
              </radialGradient>
            </defs>
            {/* Laurels, a stem and its leaves on each side, drawn by hand. */}
            <g data-level="laurel-left" stroke="url(#level-brass)" strokeWidth="1.6" strokeLinecap="round">
              <path d="M96 196C60 190 30 162 22 116" />
              <path d="M78 190q-12-13-2-26 10 13 2 26ZM58 177q-14-10-8-25 13 9 8 25ZM42 158q-16-7-13-23 14 6 13 23ZM31 135q-16-3-17-19 15 2 17 19Z" fill="#e3b67c33" />
            </g>
            <g data-level="laurel-right" stroke="url(#level-brass)" strokeWidth="1.6" strokeLinecap="round">
              <path d="M104 196C140 190 170 162 178 116" />
              <path d="M122 190q12-13 2-26-10 13-2 26ZM142 177q14-10 8-25-13 9-8 25ZM158 158q16-7 13-23-14 6-13 23ZM169 135q16-3 17-19-15 2-17 19Z" fill="#e3b67c33" />
            </g>
            <path data-level="fill" d="M100 34 158 52v56c0 44-26 70-58 82-32-12-58-38-58-82V52Z" fill="url(#level-field)" />
            <path data-level="line" pathLength={1} d="M100 34 158 52v56c0 44-26 70-58 82-32-12-58-38-58-82V52Z" stroke="url(#level-brass)" strokeWidth="2.6" strokeLinejoin="round" />
            <path data-level="line" pathLength={1} d="M100 45 148 60v48c0 37-21 59-48 70-27-11-48-33-48-70V60Z" stroke="#e3b67c" strokeWidth=".9" strokeLinejoin="round" opacity=".55" />
            {/* Three stars over the shield, the middle one higher. */}
            {[
              [72, 22, 5],
              [100, 12, 7],
              [128, 22, 5],
            ].map(([x, y, r]) => (
              <path key={x} data-level="star" d={`M${x} ${y - r}l${r * 0.3} ${r * 0.7} ${r * 0.7} ${r * 0.3}-${r * 0.7} ${r * 0.3}-${r * 0.3} ${r * 0.7}-${r * 0.3}-${r * 0.7}-${r * 0.7}-${r * 0.3} ${r * 0.7}-${r * 0.3}Z`} fill="#fcd34d" />
            ))}
          </svg>
          <span data-level="flash" className="pointer-events-none invisible absolute size-[46%] rounded-full bg-[radial-gradient(closest-side,#fff7dc,#fcd34dcc_45%,transparent)] opacity-0" />
          {Array.from({ length: SPARKS }, (_, i) => (
            <span key={i} data-level="spark" className={cn("pointer-events-none invisible absolute rotate-45 bg-accent opacity-0 shadow-[0_0_8px_#fcd34d]", i % 2 ? "size-1" : "size-1.5")} />
          ))}
          {/* The level, over the shield's field. The one before it is there only to fall away. */}
          <span className={cn("relative -mt-1 grid place-items-center font-display font-bold leading-none tabular-nums", compact ? "text-5xl" : "text-7xl")}>
            <span data-level="was" className="invisible absolute text-accent-soft/70 opacity-0">
              {level - 1}
            </span>
            <span data-level="now" className="bg-[linear-gradient(180deg,#fff7dc,#fcd34d_45%,#c98f2e)] bg-clip-text text-transparent [filter:drop-shadow(0_2px_10px_#fcd34d66)]">
              {level}
            </span>
          </span>
        </div>
        <div className={cn("flex flex-col items-center text-center", compact ? "mt-1" : "mt-3")}>
          <div data-level="word" className={eyebrow}>
            Level Gained
          </div>
          <h2 data-level="word" className={cn("mt-1 font-display font-normal tracking-wide text-accent-soft [text-shadow:0_2px_18px_#000]", compact ? "text-xl" : "text-3xl")}>
            {hero}
          </h2>
          <div data-level="word" className={cn("font-serif text-soft-foreground italic [text-shadow:0_1px_8px_#000]", compact ? "text-xs" : "text-sm")}>
            Level {level}
            {kind ? ` ${kind}` : ""}
          </div>
        </div>
      </div>
    </div>
  )
}
