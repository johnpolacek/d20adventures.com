"use client"

// A creature examined, as in Baldur's Gate 3: the plate that answers "what am I looking at, and can I hit it?". Under
// the name, how they stand: a hero's hit points on a bar, an NPC's wound word and never a number. Their Armor Class
// sits on a shield at the portrait's corner. Then the odds of the hero looking: a percent, what is rolled against
// what, and a rule of the d20's twenty faces with the ones that land lit. Then what the creature shrugs off, and what
// afflicts it, each condition with its rule a hover away. The sheet behind it is one button further.
//
// The numbers are the engine's own (@d20/gm-core/sheet/examine). This file only lays them out.

import type { Examine, ExamineMark, ExamineOdds } from "@d20/gm-core/sheet/examine"
import type { NpcAttitude } from "@d20/gm-core/story/world-state"
import type { ReactNode } from "react"
import { ScrollText, Shield, ShieldAlert, ShieldCheck, Sparkles, Swords } from "../pen-icons"
import { Swap } from "../presence"
import { Tip } from "../tooltip"
import { cn, entrance, type MotionProps } from "../utils"
import { useRef } from "react"
import { ArmorBadge, BrassRule, HealthBar, healthOf, PanelClose, Portrait, useOutsideDismiss } from "./frame"
import { eyebrow, panel, Pill } from "./hud"
import { DeathSaveMarks } from "./roll-parts"
import { ROLL_CRITICAL, ROLL_FAILURE, ROLL_SUCCESS } from "./roll-tones"
import { type Standing, standingWords, WOUND_TONE } from "./standing"

export interface ExamineInfo extends Examine {
  id: string
  name: string
  /** Said under the name where the rules name no kind of creature: a hero's "Human Ranger". */
  role?: string
  portrait?: string
  npc?: boolean
  /** Left out where the game has none, and for a hero whose sheet is not read yet. */
  standing?: Standing
  attitude?: NpcAttitude
  /** Whose odds these are: "Thalbern". */
  viewer?: string
}

const signed = (n: number) => (n < 0 ? `−${-n}` : `+${n}`)

// Likely, even, or a long shot, in the colours a roll's verdict uses.
const oddsTone = (percent: number) => (percent >= 65 ? ROLL_SUCCESS : percent >= 35 ? ROLL_CRITICAL : ROLL_FAILURE)

const ATTITUDE_TONE: Record<NpcAttitude, string> = {
  helpful: ROLL_SUCCESS,
  friendly: ROLL_SUCCESS,
  indifferent: "var(--color-muted-foreground)",
  unfriendly: ROLL_FAILURE,
  hostile: ROLL_FAILURE,
}

// How an NPC's wound word reads at a glance: three marks, one lost with each step down. It says no more than the word.
const WOUND_MARKS = { Unhurt: 3, Hurt: 2, Bloodied: 1 } as const

function StandingLine({ standing: s, attitude }: { standing?: Standing; attitude?: NpcAttitude }) {
  const mood = attitude && attitude !== "indifferent" && (
    <span className="rounded-hud border px-1.5 py-px font-display text-4xs font-bold tracking-wide uppercase" style={{ color: ATTITUDE_TONE[attitude], borderColor: `color-mix(in srgb, ${ATTITUDE_TONE[attitude]} 55%, transparent)` }}>
      {attitude}
    </span>
  )
  if (!s) return mood ? <div className="mt-2 flex items-center gap-2">{mood}</div> : null
  if (s.kind === "hero") {
    return (
      <div className="mt-2">
        <div className="flex items-baseline gap-1.5">
          <span className="font-serif text-base font-semibold tabular-nums leading-none text-foreground">{s.hitPoints}</span>
          <span className="font-serif text-xs tabular-nums text-muted-foreground">/ {s.maximum}</span>
          <span className={cn(eyebrow, "text-muted-foreground")}>Hit Points</span>
          {s.temporary ? <span className="ml-auto font-serif text-xs tabular-nums text-accent-soft">+{s.temporary} Temporary</span> : null}
        </div>
        <HealthBar health={healthOf(s)} className="mt-1.5" />
      </div>
    )
  }
  const word = standingWords(s).split(",")[0]
  const tone = s.kind === "wound" ? WOUND_TONE[s.word] : s.kind === "stable" ? ROLL_SUCCESS : WOUND_TONE.Dead
  const marks = s.kind === "wound" ? WOUND_MARKS[s.word] : 0
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
      {(s.kind === "wound" || s.kind === "dead") && (
        <span className="inline-flex items-center gap-1">
          {[0, 1, 2].map((i) => (
            <span key={i} className="inline-block h-2 w-2 rotate-45 border" style={{ borderColor: tone, backgroundColor: i < marks ? tone : "transparent", boxShadow: i < marks ? `0 0 6px ${tone}66` : undefined }} />
          ))}
        </span>
      )}
      <span className="font-display text-sm font-bold tracking-wide uppercase leading-none" style={{ color: tone, textShadow: `0 0 12px ${tone}55` }}>
        {word}
      </span>
      {s.kind === "dying" && <DeathSaveMarks saves={s} compact />}
      {mood}
    </div>
  )
}

/**
 * The d20's twenty faces as a rule, the ones that land lit. For an attack they are the attacker's faces that hit, a
 * Critical Hit's in gold, and the 1 that never does. For a save they are the target's faces that fail.
 */
function FaceRule({ odds, tone }: { odds: ExamineOdds; tone: string }) {
  const needs = odds.needs ?? 21
  const attack = odds.kind === "attack"
  const critFrom = odds.criticalFrom ?? 20
  const lands = (face: number) => (attack ? face >= needs : face < needs)
  // The faces that hit only when a spell's dice fall well (Bless) are half lit.
  const may = (face: number) => attack && odds.mayFrom !== undefined && face >= odds.mayFrom && face < needs
  const marked = attack ? needs : needs - 1
  return (
    <div aria-hidden="true" className="mt-2.5">
      <div className="flex items-end justify-between">
        {Array.from({ length: 20 }, (_, i) => {
          const face = i + 1
          const lit = lands(face)
          const half = may(face)
          const crit = attack && lit && face >= critFrom
          return (
            <span
              key={face}
              className={cn("w-[3px] rounded-[1px]", crit ? "h-4" : lit ? "h-3" : half ? "h-2.5" : "h-2")}
              style={{
                backgroundColor: crit ? ROLL_CRITICAL : lit ? tone : half ? `color-mix(in srgb, ${tone} 45%, transparent)` : "color-mix(in srgb, var(--color-foreground) 16%, transparent)",
                boxShadow: crit ? `0 0 6px ${ROLL_CRITICAL}99` : undefined,
              }}
            />
          )
        })}
      </div>
      <div className="relative mt-1 h-3 font-mono text-4xs leading-none text-muted-foreground">
        <span className="absolute left-0">1</span>
        {marked > 2 && marked < 19 && (
          <span className="absolute -translate-x-1/2 text-foreground" style={{ left: `${((marked - 0.5) / 20) * 100}%` }}>
            {marked}
          </span>
        )}
        <span className="absolute right-0">20</span>
      </div>
    </div>
  )
}

const MODE_WORD = { advantage: "Advantage", disadvantage: "Disadvantage" } as const

// What is rolled against what, in the engine's own terms.
function mathOf(odds: ExamineOdds): string {
  if (odds.against === undefined) return ""
  if (odds.kind === "save") return `${odds.ability ?? "Save"} Save${odds.bonus === undefined ? "" : ` ${signed(odds.bonus)}`} vs DC ${odds.against}`
  return `${odds.bonus === undefined ? "" : `${signed(odds.bonus)} `}${odds.adds?.length ? `With ${odds.adds.join(", ")} ` : ""}vs AC ${odds.against}`
}
const needsOf = (odds: ExamineOdds): string =>
  odds.needs === undefined ? "" : odds.kind === "save" ? (odds.needs > 20 ? "Cannot Save" : odds.needs <= 1 ? "Always Saves" : `Saves On ${odds.needs}+`) : `Hits On ${odds.needs}+${odds.mayFrom === undefined ? "" : `, Sometimes ${odds.mayFrom}+`}`

function oddsSpeech(odds: ExamineOdds): string {
  if (odds.percent === undefined) return `${odds.name}: ${odds.barred ?? "No odds"}`
  const mode = odds.mode && odds.mode !== "normal" ? `, with ${MODE_WORD[odds.mode]}${odds.reasons?.length ? ` from ${odds.reasons.join(", ")}` : ""}` : ""
  return `${odds.name}: ${odds.percent} percent${odds.barred ? `, ${odds.barred}` : ""}, ${mathOf(odds)}${mode}`
}

function PrimaryOdds({ odds }: { odds: ExamineOdds }) {
  const Icon = odds.kind === "save" ? Sparkles : Swords
  const tone = odds.percent === undefined ? ROLL_FAILURE : oddsTone(odds.percent)
  const mode = odds.mode && odds.mode !== "normal" ? odds.mode : undefined
  // Reasons with no mode left are an Advantage and a Disadvantage that cancel. Cover is a reason of another kind.
  const cancelled = !mode && !odds.barred && (odds.reasons?.filter((reason) => !reason.endsWith("Cover")).length ?? 0) > 1
  const parts = odds.bonusParts?.map((part) => `${part.from} ${signed(part.value)}`).join(" · ")
  return (
    <div aria-hidden="true">
      <div className="flex items-center gap-3.5">
        {/* A fixed width, so 5% and 100% sit on the same line as each other. */}
        <div className={cn("w-[92px] shrink-0 font-display leading-none tabular-nums", odds.barred && "opacity-45")} style={{ color: tone, textShadow: `0 0 18px ${tone}40` }}>
          {odds.percent === undefined ? (
            <span className="text-4xl">—</span>
          ) : (
            <>
              <span className="text-4xl font-bold">{odds.percent}</span>
              <span className="ml-0.5 text-lg">%</span>
            </>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <Icon aria-hidden="true" className="size-3.5 shrink-0 text-accent" />
            <span className="truncate font-serif text-sm font-semibold text-foreground">{odds.name}</span>
          </div>
          <Tip label={parts}>
            <div className="mt-0.5 font-mono text-3xs text-soft-foreground">{mathOf(odds) || "No Roll From Here"}</div>
          </Tip>
          <div className="flex flex-wrap gap-x-2.5 font-mono text-4xs text-muted-foreground">
            <span>{needsOf(odds)}</span>
            {odds.kind === "attack" && odds.critical !== undefined && <span style={{ color: ROLL_CRITICAL }}>Critical {odds.critical}%</span>}
          </div>
        </div>
      </div>
      {(mode || odds.barred || odds.reasons?.length) && (
        <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1">
          {odds.barred && (
            <span className="rounded-hud border border-roll-failure/60 px-1.5 py-px font-display text-4xs font-bold tracking-wide text-roll-failure uppercase">{odds.barred}</span>
          )}
          {mode && (
            <span
              className={cn("rounded-hud border px-1.5 py-px font-display text-4xs font-bold tracking-wide uppercase", mode === "advantage" ? "border-roll-success/60 text-roll-success" : "border-roll-failure/60 text-roll-failure")}
            >
              {MODE_WORD[mode]}
            </span>
          )}
          {cancelled && <span className="rounded-hud border border-foreground/30 px-1.5 py-px font-display text-4xs font-bold tracking-wide text-soft-foreground uppercase">Cancel Out</span>}
          {odds.reasons?.length ? <span className="font-serif text-xs text-foreground italic">{odds.reasons.join(" · ")}</span> : null}
        </div>
      )}
      {odds.percent !== undefined && <FaceRule odds={odds} tone={tone} />}
    </div>
  )
}

function OtherOdds({ odds }: { odds: ExamineOdds }) {
  const Icon = odds.kind === "save" ? Sparkles : Swords
  return (
    <div aria-hidden="true" className="mt-2.5 flex items-baseline gap-2 border-t border-brass/15 pt-2">
      <Icon aria-hidden="true" className="size-3 shrink-0 self-center text-muted-foreground" />
      <span className="truncate font-serif text-xs text-foreground">{odds.name}</span>
      <span className="truncate font-mono text-4xs text-muted-foreground">{odds.barred ?? mathOf(odds)}</span>
      <span className={cn("ml-auto shrink-0 font-display text-sm font-bold tabular-nums", odds.barred && "opacity-45")} style={{ color: odds.percent === undefined ? ROLL_FAILURE : oddsTone(odds.percent) }}>
        {odds.percent === undefined ? "—" : `${odds.percent}%`}
      </span>
    </div>
  )
}

const DEFENSES = [
  { key: "immunities", label: "Immune", rule: "Takes no damage of this type.", Icon: ShieldCheck, tone: "text-roll-success" },
  { key: "resistances", label: "Resistant", rule: "Takes half damage of this type, rounded down.", Icon: Shield, tone: "text-accent" },
  { key: "vulnerabilities", label: "Vulnerable", rule: "Takes double damage of this type.", Icon: ShieldAlert, tone: "text-roll-failure" },
] as const

function Defenses({ info }: { info: Examine }) {
  const rows = DEFENSES.filter((row) => info[row.key].length)
  if (!rows.length) return <p className="font-serif text-xs text-muted-foreground italic">No Resistances, Immunities or Vulnerabilities.</p>
  return (
    <dl className="space-y-1.5">
      {rows.map(({ key, label, rule, Icon, tone }) => (
        <div key={key} className="flex items-center gap-2">
          <Tip label={rule}>
            <dt tabIndex={0} className={cn("flex w-[104px] shrink-0 items-center gap-1.5 font-sans text-4xs font-medium tracking-label uppercase outline-none focus-visible:underline", tone)}>
              <Icon aria-hidden="true" className="size-3.5 shrink-0" />
              {label}
            </dt>
          </Tip>
          <dd className="font-serif text-xs leading-snug text-foreground">{info[key].join(", ")}</dd>
        </div>
      ))}
    </dl>
  )
}

// A condition is a rule with teeth, in the failure tone. What a turn's action left is quieter, and a lasting spell is the brand's purple.
const MARK_TONE: Record<ExamineMark["kind"], string> = {
  condition: "border-roll-failure/55 text-roll-failure",
  effect: "border-foreground/30 text-soft-foreground",
  spell: "border-primary-300/60 text-primary-100",
}

function Marks({ marks }: { marks: readonly ExamineMark[] }) {
  if (!marks.length) return <p className="font-serif text-xs text-muted-foreground italic">No Conditions.</p>
  return (
    <ul className="flex flex-wrap gap-1.5">
      {marks.map((mark) => (
        <li key={`${mark.kind}:${mark.id}`}>
          <Tip
            label={
              mark.rule?.length ? (
                <span className="block space-y-1 py-0.5 text-left">
                  {mark.rule.map((line) => (
                    <span key={line} className="block">
                      {line}
                    </span>
                  ))}
                </span>
              ) : mark.kind === "spell" ? (
                "A spell that lasts on them."
              ) : mark.kind === "effect" ? (
                "Left by an action this turn."
              ) : undefined
            }
          >
            <span
              tabIndex={0}
              className={cn("inline-block cursor-help rounded-hud border bg-black/30 px-2 py-0.5 font-display text-4xs font-bold tracking-wide uppercase outline-none focus-visible:border-accent", MARK_TONE[mark.kind])}
            >
              {mark.name}
            </span>
          </Tip>
        </li>
      ))}
    </ul>
  )
}

function Section({ label, aside, children }: { label: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="mt-3.5">
      <BrassRule gem={false} className="mb-3" />
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h3 className={eyebrow}>{label}</h3>
        {aside}
      </div>
      {children}
    </section>
  )
}

export function ExamineCard({
  info,
  compact = false,
  docked = true,
  onClose,
  onSheet,
  className,
  style,
  onAnimationEnd,
}: MotionProps & {
  info: ExamineInfo
  compact?: boolean
  /** False sets the plate in the page's flow, for a page that is not the stage. */
  docked?: boolean
  onClose?: () => void
  /** Opens the character's card: their sheet, gear and what is known of them. */
  onSheet?: () => void
}) {
  const kind = info.creature ?? info.role
  const [first, ...rest] = info.odds
  const speech = [
    `${info.name}${kind ? `, ${kind}` : ""}`,
    info.standing ? standingWords(info.standing) : "",
    info.armorClass !== undefined && info.standing?.kind !== "hero" ? `Armor Class ${info.armorClass}` : "",
    info.attitude && info.attitude !== "indifferent" ? `Attitude ${info.attitude}` : "",
    info.feet !== undefined ? `${info.feet} feet away` : "",
    ...info.odds.map(oddsSpeech),
    info.immunities.length ? `Immune to ${info.immunities.join(", ")}` : "",
    info.resistances.length ? `Resistant to ${info.resistances.join(", ")}` : "",
    info.vulnerabilities.length ? `Vulnerable to ${info.vulnerabilities.join(", ")}` : "",
    info.marks.length ? `Conditions: ${info.marks.map((mark) => mark.name).join(", ")}` : "",
  ]
    .filter(Boolean)
    .join(". ")
  const cardRef = useRef<HTMLElement>(null)
  useOutsideDismiss(cardRef, onClose, { enabled: docked && Boolean(onClose) })
  return (
    <section
      ref={cardRef}
      aria-label={`Examine ${info.name}`}
      className={cn(
        panel,
        "rounded-hud px-5 pt-4 pb-4",
        docked
          ? cn("absolute z-panel overflow-y-auto", compact ? "top-12 right-3 bottom-12 w-[min(318px,55vw)]" : "top-24 right-10 max-h-[calc(100%-230px)] w-[min(318px,calc(100vw-1.5rem))]")
          : "relative w-full max-w-[318px]",
        entrance("enter-right", className)
      )}
      style={style}
      onAnimationEnd={onAnimationEnd}
    >
      {onClose && <PanelClose label="Close" onClick={onClose} />}
      {/* Another creature's plate takes this one's place. */}
      <Swap id={info.id}>
        <span className="sr-only">{speech}.</span>
        <header className="flex gap-3.5">
          <div className="relative shrink-0 self-start">
            <Portrait src={info.portrait} name={info.name} foe={info.npc} dead={info.standing?.kind === "dead"} className="h-[84px] w-[66px]" initialsClass="text-xl" />
            {info.armorClass !== undefined && (
              <Tip label={`Armor Class ${info.armorClass}${info.armorFrom ? ` · ${info.armorFrom}` : ""}`}>
                <span tabIndex={0} aria-label={`Armor Class ${info.armorClass}`} className="absolute -bottom-2.5 -left-2.5 outline-none">
                  <ArmorBadge value={info.armorClass} />
                </span>
              </Tip>
            )}
          </div>
          <div className="min-w-0 flex-1 pt-0.5 pr-3" aria-hidden="true">
            <div className={cn(eyebrow, "truncate")}>{kind ?? "Creature"}</div>
            <h2 className="mt-1 font-display text-lg leading-[1.15] font-normal text-foreground [overflow-wrap:anywhere]">{info.name}</h2>
            <StandingLine standing={info.standing} attitude={info.attitude} />
          </div>
        </header>

        {first && (
          <Section
            label="Hit Odds"
            aside={
              <span className="truncate font-sans text-4xs tracking-label text-muted-foreground uppercase">
                {info.viewer}
                {info.viewer && info.feet !== undefined ? " · " : ""}
                {info.feet !== undefined ? `${info.feet} ft` : ""}
              </span>
            }
          >
            <PrimaryOdds odds={first} />
            {rest.map((odds) => (
              <OtherOdds key={`${odds.kind}:${odds.name}`} odds={odds} />
            ))}
          </Section>
        )}

        <Section label="Defenses">
          <Defenses info={info} />
        </Section>

        <Section label="Conditions">
          <Marks marks={info.marks} />
        </Section>

        {onSheet && (
          <div className="mt-4 flex justify-end">
            <Pill onClick={onSheet}>
              <ScrollText aria-hidden="true" className="mr-1.5 size-3.5" />
              Open Sheet
            </Pill>
          </div>
        )}
      </Swap>
    </section>
  )
}
