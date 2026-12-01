// The Compendium's shared pieces: prose, a page's head, cards for each kind of entry, and the pager.

import Link from "next/link"
import type { CSSProperties, ReactNode } from "react"
import Image from "@d20/ui/native-image"
import { Heading } from "@d20/ui/typography/heading"
import { dropCap, textShadow, textShadowSpread } from "@d20/ui/typography/styles"
import { cn } from "@d20/ui/utils"
import { picture, pictureAt } from "@/lib/images"
import { type Entry, type Folk, type Land, type Org, SECTIONS, firstSentence, imageOf, paragraphs, short } from "./data"

export function Prose({ text, lead, className }: { text: string; lead?: boolean; className?: string }) {
  return (
    <div className={cn("space-y-5 text-lg leading-relaxed text-white/85", className)}>
      {paragraphs(text).map((p, i) => (
        <p key={i} className={cn(i === 0 && lead && cn(dropCap, "text-white"))}>
          {p}
        </p>
      ))}
    </div>
  )
}

/** A small mono label, with a short gold rule before it. */
export function Kicker({ children, className, center }: { children: ReactNode; className?: string; center?: boolean }) {
  return (
    <Heading variant="h6" as="h6" className={cn("flex items-center gap-3 text-accent-300/90", center && "justify-center", className)} style={textShadow}>
      <span aria-hidden className="h-px w-6 bg-accent-400/60" />
      {children}
      {center && <span aria-hidden className="h-px w-6 bg-accent-400/60" />}
    </Heading>
  )
}

/** A picture across the top of a page, dark at its foot so a title stands on it. */
export function Hero({ image, alt, children, size = "entry", dim }: { image?: string; alt: string; children: ReactNode; size?: "hub" | "entry" | "index"; dim?: boolean }) {
  return (
    <header
      className={cn(
        "relative w-full overflow-hidden bg-black",
        size === "hub" ? "h-[62svh] min-h-[460px] max-h-[560px]" : size === "entry" ? "h-[52svh] min-h-[400px] max-h-[540px]" : "h-[34svh] min-h-[280px] max-h-[360px]"
      )}
    >
      {image && <Image {...picture(image)} alt={alt} fill priority className={cn("object-cover", dim && "opacity-60")} />}
      <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/50 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 h-[85%] bg-gradient-to-t from-black via-black/65 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 px-4 pb-8 sm:pb-12">{children}</div>
    </header>
  )
}

export function SectionHead({ kicker, title, id, children, className }: { kicker?: string; title: string; id?: string; children?: ReactNode; className?: string }) {
  return (
    <div className={cn("mb-6", className)}>
      {kicker && <Kicker className="mb-2">{kicker}</Kicker>}
      <Heading variant="h2" id={id} className="scroll-mt-32" style={textShadow}>
        {title}
      </Heading>
      {children && <p className="mt-2 max-w-2xl text-base text-white/60">{children}</p>}
    </div>
  )
}

/** What kind of entry this is, and where it sits, in a few words. */
export function placeLine(entry: Entry): string {
  if (entry.kind === "lands") return entry.region
  if (entry.kind === "organizations") return short(entry.seat.name)
  return entry.people.species.join(" · ")
}

const counts = (land: Land) =>
  [land.orgs.length && `${land.orgs.length} ${land.orgs.length === 1 ? "Organization" : "Organizations"}`, land.peoples.length && `${land.peoples.length} ${land.peoples.length === 1 ? "People" : "Peoples"}`]
    .filter(Boolean)
    .join(" · ")

/**
 * An entry as a card in an index. A row with a thumbnail on a phone, a picture with its name on it from `sm` up.
 */
export function EntryCard({ entry, i = 0 }: { entry: Entry; i?: number }) {
  const image = imageOf(entry)
  const lede = entry.kind === "lands" ? firstSentence(entry.location.description) : entry.kind === "organizations" ? firstSentence(entry.org.description) : entry.people.summary
  const meta = entry.kind === "lands" ? counts(entry) : entry.kind === "organizations" ? (entry.peoples.map((p) => p.name).join(" · ") || "Organization") : entry.home ? `From ${short(entry.home.name)}` : ""
  return (
    <Link
      href={entry.href}
      className="enter-rise group hover-ring relative flex h-full items-center gap-4 overflow-hidden rounded-xl border border-white/12 bg-white/[0.03] p-2 pr-4 hover:border-white/30 sm:block sm:min-h-[300px] sm:bg-black sm:p-0"
      style={{ "--i": Math.min(i, 8) } as CSSProperties}
    >
      <div className="relative size-[5.5rem] shrink-0 overflow-hidden rounded-lg sm:absolute sm:inset-0 sm:size-auto sm:rounded-none">
        {image && (
          <Image
            {...picture(image, "(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 96px")}
            alt=""
            fill
            loading="lazy"
            className={cn("object-cover transition-[scale,opacity] duration-1000 ease-max group-hover:scale-105", entry.kind === "peoples" && "sm:opacity-50")}
          />
        )}
        <div className="absolute inset-0 hidden bg-gradient-to-t from-black via-black/70 to-transparent to-90% sm:block" />
      </div>
      <div className="relative flex min-w-0 flex-col gap-1 sm:absolute sm:inset-x-0 sm:bottom-0 sm:p-5">
        <span className="font-mono text-3xs uppercase tracking-label text-accent-300/90" style={textShadow}>
          {entry.kind === "peoples" ? entry.people.species.join(" · ") : meta}
        </span>
        <span className={cn("font-display text-lg font-bold leading-tight text-white transition-colors duration-500 ease-max group-hover:text-accent-200 sm:text-2xl", entry.kind === "peoples" && "lg:text-xl")} style={textShadow}>
          {entry.name}
        </span>
        <span className="line-clamp-2 text-sm text-white/65 sm:line-clamp-3 sm:text-white/80" style={textShadow}>
          {lede}
        </span>
        {entry.kind === "peoples" && meta && <span className="mt-1 hidden font-mono text-3xs uppercase tracking-label text-white/50 sm:block">{meta}</span>}
      </div>
    </Link>
  )
}

/** An entry as a small row: a thumbnail, its name and where it sits. For the side panels of an entry's page. */
export function EntryRow({ entry, note }: { entry: Entry; note?: string }) {
  const image = imageOf(entry)
  return (
    <Link href={entry.href} className="group -mx-2 flex items-center gap-3 rounded-lg p-2 transition-colors duration-500 ease-max hover:bg-white/5">
      <span className="relative size-12 shrink-0 overflow-hidden rounded-md ring-1 ring-white/15">
        {image && <Image src={pictureAt(image, 96)} alt="" fill loading="lazy" className="object-cover" />}
      </span>
      <span className="min-w-0">
        <span className="block font-display text-base font-bold leading-tight text-white transition-colors duration-500 ease-max group-hover:text-accent-300">{entry.name}</span>
        <span className="mt-0.5 block truncate font-mono text-3xs uppercase tracking-label text-white/45">{note ?? placeLine(entry)}</span>
      </span>
    </Link>
  )
}

/** A titled group of rows, for an entry's side panel. */
export function Panel({ title, children, href, hrefLabel }: { title: string; children: ReactNode; href?: string; hrefLabel?: string }) {
  return (
    <section className="rounded-xl border border-white/10 bg-white/[0.03] p-4 sm:p-5">
      <Heading variant="h6" className="mb-2 text-accent-400/90">
        {title}
      </Heading>
      <div className="flex flex-col">{children}</div>
      {href && (
        <Link href={href} className="mt-2 block border-t border-white/10 pt-3 font-mono text-3xs uppercase tracking-label text-white/45 transition-colors duration-500 ease-max hover:text-accent-300">
          {hrefLabel} →
        </Link>
      )}
    </section>
  )
}

/** A land shown large in a side panel, with its picture: a seat or a homeland. */
export function LandFeature({ land, label }: { land: Land; label: string }) {
  return (
    <Link href={land.href} className="group hover-ring relative block overflow-hidden rounded-xl border border-white/15 hover:border-white/30">
      <div className="relative aspect-[16/9]">
        <Image {...picture(land.location.image, "(min-width: 1024px) 320px, 100vw")} alt="" fill loading="lazy" className="object-cover transition-[scale] duration-1000 ease-max group-hover:scale-105" />
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent" />
        <div className="absolute inset-x-4 bottom-3">
          <span className="block font-mono text-3xs uppercase tracking-label text-accent-300" style={textShadow}>
            {label}
          </span>
          <span className="block font-display text-xl font-bold text-white transition-colors duration-500 ease-max group-hover:text-accent-200" style={textShadow}>
            {land.name} →
          </span>
        </div>
      </div>
    </Link>
  )
}

/** The foot of an entry's page: the entries either side in its section, and the way back to the section. */
export function Pager({ prev, next, section }: { prev: Entry; next: Entry; section: Entry["kind"] }) {
  const s = SECTIONS.find((x) => x.id === section)!
  return (
    <nav aria-label={`More ${s.label}`} className="border-t border-white/10 px-4 py-12 sm:py-16">
      <div className="mx-auto max-w-6xl">
        <div className="grid grid-cols-2 gap-3 sm:gap-6">
          <PagerCard entry={prev} label={`Previous ${s.one}`} />
          <PagerCard entry={next} label={`Next ${s.one}`} right />
        </div>
        <div className="mt-8 flex justify-center">
          <Link href={s.href} className="font-display text-sm font-bold uppercase tracking-label text-accent-300 transition-colors duration-500 ease-max hover:text-white">
            All {s.label}
          </Link>
        </div>
      </div>
    </nav>
  )
}

function PagerCard({ entry, label, right }: { entry: Entry; label: string; right?: boolean }) {
  const image = imageOf(entry)
  return (
    <Link href={entry.href} className="group hover-ring relative flex min-h-[132px] overflow-hidden rounded-xl border border-white/15 bg-black hover:border-white/30 sm:min-h-[200px]">
      {image && <Image {...picture(image, "(min-width: 640px) 50vw, 50vw")} alt="" fill loading="lazy" className="object-cover opacity-70 transition-[scale,opacity] duration-1000 ease-max group-hover:scale-105 group-hover:opacity-100" />}
      <div className="absolute inset-0 bg-gradient-to-t from-black via-black/50 to-transparent" />
      <div className={cn("relative mt-auto flex w-full flex-col gap-1 p-3.5 sm:p-6", right && "items-end text-right")}>
        <span className="font-mono text-3xs uppercase tracking-label text-accent-400" style={textShadow}>
          {right ? (
            <>
              {label.split(" ")[0]}
              <span className="max-sm:hidden"> {label.split(" ").slice(1).join(" ")}</span> →
            </>
          ) : (
            <>
              ← {label.split(" ")[0]}
              <span className="max-sm:hidden"> {label.split(" ").slice(1).join(" ")}</span>
            </>
          )}
        </span>
        <span className="font-display text-base font-bold leading-tight text-white sm:text-2xl" style={textShadowSpread}>
          {entry.name}
        </span>
      </div>
    </Link>
  )
}

/** A thin rule between parts of a page. */
export function Rule() {
  return <div aria-hidden className="mx-auto h-px w-full max-w-6xl bg-gradient-to-r from-transparent via-white/15 to-transparent" />
}

export type { Folk, Land, Org }
