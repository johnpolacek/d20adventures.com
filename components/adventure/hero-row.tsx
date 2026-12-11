import { Plus, ScrollText } from "@d20/ui/pen-icons"
import Link from "next/link"
import { Children, cloneElement, isValidElement, useEffect, useLayoutEffect, useRef, useState } from "react"
import type { CSSProperties, ReactElement, ReactNode } from "react"
import { Button, buttonClassName, buttonStyle } from "@d20/ui/button"
import { prefersReducedMotion } from "@d20/ui/motion"
import Image from "@d20/ui/native-image"
import { Tip } from "@d20/ui/tooltip"
import { initials, onBrokenImage } from "@d20/ui/utils"
import { pictureAt } from "@/lib/images"
import { cn } from "@/lib/utils"
import type { PC, PCTemplate } from "@/types/character"

// First sentence / paragraph of a hero's personality or background for the portrait card.
function heroFlavor(c: PC | PCTemplate): string | null {
  const source = c.personality?.trim() || c.background?.trim()
  if (!source) return null
  const firstLine = source.split(/\n+/)[0]?.trim()
  return firstLine || null
}

// A seated hero (or compact companion) in a lobby list: portrait, name and class in one clean row.
// Clicking the hero opens their character sheet. A tag says who plays a seated hero.
export function HeroRow(props: {
  character: PC | PCTemplate
  onOpen?: () => void
  tag?: ReactNode
  // `busyLabel` is the short label shown while `busy`: "Joining…".
  action?: { label: string; busy?: boolean; busyLabel?: string; onClick: () => void; disabled?: boolean; variant?: "primary" | "outline" }
  mine?: boolean
  className?: string
  style?: CSSProperties
}) {
  const c = props.character
  const [imgFailed, setImgFailed] = useState(false)
  const showImage = Boolean(c.image && !imgFailed)
  return (
    <li
      className={cn(
        "group flex min-w-0 flex-wrap items-center gap-2.5 rounded-xl border p-2.5 transition-[border-color,background-color] duration-150 sm:flex-nowrap sm:gap-3",
        props.mine
          ? "border-accent-300/45 bg-accent-300/[0.06] hover:border-accent-300/65"
          : "border-white/10 bg-white/[0.035] hover:border-white/20 hover:bg-white/[0.055]",
        props.className
      )}
      style={props.style}
    >
      <Button
        variant="plain"
        type="button"
        onClick={props.onOpen}
        className="flex min-w-0 flex-1 basis-36 items-center gap-3 text-left transition-opacity duration-100 active:opacity-75"
      >
        <span className="relative grid h-14 w-12 shrink-0 place-items-center overflow-hidden rounded-lg border border-white/15 bg-black/50 transition-colors group-hover:border-accent-300/35">
          {showImage ? (
            <Image
              ref={onBrokenImage(() => setImgFailed(true))}
              src={pictureAt(c.image, 96)}
              alt=""
              fill
              className="object-cover object-[50%_15%]"
              onError={() => setImgFailed(true)}
            />
          ) : (
            <span aria-hidden="true" className="font-display text-sm text-accent-300/80">
              {initials(c.name)}
            </span>
          )}
          <span aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-lg ring-1 ring-inset ring-white/10" />
        </span>
        <span className="min-w-0 flex-1">
          <Tip label={c.name}>
            <span
              dir="auto"
              className={cn(
                "block truncate font-display text-base leading-snug transition-colors",
                props.mine ? "text-accent-300" : "text-white group-hover:text-accent-200"
              )}
            >
              {c.name}
            </span>
          </Tip>
          {(c.race || c.archetype) && (
            <span className="block truncate font-sans text-xs text-white/65">
              {[c.race, c.archetype].filter(Boolean).join(" ")}
            </span>
          )}
        </span>
      </Button>
      {(props.tag || props.action) && (
        <div className="flex max-w-full shrink-0 flex-wrap items-center justify-end gap-2">
          {props.tag}
          {props.action && (
            <Button
              variant={props.action.variant ?? "outline"}
              size="xs"
              loading={props.action.busy}
              loadingLabel={props.action.busyLabel}
              disabled={props.action.disabled}
              onClick={props.action.onClick}
              className="max-w-full shrink-0 px-3"
            >
              <span className="truncate">{props.action.label}</span>
            </Button>
          )}
        </div>
      )}
    </li>
  )
}

// Tall art-first portrait gallery card for choosing a hero in the lobby. `wide` is the lone hero's card: the
// portrait beside their name, more of who they are, and a larger button.
export function HeroCard(props: {
  character: PC | PCTemplate
  onOpen?: () => void
  badge?: string
  wide?: boolean
  action: { label: string; busy?: boolean; busyLabel?: string; onClick: () => void; disabled?: boolean }
  className?: string
  style?: CSSProperties
}) {
  const c = props.character
  const [imgFailed, setImgFailed] = useState(false)
  const showImage = Boolean(c.image && !imgFailed)
  const flavor = heroFlavor(c)
  const level = c.sheet?.level
  const wide = Boolean(props.wide)
  // The wide card has room for a line of their past as well.
  const past = wide && c.personality?.trim() ? c.background?.trim().split(/\n+/)[0]?.trim() || null : null
  const roleLine = [c.race, c.archetype].filter(Boolean).join(" ")
  const kind = (
    <>
      {roleLine}
      {level ? <span className="text-white/55">{roleLine ? " · " : ""}Lv. {level}</span> : null}
    </>
  )

  return (
    <li
      className={cn(
        "group relative flex min-w-0 flex-col overflow-hidden rounded-xl border border-white/15 bg-[#0d0d13] hover-ring hover:border-accent-300/45 hover:shadow-[0_18px_40px_rgba(0,0,0,0.65)]",
        wide && "sm:flex-row",
        props.className
      )}
      style={props.style}
    >
      <Button
        variant="plain"
        type="button"
        onClick={props.onOpen}
        className={cn(
          "relative grid w-full place-items-center overflow-hidden bg-[#050508] text-left focus-visible:ring-inset",
          wide ? "aspect-[4/3.4] sm:aspect-auto sm:min-h-[21rem] sm:w-[44%] sm:shrink-0" : "aspect-[4/4.35]"
        )}
      >
        {showImage ? (
          <Image
            ref={onBrokenImage(() => setImgFailed(true))}
            src={pictureAt(c.image, wide ? 640 : 360)}
            alt={c.name}
            fill
            className="object-cover object-[50%_14%] transition-transform duration-500 ease-max group-hover:scale-[1.04]"
            onError={() => setImgFailed(true)}
          />
        ) : (
          <span aria-hidden="true" className="font-display text-4xl text-accent-300/40">
            {initials(c.name)}
          </span>
        )}
        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute from-[#0d0d13] to-transparent",
            wide
              ? "inset-x-0 bottom-0 h-1/4 bg-gradient-to-t sm:inset-x-auto sm:inset-y-0 sm:right-0 sm:h-auto sm:w-1/4 sm:bg-gradient-to-l"
              : "inset-x-0 bottom-0 h-3/5 bg-gradient-to-t via-[#0d0d13]/75"
          )}
        />
        {props.badge && (
          <span className="absolute top-3 left-3 z-10 max-w-[calc(100%-1.5rem)] truncate rounded-full border border-accent-300/40 bg-black/75 px-2.5 py-0.5 font-mono text-4xs uppercase tracking-label text-accent-200 backdrop-blur-sm">
            {props.badge}
          </span>
        )}
        {!wide && (
          <span className="absolute inset-x-3.5 bottom-2.5 z-10 block">
            <span dir="auto" title={c.name} className="block truncate font-display text-base leading-tight text-accent-200 transition-colors [text-shadow:0_2px_10px_#000] group-hover:text-accent-100 xl:text-lg">
              {c.name}
            </span>
            {(roleLine || level) && <span className="mt-0.5 block truncate font-sans text-xs font-medium text-white/80">{kind}</span>}
          </span>
        )}
      </Button>

      <div className={cn("flex min-w-0 flex-1 flex-col", wide ? "justify-center gap-4 px-5 py-5 sm:px-7 sm:py-7" : "gap-3 px-3.5 pt-2.5 pb-3.5")}>
        {wide && (
          <div className="min-w-0">
            <h3 dir="auto" className="font-display text-2xl leading-tight text-accent-200 transition-colors [overflow-wrap:anywhere] group-hover:text-accent-100 sm:text-3xl">{c.name}</h3>
            {(roleLine || level) && <p className="mt-1 font-sans text-sm font-medium text-white/80">{kind}</p>}
          </div>
        )}
        {flavor && (
          <p className={cn("font-serif leading-relaxed [overflow-wrap:anywhere]", wide ? "line-clamp-4 text-sm text-white/75" : "line-clamp-2 text-xs text-white/60")}>
            {flavor}
          </p>
        )}
        {past && <p className="line-clamp-3 font-serif text-xs leading-relaxed text-white/50 [overflow-wrap:anywhere]">{past}</p>}
        <div className={cn("flex flex-wrap items-center gap-2", wide ? "flex-row-reverse flex-wrap-reverse justify-end gap-x-4 gap-y-3 pt-2" : "mt-auto justify-between pt-1")}>
          <Button
            variant="plain"
            type="button"
            onClick={props.onOpen}
            className="inline-flex shrink-0 items-center gap-1.5 font-sans text-xs text-white/55 transition-colors hover:text-accent-200 active:opacity-70"
          >
            <ScrollText aria-hidden="true" className="size-3.5" />
            <span>{wide ? "Read Sheet" : "Sheet"}</span>
          </Button>
          <Button
            variant="epic"
            size={wide ? "sm" : "xs"}
            loading={props.action.busy}
            loadingLabel={props.action.busyLabel}
            disabled={props.action.disabled}
            onClick={props.action.onClick}
            className="max-w-full scale-100 hover:scale-[1.03]"
          >
            <span className="truncate">{props.action.label}</span>
          </Button>
        </div>
      </div>
    </li>
  )
}

// Dashed tall gallery card for building a custom character alongside the premade portraits.
export function CreateHeroCard(props: { href?: string; onClick?: () => void; prominent?: boolean; className?: string; style?: CSSProperties }) {
  const cardClasses =
    "group flex h-full min-h-[270px] w-full flex-col items-center justify-center gap-3.5 rounded-xl border border-dashed border-white/20 bg-[radial-gradient(circle_at_50%_35%,rgba(252,211,77,0.06),rgba(13,13,19,0.92))] p-6 text-center hover-ring hover:border-accent-300/45 hover:shadow-[0_18px_40px_rgba(0,0,0,0.55)]"
  const inner = (
    <>
      <span className="grid size-16 place-items-center rounded-full border border-dashed border-accent-300/45 bg-accent-300/[0.06] text-accent-300 transition-colors duration-500 ease-max group-hover:border-accent-200/70 group-hover:bg-accent-300/15 group-hover:text-accent-100">
        <Plus aria-hidden="true" className="size-7" strokeWidth={1.5} />
      </span>
      <span className="font-display text-lg leading-snug text-white transition-colors duration-500 ease-max group-hover:text-accent-200">
        Create New Character
      </span>
      <span className="max-w-[24ch] font-serif text-xs leading-relaxed text-white/55">
        Craft an original adventurer with your own species, class, and backstory.
      </span>
      <span
        className={buttonClassName(props.prominent ? "epic" : "outline", props.prominent ? "default" : "sm", cn("mt-1", props.prominent ? "scale-100 group-hover:scale-[1.02]" : "px-4"))}
        style={props.prominent ? buttonStyle("epic", "default") : undefined}
      >
        Open Builder
      </span>
    </>
  )

  return (
    <li className={cn("min-w-0", props.className)} style={props.style}>
      {props.onClick ? (
        <Button variant="plain" type="button" onClick={props.onClick} className={cardClasses}>
          {inner}
        </Button>
      ) : (
        <Link href={props.href ?? "#"} className={cardClasses}>
          {inner}
        </Link>
      )}
    </li>
  )
}

type Row = ReactElement<{ className?: string; style?: CSSProperties }>

// Longer than a row's exit.
const EXIT_MS = 150

// The rows of a lobby list. The rows there at first come in one after another, and a later one comes in as it joins.
// A row that leaves keeps its place while it goes out. Each row is keyed and takes `className` and `style`.
export function HeroRows({ children }: { children: ReactNode }) {
  const rows = Children.toArray(children).filter(isValidElement) as Row[]
  const keys = rows.map((row) => row.key).join(" ")
  const [first] = useState(() => new Map(rows.map((row, index) => [row.key, Math.min(index, 8)])))
  const [seen, setSeen] = useState(keys)
  const [gone, setGone] = useState<{ row: Row; at: number }[]>([])
  // The rows as last shown, so one that leaves goes out looking as it did.
  const last = useRef(rows)
  useLayoutEffect(() => {
    last.current = rows
  })
  if (seen !== keys) {
    const here = new Set(rows.map((row) => row.key))
    setSeen(keys)
    setGone([...gone.filter(({ row }) => !here.has(row.key)), ...last.current.flatMap((row, at) => (here.has(row.key) ? [] : [{ row, at }]))])
  }
  useEffect(() => {
    if (!gone.length) return
    const timer = setTimeout(() => setGone([]), prefersReducedMotion() ? 0 : EXIT_MS)
    return () => clearTimeout(timer)
  }, [gone])
  const list = rows.map((row) => cloneElement(row, { className: cn(row.props.className, "enter-rise"), style: { ...row.props.style, "--i": first.get(row.key) ?? 0 } as CSSProperties }))
  for (const { row, at } of gone) list.splice(Math.min(at, list.length), 0, cloneElement(row, { className: cn(row.props.className, "exit-rise") }))
  return list
}

// The small pill after a seated hero: who plays them.
export function HeroTag(props: { tone: "you" | "host" | "ai" | "player"; children: ReactNode }) {
  const tones = {
    you: "border-accent-300/35 bg-accent-300/15 text-accent-200",
    host: "border-accent-300/25 bg-accent-300/10 text-accent-200",
    ai: "border-sky-400/30 bg-sky-400/10 text-sky-200",
    player: "border-primary-300/30 bg-primary-400/15 text-primary-100",
  }
  return (
    <span className={cn("max-w-28 shrink-0 truncate rounded-full border px-2.5 py-0.5 font-sans text-3xs font-medium", tones[props.tone])}>
      {props.children}
    </span>
  )
}
