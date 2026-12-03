"use client"

// The Road Through Myr: the realm shown one place at a time, its picture filling the screen, with the road of every
// place along the bottom. A player travels it with the road, the signposts, the arrow keys or a swipe, and opens the
// Journal for every word of a place. Each place and order has its own address. Look Up finds any of them by name.
import Link from "next/link"
import { ArrowLeft, ArrowRight, BookOpen, Search, X } from "@d20/ui/pen-icons"
import { type CSSProperties, type MouseEvent, type ReactNode, type TouchEvent, useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Button, buttonClassName, buttonStyle } from "@d20/ui/button"
import { Dialog, DialogContent, DialogTitle } from "@d20/ui/dialog"
import { Input } from "@d20/ui/input"
import { dropCap, textShadow, textShadowSpread } from "@d20/ui/typography/styles"
import { cn } from "@d20/ui/utils"
import { findSlug, REGIONS, type Order, type Pic, type Stop } from "./data"
import "./wild.css"

type Props = { road: Stop[]; base: string; initial: string; reading: boolean; finding?: boolean; adventures: string }

export function Journey({ road, base, initial, reading, finding = false, adventures }: Props) {
  const [slug, setSlug] = useState(initial)
  const [journal, setJournal] = useState(reading)
  const [lookup, setLookup] = useState(finding)
  const found = findSlug(road, slug) ?? { stop: road[0], order: undefined }
  const { stop, order } = found
  const at = road.indexOf(stop)
  const prev = road[at - 1]
  const next = road[at + 1]
  const shown: Pic = order ? order.pic : stop.pic

  const href = useCallback((s: string) => (s ? `${base}/${s}` : base), [base])
  const go = useCallback(
    (s: string) => {
      setSlug(s)
      const to = href(s) + window.location.search
      if (window.location.pathname + window.location.search !== to) window.history.pushState(null, "", to)
    },
    [href]
  )

  // The Journal's state rides on the address as ?read, so a link can open a place to its lore.
  useEffect(() => {
    const url = new URL(window.location.href)
    if (url.searchParams.has("read") === journal) return
    if (journal) url.searchParams.set("read", "")
    else url.searchParams.delete("read")
    window.history.replaceState(null, "", url.pathname + (journal ? "?read" : ""))
  }, [journal, slug])

  // Back and forward walk the road too.
  useEffect(() => {
    const onPop = () => {
      const path = window.location.pathname
      setSlug(path.startsWith(`${base}/`) ? decodeURIComponent(path.slice(base.length + 1)) : "")
    }
    window.addEventListener("popstate", onPop)
    return () => window.removeEventListener("popstate", onPop)
  }, [base])

  useEffect(() => {
    document.title = `${order?.name ?? stop.name}${stop.realm && !order ? "" : " · Realm of Myr"}`
  }, [stop, order])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (lookup) return
      const target = e.target as HTMLElement
      if (target.closest("input, textarea, [contenteditable]")) return
      if (e.key === "ArrowRight" && next) go(next.slug)
      else if (e.key === "ArrowLeft" && prev) go(prev.slug)
      else if (e.key === "/" || (e.key === "k" && (e.metaKey || e.ctrlKey))) {
        e.preventDefault()
        setLookup(true)
      } else if (e.key === "j") setJournal((j) => !j)
      else if (e.key === "Escape") setJournal(false)
      else return
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [go, next, prev, lookup])

  // A swipe across the picture travels one stop.
  const touch = useRef<{ x: number; y: number } | null>(null)
  const onTouchStart = (e: TouchEvent) => {
    if ((e.target as HTMLElement).closest("[data-no-swipe]")) return (touch.current = null)
    touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }
  }
  const onTouchEnd = (e: TouchEvent) => {
    const start = touch.current
    touch.current = null
    if (!start) return
    const dx = e.changedTouches[0].clientX - start.x
    const dy = e.changedTouches[0].clientY - start.y
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return
    if (dx < 0 && next) go(next.slug)
    if (dx > 0 && prev) go(prev.slug)
  }

  const key = order?.slug ?? stop.slug
  const title = order?.name ?? stop.name

  return (
    <div className="wild-stage relative isolate h-[100svh] min-h-[620px] w-full overflow-hidden bg-black" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      <Backdrop id={key} pic={shown} />
      {/* The next and previous pictures load ahead, so travel never waits on one. */}
      <div aria-hidden className="hidden">
        {[prev, next].filter(Boolean).map((s) => (
          <img key={s!.slug} src={s!.pic.src} srcSet={s!.pic.srcSet} sizes="100vw" alt="" />
        ))}
      </div>
      <div aria-hidden className="pointer-events-none absolute inset-0 z-[1] bg-gradient-to-r from-black/85 via-black/35 to-transparent md:via-black/20" />
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 z-[1] h-[70%] bg-gradient-to-t from-black via-black/75 to-transparent md:h-[55%]" />
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 z-[1] h-40 bg-gradient-to-b from-black/60 to-transparent" />

      {/* The two calls that hold on every stop: find anything, and go play. */}
      <div className="absolute right-3 top-[84px] z-20 flex items-center gap-2 sm:right-8 sm:top-[104px] md:right-12">
        <Button variant="ring" size="xs" aria-label="Look Up" className="gap-2 max-sm:size-9 max-sm:p-0 sm:px-4 sm:py-1.5 sm:text-xs" style={buttonStyle("ring")} onClick={() => setLookup(true)}>
          <Search aria-hidden className="size-3.5" />
          <span className="hidden sm:inline">Look Up</span>
          <kbd className="hidden rounded border border-white/25 px-1 font-mono text-[10px] text-white/60 md:inline">/</kbd>
        </Button>
        {!(stop.realm && !order) && (
          <Link href={adventures} className={buttonClassName("epic", "xs")} style={buttonStyle("epic", "xs")}>
            Go to Adventures
          </Link>
        )}
      </div>

      <Arrival key={key} stop={stop} order={order} at={at} total={road.length} title={title} go={go} href={href} adventures={adventures} next={next} openJournal={() => setJournal(true)} journalOpen={journal} />

      <Journal open={journal} onClose={() => setJournal(false)} stop={stop} order={order} title={title} go={go} href={href} />

      <Road road={road} at={at} go={go} href={href} prev={prev} next={next} />

      <LookUp open={lookup} onOpenChange={setLookup} road={road} go={go} />
    </div>
  )
}

/** The picture of the stop, laid over the last one and fading in, drifting slowly while it rests. */
function Backdrop({ id, pic }: { id: string; pic: Pic }) {
  const [layers, setLayers] = useState([{ id, pic }])
  useEffect(() => {
    setLayers((l) => (l[l.length - 1].id === id ? l : [...l.slice(-1), { id, pic }]))
  }, [id, pic])
  return (
    <div className="absolute inset-0 z-0">
      {layers.map((layer, i) => (
        <img
          key={layer.id || "realm"}
          src={layer.pic.src}
          srcSet={layer.pic.srcSet}
          sizes="100vw"
          alt=""
          fetchPriority={i === layers.length - 1 ? "high" : undefined}
          className={cn("wild-drift absolute inset-0 h-full w-full object-cover", i === layers.length - 1 && layers.length > 1 && "wild-reveal")}
        />
      ))}
    </div>
  )
}

function linkTo(go: (s: string) => void, s: string) {
  return (e: MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
    e.preventDefault()
    go(s)
  }
}

type ArrivalProps = {
  stop: Stop
  order?: Order
  at: number
  total: number
  title: string
  go: (s: string) => void
  href: (s: string) => string
  adventures: string
  next?: Stop
  openJournal: () => void
  journalOpen: boolean
}

/** What a traveller sees on reaching a place: where it is, its name, its first line, and who they will meet there. */
function Arrival({ stop, order, at, total, title, go, href, adventures, next, openJournal, journalOpen }: ArrivalProps) {
  const realm = stop.realm && !order
  const rise = (i: number) => ({ "--i": i }) as CSSProperties
  return (
    <section
      aria-label={title}
      className={cn(
        "absolute inset-x-0 bottom-[118px] z-10 px-5 transition-opacity duration-300 sm:bottom-[150px] sm:px-8 md:px-12",
        journalOpen && "max-md:pointer-events-none max-md:opacity-0"
      )}
    >
      <div className={cn("max-w-3xl", journalOpen && "md:max-w-[calc(100%-520px)]")}>
        <p className="enter-rise mb-2 font-mono text-2xs uppercase tracking-label text-accent-200/90" style={{ ...rise(0), ...textShadow }}>
          {order ? (
            <>
              Found in{" "}
              <a href={href(stop.slug)} onClick={linkTo(go, stop.slug)} className="underline decoration-accent-200/40 underline-offset-4 hover:text-white">
                {stop.name}
              </a>
            </>
          ) : realm ? (
            "A World for Your Hero"
          ) : (
            <>
              {stop.region} <span className="text-white/40">·</span> Stop {at + 1} of {total}
            </>
          )}
        </p>
        <h1
          className={cn("enter-rise font-display font-bold leading-[0.95] text-accent-200 text-balance", realm ? "text-5xl sm:text-7xl md:text-8xl" : "text-4xl sm:text-6xl md:text-7xl")}
          style={{ ...rise(1), ...textShadowSpread }}
        >
          {title}
        </h1>
        <p className="enter-rise mt-4 max-w-xl text-base leading-relaxed text-white/90 sm:text-xl" style={{ ...rise(2), ...textShadowSpread }}>
          {order ? order.lede : stop.lede}
        </p>

        <div className="enter-rise mt-5 flex max-w-3xl flex-wrap items-center gap-x-5 gap-y-3" style={rise(3)}>
          {realm && (
            <Link href={adventures} className={buttonClassName("epic", "sm")} style={buttonStyle("epic", "sm")}>
              Go to Adventures
            </Link>
          )}
          {realm && next && (
            <a href={href(next.slug)} onClick={linkTo(go, next.slug)} className={buttonClassName("ring", "sm", "gap-2")} style={buttonStyle("ring", "sm")}>
              Begin the Journey <ArrowRight aria-hidden className="size-3.5" />
            </a>
          )}
          <Button variant="caps" size="sm" className="gap-2" style={buttonStyle("caps")} onClick={openJournal}>
            <BookOpen aria-hidden className="size-4" />
            {realm ? "Read of the Realm" : "Read the Journal"}
          </Button>
        </div>

        {realm && stop.folk.length > 0 && (
          <Strip label="Who You Can Be" i={4}>
            {stop.folk.map((f) => (
              <a
                key={f.name}
                href={f.home ? href(f.home) : undefined}
                onClick={f.home ? linkTo(go, f.home) : undefined}
                className="shrink-0 rounded-full border border-white/15 bg-black/50 px-3 py-1 font-display text-xs text-white/85 backdrop-blur-sm transition-colors hover:border-accent-300/60 hover:text-white"
                title={`${f.species}. From ${f.homeName}.`}
              >
                {f.name}
              </a>
            ))}
          </Strip>
        )}

        {!realm && (stop.orders.length > 0 || stop.folk.length > 0) && (
          <div className="enter-rise mt-6 flex flex-col gap-4 md:flex-row md:items-end md:gap-8" style={rise(4)}>
            {stop.orders.length > 0 && (
              <div className="min-w-0">
                <p className="mb-2 font-mono text-2xs uppercase tracking-label text-white/60" style={textShadow}>
                  Who You Meet Here
                </p>
                <div data-no-swipe className="-mx-5 flex gap-3 overflow-x-auto px-5 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0">
                  {order && <OrderCard name={stop.name} pic={stop.pic} href={href(stop.slug)} onClick={linkTo(go, stop.slug)} label="The Place" />}
                  {stop.orders.map((o) => (
                    <OrderCard key={o.slug} name={o.name} pic={o.pic} href={href(o.slug)} onClick={linkTo(go, o.slug)} active={o.slug === order?.slug} />
                  ))}
                </div>
              </div>
            )}
            {stop.folk.length > 0 && !order && (
              <div className="hidden min-w-0 sm:block">
                <p className="mb-2 font-mono text-2xs uppercase tracking-label text-white/60" style={textShadow}>
                  Heroes From Here
                </p>
                <div className="flex flex-wrap gap-2">
                  {stop.folk.map((f) => (
                    <span key={f.name} className="rounded-md border border-accent-300/30 bg-black/55 px-3 py-1.5 backdrop-blur-sm">
                      <span className="block font-display text-sm text-accent-200">{f.name}</span>
                      <span className="block font-sans text-[11px] text-white/60">{f.species}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  )
}

function Strip({ label, i, children }: { label: string; i: number; children: ReactNode }) {
  return (
    <div className="enter-rise mt-6" style={{ "--i": i } as CSSProperties}>
      <p className="mb-2 font-mono text-2xs uppercase tracking-label text-white/60" style={textShadow}>
        {label}
      </p>
      <div data-no-swipe className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
        {children}
      </div>
    </div>
  )
}

function OrderCard({ name, pic, href, onClick, active, label }: { name: string; pic: Pic; href: string; onClick: (e: MouseEvent) => void; active?: boolean; label?: string }) {
  return (
    <a
      href={href}
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group relative h-[84px] w-[150px] shrink-0 overflow-hidden rounded-lg border-2 shadow-[0_0_0_3px_rgba(0,0,0,.6)] transition-[border-color,scale] duration-200 sm:h-[96px] sm:w-[172px]",
        active ? "border-accent-300" : "border-white/20 hover:scale-[1.03] hover:border-accent-300/70"
      )}
    >
      <img src={pic.card} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-[scale] duration-700 group-hover:scale-110" />
      <span className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent" />
      {label && <span className="absolute left-1.5 top-1.5 rounded bg-black/70 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-label text-white/70">{label}</span>}
      <span className="absolute inset-x-2 bottom-1.5 font-display text-xs font-bold leading-tight text-white" style={textShadow}>
        {name}
      </span>
    </a>
  )
}

type JournalProps = { open: boolean; onClose: () => void; stop: Stop; order?: Order; title: string; go: (s: string) => void; href: (s: string) => string }

/** Every word of the place: the lore a player comes back to look up, beside the picture rather than over it. */
function Journal({ open, onClose, stop, order, title, go, href }: JournalProps) {
  const sections = order ? [{ paragraphs: order.paragraphs }] : stop.sections
  const scroller = useRef<HTMLDivElement>(null)
  useEffect(() => {
    scroller.current?.scrollTo({ top: 0 })
  }, [stop, order])
  return (
    <aside
      aria-label={`${title} Journal`}
      aria-hidden={!open}
      inert={!open}
      className={cn(
        "absolute z-30 flex flex-col overflow-hidden border-white/15 bg-black/80 shadow-[0_0_0_4px_rgba(0,0,0,.5)] backdrop-blur-md transition-[translate,opacity] duration-300 ease-snap",
        "inset-x-0 bottom-[104px] top-[72px] border-y md:inset-x-auto md:bottom-[150px] md:right-12 md:top-[150px] md:w-[460px] md:rounded-xl md:border",
        open ? "translate-y-0 opacity-100 md:translate-x-0" : "pointer-events-none translate-y-8 opacity-0 md:translate-x-8 md:translate-y-0"
      )}
    >
      <header className="flex items-start justify-between gap-4 border-b border-white/10 px-6 pb-3 pt-5">
        <div>
          <p className="font-mono text-2xs uppercase tracking-label text-white/50">{order ? `Found in ${stop.name}` : stop.realm ? "The Realm" : stop.region}</p>
          <h2 className="font-display text-2xl font-bold leading-tight text-accent-300">{title}</h2>
        </div>
        <Button variant="ghost" size="icon" aria-label="Close the Journal" onClick={onClose} className="-mr-2 shrink-0">
          <X aria-hidden className="size-5" />
        </Button>
      </header>
      <div ref={scroller} className="flex-1 overflow-y-auto overscroll-contain px-6 pb-8 pt-4 text-[17px] leading-relaxed text-white/85">
        {sections.map((section, si) => (
          <div key={section.title ?? si} className={si ? "mt-7" : undefined}>
            {section.title && <h3 className="mb-2 font-display text-lg font-bold text-accent-300">{section.title}</h3>}
            {section.paragraphs.map((p, pi) => (
              <p key={pi} className={cn(pi && "mt-3", si === 0 && pi === 0 && dropCap)}>
                {p}
              </p>
            ))}
          </div>
        ))}

        {stop.realm && !order && stop.folk.length > 0 && (
          <div className="mt-7">
            <h3 className="mb-3 font-display text-lg font-bold text-accent-300">Peoples of Myr</h3>
            <dl className="grid gap-4">
              {stop.folk.map((f) => (
                <div key={f.name}>
                  <dt className="font-display text-base text-accent-200">{f.name}</dt>
                  <dd className="text-sm text-white/55">{f.species}</dd>
                  <dd className="mt-1">{f.summary}</dd>
                  {f.home && (
                    <dd className="mt-1">
                      <a href={href(f.home)} onClick={linkTo(go, f.home)} className="font-sans text-sm text-action-200 underline decoration-action-200/40 underline-offset-4 hover:text-white">
                        Travel to {f.homeName}
                      </a>
                    </dd>
                  )}
                </div>
              ))}
            </dl>
          </div>
        )}

        {!stop.realm && !order && stop.folk.length > 0 && (
          <div className="mt-7">
            <h3 className="mb-3 font-display text-lg font-bold text-accent-300">Heroes From Here</h3>
            {stop.folk.map((f) => (
              <p key={f.name} className="mt-2">
                <span className="font-display text-accent-200">{f.name}</span> <span className="text-sm text-white/55">({f.species})</span>. {f.summary}
              </p>
            ))}
          </div>
        )}

        {!order && stop.orders.length > 0 && (
          <div className="mt-7">
            <h3 className="mb-3 font-display text-lg font-bold text-accent-300">Who You Meet Here</h3>
            <ul className="grid gap-2">
              {stop.orders.map((o) => (
                <li key={o.slug}>
                  <a href={href(o.slug)} onClick={linkTo(go, o.slug)} className="group flex items-center gap-3 rounded-lg border border-white/10 p-2 transition-colors hover:border-accent-300/50 hover:bg-white/5">
                    <img src={o.pic.thumb} alt="" loading="lazy" className="size-12 shrink-0 rounded-md object-cover" />
                    <span className="min-w-0">
                      <span className="block font-display text-sm font-bold text-white">{o.name}</span>
                      <span className="line-clamp-1 font-sans text-xs text-white/55">{o.lede}</span>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </aside>
  )
}

type RoadProps = { road: Stop[]; at: number; go: (s: string) => void; href: (s: string) => string; prev?: Stop; next?: Stop }

/** Every place in a line, grouped by how far it lies from where adventures begin. The one you stand in is lit. */
function Road({ road, at, go, href, prev, next }: RoadProps) {
  const strip = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // Scrolled by hand: scrollIntoView would also slide the whole stage sideways.
    const box = strip.current
    const el = box?.querySelector<HTMLElement>(`[data-at="${at}"]`)
    if (!box || !el || box.scrollWidth <= box.clientWidth) return
    const left = el.getBoundingClientRect().left - box.getBoundingClientRect().left + box.scrollLeft
    box.scrollTo({ left: left - box.clientWidth / 2 + el.offsetWidth / 2, behavior: "smooth" })
  }, [at])
  const groups = REGIONS.map((region) => ({ region, stops: road.map((s, i) => ({ s, i })).filter(({ s }) => s.region === region) })).filter((g) => g.stops.length)

  return (
    <nav aria-label="The Road Through Myr" className="absolute inset-x-0 bottom-0 z-20 flex h-[96px] items-end gap-2 px-2 pb-2 sm:h-[132px] sm:gap-4 sm:px-8 sm:pb-4 md:px-12">
      <Signpost stop={prev} dir="prev" go={go} href={href} />
      <div ref={strip} data-no-swipe className="wild-fade relative flex min-w-0 flex-1 items-start gap-5 overflow-x-auto px-6 [scrollbar-width:none] sm:px-0 sm:justify-center sm:gap-6">
        {groups.map(({ region, stops }) => (
          <div key={region} className="relative shrink-0">
            <p className="mb-1 truncate text-center font-mono text-[10px] uppercase tracking-label text-accent-200/70 sm:mb-2">{region}</p>
            <div className="relative flex items-start gap-1 sm:gap-2">
              {stops.length > 1 && <span aria-hidden className="wild-road absolute left-[30px] right-[30px] top-[21px] h-px sm:left-[38px] sm:right-[38px] sm:top-[25px]" />}
              {stops.map(({ s, i }) => {
                const here = i === at
                return (
                  <a
                    key={s.slug || "realm"}
                    data-at={i}
                    href={href(s.slug)}
                    onClick={linkTo(go, s.slug)}
                    aria-current={here ? "location" : undefined}
                    className="group relative flex w-[60px] flex-col items-center sm:w-[76px]"
                  >
                    <span
                      className={cn(
                        "relative block size-[42px] overflow-hidden rounded-full border-2 shadow-[0_0_0_3px_rgba(0,0,0,.75)] transition-[scale,border-color,filter] duration-300 ease-snap sm:size-[50px]",
                        here ? "scale-110 border-accent-300 shadow-[0_0_0_3px_rgba(0,0,0,.75),0_0_24px_rgba(252,211,77,.45)]" : "border-white/25 brightness-75 saturate-50 group-hover:scale-105 group-hover:border-white/70 group-hover:brightness-100 group-hover:saturate-100"
                      )}
                    >
                      <img src={s.pic.thumb} alt="" className="h-full w-full object-cover" />
                    </span>
                    <span className={cn("mt-1.5 line-clamp-2 text-center font-display text-[10px] font-bold leading-tight sm:text-[11px]", here ? "text-accent-200" : "text-white/60 group-hover:text-white")} style={textShadow}>
                      {s.realm ? "The Realm" : s.name.replace(/^The /, "")}
                    </span>
                  </a>
                )
              })}
            </div>
          </div>
        ))}
      </div>
      <Signpost stop={next} dir="next" go={go} href={href} />
    </nav>
  )
}

function Signpost({ stop, dir, go, href }: { stop?: Stop; dir: "prev" | "next"; go: (s: string) => void; href: (s: string) => string }) {
  const Icon = dir === "prev" ? ArrowLeft : ArrowRight
  if (!stop) return <span className="hidden w-[180px] shrink-0 lg:block" />
  return (
    <a
      href={href(stop.slug)}
      onClick={linkTo(go, stop.slug)}
      aria-label={`${dir === "prev" ? "Back to" : "On to"} ${stop.name}`}
      className={cn("group mb-6 hidden shrink-0 sm:flex items-center gap-2 sm:mb-8 lg:w-[180px]", dir === "next" && "flex-row-reverse text-right")}
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-full border-2 border-white/30 bg-black/60 text-white/80 transition-colors group-hover:border-accent-300 group-hover:text-accent-200 sm:size-10">
        <Icon aria-hidden className="size-4" />
      </span>
      <span className="hidden min-w-0 lg:block">
        <span className="block font-mono text-[10px] uppercase tracking-label text-white/50">{dir === "prev" ? "Back to" : "On to"}</span>
        <span className="line-clamp-2 block font-display text-sm font-bold leading-tight text-white/85 group-hover:text-white" style={textShadow}>
          {stop.realm ? "The Realm" : stop.name}
        </span>
      </span>
    </a>
  )
}

type LookUpProps = { open: boolean; onOpenChange: (o: boolean) => void; road: Stop[]; go: (s: string) => void }

/** For the player mid-campaign: any place or order by name, in two keystrokes. */
function LookUp({ open, onOpenChange, road, go }: LookUpProps) {
  const [q, setQ] = useState("")
  const entries = useMemo(
    () =>
      road.flatMap((s) => [
        { slug: s.slug, name: s.realm ? s.name : s.name, kind: s.realm ? "The Realm" : s.region, pic: s.pic, child: false, text: s.sections.flatMap((x) => x.paragraphs).join(" ") },
        ...s.orders.map((o) => ({ slug: o.slug, name: o.name, kind: `In ${s.name}`, pic: o.pic, child: true, text: o.paragraphs.join(" ") })),
      ]),
    [road]
  )
  const needle = q.trim().toLowerCase()
  const byName = needle ? entries.filter((e) => e.name.toLowerCase().includes(needle)) : entries
  const byText = needle ? entries.filter((e) => !byName.includes(e) && e.text.toLowerCase().includes(needle)) : []
  const results = [...byName, ...byText]
  const pick = (slug: string) => {
    onOpenChange(false)
    setQ("")
    go(slug)
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="top-[12vh] max-h-[76vh] translate-y-0 gap-3 overflow-hidden p-0 sm:max-w-xl">
        <DialogTitle className="sr-only">Look Up a Place or Order</DialogTitle>
        <div className="flex items-center gap-3 border-b border-white/15 px-4 pr-12">
          <Search aria-hidden className="size-4 shrink-0 text-white/50" />
          <Input
            plain
            autoFocus
            value={q}
            onChange={(e) => setQ(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && results[0]) pick(results[0].slug)
            }}
            placeholder="A place, an order, a name in the lore"
            className="h-14 w-full bg-transparent font-serif text-lg text-white outline-none placeholder:italic placeholder:text-white/40"
          />
        </div>
        <ul className="max-h-[60vh] overflow-y-auto px-2 pb-3">
          {results.map((e, i) => (
            <li key={e.slug || "realm"}>
              <Button
                variant="plain"
                onClick={() => pick(e.slug)}
                className={cn("flex w-full items-center gap-3 rounded-md px-2 py-2 text-left transition-colors hover:bg-white/10 focus-visible:bg-white/10 focus-visible:outline-none", e.child && !needle && "pl-8")}
              >
                <img src={e.pic.thumb} alt="" loading="lazy" className={cn("shrink-0 rounded object-cover", e.child && !needle ? "size-8" : "size-10")} />
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 block font-display text-sm font-bold leading-tight text-white">{e.name}</span>
                  <span className="block font-mono text-[10px] uppercase tracking-label text-white/45">
                    {e.kind}
                    {needle && i >= byName.length ? " · Named in its lore" : ""}
                  </span>
                </span>
              </Button>
            </li>
          ))}
          {!results.length && <li className="px-3 py-6 text-center text-sm italic text-white/50">Nothing in the realm by that name.</li>}
        </ul>
      </DialogContent>
    </Dialog>
  )
}
