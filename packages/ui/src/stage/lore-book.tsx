"use client"

// The realm's lore book: a folio in the journal drawer. Wide, its index rail sits beside the reading page. Narrow (the
// drawer, a phone), the index comes first and an entry opens over it, with a way back. An entry the party has not found
// carries nothing to read, so it shows only as an undiscovered line.

import { type KnownLore, LORE_CATEGORIES, LORE_CATEGORY_NAMES, type LoreBlock, type LoreCategory, type LoreEntry, type LoreInline } from "@d20/gm-core/story/journal"
import { type RefObject, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { Button } from "../button"
import { Input } from "../input"
import { ChevronLeft, Lock, Search, X } from "../pen-icons"
import { Presence, Swap } from "../presence"
import { Ornament } from "../typography/ornament"
import { dropCapSmall } from "../typography/styles"
import { cn } from "../utils"
import { eyebrow } from "./hud"

// The container width, in px, from which the book lays out as a folio. The `@min-[640px]` classes below say the same.
const WIDE = 640

// What the undiscovered entries of a category are called in the index, one and more than one.
const UNFOUND: Record<LoreCategory, [string, string]> = {
  history: ["Forgotten Chapter", "Forgotten Chapters"],
  faith: ["Hidden Teaching", "Hidden Teachings"],
  factions: ["Unknown Faction", "Unknown Factions"],
  places: ["Undiscovered Place", "Undiscovered Places"],
  people: ["Stranger Not Yet Met", "Strangers Not Yet Met"],
}
const unfound = (c: LoreCategory, n: number) => `${n} ${UNFOUND[c][n === 1 ? 0 : 1]}`

// A wider hit area for a small control, drawn by nothing, so a finger finds it without the control growing.
const reach = "after:absolute after:-inset-x-1.5 after:-inset-y-2.5 after:content-['']"

// Scene titles in the journal wear this warm parchment gold.
const titleInk = "text-brass-pale"

const isKnown = (e: LoreEntry): e is KnownLore => !e.locked
const inlineText = (runs: LoreInline[]) => runs.map((r) => (typeof r === "string" ? r : r.bold)).join("")
const blockText = (b: LoreBlock) => (b.kind === "paragraph" ? inlineText(b.text) : b.kind === "heading" ? b.text : b.items.map(inlineText).join(" "))
// Lower case without accents, so "thylun" finds Thylún.
const fold = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase()

// Whether the book's own box is wide enough for the folio. The layout itself is container queries; this only steers
// behaviour that CSS cannot, such as which pane a step animates. Measured before paint.
function useWide(ref: RefObject<HTMLElement | null>) {
  const [wide, setWide] = useState(false)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const sync = () => setWide(el.clientWidth >= WIDE)
    sync()
    const watch = new ResizeObserver(sync)
    watch.observe(el)
    return () => watch.disconnect()
  }, [ref])
  return wide
}

// Entries the party learns while the book is open, until each is read.
function useFresh(known: readonly KnownLore[]) {
  const seen = useRef<Set<string> | null>(null)
  const [fresh, setFresh] = useState<ReadonlySet<string>>(() => new Set())
  useEffect(() => {
    if (!seen.current) {
      seen.current = new Set(known.map((e) => e.id))
      return
    }
    const added = known.filter((e) => !seen.current?.has(e.id)).map((e) => e.id)
    if (!added.length) return
    for (const id of added) seen.current.add(id)
    setFresh((had) => new Set([...had, ...added]))
  }, [known])
  const read = (id: string) =>
    setFresh((had) => {
      if (!had.has(id)) return had
      const next = new Set(had)
      next.delete(id)
      return next
    })
  return [fresh, read] as const
}

// Entries under their index headings, in the order the headings first appear. Those with no heading come first.
function grouped(list: readonly KnownLore[]) {
  const groups = new Map<string, KnownLore[]>()
  for (const e of list) {
    const key = e.group ?? ""
    groups.set(key, [...(groups.get(key) ?? []), e])
  }
  return [...groups].sort(([a], [b]) => Number(Boolean(a)) - Number(Boolean(b)))
}

function Inline({ runs }: { runs: LoreInline[] }) {
  return runs.map((r, i) =>
    typeof r === "string" ? (
      r
    ) : (
      <strong key={i} className="font-medium text-accent-soft">
        {r.bold}
      </strong>
    )
  )
}

// Reading prose: 13px in the drawer, 15px on the folio, each near 66 characters to the line at most.
const prose = "font-serif text-xs leading-[1.7] text-soft-foreground text-pretty @min-[640px]:text-sm @min-[640px]:leading-[1.75]"
// The drop cap two lines deep in the drawer and three on the folio.
const dropCapFolio = cn(dropCapSmall, "@min-[640px]:first-letter:mt-1 @min-[640px]:first-letter:mr-3 @min-[640px]:first-letter:text-[3.4em]")

function Body({ blocks }: { blocks: LoreBlock[] }) {
  const first = blocks.findIndex((b) => b.kind === "paragraph")
  return blocks.map((b, i) => {
    if (b.kind === "heading")
      return (
        <h3 key={i} className={cn("mt-7 mb-2.5 font-display text-sm tracking-wide text-balance @min-[640px]:text-base", titleInk)}>
          {b.text}
        </h3>
      )
    if (b.kind === "list")
      return (
        <ul key={i} className={cn(prose, "mb-4 list-disc space-y-2 pl-4 marker:text-accent-400/60")}>
          {b.items.map((item, n) => (
            <li key={n} className="pl-1">
              <Inline runs={item} />
            </li>
          ))}
        </ul>
      )
    return (
      <p key={i} className={cn(prose, "mb-3.5", i === first && dropCapFolio)}>
        <Inline runs={b.text} />
      </p>
    )
  })
}

function Article({ entry, heading }: { entry: KnownLore; heading: RefObject<HTMLHeadingElement | null> }) {
  return (
    <article aria-labelledby={`lore-${entry.id}`} className="mx-auto w-full max-w-[66ch] px-5 pt-5 pb-10 @min-[640px]:px-10 @min-[640px]:pt-9 @min-[640px]:pb-14">
      <header className="text-center">
        <p className={cn(eyebrow, "text-accent-400/80")}>{entry.group ?? LORE_CATEGORY_NAMES[entry.category]}</p>
        <h2 ref={heading} id={`lore-${entry.id}`} tabIndex={-1} className={cn("mt-2 font-display text-xl leading-tight text-balance outline-none @min-[640px]:text-2xl", titleInk)}>
          {entry.title}
        </h2>
        {entry.summary && <p className="mx-auto mt-2.5 max-w-[48ch] font-serif text-xs leading-snug text-muted-foreground italic text-balance @min-[640px]:text-sm">{entry.summary}</p>}
      </header>
      <Ornament className="my-5 @min-[640px]:my-6" />
      <Body blocks={entry.body} />
    </article>
  )
}

// What the reading page shows with no entry to read.
function Blank({ children }: { children: string }) {
  return (
    <div className="flex h-full min-h-48 flex-col items-center justify-center gap-4 px-8 text-center">
      <Ornament className="opacity-60" />
      <p className="max-w-[32ch] font-serif text-xs text-muted-foreground italic">{children}</p>
    </div>
  )
}

function IndexLine({ entry, marked, fresh, meta, onOpen }: { entry: KnownLore; marked: boolean; fresh: boolean; meta?: string; onOpen: () => void }) {
  return (
    <li className={cn(fresh && "enter-rise")}>
      <Button
        variant="plain"
        type="button"
        onClick={onOpen}
        data-lore={entry.id}
        aria-current={marked ? "true" : undefined}
        className={cn(
          "flex w-full items-start justify-start gap-2 rounded-r-hud border-l py-1.5 pr-2 pl-3 text-left font-serif text-xs leading-snug",
          marked ? "border-accent bg-accent/[.07] text-accent-soft" : "border-foreground/10 text-soft-foreground hover:border-accent/50 hover:text-foreground"
        )}
      >
        <span className="min-w-0 flex-1">
          {entry.title}
          {meta && <span className="mt-0.5 block truncate font-mono text-4xs tracking-wide text-muted-foreground">{meta}</span>}
        </span>
        {fresh && (
          <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-accent shadow-[0_0_6px_var(--color-accent)]">
            <span className="sr-only">Newly learned</span>
          </span>
        )}
      </Button>
    </li>
  )
}

const groupHeading = "mb-1.5 px-3 font-display text-3xs tracking-wide text-accent-400/75 uppercase"

export function LoreBook({ entries, compact = false }: { entries: readonly LoreEntry[]; compact?: boolean }) {
  const root = useRef<HTMLDivElement>(null)
  const indexPane = useRef<HTMLDivElement>(null)
  const articlePane = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const wide = useWide(root)

  const known = useMemo(() => entries.filter(isKnown), [entries])
  const [fresh, read] = useFresh(known)
  const haystack = useMemo(() => new Map(known.map((e) => [e.id, fold([e.title, e.summary ?? "", e.group ?? "", ...e.body.map(blockText)].join("\n"))])), [known])
  const categories = LORE_CATEGORIES.filter((c) => entries.some((e) => e.category === c))

  const [picked, setPicked] = useState<LoreCategory | null>(null)
  const [query, setQuery] = useState("")
  // The entry the player chose. It stays chosen while a filter or a category hides it, so it comes back after.
  const [chosen, setChosen] = useState<string | null>(null)
  // Narrow only: which pane shows, and whether the player has stepped between them, so the step animates.
  const [view, setView] = useState<"index" | "article">("index")
  const [stepped, setStepped] = useState(false)
  const indexScroll = useRef(0)
  const focusBack = useRef(false)

  const category = picked && categories.includes(picked) ? picked : (categories[0] ?? null)
  const searching = fold(query).trim().length > 0

  // Searching reads the whole book, title hits first within each category. Otherwise the category's entries.
  const visible = useMemo(() => {
    const terms = fold(query).split(/\s+/).filter(Boolean)
    if (!terms.length) return known.filter((e) => e.category === category)
    const hits = known.filter((e) => terms.every((t) => haystack.get(e.id)?.includes(t)))
    const inTitle = (e: KnownLore) => Number(!terms.every((t) => fold(e.title).includes(t)))
    return LORE_CATEGORIES.flatMap((c) => hits.filter((e) => e.category === c).sort((a, b) => inTitle(a) - inTitle(b)))
  }, [known, haystack, category, query])

  const current = visible.find((e) => e.id === chosen) ?? visible[0] ?? (searching ? known.find((e) => e.id === chosen) : undefined) ?? null
  const reading = view === "article" && current !== null
  // In the drawer nothing is marked until the player has chosen something.
  const marked = wide || chosen ? current?.id : undefined

  const locked = entries.filter((e) => e.locked && e.category === category)
  const total = entries.filter((e) => e.category === category).length

  const open = (entry: KnownLore) => {
    if (indexPane.current) indexScroll.current = indexPane.current.scrollTop
    setChosen(entry.id)
    setPicked(entry.category)
    read(entry.id)
    setView("article")
    setStepped(true)
  }
  const back = () => {
    focusBack.current = true
    setView("index")
    setStepped(true)
  }
  const choose = (c: LoreCategory) => {
    setPicked(c)
    setQuery("")
    if (view === "article") setView("index")
  }
  const filter = (text: string) => {
    setQuery(text)
    if (view === "article") setView("index")
  }

  // A new page starts at its top.
  useLayoutEffect(() => {
    if (articlePane.current) articlePane.current.scrollTop = 0
  }, [current?.id, reading])

  // The narrow step: the page's title takes focus as it opens, and the entry read takes it back on return, where the
  // index was left.
  useLayoutEffect(() => {
    if (wide || !stepped) return
    if (reading) heading.current?.focus({ preventScroll: true })
    else if (indexPane.current) {
      indexPane.current.scrollTop = indexScroll.current
      if (focusBack.current && current) indexPane.current.querySelector<HTMLElement>(`[data-lore="${CSS.escape(current.id)}"]`)?.focus({ preventScroll: true })
    }
    focusBack.current = false
  }, [reading]) // Only the step itself, not each change of entry.

  if (!entries.length) {
    return (
      <div ref={root} className="@container flex h-full min-h-0 w-full flex-1 flex-col">
        <Blank>The lore book is empty. What the party learns of the realm is written here.</Blank>
      </div>
    )
  }

  const results = (
    <>
      <p className="mb-3 px-3 font-mono text-4xs tracking-wide text-muted-foreground uppercase">
        {visible.length} {visible.length === 1 ? "Match" : "Matches"}
      </p>
      {LORE_CATEGORIES.map((c) => {
        const list = visible.filter((e) => e.category === c)
        if (!list.length) return null
        return (
          <section key={c} className="mb-4">
            <h4 className={groupHeading}>{LORE_CATEGORY_NAMES[c]}</h4>
            <ul className="space-y-px">
              {list.map((e) => (
                <IndexLine key={e.id} entry={e} marked={marked === e.id} fresh={fresh.has(e.id)} meta={e.group} onOpen={() => open(e)} />
              ))}
            </ul>
          </section>
        )
      })}
    </>
  )

  const contents = (
    <>
      {grouped(visible).map(([group, list]) => (
        <section key={group || "-"} className="mb-4">
          {group && <h4 className={groupHeading}>{group}</h4>}
          <ul className="space-y-px">
            {list.map((e) => (
              <IndexLine key={e.id} entry={e} marked={marked === e.id} fresh={fresh.has(e.id)} onOpen={() => open(e)} />
            ))}
          </ul>
        </section>
      ))}
      {locked.length > 0 && (
        <>
          {/* What is still to find, as one sealed line and a tally, never a list of blanks. */}
          <div className={cn("px-3", visible.length > 0 && "mt-2 border-t border-foreground/10 pt-3")}>
            <p className="flex items-center gap-2 font-serif text-2xs text-muted-foreground/75 italic">
              <Lock size={11} className="shrink-0 opacity-70" />
              {category && unfound(category, locked.length)}
            </p>
            <p className="mt-2 font-mono text-4xs tracking-wide text-muted-foreground/75 uppercase">
              {total - locked.length} of {total} Found
            </p>
          </div>
        </>
      )}
    </>
  )

  return (
    <div ref={root} className="@container flex h-full min-h-0 w-full flex-1 flex-col">
      {/* Narrow, an open entry takes the whole page: its way back stands in for the categories and the search. */}
      <div className={cn("flex shrink-0 flex-col gap-2.5 border-b border-foreground/15 px-5 @min-[640px]:flex-row @min-[640px]:items-center @min-[640px]:gap-6 @min-[640px]:px-6", compact ? "gap-2 py-2" : "pt-3 pb-3", reading && "@max-[640px]:hidden")}>
        {/* Each category filters the one index below, so these are pressed buttons, not tabs with panels of their own. */}
        <div role="group" aria-label="Lore categories" className="-my-2.5 flex min-w-0 gap-4 overflow-x-auto py-2.5 [scrollbar-width:none]">
          {categories.map((c) => {
            const on = c === category && !searching
            return (
              <Button
                variant="plain"
                key={c}
                type="button"
                aria-pressed={on}
                onClick={() => choose(c)}
                className={cn(
                  "relative shrink-0 border-b py-0.5 font-display text-2xs tracking-wide whitespace-nowrap",
                  reach,
                  on ? "border-accent text-accent" : "border-transparent text-muted-foreground hover:text-foreground"
                )}
              >
                {LORE_CATEGORY_NAMES[c]}
                {known.some((e) => e.category === c && fresh.has(e.id)) && (
                  <span className="absolute -top-0.5 -right-2 h-[5px] w-[5px] rounded-full bg-accent-500 shadow-[0_0_6px_#fcd34d80]">
                    <span className="sr-only">, newly learned</span>
                  </span>
                )}
              </Button>
            )
          })}
        </div>
        <div className="relative flex min-w-0 items-center @min-[640px]:ml-auto @min-[640px]:w-56">
          <Search size={14} className="pointer-events-none absolute left-2.5 text-muted-foreground" />
          <Input
            plain
            value={query}
            onChange={(e) => filter(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape" && query) {
                e.stopPropagation()
                filter("")
              }
            }}
            placeholder="Search the Lore"
            aria-label="Search the lore book"
            autoComplete="off"
            spellCheck={false}
            className="w-full min-w-0 rounded-hud border border-foreground/20 bg-black/35 py-1.5 pr-8 pl-8 font-serif text-xs text-foreground transition-colors duration-150 placeholder:text-muted-foreground/60 placeholder:italic focus:border-accent/60 focus:ring-2 focus:ring-accent/30 focus:outline-none"
          />
          <Presence show={searching} motion="fade" asChild>
            <Button
              variant="plain"
              type="button"
              onClick={() => filter("")}
              aria-label="Clear the search"
              className={cn("absolute right-1 size-6 rounded-hud text-muted-foreground hover:text-foreground", reach)}
            >
              <X size={12} />
            </Button>
          </Presence>
        </div>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 grid-rows-[minmax(0,1fr)] @min-[640px]:grid-cols-[minmax(13rem,15rem)_minmax(0,1fr)]">
        <div
          ref={indexPane}
          className={cn(
            "min-h-0 overflow-y-auto overscroll-contain [scrollbar-width:thin] @min-[640px]:border-r @min-[640px]:border-accent-400/15 @min-[640px]:bg-black/20",
            compact ? "px-2 py-2.5" : "px-2 py-4",
            reading && "@max-[640px]:hidden",
            !wide && stepped && !reading && "enter-left"
          )}
        >
          <nav aria-label="Lore index">
            <Swap id={searching ? "search" : (category ?? "")} motion="fade" initial={false}>
              {searching && !visible.length ? (
                <p className="px-3 py-8 text-center font-serif text-xs text-muted-foreground italic">Nothing in the lore book mentions “{query.trim()}”.</p>
              ) : searching ? (
                results
              ) : (
                contents
              )}
            </Swap>
          </nav>
        </div>

        <div
          ref={articlePane}
          className={cn(
            "relative min-h-0 overflow-y-auto overscroll-contain [scrollbar-width:thin] @min-[640px]:bg-[radial-gradient(ellipse_at_top,#f0d6b20a,transparent_65%)]",
            !reading && "@max-[640px]:hidden",
            !wide && stepped && reading && "enter-right"
          )}
        >
          {!wide && reading && (
            <div className="stage-grain sticky top-0 z-10 flex items-center gap-3 border-b border-foreground/10 bg-panel px-3 py-1.5">
              <Button variant="plain" type="button" onClick={back} className={cn(eyebrow, "relative inline-flex items-center gap-1 py-1 text-muted-foreground hover:text-accent", reach)}>
                <ChevronLeft size={12} />
                Back to the Index
              </Button>
            </div>
          )}
          {(wide || reading) && (
            <Swap id={current?.id ?? "none"} motion="fade" initial={false}>
              {current ? (
                <Article entry={current} heading={heading} />
              ) : (
                <Blank>{category && !searching ? `Nothing in ${LORE_CATEGORY_NAMES[category]} is known yet. Each entry is written here as the party learns it.` : "Choose an entry from the index."}</Blank>
              )}
            </Swap>
          )}
        </div>
      </div>
    </div>
  )
}
