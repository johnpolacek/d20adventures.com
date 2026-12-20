"use client"

// Dev-only design lab for the decision screen: three ways to lay out the moment the GM asks the player what their
// hero does, over the real stage of Covert Cargo's "The Transaction". Nothing here is the game's: the production card
// is packages/ui/src/stage/prompt-card.tsx, and it is left alone. No Convex and no model.
//
//   A  The centred card, grown, with the last narration resting beside it.
//   B  A dock along the bottom: recent dialogue as subtitles, a wide box that grows upward, numbered ideas.
//   C  Two rails: the story so far on the left, the composer on the right, the middle of the stage left open.

import { Button } from "@d20/ui/button"
import { ArrowUp, ChevronDown, CircleHelp, RotateCcw, X } from "@d20/ui/pen-icons"
import { Presence } from "@d20/ui/presence"
import { IconButton, Pill, StageHud, eyebrow, panel, useCompact } from "@d20/ui/stage/hud"
import { Narration } from "@d20/ui/stage/narration"
import { Plate } from "@d20/ui/stage/stage-dialogue"
import { useStage } from "@d20/ui/stage/use-stage"
import { Textarea } from "@d20/ui/textarea"
import { Tip } from "@d20/ui/tooltip"
import { type ReactNode, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { cn } from "@/lib/utils"
import { ANSWER, ASK, EARLIER, GM_ANSWER, IDS, LONG_DRAFT, NOW, QUESTIONS, RECENT_FROM, type StoryGroup, type StoryLine, SUGGESTIONS } from "./decision-content"

const loadPlay = () => import("@/asset-library/play")

export type Alt = "a" | "b" | "c"
type Phase = "narration" | "decision" | "thinking"
type Mode = "act" | "ask"
export interface LabStart {
  alt: Alt
  phase: "narration" | "decision"
  longDraft: boolean
  ask: boolean
  earlier: boolean
  // False hides the lab's own bar, for a clean picture.
  chrome: boolean
}

interface Person {
  name: string
  role?: string
  portrait?: string
}
type RawCast = { id: string; name: string; role?: string; art: { portrait: string }; facing?: unknown }
type RawStaging = { cast: RawCast[]; shots: Record<string, unknown>; shot: string; exits?: unknown[] }

// What each layout is handed: the turn as it stands, and what the player can do with it.
interface Decision {
  phase: Phase
  mode: Mode
  setMode: (mode: Mode) => void
  // The reply being written, or in Ask the GM the question. Each keeps its own words.
  text: string
  setText: (text: string) => void
  send: () => void
  pick: (text: string) => void
  asking: boolean
  answer: string | null
  clearAnswer: () => void
  groups: StoryGroup[]
  // The lines read since the player last acted.
  recent: StoryLine[]
  who: (id: string) => Person
  earlier: boolean
  setEarlier: (earlier: boolean) => void
  replay: () => void
  // The box of what covers the stage, for the camera to frame around.
  onBox: (rect: DOMRect | null) => void
}

// The production card's look (candlelit in prompt-card.tsx), which a real build would share rather than copy.
const candlelit =
  "stage-grain rounded-xl border border-accent/20 bg-panel/[.97] shadow-[0_30px_60px_#000a,inset_0_1px_0_color-mix(in_srgb,var(--color-accent)_20%,transparent)] before:pointer-events-none before:absolute before:inset-0 before:-z-10 before:rounded-[inherit] before:bg-[radial-gradient(ellipse_60%_45%_at_50%_0,color-mix(in_srgb,var(--color-accent)_15%,transparent),transparent_70%)]"
const gold = "shadow-[0_0_0_2px_#000,0_0_0_3px_var(--color-accent),0_0_36px_color-mix(in_srgb,var(--color-accent)_27%,transparent)]"
const dim = "opacity-60 shadow-[0_0_0_2px_#000,0_0_0_3px_color-mix(in_srgb,var(--color-accent)_40%,transparent)]"
const chip =
  "rounded-full border border-foreground/20 px-3 py-1 font-serif text-xs text-foreground/80 italic transition-[color,background-color,border-color,scale] duration-150 ease-snap hover:border-accent hover:bg-accent/10 hover:text-accent active:scale-[0.97]"
const lit = "[text-shadow:0_1px_3px_#000,0_0_14px_#000]"

function useBox(onBox: (rect: DOMRect | null) => void) {
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const report = () => onBox(el.getBoundingClientRect())
    const ro = new ResizeObserver(report)
    ro.observe(el)
    // Once more when its entrance has brought it to rest.
    const settled = setTimeout(report, 320)
    return () => {
      ro.disconnect()
      clearTimeout(settled)
      onBox(null)
    }
  }, [onBox])
  return ref
}

function Face({ src, className }: { src?: string; className?: string }) {
  return (
    <span className={cn("block shrink-0 overflow-hidden rounded-full bg-background", className)}>
      {src && <img src={src} alt="" className="block h-full w-full object-cover object-top [filter:sepia(.2)_saturate(.88)]" />}
    </span>
  )
}

// One line of the story: narration, something said (with who said it), or what the player's own hero did.
function Line({ line, d, open = false }: { line: StoryLine; d: Decision; open?: boolean }) {
  const shade = open && lit
  if (line.kind === "narration") return <p className={cn("font-serif leading-[1.5] text-foreground/90", shade)}>{line.text}</p>
  if (line.kind === "player")
    return (
      <div className="border-l-2 border-accent/60 pl-3">
        <div className={eyebrow}>Lyra · You</div>
        <p className={cn("mt-0.5 font-serif leading-[1.5] text-accent-soft", shade)}>{line.text}</p>
      </div>
    )
  const who = d.who(line.speaker)
  return (
    <div className="flex items-start gap-2.5">
      <Face src={who.portrait} className="mt-0.5 h-7 w-7 ring-1 ring-accent/40" />
      <div className="min-w-0">
        <div className={cn(eyebrow, shade)}>{who.name}</div>
        <p className={cn("mt-0.5 font-serif leading-[1.5] text-foreground italic", shade)}>“{line.text}”</p>
      </div>
    </div>
  )
}

// A list that keeps its newest line in view.
function Scroll({ mark, className, children }: { mark: string; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (el) el.scrollTop = el.scrollHeight
  }, [mark])
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  )
}

function ReplayButton({ d }: { d: Decision }) {
  return (
    <Tip label="Replay Turn">
      <Button
        variant="plain"
        type="button"
        aria-label="Replay Turn"
        onClick={d.replay}
        className="stage-navy grid h-7 w-7 place-items-center rounded-full border border-foreground/25 text-foreground transition-[border-color,scale] duration-150 ease-snap hover:border-accent active:scale-90"
      >
        <RotateCcw className="h-3 w-3" aria-hidden="true" />
      </Button>
    </Tip>
  )
}

function Musing() {
  return (
    <div role="status" className="py-4 text-center">
      <div className={cn(eyebrow, "animate-pulse")}>The GM</div>
      <div className="mt-1.5 font-serif text-sm text-accent-soft italic">Weighing what you said…</div>
    </div>
  )
}

// The box the player writes in. It is as tall as its words, between a floor and a ceiling each layout sets.
// `inline` puts Send beside the words with no row under them, for a box that must stay low.
function Composer({
  d,
  className,
  field,
  hotkeys = false,
  inline = false,
  children,
}: {
  d: Decision
  className?: string
  field: string
  hotkeys?: boolean
  inline?: boolean
  children?: ReactNode
}) {
  const ask = d.mode === "ask"
  const sendButton = (
    <Button
      variant="plain"
      type="button"
      aria-label={ask ? "Ask" : "Send"}
      onClick={d.send}
      disabled={!d.text.trim()}
      className={cn(
        "grid h-9 w-9 shrink-0 place-items-center rounded-full transition-[opacity,filter,scale] duration-150 ease-snap hover:brightness-110 enabled:active:scale-90 disabled:opacity-35",
        ask ? "bg-primary text-primary-foreground" : "bg-accent text-black"
      )}
    >
      <ArrowUp className="h-5 w-5" strokeWidth={2.25} />
    </Button>
  )
  return (
    <div
      className={cn(
        "rounded-lg border bg-black/55 text-left transition-[border-color,box-shadow] focus-within:ring-2",
        ask ? "border-primary-300/50 focus-within:border-primary-300 focus-within:ring-primary/40" : "border-foreground/15 focus-within:border-accent/60 focus-within:ring-accent/35",
        inline && "flex items-end gap-2 p-1.5",
        className
      )}
    >
      <Textarea
        plain
        value={d.text}
        onChange={(e) => d.setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault()
            d.send()
          }
          const n = hotkeys && e.altKey ? ["Digit1", "Digit2", "Digit3"].indexOf(e.code) : -1
          if (n >= 0) {
            e.preventDefault()
            d.pick(ask ? QUESTIONS[n] : SUGGESTIONS[n].text)
          }
        }}
        aria-label={ask ? "Your question for the GM" : "What Lyra says and does"}
        placeholder={ask ? "Ask the GM anything. It does not use Lyra’s turn." : "What does Lyra say and do?"}
        className={cn(
          "field-sizing-content block resize-none overflow-y-auto bg-transparent font-serif leading-[1.5] text-foreground placeholder:text-muted-foreground/60 focus:outline-none",
          inline ? "min-w-0 flex-1 px-2.5 py-1" : "w-full px-4 pt-3 pb-1",
          field
        )}
      />
      {inline ? (
        sendButton
      ) : (
        <div className="flex items-center gap-2 px-2 pt-1 pb-2">
          {children}
          <span className="ml-auto truncate pl-2 font-sans text-4xs tracking-wide text-muted-foreground/70">Enter sends · Shift + Enter adds a line</span>
          {sendButton}
        </div>
      )}
    </div>
  )
}

// What the GM says back to a question, out of character. The reply being written waits untouched under it.
function GmAnswer({ d, className }: { d: Decision; className?: string }) {
  return (
    <Presence show={d.mode === "ask" && (d.asking || Boolean(d.answer))} motion="rise" className={className}>
      <div role="status" className="rounded-lg border border-primary-300/40 bg-primary-800/80 px-4 py-3 text-left">
        <div className="flex items-center justify-between gap-2">
          <span className={cn(eyebrow, "text-primary-100")}>The GM · Out of Character</span>
          {d.answer && (
            <Button variant="plain" type="button" aria-label="Dismiss" onClick={d.clearAnswer} className="grid h-5 w-5 place-items-center rounded-full text-primary-100 transition-colors hover:bg-primary/40">
              <X className="h-3 w-3" aria-hidden="true" />
            </Button>
          )}
        </div>
        <p className="mt-1 font-serif text-sm leading-[1.5] text-foreground">{d.asking ? <span className="animate-pulse text-accent-soft italic">Checking the notes…</span> : d.answer}</p>
      </div>
    </Presence>
  )
}

const ideasFor = (d: Decision) => (d.mode === "ask" ? QUESTIONS.map((q) => ({ label: q, text: q })) : SUGGESTIONS)

// ─── A · The centred card, grown ─────────────────────────────────────────────────────────────────────────────────────

function AltA({ d }: { d: Decision }) {
  const box = useBox(d.onBox)
  const deciding = d.phase !== "narration"
  const lines = d.earlier ? d.groups.flatMap((g) => g.lines) : d.recent.slice(-3)
  const seg = (on: boolean, ask = false) =>
    cn(
      "inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-sans text-3xs tracking-wide transition-[color,background-color] duration-150 ease-snap",
      on ? (ask ? "bg-primary/40 text-primary-50" : "bg-accent/15 text-accent") : "text-muted-foreground hover:text-foreground"
    )
  return (
    <>
      {/* The narration does not leave: it rests where it was read, with the round a click behind it. */}
      <Presence show={deciding} motion="fade" className="absolute bottom-[84px] left-10 z-20 w-[min(440px,34vw)]">
        <section aria-label="Last narration" className={cn(panel, "px-5 pt-4 pb-4")}>
          <div className="flex items-center justify-between gap-2">
            <div className={eyebrow}>Round 1 · The Transaction</div>
            <div className="flex items-center gap-1.5">
              <Pill active={d.earlier} onClick={() => d.setEarlier(!d.earlier)}>
                Earlier
              </Pill>
              <ReplayButton d={d} />
            </div>
          </div>
          <Scroll mark={lines.map((l) => l.key).join()} className="mt-3 max-h-[min(44vh,400px)] space-y-3 overflow-y-auto pr-1 text-sm">
            {lines.map((l) => (
              <Line key={l.key} line={l} d={d} />
            ))}
          </Scroll>
        </section>
      </Presence>
      {/* Centred on a wide screen. On a narrow one it moves right, so the narration and the card stand side by side. */}
      <Presence
        show={deciding}
        motion="rise"
        className="absolute bottom-[118px] z-raised w-[min(640px,calc(100%-560px))] -translate-x-1/2"
        style={{ left: "max(50%, calc(64px + min(440px, 34vw) + min(320px, (100% - 560px) / 2)))" }}
      >
        <section ref={box} aria-label="Your move" className={cn(candlelit, "relative isolate px-6 pt-[50px] pb-4 text-center")}>
          <div className="absolute inset-x-0 -top-9 flex items-center justify-center gap-3">
            <Face src={d.who(IDS.lyra).portrait} className={cn("h-[72px] w-[72px]", gold)} />
            <Face src={d.who(IDS.poppen).portrait} className={cn("h-10 w-10", dim)} />
            <Face src={d.who(IDS.thalbern).portrait} className={cn("h-10 w-10", dim)} />
          </div>
          {d.phase === "thinking" ? (
            <Musing />
          ) : (
            <>
              <p className="mb-3 font-serif text-base leading-[1.35] text-foreground">{ASK}</p>
              <GmAnswer d={d} className="mb-3" />
              <Composer d={d} field={cn("max-h-[34vh] text-base", d.mode === "ask" ? "min-h-[3em]" : "min-h-[6em]")}>
                <div role="group" aria-label="Reply or question" className="inline-flex shrink-0 rounded-full border border-foreground/15 bg-black/40 p-0.5">
                  <Button variant="plain" type="button" aria-pressed={d.mode === "act"} onClick={() => d.setMode("act")} className={seg(d.mode === "act")}>
                    Act
                  </Button>
                  <Button variant="plain" type="button" aria-pressed={d.mode === "ask"} onClick={() => d.setMode("ask")} className={seg(d.mode === "ask", true)}>
                    <CircleHelp className="h-3 w-3" aria-hidden="true" />
                    Ask the GM
                  </Button>
                </div>
              </Composer>
              <div className="mt-3 flex items-center gap-2">
                <span className={cn(eyebrow, "shrink-0 text-muted-foreground")}>{d.mode === "ask" ? "Try" : "Ideas"}</span>
                {ideasFor(d).map((s) => (
                  <Tip key={s.text} label={s.text}>
                    <Button variant="plain" type="button" onClick={() => d.pick(s.text)} className={cn(chip, "min-w-0 flex-1 truncate", d.text.includes(s.text) && "border-accent bg-accent/10 text-accent")}>
                      {s.label}
                    </Button>
                  </Tip>
                ))}
              </div>
            </>
          )}
        </section>
      </Presence>
    </>
  )
}

// ─── B · The bottom dock ─────────────────────────────────────────────────────────────────────────────────────────────

function AltB({ d }: { d: Decision }) {
  const box = useBox(d.onBox)
  const deciding = d.phase !== "narration"
  const ask = d.mode === "ask"
  const lines = d.earlier ? d.groups.flatMap((g) => g.lines) : d.recent.slice(-2)
  return (
    <Presence show={deciding} motion="rise" className="absolute inset-x-0 bottom-0 z-raised">
      {/* No panel: the stage darkens toward the foot of the screen, as it does under a film's subtitles. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-[calc(100%+110px)] bg-linear-to-t from-background from-30% via-background/75 via-65% to-transparent" />
      <section ref={box} aria-label="Your move" className="relative mx-auto w-[min(1040px,calc(100%-80px))] pt-1 pb-5">
        <div className="mr-10 mb-3 ml-[76px]">
          <Button
            variant="plain"
            type="button"
            aria-expanded={d.earlier}
            onClick={() => d.setEarlier(!d.earlier)}
            className={cn("mb-2 inline-flex items-center gap-1.5 font-sans text-4xs tracking-label text-soft-foreground uppercase transition-colors duration-150 hover:text-accent", lit)}
          >
            <ChevronDown className={cn("h-3 w-3 transition-transform duration-150", !d.earlier && "rotate-180")} aria-hidden="true" />
            {d.earlier ? "Latest Only" : "Earlier"}
          </Button>
          <Scroll
            mark={lines.map((l) => l.key).join()}
            className={cn("max-w-[760px] space-y-2.5", d.earlier ? "max-h-[38vh] overflow-y-auto pr-3 text-sm [mask-image:linear-gradient(to_bottom,transparent,#000_44px)]" : "text-base")}
          >
            {lines.map((l) => (
              <Line key={l.key} line={l} d={d} open />
            ))}
          </Scroll>
        </div>
        {d.phase === "thinking" ? (
          <Musing />
        ) : (
          <>
            <GmAnswer d={d} className="mb-3 ml-[76px]" />
            <div className="flex items-end gap-4">
              <Tip label="Lyra Silvanus">
                <Face src={d.who(IDS.lyra).portrait} className={cn("h-[60px] w-[60px]", gold)} />
              </Tip>
              <Composer d={d} hotkeys inline className="min-w-0 flex-1" field="min-h-[3em] max-h-[30vh] text-base" />
            </div>
            <div className="mt-2.5 ml-[76px] flex items-center gap-2">
              {ideasFor(d).map((s, i) => (
                <Tip key={s.text} label={s.text}>
                  <Button
                    variant="plain"
                    type="button"
                    onClick={() => d.pick(s.text)}
                    className={cn(chip, "inline-flex min-w-0 items-center gap-2 bg-black/50", d.text.includes(s.text) && "border-accent bg-accent/10 text-accent")}
                  >
                    <span className="font-mono text-4xs text-accent not-italic">{i + 1}</span>
                    <span className="truncate">{s.label}</span>
                  </Button>
                </Tip>
              ))}
              <span className="hidden shrink-0 pl-1 font-sans text-4xs tracking-wide text-muted-foreground/70 lg:inline">Option + 1, 2, 3 · Enter sends</span>
              <Button
                variant="plain"
                type="button"
                aria-pressed={ask}
                onClick={() => d.setMode(ask ? "act" : "ask")}
                className={cn(
                  "ml-auto inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 font-sans text-3xs tracking-wide transition-[color,background-color,border-color] duration-150 ease-snap",
                  ask ? "border-primary-300 bg-primary/40 text-primary-50" : "border-foreground/20 bg-black/50 text-soft-foreground hover:border-primary-300 hover:text-primary-50"
                )}
              >
                <CircleHelp className="h-3 w-3" aria-hidden="true" />
                {ask ? "Back to Lyra’s Move" : "Ask the GM"}
              </Button>
            </div>
          </>
        )}
      </section>
    </Presence>
  )
}

// ─── C · Two rails ───────────────────────────────────────────────────────────────────────────────────────────────────

function AltC({ d }: { d: Decision }) {
  const box = useBox(d.onBox)
  const deciding = d.phase !== "narration"
  const ask = d.mode === "ask"
  const fresh = new Set(d.recent.map((l) => l.key))
  // While the player writes, the ideas fold to one line. They open again on a click.
  const [open, setOpen] = useState(false)
  const folded = !ask && Boolean(d.text.trim()) && !open
  const tab = (on: boolean) =>
    cn(
      "-mb-px inline-flex items-center gap-1.5 border-b-2 px-1 pb-2 font-sans text-3xs tracking-wide transition-colors duration-150",
      on ? "border-accent text-accent" : "border-transparent text-muted-foreground hover:text-foreground"
    )
  const all = d.groups.flatMap((g) => g.lines)
  return (
    <>
      <Presence show={deciding} motion="left" className="absolute top-0 bottom-0 left-0 z-20 w-[min(360px,29vw)]">
        <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 w-[135%] bg-linear-to-r from-background/95 from-50% via-background/70 via-78% to-transparent [mask-image:linear-gradient(to_bottom,transparent_56px,#000_128px,#000_calc(100%-140px),transparent_calc(100%-96px))]" />
        <section aria-label="The story so far" className="relative flex h-full flex-col pt-[112px] pr-1 pb-[116px] pl-10">
          <div className="mb-2 flex items-center justify-between">
            <div className={eyebrow}>The Story So Far</div>
            <ReplayButton d={d} />
          </div>
          <Scroll mark={all.map((l) => l.key).join()} className="min-h-0 flex-1 space-y-5 overflow-y-auto pr-3 text-sm [mask-image:linear-gradient(to_bottom,transparent,#000_56px)]">
            {d.groups.map((g) => (
              <div key={g.title}>
                <div className="mb-2.5 flex items-center gap-2.5">
                  <span className="h-px flex-1 bg-accent/25" />
                  <span className="font-display text-2xs tracking-wide text-accent-soft">{g.title}</span>
                  <span className="h-px flex-1 bg-accent/25" />
                </div>
                <div className="space-y-3">
                  {g.lines.map((l) => (
                    <div key={l.key} className={cn("transition-opacity duration-200", !fresh.has(l.key) && l.kind !== "player" && "opacity-60")}>
                      <Line line={l} d={d} open />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </Scroll>
        </section>
      </Presence>
      <Presence show={deciding} motion="right" className="absolute right-10 bottom-[118px] z-raised w-[min(400px,31vw)]">
        <section ref={box} aria-label="Your move" className={cn(candlelit, "relative isolate max-h-[calc(100vh-204px)] overflow-y-auto p-5 text-left")}>
          <header className="flex items-center gap-3">
            <Face src={d.who(IDS.lyra).portrait} className={cn("h-[52px] w-[52px]", gold)} />
            <div className="min-w-0 flex-1">
              <div className={eyebrow}>Your Move</div>
              <div className="truncate font-display text-lg leading-tight text-accent-soft">Lyra Silvanus</div>
            </div>
            <Face src={d.who(IDS.poppen).portrait} className={cn("h-8 w-8", dim)} />
            <Face src={d.who(IDS.thalbern).portrait} className={cn("h-8 w-8", dim)} />
          </header>
          {d.phase === "thinking" ? (
            <Musing />
          ) : (
            <>
              <div role="group" aria-label="Reply or question" className="mt-4 flex gap-5 border-b border-foreground/15">
                <Button variant="plain" type="button" aria-pressed={!ask} onClick={() => d.setMode("act")} className={tab(!ask)}>
                  Act
                </Button>
                <Button variant="plain" type="button" aria-pressed={ask} onClick={() => d.setMode("ask")} className={tab(ask)}>
                  <CircleHelp className="h-3 w-3" aria-hidden="true" />
                  Ask the GM
                </Button>
              </div>
              <p className="mt-3 font-serif text-sm leading-[1.4] text-foreground/90">{ask ? "Ask anything out of character. It does not use Lyra’s turn." : ASK}</p>
              <GmAnswer d={d} className="mt-3" />
              <Composer d={d} className="mt-3" field={cn("max-h-[min(44vh,calc(100vh-479px))] text-sm", ask ? "min-h-[3em]" : "min-h-[7.5em] [@media(min-height:860px)]:min-h-[10.5em]")} />
              {folded ? (
                <Button
                  variant="plain"
                  type="button"
                  aria-expanded={false}
                  onClick={() => setOpen(true)}
                  className="mt-3 inline-flex items-center gap-1.5 font-sans text-3xs tracking-wide text-muted-foreground transition-colors duration-150 hover:text-accent"
                >
                  <ChevronDown className="h-3 w-3" aria-hidden="true" />
                  Ideas · {SUGGESTIONS.length}
                </Button>
              ) : (
                <div className="mt-3 space-y-1.5">
                  {ideasFor(d).map((s) => (
                    <Button
                      key={s.text}
                      variant="plain"
                      type="button"
                      onClick={() => {
                        d.pick(s.text)
                        setOpen(false)
                      }}
                      className="block w-full rounded-hud border border-foreground/12 bg-black/30 px-3 py-2 text-left transition-[background-color,border-color] duration-150 ease-snap hover:border-accent hover:bg-accent/10"
                    >
                      <span className="block font-sans text-3xs tracking-wide text-accent">{s.label}</span>
                      {!ask && <span className="mt-0.5 line-clamp-1 font-serif text-xs text-foreground/75 italic [@media(min-height:860px)]:line-clamp-2">{s.text}</span>}
                    </Button>
                  ))}
                </div>
              )}
            </>
          )}
        </section>
      </Presence>
    </>
  )
}

// ─── The lab ─────────────────────────────────────────────────────────────────────────────────────────────────────────

const ALTS: [Alt, string][] = [
  ["a", "A · Card"],
  ["b", "B · Dock"],
  ["c", "C · Rails"],
]

export function DecisionLab({ start }: { start: LabStart }) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [specs, setSpecs] = useState<{ set: unknown; staging: unknown } | null>(null)
  const [people, setPeople] = useState<Record<string, Person>>({})
  useEffect(() => {
    import("@d20/stage/sets").then(async ({ SETS, STAGINGS }) => {
      const raw = (await STAGINGS["covert-cargo/the-transaction"]()) as unknown as RawStaging
      const set = await SETS["realm-of-myr/mordava-river-pier"]()
      setPeople(Object.fromEntries(raw.cast.map((c) => [c.id, { name: c.name, role: c.role, portrait: c.art.portrait }])))
      // The moment after the handover: the elves have gone up the trail.
      const gone = new Set<string>([IDS.aelar, IDS.guard])
      const staging = {
        ...raw,
        cast: raw.cast.filter((c) => !gone.has(c.id)).map((c) => (c.id === IDS.silas ? { ...c, facing: IDS.lyra } : c)),
        shots: { lyra: raw.shots.lyra, silas: raw.shots.silas },
        shot: "lyra",
        exits: [],
      }
      setSpecs({ set, staging })
    })
  }, [])
  const { stage, status: loading, error } = useStage(
    containerRef,
    useMemo(() => specs && { ...specs, play: loadPlay }, [specs])
  )
  const compact = useCompact()

  const [alt, setAlt] = useState<Alt>(start.alt)
  const [phase, setPhase] = useState<Phase>(start.phase)
  const [mode, setMode] = useState<Mode>(start.ask ? "ask" : "act")
  const [draft, setDraft] = useState(start.longDraft ? LONG_DRAFT : "")
  const [question, setQuestion] = useState("")
  const [asking, setAsking] = useState(false)
  const [answer, setAnswer] = useState<string | null>(null)
  const [earlier, setEarlier] = useState(start.earlier)
  // What the turn has added to the scene, and the lines being read now.
  const [added, setAdded] = useState<StoryLine[]>([])
  const [beats, setBeats] = useState<StoryLine[]>(() => NOW.lines.slice(RECENT_FROM))
  const [beat, setBeat] = useState(beats.length - 1)
  const sends = useRef(0)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const later = (ms: number, run: () => void) => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(run, ms)
  }
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    []
  )
  const go = (next: Phase) => {
    if (timer.current) clearTimeout(timer.current)
    setPhase(next)
  }

  // The camera: on whoever speaks while the round is read, on Lyra once she is asked.
  const line = beats[beat]
  const speaker = phase === "narration" && line?.kind === "speech" ? line.speaker : null
  useEffect(() => {
    if (!stage) return
    stage.shot(speaker === IDS.silas ? "silas" : "lyra")
  }, [stage, speaker, phase])
  const onBox = useCallback(
    (rect: DOMRect | null) => {
      if (!stage) return
      if (!rect) return stage.setInsets({ right: 0, bottom: 0 })
      const top = innerHeight - rect.top
      // The rails cover both sides, and the stage can only be told of its right: the shot is centred in what is left.
      if (alt === "c") stage.setInsets({ right: Math.max(0, innerWidth - rect.left - Math.min(360, innerWidth * 0.29)), bottom: 0 })
      // With the narration beside the card, the open part of the stage is the band above them both.
      else stage.setInsets({ right: 0, bottom: Math.min(top, innerHeight * 0.5) + 12 })
    },
    [stage, alt]
  )

  const who = useCallback((id: string): Person => people[id] ?? { name: id }, [people])
  const groups = useMemo(() => [EARLIER, { ...NOW, lines: [...NOW.lines, ...added] }], [added])
  const send = () => {
    if (mode === "ask") {
      if (!question.trim()) return
      setAsking(true)
      setAnswer(null)
      setQuestion("")
      later(900, () => {
        setAsking(false)
        setAnswer(GM_ANSWER)
      })
      return
    }
    const text = draft.trim()
    if (!text) return
    const n = ++sends.current
    const reply = ANSWER.map((l) => ({ ...l, key: `${l.key}-${n}` }))
    setAdded((a) => [...a, { key: `p${n}`, kind: "player", text }])
    setDraft("")
    setPhase("thinking")
    later(1700, () => {
      setAdded((a) => [...a, ...reply])
      setBeats(reply)
      setBeat(0)
      setPhase("narration")
    })
  }
  const pick = (text: string) => {
    if (mode === "ask") return setQuestion(text)
    // An idea takes the place of another idea, and is added to the player's own words.
    setDraft((cur) => (!cur.trim() || SUGGESTIONS.some((s) => s.text === cur) ? text : `${cur.trimEnd()} ${text}`))
  }
  // The round's last line again, and then the GM's question, to watch one give way to the other.
  const replay = () => {
    setBeat(beats.length - 1)
    setPhase("narration")
    later(1600, () => setPhase("decision"))
  }
  const advance = () => (beat < beats.length - 1 ? setBeat(beat + 1) : go("decision"))

  const d: Decision = {
    phase,
    mode,
    setMode,
    text: mode === "ask" ? question : draft,
    setText: mode === "ask" ? setQuestion : setDraft,
    send,
    pick,
    asking,
    answer,
    clearAnswer: () => setAnswer(null),
    groups,
    recent: beats,
    who,
    earlier,
    setEarlier,
    replay,
    onBox,
  }
  const docked = alt === "b" && phase !== "narration"
  const views = stage && !docked ? Object.entries(stage.shots).map(([id, s]) => ({ id, label: s.label ?? id })) : []
  const said = speaker ? who(speaker) : null

  return (
    <StageHud
      containerRef={containerRef}
      title={{ eyebrow: "Covert Cargo  ·  Dawn", text: "The Transaction" }}
      location={{ name: "Forest Pier", hidden: docked || (alt === "c" && phase !== "narration") }}
      views={views}
      activeView={stage?.activeShot ?? null}
      onView={(id) => stage?.shot(id)}
      compact={compact}
      actions={
        <IconButton label="Journal">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.35" aria-hidden="true">
            <path d="M5 4h10a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z" />
            <path d="M5 17a3 3 0 0 1 3-3h10M9 8h6" />
          </svg>
        </IconButton>
      }
    >
      {/* The narration as the game shows it. Each layout sends it off its own way. */}
      <div className="pointer-events-none absolute bottom-[84px] left-10 z-20 w-[min(440px,34vw)]">
        <Presence show={Boolean(stage) && phase === "narration"} motion={alt === "c" ? "left" : alt === "b" ? "rise" : "fade"} asChild>
          <Narration
            heading="Round 1 · The Transaction"
            text={line ? (line.kind === "speech" ? `“${line.text}”` : line.text) : undefined}
            index={beat}
            count={beats.length}
            step
            onContinue={advance}
            onReplay={() => setBeat(0)}
            onBack={() => setBeat(Math.max(0, beat - 1))}
            onNext={advance}
            onSkip={() => go("decision")}
          />
        </Presence>
      </div>
      <Presence show={Boolean(said)} motion="fade" asChild>
        {said && <Plate line={{ key: beat, side: "right", name: said.name, role: said.role, portrait: said.portrait, text: line?.text ?? "" }} />}
      </Presence>
      {stage && alt === "a" && <AltA d={d} />}
      {stage && alt === "b" && <AltB d={d} />}
      {stage && alt === "c" && <AltC d={d} />}
      {!stage && (
        <div role="status" data-lab-loading className="absolute inset-0 z-overlay grid place-items-center bg-background/60">
          <div className={cn(eyebrow, "animate-pulse")}>{error ?? loading}</div>
        </div>
      )}
      {start.chrome && (
        <div className="absolute top-1.5 left-1/2 z-overlay flex -translate-x-1/2 items-center gap-1 rounded-full border border-foreground/20 bg-panel/90 px-1.5 py-1">
          {ALTS.map(([id, label]) => (
            <Pill key={id} active={alt === id} className="whitespace-nowrap" onClick={() => setAlt(id)}>
              {label}
            </Pill>
          ))}
          <span className="mx-1 h-4 w-px bg-foreground/20" />
          <Pill active={phase === "narration"} onClick={() => go("narration")}>
            Narration
          </Pill>
          <Pill active={phase !== "narration"} onClick={() => go("decision")}>
            Decision
          </Pill>
          <span className="mx-1 h-4 w-px bg-foreground/20" />
          <Pill active={draft === LONG_DRAFT} className="whitespace-nowrap" onClick={() => setDraft(draft === LONG_DRAFT ? "" : LONG_DRAFT)}>
            Long Draft
          </Pill>
          <Pill className="whitespace-nowrap" onClick={replay}>
            Replay Transition
          </Pill>
        </div>
      )}
    </StageHud>
  )
}
