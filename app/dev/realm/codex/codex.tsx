"use client"

// The Realm of Myr as an in-game codex: a short hero, four tabs, and a list beside an open entry. Every tab and entry
// has its own address. Moving between them is pushState, which Next folds into its router, so the back button works
// and nothing is fetched again.

import { buttonClassName, buttonStyle } from "@d20/ui/button"
import Image from "@d20/ui/native-image"
import { dropCap, textShadow, textShadowSpread } from "@d20/ui/typography/styles"
import { cn } from "@d20/ui/utils"
import { BookOpen, ChevronLeft, ChevronRight, Hammer, Map as MapIcon, Shield, Sparkles, Users } from "@d20/ui/pen-icons"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { type CSSProperties, type KeyboardEvent, type MouseEvent, type ReactNode, useEffect, useRef, useState } from "react"
import { href, type Tab, viewFromPathname } from "./routes"

export type Art = { src: string; srcSet?: string; sizes?: string; thumb: string }
export type CodexEntry = {
  slug: string
  name: string
  image: Art
  description: string
  history?: string
  inhabitants?: string
  /** A place's factions, by slug. */
  related: string[]
  /** A faction's place, by slug. */
  seat?: string
}
export type CodexPeople = { slug: string; name: string; species: string[]; summary: string; home?: string }
export type CodexData = {
  name: string
  hero: { src: string; srcSet?: string; sizes?: string }
  description: string
  technology: string
  magic: string
  places: CodexEntry[]
  factions: CodexEntry[]
  peoples: CodexPeople[]
}

const TAB_LABELS: Record<Tab, { label: string; icon: typeof MapIcon }> = {
  overview: { label: "Overview", icon: BookOpen },
  places: { label: "Places", icon: MapIcon },
  peoples: { label: "Peoples", icon: Users },
  factions: { label: "Factions", icon: Shield },
}

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV"]
const roman = (n: number) => ROMAN[n - 1] ?? String(n)
const paragraphs = (text: string) => text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)
const firstSentence = (text: string) => text.split(/(?<=[.!?])\s/)[0]
const stagger = (i: number) => ({ "--i": i }) as CSSProperties

// ——— Navigation ———

// The site keys its page transition on the address (components/layout/page-transition.tsx), so the codex mounts
// afresh on every move. These carry what was on screen across that, so the parts that stayed put do not play their
// entrance again and the list keeps its focus.
let lastTab: Tab | null = null
let pendingFocus: string | null = null
let pendingScroll = false

/** Brings the tab bar up under the site header when the reader is below it, or always on a phone. */
function scrollToCodex(always: boolean) {
  // Measured from the hero above it, since the bar itself is sticky and reads as already there once stuck.
  const hero = document.getElementById("codex")?.previousElementSibling
  const top = document.querySelector<HTMLElement>("[data-site-header]")?.offsetHeight ?? 0
  if (!hero) return
  const y = hero.getBoundingClientRect().bottom + window.scrollY - top
  if (always || window.scrollY > y || window.matchMedia("(max-width: 1023px)").matches) window.scrollTo({ top: y, behavior: "instant" })
}
/** An entrance class, or none when the part was already on screen. */
const enter = (fresh: boolean, cls: string) => (fresh ? cls : "")

function useGo() {
  return (to: string, scrollTo?: "codex") => {
    if (to === window.location.pathname) return
    // The scroll waits for the codex to mount again at the new address.
    pendingScroll = scrollTo === "codex"
    window.history.pushState(null, "", to)
  }
}

/** A real link that moves within the codex without a page load. A modified click opens it as any link would. */
function CodexLink({ to, className, children, style, current, onKeyDown, ...rest }: { to: string; className?: string; children: ReactNode; style?: CSSProperties; current?: boolean; onKeyDown?: (e: KeyboardEvent<HTMLAnchorElement>) => void; "data-entry"?: string }) {
  const go = useGo()
  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
    e.preventDefault()
    // Safari leaves a clicked link unfocused, and the list's arrow keys start from the focused entry.
    pendingFocus = e.currentTarget.getAttribute("data-entry")
    go(to, "codex")
  }
  return (
    <a href={to} onClick={onClick} onKeyDown={onKeyDown} className={className} style={style} aria-current={current ? "page" : undefined} {...rest}>
      {children}
    </a>
  )
}

// ——— The page ———

export function Codex({ data }: { data: CodexData }) {
  const view = viewFromPathname(usePathname())
  const root = useRef<HTMLDivElement>(null)

  // The tab bar sticks under the site's fixed header, whose height changes with the screen.
  useEffect(() => {
    const header = document.querySelector<HTMLElement>("[data-site-header]")
    if (!header || !root.current) return
    const set = () => root.current?.style.setProperty("--cx-top", `${header.offsetHeight}px`)
    set()
    const observer = new ResizeObserver(set)
    observer.observe(header)
    return () => observer.disconnect()
  }, [])

  // What was showing before this mount. Null on a page load, on the server and on the hydration that follows it alike.
  const [before] = useState(() => (typeof window === "undefined" ? null : lastTab))
  const fresh = before !== view.tab
  useEffect(() => {
    lastTab = view.tab
    if (pendingScroll) scrollToCodex(false)
    pendingScroll = false
  }, [view.tab, view.slug])

  // A link to an entry opens at the codex, with the hero above it out of view.
  useEffect(() => {
    if (before !== null || !view.slug || view.tab === "peoples") return
    scrollToCodex(true)
    // Only the first load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const all = [...data.places, ...data.factions, ...data.peoples]
  const open = view.slug ? all.find((e) => e.slug === view.slug) : undefined
  useEffect(() => {
    document.title = open ? `${open.name} · ${data.name} Codex` : view.tab === "overview" ? `${data.name} Codex` : `${TAB_LABELS[view.tab].label} · ${data.name} Codex`
  }, [open, view.tab, data.name])

  const counts: Partial<Record<Tab, number>> = { places: data.places.length, peoples: data.peoples.length, factions: data.factions.length }

  return (
    <div ref={root} className="relative isolate min-h-screen pb-24" style={{ "--cx-top": "64px" } as CSSProperties}>
      {/* The world, blurred behind the codex like a game paused over its map. */}
      <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <Image {...data.hero} alt="" fill className="scale-110 object-cover opacity-25 blur-2xl saturate-[.8]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,transparent_0%,rgba(0,0,0,.7)_70%)]" />
      </div>

      <Hero data={data} fresh={before === null} />

      <nav id="codex" aria-label="Codex" className="sticky top-[var(--cx-top)] z-20 border-y border-white/10 bg-black/85 shadow-[0_12px_32px_rgba(0,0,0,.6)] backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-stretch justify-between gap-1 px-2 sm:justify-center sm:gap-2 sm:px-8">
          {(Object.keys(TAB_LABELS) as Tab[]).map((tab) => {
            const { label, icon: Icon } = TAB_LABELS[tab]
            const active = view.tab === tab
            return (
              <CodexLink
                key={tab}
                to={href(tab)}
                current={active && !view.slug}
                className={cn(
                  "group relative flex flex-1 flex-col items-center gap-0.5 px-1 pt-2.5 pb-2 font-display text-sm font-bold tracking-wide transition-colors duration-200 sm:flex-none sm:flex-row sm:gap-2.5 sm:px-6 sm:py-4 sm:text-lg",
                  active ? "text-accent-300" : "text-white/55 hover:text-white"
                )}
              >
                <Icon aria-hidden className={cn("size-4 transition-colors sm:size-[18px]", active ? "text-accent-400" : "text-white/35 group-hover:text-white/70")} strokeWidth={1.75} />
                <span style={active ? textShadow : undefined}>{label}</span>
                {counts[tab] !== undefined && (
                  <span className={cn("hidden rounded-full border px-1.5 font-mono text-3xs leading-4 font-normal sm:inline-block", active ? "border-accent-400/50 text-accent-300" : "border-white/15 text-white/45")}>{counts[tab]}</span>
                )}
                {/* The lit edge under the open tab. */}
                <span
                  aria-hidden
                  className={cn(
                    "absolute inset-x-3 -bottom-px h-[2px] origin-center rounded-full bg-gradient-to-r from-transparent via-accent-300 to-transparent shadow-[0_0_12px_2px_rgba(251,191,36,.45)] transition-[scale,opacity] duration-500 ease-max",
                    active ? "scale-x-100 opacity-100" : "scale-x-0 opacity-0"
                  )}
                />
              </CodexLink>
            )
          })}
        </div>
      </nav>

      <div className="mx-auto max-w-7xl px-4 pt-6 sm:px-8 sm:pt-10">
        {view.tab === "overview" && <Overview data={data} fresh={fresh} />}
        {view.tab === "places" && <ListDetail kind="places" entries={data.places} data={data} slug={view.slug} fresh={fresh} />}
        {view.tab === "factions" && <ListDetail kind="factions" entries={data.factions} data={data} slug={view.slug} fresh={fresh} />}
        {view.tab === "peoples" && <Peoples data={data} slug={view.slug} fresh={fresh} />}
      </div>
    </div>
  )
}

function Hero({ data, fresh }: { data: CodexData; fresh: boolean }) {
  return (
    <header className="relative h-[250px] overflow-hidden pt-[var(--cx-top)] sm:h-[280px]">
      <Image {...data.hero} alt={data.name} fill priority className={cn(enter(fresh, "enter-fade"), "object-cover object-[50%_42%]")} />
      <div className="absolute inset-0 bg-gradient-to-t from-black via-black/35 to-black/10" />
      <div className="absolute inset-0 bg-gradient-to-r from-black/70 via-transparent to-transparent" />
      <div className="absolute inset-x-0 bottom-0 mx-auto flex max-w-7xl flex-col items-start gap-4 px-4 pb-5 sm:flex-row sm:items-end sm:justify-between sm:px-8 sm:pb-6">
        <div>
          <div className={cn(enter(fresh, "enter-rise"), "mb-1 flex items-center gap-2 font-mono text-2xs tracking-label text-accent-200/80 uppercase")} style={stagger(2)}>
            <span className="h-px w-6 bg-accent-300/60" />
            The Codex
          </div>
          <h1 className={cn(enter(fresh, "enter-rise"), "font-display text-4xl font-bold tracking-wide text-accent-300 sm:text-5xl")} style={{ ...textShadowSpread, ...stagger(3) }}>
            {data.name}
          </h1>
          <p className={cn(enter(fresh, "enter-rise"), "mt-1 max-w-xl text-sm text-white/80 sm:text-base")} style={{ ...textShadow, ...stagger(4) }}>
            {data.places.length} Places, {data.peoples.length} Peoples and {data.factions.length} Factions of a world shaped by empires and Immortals.
          </p>
        </div>
        <Link href="/settings/realm-of-myr/play" className={cn(buttonClassName("epic", "sm"), enter(fresh, "enter-rise"), "shrink-0 max-sm:hidden")} style={{ ...buttonStyle("epic", "sm"), ...stagger(5) }}>
          Go to Adventures
        </Link>
      </div>
    </header>
  )
}

// ——— Panels ———

function Plate({ children, className, style }: { children: ReactNode; className?: string; style?: CSSProperties }) {
  return (
    <div className={cn("relative rounded-xl border border-white/15 bg-black/75 ring-[6px] ring-black/70 shadow-[0_24px_60px_rgba(0,0,0,.55)]", className)} style={style}>
      {/* Gold corner ticks, like a codex page's binding. */}
      <span aria-hidden className="pointer-events-none absolute top-2 left-2 size-3 border-t border-l border-accent-400/50" />
      <span aria-hidden className="pointer-events-none absolute top-2 right-2 size-3 border-t border-r border-accent-400/50" />
      <span aria-hidden className="pointer-events-none absolute bottom-2 left-2 size-3 border-b border-l border-accent-400/50" />
      <span aria-hidden className="pointer-events-none absolute right-2 bottom-2 size-3 border-r border-b border-accent-400/50" />
      {children}
    </div>
  )
}

function Label({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("font-mono text-2xs tracking-label text-accent-200/70 uppercase", className)}>{children}</div>
}

function SectionTitle({ icon: Icon, children }: { icon?: typeof MapIcon; children: ReactNode }) {
  return (
    <h3 className="mb-3 flex items-center gap-3 font-display text-xl font-bold text-accent-300">
      {Icon && <Icon aria-hidden className="size-5 text-accent-400/80" strokeWidth={1.75} />}
      {children}
      <span aria-hidden className="h-px flex-1 bg-gradient-to-r from-accent-400/40 to-transparent" />
    </h3>
  )
}

function Prose({ text, lead, className }: { text: string; lead?: boolean; className?: string }) {
  return (
    <div className={cn("space-y-4 text-white/85", lead ? "text-base leading-relaxed sm:text-lg" : "text-base", className)}>
      {paragraphs(text).map((p, i) => (
        <p key={i} className={cn(lead && i === 0 && dropCap)}>
          {p}
        </p>
      ))}
    </div>
  )
}

// ——— Overview ———

function Overview({ data, fresh }: { data: CodexData; fresh: boolean }) {
  const peoplesArt = data.places.find((p) => p.slug === "willowdale")?.image ?? data.places[0]?.image
  const chapters = [
    { tab: "places" as Tab, art: data.places[0]?.image, count: data.places.length, line: data.places.slice(0, 3).map((p) => p.name).join(", ") + " and more" },
    { tab: "peoples" as Tab, art: peoplesArt, count: data.peoples.length, line: "The folk a hero may come from" },
    { tab: "factions" as Tab, art: data.factions[0]?.image, count: data.factions.length, line: data.factions.slice(0, 2).map((p) => p.name).join(", ") + " and more" },
  ]
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:gap-8">
      <div className="flex flex-col gap-6">
        <Plate className={cn(enter(fresh, "enter-rise"), "px-6 py-8 sm:px-10 sm:py-10")} style={stagger(1)}>
          <Label className="mb-3">The World</Label>
          <Prose text={data.description} lead />
        </Plate>
        <nav aria-label="Chapters" className="grid gap-4">
          {chapters.map(({ tab, art, count, line }, i) => {
            const Icon = TAB_LABELS[tab].icon
            return (
              <CodexLink
                key={tab}
                to={href(tab)}
                className={cn(enter(fresh, "enter-rise"), "group relative flex h-24 items-center overflow-hidden rounded-xl border border-white/15 bg-black ring-[6px] ring-black transition-[scale,box-shadow] duration-[500ms,1000ms] ease-max hover:scale-[1.015] hover:ring-primary-500 sm:h-28")}
                style={stagger(6 + i)}
              >
                {art && <Image src={art.src} srcSet={art.srcSet} sizes="(min-width: 1024px) 50vw, 100vw" alt="" fill className="object-cover object-center opacity-70 transition-[scale,opacity] duration-1000 ease-max group-hover:scale-105 group-hover:opacity-95" />}
                <div className="absolute inset-0 bg-gradient-to-r from-black via-black/70 to-black/10" />
                <div className="relative flex w-full items-center gap-4 px-5 sm:gap-5 sm:px-7">
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-full border border-accent-400/50 bg-black/60 text-accent-300 shadow-[0_0_16px_rgba(251,191,36,.2)] transition-colors group-hover:border-accent-300 sm:size-12">
                    <Icon aria-hidden className="size-5" strokeWidth={1.75} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <Label>Chapter {roman(i + 1)}</Label>
                    <span className="block font-display text-xl font-bold text-accent-300 sm:text-2xl" style={textShadow}>
                      {TAB_LABELS[tab].label}
                    </span>
                    <span className="block truncate text-sm text-white/70">{line}</span>
                  </span>
                  <span className="font-display text-3xl font-bold text-white/30 transition-colors max-sm:hidden group-hover:text-accent-300/80 sm:text-4xl" style={textShadow}>
                    {count}
                  </span>
                  <ChevronRight aria-hidden className="size-5 shrink-0 text-accent-300/60 transition-[translate,color] group-hover:translate-x-1 group-hover:text-accent-300" />
                </div>
              </CodexLink>
            )
          })}
        </nav>
      </div>
      <div className="flex flex-col gap-6">
        <Plate className={cn(enter(fresh, "enter-rise"), "px-6 py-7 sm:px-8")} style={stagger(3)}>
          <SectionTitle icon={Hammer}>Technology</SectionTitle>
          <Prose text={data.technology} />
        </Plate>
        <Plate className={cn(enter(fresh, "enter-rise"), "px-6 py-7 sm:px-8")} style={stagger(5)}>
          <SectionTitle icon={Sparkles}>Magic</SectionTitle>
          <Prose text={data.magic} />
        </Plate>
        <Link href="/settings/realm-of-myr/play" className={cn(buttonClassName("epic", "sm"), "self-center sm:hidden")} style={buttonStyle("epic", "sm")}>
          Go to Adventures
        </Link>
      </div>
    </div>
  )
}

// ——— Places and Factions ———

function ListDetail({ kind, entries, data, slug, fresh }: { kind: "places" | "factions"; entries: CodexEntry[]; data: CodexData; slug?: string; fresh: boolean }) {
  const go = useGo()
  useEffect(() => {
    if (!pendingFocus) return
    document.querySelector<HTMLElement>(`[data-entry="${pendingFocus}"]`)?.focus({ preventScroll: true })
    pendingFocus = null
  }, [slug])
  const open = Boolean(slug)
  const index = Math.max(0, slug ? entries.findIndex((e) => e.slug === slug) : 0)
  const entry = entries[index]
  const placeName = (s?: string) => data.places.find((p) => p.slug === s)?.name ?? ""

  // Up and down walk the list, as in a game menu.
  const onKeyDown = (e: KeyboardEvent<HTMLAnchorElement>, i: number) => {
    const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0
    if (!step) return
    e.preventDefault()
    const next = entries[(i + step + entries.length) % entries.length]
    pendingFocus = next.slug
    go(href(kind, next.slug))
  }

  // Factions are grouped under the place that holds them.
  const groups: { title?: string; items: { e: CodexEntry; i: number }[] }[] = []
  entries.forEach((e, i) => {
    const title = kind === "factions" ? placeName(e.seat) : undefined
    const last = groups[groups.length - 1]
    if (last && last.title === title) last.items.push({ e, i })
    else groups.push({ title, items: [{ e, i }] })
  })

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[300px_minmax(0,1fr)] xl:grid-cols-[320px_minmax(0,1fr)] xl:gap-8">
      <nav
        aria-label={TAB_LABELS[kind].label}
        className={cn(
          enter(fresh, "enter-left"),
          "min-w-0 lg:sticky lg:top-[calc(var(--cx-top)+76px)] lg:max-h-[calc(100vh-var(--cx-top)-100px)] lg:self-start lg:overflow-y-auto lg:[scrollbar-width:thin]",
          open && "max-lg:hidden"
        )}
      >
        <Plate className="px-2 py-4">
          <Label className="px-3 pb-2">
            {entries.length} {TAB_LABELS[kind].label}
          </Label>
          {groups.map((group, g) => (
            <div key={g} className={cn(group.title && "mt-2 first-of-type:mt-0")}>
              {group.title && <div className="px-3 pt-2 pb-1 font-display text-xs font-bold tracking-wide text-white/40">{group.title}</div>}
              <ul>
                {group.items.map(({ e, i }) => {
                  // With nothing open, the first entry is lit only where the detail beside it shows it.
                  const active = i === index
                  // Tailwind reads class names whole, so each look is written out twice.
                  const on = (lit: string, litOnWide: string, unlit: string) => (active ? (open ? lit : cn(unlit, litOnWide)) : unlit)
                  return (
                    <li key={e.slug}>
                      <CodexLink
                        to={href(kind, e.slug)}
                        current={active && open}
                        data-entry={e.slug}
                        onKeyDown={(ev) => onKeyDown(ev, i)}
                        className={cn(
                          "group relative flex items-center gap-3 rounded-lg px-3 py-2 outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-primary-400",
                          on("bg-gradient-to-r from-accent-500/20 to-white/[.03]", "lg:bg-gradient-to-r lg:from-accent-500/20 lg:to-white/[.03]", "hover:bg-white/[.06]")
                        )}
                      >
                        <span aria-hidden className={cn("absolute top-2 bottom-2 left-0 w-[3px] rounded-full bg-accent-300 shadow-[0_0_10px_rgba(251,191,36,.6)] transition-opacity", on("opacity-100", "lg:opacity-100", "opacity-0"))} />
                        <span className={cn("relative size-12 shrink-0 overflow-hidden rounded-md ring-1 transition-[box-shadow]", on("ring-2 ring-accent-400", "lg:ring-2 lg:ring-accent-400", "ring-white/15 group-hover:ring-white/40"))}>
                          <Image src={e.image.thumb} alt="" fill className="object-cover" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className={cn("block font-display text-base leading-tight font-bold", on("text-accent-300", "lg:text-accent-300", "text-white/90"))}>{e.name}</span>
                          <span className="mt-0.5 block truncate text-sm text-white/50 lg:text-xs">{firstSentence(e.description)}</span>
                        </span>
                        <ChevronRight aria-hidden className="size-4 shrink-0 text-white/30 lg:hidden" />
                      </CodexLink>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </Plate>
      </nav>

      <div className={cn(!open && "max-lg:hidden")}>
        <CodexLink to={href(kind)} className="mb-4 inline-flex items-center gap-1 font-display text-sm font-bold text-accent-300 lg:hidden">
          <ChevronLeft aria-hidden className="size-4" />
          All {TAB_LABELS[kind].label}
        </CodexLink>
        {entry && <Detail key={entry.slug} kind={kind} entry={entry} index={index} entries={entries} data={data} />}
      </div>
    </div>
  )
}

function Detail({ kind, entry, index, entries, data }: { kind: "places" | "factions"; entry: CodexEntry; index: number; entries: CodexEntry[]; data: CodexData }) {
  const prev = entries[(index - 1 + entries.length) % entries.length]
  const next = entries[(index + 1) % entries.length]
  const seat = entry.seat ? data.places.find((p) => p.slug === entry.seat) : undefined
  const factions = entry.related.map((s) => data.factions.find((f) => f.slug === s)).filter((f): f is CodexEntry => Boolean(f))
  const neighbours = seat ? seat.related.filter((s) => s !== entry.slug).map((s) => data.factions.find((f) => f.slug === s)).filter((f): f is CodexEntry => Boolean(f)) : []
  const peoples = data.peoples.filter((p) => p.home === `${kind}/${entry.slug}`)
  const singular = kind === "places" ? "Place" : "Faction"

  return (
    <Plate className="overflow-hidden">
      <figure className="relative aspect-[4/3] overflow-hidden rounded-t-xl sm:aspect-[2.4] xl:aspect-[2.9]">
        <Image src={entry.image.src} srcSet={entry.image.srcSet} sizes={entry.image.sizes} alt={entry.name} fill priority className="enter-fade object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/20 to-transparent" />
        <figcaption className="absolute inset-x-0 bottom-0 px-5 pb-4 sm:px-10 sm:pb-7" style={textShadow}>
          <Label className="mb-1">
            {singular} {roman(index + 1)} of {roman(entries.length)}
            {seat && <> · {seat.name}</>}
          </Label>
          <h2 className="enter-rise font-display text-3xl font-bold text-accent-300 sm:text-5xl" style={{ ...textShadowSpread, ...stagger(2) }}>
            {entry.name}
          </h2>
        </figcaption>
      </figure>

      <div className="enter-rise px-5 pt-5 pb-8 sm:px-10 sm:pt-8" style={stagger(4)}>
        <Prose text={entry.description} lead className="max-w-[68ch]" />

        {(entry.history || entry.inhabitants) && (
          <div className="mt-10 grid gap-8 xl:grid-cols-2 xl:gap-10">
            {entry.history && (
              <section>
                <SectionTitle icon={BookOpen}>History</SectionTitle>
                <Prose text={entry.history} />
              </section>
            )}
            {entry.inhabitants && (
              <section>
                <SectionTitle icon={Users}>Inhabitants</SectionTitle>
                <Prose text={entry.inhabitants} />
                {peoples.length > 0 && <PeopleChips peoples={peoples} />}
              </section>
            )}
          </div>
        )}
        {!entry.inhabitants && peoples.length > 0 && (
          <div className="mt-8">
            <SectionTitle icon={Users}>Peoples</SectionTitle>
            <PeopleChips peoples={peoples} />
          </div>
        )}

        {factions.length > 0 && (
          <div className="mt-10">
            <SectionTitle icon={Shield}>Factions Here</SectionTitle>
            <div className="grid gap-4 sm:grid-cols-2">{factions.map((f) => <EntryCard key={f.slug} to={href("factions", f.slug)} entry={f} label="Faction" />)}</div>
          </div>
        )}

        {seat && (
          <div className="mt-10">
            <SectionTitle icon={MapIcon}>{neighbours.length ? "Seat and Neighbours" : "Seat"}</SectionTitle>
            <div className="grid gap-4 sm:grid-cols-2">
              <EntryCard to={href("places", seat.slug)} entry={seat} label="Place" />
              {neighbours.map((f) => <EntryCard key={f.slug} to={href("factions", f.slug)} entry={f} label="Faction" />)}
            </div>
          </div>
        )}
      </div>

      <footer className="grid grid-cols-2 border-t border-white/10">
        <CodexLink to={href(kind, prev.slug)} className="group flex items-center gap-3 px-5 py-4 transition-colors hover:bg-white/[.05] sm:px-8">
          <ChevronLeft aria-hidden className="size-5 shrink-0 text-accent-400 transition-transform group-hover:-translate-x-1" />
          <span className="min-w-0">
            <Label>Previous</Label>
            <span className="block truncate font-display font-bold text-white/85">{prev.name}</span>
          </span>
        </CodexLink>
        <CodexLink to={href(kind, next.slug)} className="group flex items-center justify-end gap-3 border-l border-white/10 px-5 py-4 text-right transition-colors hover:bg-white/[.05] sm:px-8">
          <span className="min-w-0">
            <Label>Next</Label>
            <span className="block truncate font-display font-bold text-white/85">{next.name}</span>
          </span>
          <ChevronRight aria-hidden className="size-5 shrink-0 text-accent-400 transition-transform group-hover:translate-x-1" />
        </CodexLink>
      </footer>
    </Plate>
  )
}

function EntryCard({ to, entry, label }: { to: string; entry: CodexEntry; label: string }) {
  return (
    <CodexLink to={to} className="group relative flex h-24 items-end overflow-hidden rounded-lg border border-white/15 bg-black ring-4 ring-black transition-[scale,box-shadow] duration-[500ms,1000ms] ease-max hover:scale-[1.02] hover:ring-primary-500">
      <Image src={entry.image.thumb} srcSet={entry.image.srcSet} sizes="320px" alt="" fill className="object-cover opacity-60 transition-opacity duration-500 group-hover:opacity-90" />
      <div className="absolute inset-0 bg-gradient-to-r from-black via-black/60 to-transparent" />
      <div className="relative flex w-full items-center justify-between gap-2 px-4 py-3">
        <span>
          <Label>{label}</Label>
          <span className="font-display text-lg font-bold text-white" style={textShadow}>
            {entry.name}
          </span>
        </span>
        <ChevronRight aria-hidden className="size-5 text-accent-300 opacity-60 transition-[opacity,translate] group-hover:translate-x-1 group-hover:opacity-100" />
      </div>
    </CodexLink>
  )
}

function PeopleChips({ peoples }: { peoples: CodexPeople[] }) {
  return (
    <div className="mt-4 flex flex-wrap gap-2">
      {peoples.map((p) => (
        <CodexLink key={p.slug} to={href("peoples", p.slug)} className="inline-flex items-center gap-1.5 rounded-full border border-accent-400/40 bg-accent-500/10 px-3 py-1 font-display text-sm font-bold text-accent-200 transition-colors hover:border-accent-300 hover:bg-accent-500/20">
          <Users aria-hidden className="size-3.5" strokeWidth={2} />
          {p.name}
        </CodexLink>
      ))}
    </div>
  )
}

// ——— Peoples ———

function Peoples({ data, slug, fresh }: { data: CodexData; slug?: string; fresh: boolean }) {
  // An address that names a people brings its card into view.
  useEffect(() => {
    if (!slug) return
    const card = document.querySelector<HTMLElement>(`[data-people="${slug}"]`)
    const top = (document.querySelector<HTMLElement>("[data-site-header]")?.offsetHeight ?? 0) + 80
    if (card) window.scrollTo({ top: card.getBoundingClientRect().top + window.scrollY - top - 16, behavior: "smooth" })
  }, [slug])

  const homeOf = (home?: string) => {
    if (!home) return undefined
    const [tab, s] = home.split("/") as ["places" | "factions", string]
    const entry = (tab === "places" ? data.places : data.factions).find((e) => e.slug === s)
    return entry && { tab, entry }
  }

  return (
    <div>
      <p className={cn(enter(fresh, "enter-fade"), "mx-auto mb-8 max-w-2xl text-center text-white/70")}>The peoples a hero can come from. Each keeps its own homeland, ways and names.</p>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {data.peoples.map((people, i) => {
          const home = homeOf(people.home)
          const active = people.slug === slug
          return (
            <div
              key={people.slug}
              data-people={people.slug}
              className={cn(
                enter(fresh, "enter-rise"),
                "group relative flex flex-col overflow-hidden rounded-xl border bg-black/80 ring-[6px] transition-[box-shadow,scale] duration-[1000ms,500ms] ease-max",
                active ? "scale-[1.02] border-accent-400/60 ring-primary-500" : "border-white/15 ring-black"
              )}
              style={stagger(i)}
            >
              <CodexLink to={href("peoples", people.slug)} className="absolute inset-0 z-[1]" current={active}>
                <span className="sr-only">{people.name}</span>
              </CodexLink>
              <div className="relative h-20 overflow-hidden">
                {home && <Image src={home.entry.image.thumb} srcSet={home.entry.image.srcSet} sizes="320px" alt="" fill className="object-cover opacity-50 saturate-50 transition-opacity duration-500 group-hover:opacity-80" />}
                <div className="absolute inset-0 bg-gradient-to-t from-black/95 to-black/10" />
                <div className="absolute bottom-2 left-4 font-mono text-3xs text-white/40">{roman(i + 1)}</div>
              </div>
              <div className="flex flex-1 flex-col px-4 pt-1 pb-4">
                <h3 className={cn("font-display text-xl font-bold", active ? "text-accent-200" : "text-accent-300")}>{people.name}</h3>
                <div className="mt-1.5 mb-3 flex flex-wrap gap-1">
                  {people.species.map((s) => (
                    <span key={s} className="rounded border border-white/15 bg-white/[.06] px-1.5 py-0.5 font-mono text-3xs text-white/70">
                      {s}
                    </span>
                  ))}
                </div>
                <p className="flex-1 text-sm text-white/80">{people.summary}</p>
                {home && (
                  <CodexLink to={href(home.tab, home.entry.slug)} className="relative z-[2] mt-4 inline-flex items-center gap-1 self-start font-display text-sm font-bold text-accent-300/90 transition-colors hover:text-accent-200">
                    {home.tab === "places" ? <MapIcon aria-hidden className="size-3.5 shrink-0" /> : <Shield aria-hidden className="size-3.5 shrink-0" />}
                    {home.entry.name}
                    <ChevronRight aria-hidden className="size-3.5" />
                  </CodexLink>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
