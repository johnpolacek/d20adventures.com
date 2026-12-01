"use client"

// The hub's contents spread: a plate on the left page, the contents on the right. The plate shows the realm, and the
// land whose entry the reader points at, so the pictures follow the words instead of leading them.
import { useState } from "react"
import Image from "@d20/ui/native-image"
import { cn } from "@d20/ui/utils"
import type { Pic, Toc } from "./book"
import { TocList } from "./toc-list"

export function ContentsSpread({ toc, realmPic, children }: { toc: Toc; realmPic: Pic; children: React.ReactNode }) {
  const [pointed, setPointed] = useState<string | null>(null)
  const chapters = toc.parts.flatMap((p) => p.chapters.map((c) => ({ ...c, part: p.title })))
  const shown = chapters.find((c) => c.slug === pointed)

  return (
    <div className="mx-auto grid w-full max-w-[80rem] gap-x-16 gap-y-8 px-4 pb-16 pt-8 sm:px-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:pb-24 lg:pt-12">
      <div className="min-w-0 lg:col-start-2 lg:row-start-1">{children}</div>

      {/* The left page: the plate. Sticky on a wide screen, so it stays beside the contents. */}
      <figure className="lg:sticky lg:top-32 lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:self-start">
        <div className="relative aspect-[4/3] overflow-hidden rounded-sm border border-accent-400/25 bg-zinc-950 ring-[6px] ring-black lg:aspect-[4/5]">
          <Image src={realmPic.src} srcSet={realmPic.srcSet} sizes="(min-width: 1024px) 40vw, 100vw" alt={toc.title} fill priority className={cn("object-cover transition-opacity duration-700 ease-max", shown && "opacity-0")} />
          {chapters.map((c) => (
            <Image key={c.slug} src={c.thumb} alt="" fill loading="lazy" className={cn("hidden object-cover opacity-0 transition-opacity duration-700 ease-max lg:block", pointed === c.slug && "opacity-100")} />
          ))}
          <div aria-hidden className="pointer-events-none absolute inset-2 rounded-[1px] border border-accent-200/15" />
        </div>
        <figcaption className="mt-3 flex items-baseline justify-between gap-4 border-t border-white/10 pt-2.5">
          <span className="font-serif text-sm italic text-white/70">{shown ? shown.name : `The ${toc.title}`}</span>
          <span className="font-mono text-3xs uppercase tracking-label text-accent-400/70">{shown ? shown.part : "Frontispiece"}</span>
        </figcaption>
      </figure>

      {/* The right page: the title, then the contents. */}
      <div className="min-w-0 lg:col-start-2">
        <section aria-labelledby="contents" className="lg:mt-4">
          <h2 id="contents" className="mb-7 font-display text-sm font-bold uppercase tracking-[0.3em] text-accent-300">
            Contents
          </h2>
          <div onPointerLeave={() => setPointed(null)}>
            <TocList toc={toc} onPoint={setPointed} />
          </div>
        </section>
      </div>
    </div>
  )
}
