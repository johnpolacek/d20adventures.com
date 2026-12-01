// The book's contents, as a list. The hub sets it large across its spread, the running head's drawer sets it small.
// Each land carries its organizations as sub-entries, and its reading time where a book would put a page number.
import Link from "next/link"
import { cn } from "@d20/ui/utils"
import type { Toc } from "./book"

type Props = {
  toc: Toc
  current?: string | null
  size?: "spread" | "drawer"
  /** The hub's plate follows the entry under the pointer. */
  onPoint?: (slug: string | null) => void
  onNavigate?: () => void
  className?: string
}

export function TocList({ toc, current, size = "spread", onPoint, onNavigate, className }: Props) {
  const big = size === "spread"
  const point = (slug: string | null) => (onPoint ? { onPointerEnter: () => onPoint(slug), onFocus: () => onPoint(slug) } : {})

  return (
    <div className={cn(big ? "grid gap-x-12 gap-y-9 md:grid-cols-2" : "space-y-7", className)}>
      <div className={cn(big && "md:col-span-2")}>
        <PartTitle big={big}>Introduction</PartTitle>
        <Entry
          href={toc.intro.href}
          name={toc.intro.name}
          minutes={toc.intro.minutes}
          lit={current === "introduction"}
          big={big}
          onNavigate={onNavigate}
          subs={toc.intro.sections.map((s) => ({ href: `${toc.intro.href}#${s.id}`, name: s.title }))}
          {...point(null)}
        />
      </div>
      {/* On the spread, the first part fills the left column and the rest share the right, so both run about even. */}
      {(big ? [toc.parts.slice(0, 1), toc.parts.slice(1)] : [toc.parts]).map((column, i) => (
        <div key={i} className={cn(big ? "space-y-9" : "space-y-7")}>
          {column.map((part) => (
            <div key={part.id}>
              <PartTitle big={big}>{part.title}</PartTitle>
              <ol className={cn(big ? "space-y-3.5" : "space-y-2.5")}>
                {part.chapters.map((c) => (
                  <li key={c.slug}>
                    <Entry
                      href={c.href}
                      name={c.name}
                      minutes={c.minutes}
                      lit={current === c.slug}
                      big={big}
                      onNavigate={onNavigate}
                      subs={c.orgs.map((o) => ({ href: `${c.href}#${o.slug}`, name: o.name }))}
                      {...point(c.slug)}
                    />
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}

function PartTitle({ children, big }: { children: string; big: boolean }) {
  return (
    <h3 className={cn("mb-3 flex items-center gap-3 font-mono uppercase tracking-label text-accent-400/85", big ? "text-2xs" : "text-3xs")}>
      {children}
      <span aria-hidden className="h-px flex-1 bg-gradient-to-r from-accent-400/35 to-transparent" />
    </h3>
  )
}

function Entry({
  href,
  name,
  minutes,
  subs,
  lit,
  big,
  onNavigate,
  onPointerEnter,
  onFocus,
}: {
  href: string
  name: string
  minutes: number
  subs: { href: string; name: string }[]
  lit?: boolean
  big: boolean
  onNavigate?: () => void
  onPointerEnter?: () => void
  onFocus?: () => void
}) {
  return (
    <div onPointerEnter={onPointerEnter} onFocus={onFocus}>
      <Link
        href={href}
        onClick={onNavigate}
        aria-current={lit ? "page" : undefined}
        className={cn(
          "group flex items-baseline gap-2 font-display font-bold transition-colors duration-500 ease-max",
          big ? "text-xl sm:text-[1.4rem]" : "text-base",
          lit ? "text-accent-300" : "text-white hover:text-accent-300"
        )}
      >
        {lit && <span aria-hidden className="-ml-4 w-2 text-accent-400">✦</span>}
        <span className="leading-tight">{name}</span>
        <span aria-hidden className="relative -top-1 min-w-6 flex-1 border-b border-dotted border-white/20 transition-colors duration-500 ease-max group-hover:border-accent-400/50" />
        <span className={cn("shrink-0 font-mono font-normal tracking-label text-white/45", big ? "text-3xs" : "text-[0.6rem]")}>{minutes} Min</span>
      </Link>
      {subs.length > 0 && (
        <p className={cn("mt-0.5 font-serif italic leading-snug text-white/55", big ? "text-[0.95rem]" : "text-sm")}>
          {subs.map((s, i) => (
            <span key={s.href}>
              <Link href={s.href} onClick={onNavigate} className="whitespace-nowrap transition-colors duration-500 ease-max hover:text-accent-200">
                {s.name}
              </Link>
              {i < subs.length - 1 && <span aria-hidden className="px-1.5 not-italic text-accent-400/50">·</span>}{" "}
            </span>
          ))}
        </p>
      )}
    </div>
  )
}
