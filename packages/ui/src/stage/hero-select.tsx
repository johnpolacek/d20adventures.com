"use client"

// Choosing who to play. The hero stands on a pedestal in the middle of the screen, their numbers and gear on the left,
// who they are and what they do on the right, and the other heroes along the foot beside the button that sets out.
//
// On a phone, or where the figure cannot be drawn, the same parts run down the page under the hero's portrait.

import type { Highlight } from "@d20/gm-core/sheet/highlights"
import type { PedestalHero } from "@d20/stage/pedestal"
import { type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from "react"
import { Button } from "../button"
import { BowArrow, ChevronLeft, ChevronRight, Eye, Footprints, Heart, ScrollText, Shield, Sparkles, Star, Swords, Zap } from "../pen-icons"
import { Swap } from "../presence"
import { Tip } from "../tooltip"
import { cn, firstWord } from "../utils"
import { BrassRule, Portrait } from "./frame"
import { HeroFigure, type Standing3D } from "./hero-figure"
import { eyebrow, IconButton, panel, Pill, useMedia } from "./hud"

const STAT_ICONS = { health: Heart, armor: Shield, initiative: Zap, speed: Footprints, perception: Eye, magic: Sparkles, proficiency: Star }
const HIGHLIGHT_ICONS = { melee: Swords, ranged: BowArrow, spell: Sparkles, feature: Star }
const HIGHLIGHT_KINDS = { melee: "Melee", ranged: "Ranged", spell: "Spell", feature: "Feature" }
// Lays a tip's trigger over the whole tile it sits in, which must be `relative`.
const overTile = "after:absolute after:inset-0 after:content-['']"

export type SelectStat = { icon: keyof typeof STAT_ICONS; label: string; value: string; tip?: string }
export type SelectHero = {
  id: string
  name: string
  /** What they are, under their name: "Human Ranger". */
  title: string
  portrait?: string
  /** The same picture at the size of a phone's screen. */
  picture?: string
  /** Their 3D figure. A hero with none shows their portrait. */
  figure?: PedestalHero
  about?: string
  stats: SelectStat[]
  abilities: { id: string; name: string; score: number; modifier: number }[]
  gear: { id: string; name: string; note?: string }[]
  highlights: Highlight[]
}

const signed = (n: number) => (n < 0 ? `−${-n}` : `+${n}`)
// Beside each other from here. Below it the page is one column and nothing 3D is loaded.
const WIDE = "(min-width: 1024px)"

function Section({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={className}>
      <h3 className={cn(eyebrow, "mb-2 flex items-center gap-2 text-brass-pale after:h-px after:flex-1 after:brass-rule-start after:opacity-50 after:content-['']")}>{title}</h3>
      {children}
    </section>
  )
}

function SheetPill({ onSheet, className }: { onSheet: () => void; className?: string }) {
  return (
    <Pill className={className} onClick={onSheet}>
      <ScrollText aria-hidden="true" className="mr-1.5 size-3.5" />
      Full Sheet
    </Pill>
  )
}

function Numbers({ hero, onSheet }: { hero: SelectHero; onSheet?: () => void }) {
  return (
    <div className="grid gap-4">
      <div className="flex items-center gap-3 max-lg:hidden">
        <Portrait src={hero.portrait} name={hero.name} className="h-18 w-14.5" initialsClass="text-xl" />
        <div className="min-w-0">
          <p className="font-display text-lg leading-tight text-brass-pale [overflow-wrap:anywhere]">{hero.name}</p>
          {onSheet ? <SheetPill onSheet={onSheet} className="mt-1.5" /> : <p className="mt-1 text-2xs text-soft-foreground">{hero.title}</p>}
        </div>
      </div>
      {hero.stats.length > 0 && (
        <Section title="Stats">
          <dl className="grid grid-cols-2 gap-1.5">
            {hero.stats.map(({ icon, label, value, tip }) => {
              const Icon = STAT_ICONS[icon]
              return (
                <div key={label} className="relative flex items-center gap-1.5 border border-brass/25 bg-black/40 px-1.5 py-1.5 xl:px-2 focus-within:border-accent">
                  <Icon aria-hidden="true" className="size-3.5 shrink-0 text-brass" />
                  <dt className="min-w-0 flex-1 text-3xs leading-tight text-soft-foreground">{label}</dt>
                  <dd className="font-serif text-xs font-semibold whitespace-nowrap tabular-nums text-foreground xl:text-sm">
                    {tip ? (
                      <Tip label={tip}>
                        <span tabIndex={0} className={cn(overTile, "outline-none")}>
                          {value}
                        </span>
                      </Tip>
                    ) : (
                      value
                    )}
                  </dd>
                </div>
              )
            })}
          </dl>
        </Section>
      )}
      <Section title="Abilities">
        <dl className="grid grid-cols-6 gap-1">
          {hero.abilities.map((ability) => (
            <div key={ability.id} className="relative flex flex-col items-center border border-brass/25 bg-black/40 py-1.5">
              <dt className="text-4xs font-medium tracking-wide text-brass uppercase">
                <Tip label={ability.name}>
                  <span aria-hidden="true" className={overTile}>
                    {ability.id}
                  </span>
                </Tip>
                <span className="sr-only">{ability.name}</span>
              </dt>
              <dd className="flex flex-col items-center">
                <span className="font-serif text-base leading-tight font-semibold tabular-nums text-foreground">{signed(ability.modifier)}</span>
                <span className="text-4xs tabular-nums text-muted-foreground">{ability.score}</span>
              </dd>
            </div>
          ))}
        </dl>
      </Section>
      {hero.gear.length > 0 && (
        <Section title="Gear">
          <ul className="grid gap-1">
            {hero.gear.map((item) => (
              <li key={item.id} className="flex items-baseline justify-between gap-3 border-b border-brass/15 pb-1 last:border-0 last:pb-0">
                <span className="font-serif text-xs text-foreground">{item.name}</span>
                {item.note && <span className="text-right text-3xs tabular-nums text-muted-foreground">{item.note}</span>}
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  )
}

function Story({ hero, onSheet }: { hero: SelectHero; onSheet?: () => void }) {
  const [picked, setPicked] = useState(0)
  const shown = hero.highlights[picked] ?? hero.highlights[0]
  return (
    <div className="grid gap-4 lg:gap-3">
      <div className="text-center">
        <h2 className="font-display text-2xl leading-tight text-foreground [overflow-wrap:anywhere]">{hero.name}</h2>
        <p className={cn(eyebrow, "mt-1.5")}>{hero.title}</p>
        <BrassRule className="mt-3" />
      </div>
      {hero.about && <p className="line-clamp-4 font-serif lg:line-clamp-3 text-xs leading-relaxed text-soft-foreground">{hero.about}</p>}
      {shown && (
        <Section title="What They Do">
          <div className="grid grid-cols-2 gap-1.5">
            {hero.highlights.map((one, i) => {
              const Icon = HIGHLIGHT_ICONS[one.kind]
              return (
                <Tip key={`${one.kind}:${one.id}`} label={[one.tag, ...one.facts.slice(0, 2).map((fact) => `${fact.label} ${fact.value}`)].join(" · ")} side="left">
                  <Button
                    variant="plain"
                    type="button"
                    aria-pressed={one === shown}
                    onClick={() => setPicked(i)}
                    className={cn(
                      "group flex min-h-11 items-center gap-1.5 rounded-hud border px-1.5 py-1 text-left leading-tight transition-colors duration-150 ease-snap focus-visible:outline-2 focus-visible:outline-accent",
                      one === shown ? "border-primary-300 bg-primary/35 text-white" : "border-brass/25 bg-black/40 text-foreground hover:border-accent"
                    )}
                  >
                    <Icon aria-hidden="true" className={cn("size-4 shrink-0", one === shown ? "text-white" : "text-brass")} />
                    <span className="min-w-0">
                      <span className="block text-2xs [overflow-wrap:anywhere]">{one.name}</span>
                      <span className={cn("mt-0.5 block text-4xs", one === shown ? "text-primary-50" : "text-muted-foreground")}>{HIGHLIGHT_KINDS[one.kind]}</span>
                    </span>
                  </Button>
                </Tip>
              )
            })}
          </div>
          {/* Tall enough for the longest, so choosing another moves nothing under it. */}
          <div aria-live="polite" className="mt-2 rounded-hud border border-brass/25 bg-black/40 px-3 py-2.5 lg:min-h-38">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
              <p className="font-display text-base leading-tight text-brass-pale">{shown.name}</p>
              <p className="text-3xs text-muted-foreground">{shown.tag}</p>
            </div>
            {shown.facts.length > 0 && (
              <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-2xs">
                {shown.facts.map((fact) => (
                  <div key={fact.label} className="contents">
                    <dt className="text-muted-foreground">{fact.label}</dt>
                    <dd className="font-semibold tabular-nums text-foreground">{fact.value}</dd>
                  </div>
                ))}
              </dl>
            )}
            {shown.about && <p className="mt-2 font-serif text-2xs leading-relaxed text-soft-foreground">{shown.about}</p>}
          </div>
        </Section>
      )}
      {onSheet && (
        <SheetPill onSheet={onSheet} className="justify-self-center lg:hidden" />
      )}
      {/* On a short screen the card scrolls, and its foot says so. */}
      <div aria-hidden="true" className="pointer-events-none sticky bottom-0 -mt-3 -mb-4 hidden h-4 bg-gradient-to-t from-black to-transparent lg:block" />
    </div>
  )
}

export function HeroSelect({
  title,
  heroes,
  chosen,
  onChoose,
  onConfirm,
  onSheet,
  busy = false,
  note,
  back,
  backdrop,
  className,
}: {
  title: string
  heroes: readonly SelectHero[]
  /** The id of the hero on the pedestal. */
  chosen: string
  onChoose: (id: string) => void
  onConfirm: (id: string) => void
  /** Opens the hero's whole character sheet. */
  onSheet?: (id: string) => void
  busy?: boolean
  /** A line by the button: what pressing it does. */
  note?: string
  /** A way back, at the foot of the page. */
  back?: ReactNode
  /** The address of a picture of the place, shown dark and out of focus behind the hero. */
  backdrop?: string
  className?: string
}) {
  const wide = useMedia(WIDE)
  const [standing, setStanding] = useState<Standing3D>("coming")
  const rail = useRef<HTMLDivElement>(null)
  const at = Math.max(0, heroes.findIndex((hero) => hero.id === chosen))
  const hero = heroes[at]
  useEffect(() => {
    if (!wide) setStanding("coming")
  }, [wide])
  // With no figure to wait for, the portrait is there from the start.
  const has3D = heroes.some((one) => one.figure)
  if (!hero) return null

  const step = (by: number) => {
    const next = (at + by + heroes.length) % heroes.length
    onChoose(heroes[next].id)
    return next
  }
  const onKeyDown = (e: KeyboardEvent) => {
    const by = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0
    if (!by) return
    e.preventDefault()
    rail.current?.querySelectorAll<HTMLElement>("[data-hero]")[step(by)]?.focus()
  }
  const card = cn(panel, "pointer-events-auto overflow-y-auto overscroll-contain px-4 py-4 lg:max-h-full")

  return (
    <section aria-label="Choose Your Hero" className={cn("relative isolate overflow-clip bg-black", className)}>
      {backdrop && <img src={backdrop} alt="" className="absolute inset-0 -z-20 h-full w-full scale-110 object-cover blur-[10px] brightness-[.42] saturate-[.85]" />}
      <div aria-hidden="true" className="absolute inset-0 -z-20 bg-[radial-gradient(ellipse_62%_70%_at_50%_42%,transparent,#000b_70%,#000),linear-gradient(transparent_60%,#000c)]" />
      {wide && has3D && (
        <HeroFigure
          hero={hero.figure}
          others={heroes.flatMap((other) => (other !== hero && other.figure ? [other.figure] : []))}
          name={hero.name}
          onStanding={setStanding}
          className="absolute inset-0 -z-10"
        />
      )}

      <div className="pointer-events-none mx-auto flex max-w-[1800px] flex-col gap-5 px-4 pt-20 lg:grid lg:h-svh lg:min-h-[40rem] lg:grid-cols-[clamp(16rem,23vw,20rem)_minmax(0,1fr)_clamp(16rem,23vw,20rem)] lg:grid-rows-[auto_minmax(0,1fr)_auto] lg:gap-x-4 lg:gap-y-4 lg:px-4 lg:pb-6 xl:gap-x-10 xl:px-8">
        <header className="text-center lg:col-start-2 lg:row-start-1">
          <p className={eyebrow}>Choose Your Hero</p>
          <h1 className="mt-1 font-display text-2xl leading-tight text-foreground [text-shadow:0_2px_12px_#000] sm:text-3xl lg:text-2xl xl:text-3xl">{title}</h1>
          <BrassRule className="mx-auto mt-2 max-w-72" />
        </header>

        {/* The portrait stands in for the figure on a phone, on any screen the figure cannot be drawn on, and while a slow one is still coming. */}
        <div className={cn("flex items-center justify-center lg:col-start-2 lg:row-start-2", has3D && standing === "there" && "lg:opacity-0", has3D && standing === "coming" && "lg:transition-opacity lg:delay-1500 lg:duration-500 lg:starting:opacity-0")}>
          <Swap id={hero.id} className="flex h-full items-center justify-center">
            <Portrait
              src={hero.picture ?? hero.portrait}
              name={hero.name}
              lit
              className="aspect-[4/5] w-[min(16rem,70vw)] lg:h-[min(30rem,100%)] lg:w-auto lg:max-w-full"
              initialsClass="text-6xl"
            />
          </Swap>
        </div>

        {/* Before the panels, so a phone shows every hero before the first one's numbers. */}
        <div className="pointer-events-auto relative flex min-w-0 items-center justify-center gap-2 lg:col-start-2 lg:row-start-3">
          {/* The dark the names are read against, over the candlelit floor. */}
          <div aria-hidden="true" className="pointer-events-none absolute -inset-x-6 -bottom-6 -z-10 hidden h-3/4 bg-gradient-to-t from-black/85 to-transparent [mask-image:linear-gradient(90deg,transparent,#000_20%,#000_80%,transparent)] lg:block" />
          {heroes.length > 1 && (
            <>
              <div className="hidden xl:block">
                <IconButton label="Previous Hero" onClick={() => step(-1)}>
                  <ChevronLeft aria-hidden="true" />
                </IconButton>
              </div>
              <div ref={rail} role="group" aria-label="Heroes" onKeyDown={onKeyDown} className="flex min-w-0 items-end gap-2 overflow-x-auto px-1 pt-2 pb-1 sm:gap-2">
                {heroes.map((one) => (
                  <Button
                    key={one.id}
                    data-hero={one.id}
                    variant="plain"
                    type="button"
                    aria-pressed={one === hero}
                    aria-label={`${one.name}, ${one.title}`}
                    onClick={() => onChoose(one.id)}
                    className="group flex shrink-0 flex-col items-center gap-1.5 rounded-hud p-1 focus-visible:outline-2 focus-visible:outline-accent"
                  >
                    {/* Each stands on a small table of their own, and the chosen one's is lit like the one above. */}
                    <span className="relative block px-2 pb-2">
                      <span
                        aria-hidden="true"
                        className={cn(
                          "absolute inset-x-0 bottom-0 h-5 rounded-[50%] border bg-umber transition-[border-color,box-shadow] duration-150 ease-snap",
                          one === hero
                            ? "border-accent shadow-[inset_0_0_0_2px_var(--color-umber),inset_0_0_0_3px_var(--color-brass),0_0_16px_rgb(252_211_77/0.45)]"
                            : "border-brass/40 group-hover:border-brass"
                        )}
                      />
                      <Portrait
                        src={one.portrait}
                        name={one.name}
                        lit={one === hero}
                        className={cn("h-20 w-16 transition-[filter] duration-150", one !== hero && "brightness-[.7] group-hover:brightness-95")}
                        initialsClass="text-xl"
                      />
                    </span>
                    <span className={cn("font-display text-2xs", one === hero ? "text-accent" : "text-soft-foreground")}>{firstWord(one.name)}</span>
                  </Button>
                ))}
              </div>
              <div className="hidden xl:block">
                <IconButton label="Next Hero" onClick={() => step(1)}>
                  <ChevronRight aria-hidden="true" />
                </IconButton>
              </div>
            </>
          )}
        </div>

        <div className="flex min-h-0 flex-col lg:col-start-3 lg:row-span-2 lg:row-start-1 lg:justify-center">
          <div className={card}>
            <Swap id={hero.id} initial={false}>
              <Story hero={hero} onSheet={onSheet && (() => onSheet(hero.id))} />
            </Swap>
          </div>
        </div>
        <div className="flex min-h-0 flex-col lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:justify-center">
          <div className={card}>
            <Swap id={hero.id} initial={false}>
              <Numbers hero={hero} onSheet={onSheet && (() => onSheet(hero.id))} />
            </Swap>
          </div>
        </div>

        <div className="pointer-events-auto flex items-end justify-center max-lg:order-last max-lg:pb-4 lg:col-start-1 lg:row-start-3 lg:justify-start lg:pb-2">{back}</div>
        <div className="pointer-events-auto sticky bottom-0 z-10 -mx-4 flex flex-col items-center justify-end gap-2 bg-gradient-to-t from-black via-black/90 to-transparent px-4 pt-6 pb-[max(1rem,env(safe-area-inset-bottom))] text-center lg:static lg:col-start-3 lg:row-start-3 lg:mx-0 lg:bg-none lg:p-0 lg:pb-2 xl:-mx-5">
          <Button variant="epic" type="button" loading={busy} disabled={busy} onClick={() => onConfirm(hero.id)} className="max-w-full">
            Set out as {firstWord(hero.name)}
          </Button>
          {note && <p className="text-2xs text-balance text-soft-foreground">{note}</p>}
        </div>
      </div>
    </section>
  )
}
