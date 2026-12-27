"use client"

// The journal's Quests page, kept like an adventurer's field ledger: the quest's name, the charge in hand set apart, what the
// world has settled written down in order, where each faction stands with the party, and the chapters already closed.

import type { QuestCompanionStanding, QuestFact, QuestJournal, QuestStanding } from "@d20/gm-core/story/journal"
import type { ApprovalBand } from "@d20/gm-core/story/companions"
import type { FactionTier } from "@d20/gm-core/story/world-state"
import { type CSSProperties, type ReactNode, useRef } from "react"
import { Compass, Flag, ScrollText } from "../pen-icons"
import { Ornament } from "../typography/ornament"
import { cn, staggered } from "../utils"
import { eyebrow, useJoined } from "./hud"
import { ROLL_CRITICAL, ROLL_FAILURE, ROLL_SUCCESS } from "./roll-tones"

// The warm parchment of the Story tab's scene titles, so the two pages read as one book.
const INK = "text-brass-pale"

/** A tier's colour, from the roll tones: gold for allies, green for friends, rust for the wary and the hostile. */
const FACTION_TIER_TONE: Record<FactionTier, string> = {
  allied: ROLL_CRITICAL,
  friendly: ROLL_SUCCESS,
  neutral: "var(--color-muted-foreground)",
  wary: ROLL_FAILURE,
  hostile: ROLL_FAILURE,
}
const TIER_NAME: Record<FactionTier, string> = { allied: "Allied", friendly: "Friendly", neutral: "Neutral", wary: "Wary", hostile: "Hostile" }
const APPROVAL_TO_TIER: Record<ApprovalBand, FactionTier> = { devoted: "allied", warm: "friendly", neutral: "neutral", wary: "wary", hostile: "hostile" }
const APPROVAL_BAND_NAME: Record<ApprovalBand, string> = { devoted: "Devoted", warm: "Warm", neutral: "Neutral", wary: "Wary", hostile: "Hostile" }
// Where each tier sits on the scale from -100 to 100, as factionTier in gm-core cuts it: -50 and below hostile, -15 and
// below wary, 14 and below neutral, 49 and below friendly. Scores are whole numbers, so each edge falls between two.
const TIER_BAND: Record<FactionTier, [number, number]> = { hostile: [-100, -49.5], wary: [-49.5, -14.5], neutral: [-14.5, 14.5], friendly: [14.5, 49.5], allied: [49.5, 100] }
const CUTS = [-49.5, -14.5, 14.5, 49.5]
const at = (score: number) => `${(Math.max(-100, Math.min(100, score)) + 100) / 2}%`
const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0")

const KIND_NAME: Record<QuestFact["kind"], string> = { milestone: "Milestone", fallen: "Fallen", outcome: "Outcome" }
const TONE_WORDS = { good: ", in your favour", ill: ", against you", plain: "" } as const

/**
 * Each part rises in as the page opens, one after another, and a part that joins while it is open rises in alone. A part
 * keeps the place it first had in the line, so a fact added later never sets an old one moving again.
 */
function useRise() {
  const joined = useJoined()
  const places = useRef(new Map<string, number>())
  let step = 0
  return (key: string): { className?: string; style?: CSSProperties } => {
    const next = step++
    if (joined(key)) return { className: "enter-rise" }
    if (!places.current.has(key)) places.current.set(key, next)
    const place = places.current.get(key) ?? next
    return place < 8 ? { className: "enter-rise", style: staggered(place) } : {}
  }
}

// A small heading with a brass hairline running out from it.
function Rubric({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <h4 className={cn("mb-3 flex items-center gap-3 font-sans text-4xs font-medium tracking-label text-accent/80 uppercase", className)}>
      {children}
      <span aria-hidden="true" className="h-px flex-1 bg-gradient-to-r from-accent/35 to-transparent" />
    </h4>
  )
}

// Four engraved corners over the objective's frame.
const CORNERS = ["-top-px -left-px border-t border-l", "-top-px -right-px border-t border-r", "-bottom-px -left-px border-b border-l", "-right-px -bottom-px border-r border-b"]

function Objective({ objective }: { objective: NonNullable<QuestJournal["objective"]> }) {
  return (
    <>
      {CORNERS.map((c) => (
        <span key={c} aria-hidden="true" className={cn("pointer-events-none absolute h-2.5 w-2.5 border-accent", c)} />
      ))}
      <div className={cn(eyebrow, "flex items-center gap-1.5")}>
        <Compass size={12} className="shrink-0" />
        Current Objective
      </div>
      <h3 className="mt-1.5 font-display text-base leading-snug text-accent-soft">{objective.title}</h3>
      {objective.text && <p className="mt-1.5 font-serif text-xs leading-[1.6] text-soft-foreground">{objective.text}</p>}
    </>
  )
}

// A fact's mark on the chronicle's rule: a flag for a milestone, the genealogist's dagger for one who fell, a scroll for
// an outcome. Its colour says whether it went the party's way.
function Mark({ fact }: { fact: QuestFact }) {
  const tone = fact.tone ?? "plain"
  return (
    <span
      aria-hidden="true"
      className={cn("relative mt-0.5 grid h-4 w-4 shrink-0 place-items-center", tone === "plain" && "text-accent/60")}
      style={tone === "good" ? { color: ROLL_SUCCESS } : tone === "ill" ? { color: ROLL_FAILURE } : undefined}
    >
      {fact.kind === "milestone" ? <Flag size={13} /> : fact.kind === "fallen" ? <span className="font-display text-sm leading-none">†</span> : <ScrollText size={13} />}
    </span>
  )
}

// Where the score sits from -100 to 100: a hairline with the tiers' edges ticked, the tier it is in drawn in its colour,
// and a small diamond on the score.
function Gauge({ standing }: { standing: QuestStanding }) {
  const tone = FACTION_TIER_TONE[standing.tier]
  const [from, to] = TIER_BAND[standing.tier]
  return (
    <div className="mt-2 flex items-center gap-2.5">
      <span className="sr-only">
        Standing {signed(standing.score)} on a scale from −100 to 100.
      </span>
      <div aria-hidden="true" className="relative h-2.5 flex-1">
        <span className="absolute inset-x-0 top-1/2 h-px bg-foreground/15" />
        <span className="absolute top-1/2 h-px opacity-60" style={{ left: at(from), width: `${(to - from) / 2}%`, background: tone }} />
        {CUTS.map((c) => (
          <span key={c} className="absolute top-1/2 h-1.5 w-px -translate-x-1/2 -translate-y-1/2 bg-foreground/20" style={{ left: at(c) }} />
        ))}
        <span className="absolute top-1/2 left-1/2 h-2.5 w-px -translate-x-1/2 -translate-y-1/2 bg-foreground/30" />
        <span
          className="absolute top-1/2 h-[7px] w-[7px] -translate-x-1/2 -translate-y-1/2 rotate-45 border border-black/60"
          style={{ left: at(standing.score), background: tone, boxShadow: `0 0 6px ${tone.startsWith("#") ? `${tone}66` : "transparent"}` }}
        />
      </div>
      <span aria-hidden="true" className="w-7 shrink-0 text-right font-mono text-4xs text-muted-foreground tabular-nums">
        {signed(standing.score)}
      </span>
    </div>
  )
}

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"]

// Before anything is settled: the empty ledger, its first lines ruled and waiting for ink.
function Opening() {
  return (
    <div className="flex flex-col items-center px-3 text-center">
      <ScrollText size={26} className="text-accent/55" />
      <p className={cn("mt-3 font-serif text-sm italic", INK)}>Your chronicle has just begun…</p>
      <p className="mt-1.5 font-serif text-2xs leading-relaxed text-muted-foreground">What you set in motion, and what the world settles, will be written here as you play.</p>
      <div aria-hidden="true" className="mt-5 flex w-full flex-col items-start gap-3.5">
        {["w-full", "w-[82%]", "w-[54%]"].map((w) => (
          <span key={w} className={cn("h-px bg-gradient-to-r from-accent/25 via-foreground/10 to-transparent", w)} />
        ))}
      </div>
    </div>
  )
}

export function QuestJournalView({ quests }: { quests: QuestJournal }) {
  const rise = useRise()
  const { objective, facts, standings, chapters = [] } = quests
  const fresh = !objective && facts.length === 0
  const head = rise("head")
  const lead = rise(fresh ? "opening" : objective ? `objective:${objective.title}` : "no-objective")
  return (
    <div className="pb-2">
      <header className={cn("text-center", head.className)} style={head.style}>
        <div className={cn(eyebrow, "text-accent/80")}>{quests.chapter ?? "The Quest"}</div>
        <h2 className={cn("mt-1.5 font-display text-lg leading-tight", INK)}>{quests.title}</h2>
        <Ornament className="mt-2 scale-75" />
      </header>

      {fresh ? (
        <div className={cn("mt-5", lead.className)} style={lead.style}>
          <Opening />
        </div>
      ) : (
        <>
          {objective ? (
            <section
              key={`objective:${objective.title}`}
              className={cn(
                "relative mt-4 rounded-hud border border-accent/35 bg-gradient-to-b from-accent/[.09] to-accent/[.02] px-4 pt-3 pb-3.5 shadow-[inset_0_1px_0_#fcd34d1f,0_0_28px_#fcd34d0d]",
                lead.className
              )}
              style={lead.style}
            >
              <Objective objective={objective} />
            </section>
          ) : (
            <p className={cn("mt-4 text-center font-serif text-xs text-muted-foreground italic", lead.className)} style={lead.style}>
              No charge stands before you yet.
            </p>
          )}

          {facts.length > 0 && (
            <section className="mt-7">
              <Rubric>Chronicle</Rubric>
              <ol>
                {facts.map((fact) => {
                  const r = rise(`fact:${fact.id}`)
                  return (
                    <li key={fact.id} className={cn("group relative flex gap-3 pb-3.5 last:pb-0", r.className)} style={r.style}>
                      {/* The rule runs from under this mark to the next, so it never crosses a mark or trails past the last. */}
                      <span aria-hidden="true" className="absolute top-[23px] bottom-[3px] left-[7.5px] w-px bg-accent/20 group-last:hidden" />
                      <Mark fact={fact} />
                      <div className="min-w-0 flex-1">
                        <p className="font-serif text-xs leading-[1.6] text-soft-foreground">
                          <span className="sr-only">
                            {KIND_NAME[fact.kind]}
                            {TONE_WORDS[fact.tone ?? "plain"]}:{" "}
                          </span>
                          {fact.text}
                        </p>
                        {fact.at && <div className="mt-0.5 font-mono text-4xs text-muted-foreground">{fact.at}</div>}
                      </div>
                    </li>
                  )
                })}
              </ol>
            </section>
          )}
        </>
      )}

      {standings.length > 0 && (
        <section className="mt-7">
          <Rubric>Factions &amp; Standing</Rubric>
          <ul>
            {standings.map((s) => {
              const r = rise(`standing:${s.id}`)
              return (
                <li key={s.id} className={cn("border-t border-foreground/10 py-2.5 first:border-t-0 first:pt-0", r.className)} style={r.style}>
                  <div className="flex items-baseline justify-between gap-3">
                    <span className={cn("min-w-0 truncate font-display text-sm", INK)}>{s.name}</span>
                    <span className="shrink-0 font-sans text-4xs font-medium tracking-label uppercase" style={{ color: FACTION_TIER_TONE[s.tier] }}>
                      {TIER_NAME[s.tier]}
                    </span>
                  </div>
                  <p className="mt-0.5 font-serif text-2xs leading-relaxed text-muted-foreground italic">{s.disposition}</p>
                  <Gauge standing={s} />
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {quests.companions && quests.companions.length > 0 && (
        <section className="mt-7">
          <Rubric>Companions &amp; Approval</Rubric>
          <ul>
            {quests.companions.map((c: QuestCompanionStanding) => {
              const r = rise(`companion:${c.id}`)
              const tier = APPROVAL_TO_TIER[c.band]
              return (
                <li key={c.id} className={cn("border-t border-foreground/10 py-2.5 first:border-t-0 first:pt-0", r.className)} style={r.style}>
                  <div className="flex items-baseline justify-between gap-3">
                    <span className={cn("min-w-0 truncate font-display text-sm", INK)}>
                      {c.name}
                      {c.status !== "active" && (
                        <span className="ml-2 font-sans text-4xs tracking-label text-muted-foreground uppercase">({c.status})</span>
                      )}
                    </span>
                    <span className="shrink-0 font-sans text-4xs font-medium tracking-label uppercase" style={{ color: FACTION_TIER_TONE[tier] }}>
                      {APPROVAL_BAND_NAME[c.band]}
                    </span>
                  </div>
                  <p className="mt-0.5 font-serif text-2xs leading-relaxed text-muted-foreground italic">{c.disposition}</p>
                  <Gauge standing={{ id: c.id, name: c.name, score: c.score, tier, disposition: c.disposition }} />
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {chapters.length > 0 && (
        <section className="mt-7">
          <Rubric className="text-muted-foreground">Earlier Chapters</Rubric>
          <ol className="space-y-2.5">
            {chapters.map((c, i) => {
              const r = rise(`chapter:${c.id}`)
              return (
                <li key={c.id} className={cn("flex gap-3", r.className)} style={r.style}>
                  <span aria-hidden="true" className="w-6 shrink-0 text-right font-serif text-2xs leading-[1.6] tracking-wide text-accent/55">
                    {ROMAN[i] ?? i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="font-display text-xs text-muted-foreground">{c.title}</div>
                    {c.summary && <p className="mt-0.5 font-serif text-2xs leading-relaxed text-muted-foreground/75 italic">{c.summary}</p>}
                  </div>
                </li>
              )
            })}
          </ol>
        </section>
      )}
    </div>
  )
}
