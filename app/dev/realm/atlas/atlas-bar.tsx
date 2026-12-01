"use client"

// The Atlas bar: the realm and its lands in one strip, held under the site header. It says where the reader is,
// lit, and what else there is. On a phone the lands scroll sideways and the lit one is brought into view.
import Link from "next/link"
import { useEffect, useRef, useState } from "react"
import { cn } from "@d20/ui/utils"
import type { AtlasPlace } from "./atlas"
import { ATLAS_BASE } from "./atlas"

export function AtlasBar({ realm, places, current }: { realm: string; places: AtlasPlace[]; current: string | null }) {
  const [top, setTop] = useState(64)
  const strip = useRef<HTMLDivElement>(null)

  // Sit right under the fixed site header, whatever height it has at this width.
  useEffect(() => {
    const header = document.querySelector<HTMLElement>("[data-site-header]")
    if (!header) return
    const measure = () => setTop(Math.round(header.getBoundingClientRect().height))
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(header)
    return () => observer.disconnect()
  }, [])

  // Bring the lit land into the strip's view without moving the page.
  useEffect(() => {
    const el = strip.current
    const lit = el?.querySelector<HTMLElement>("[data-current]")
    if (!el || !lit) return
    const box = el.getBoundingClientRect()
    const at = lit.getBoundingClientRect()
    el.scrollLeft += at.left - box.left - (box.width - at.width) / 2
  }, [current])

  return (
    <nav aria-label="Atlas of Myr" className="sticky z-30 w-full border-y border-white/10 bg-black/85 backdrop-blur-md" style={{ top }}>
      <div className="mx-auto flex max-w-7xl items-stretch">
        <Link
          href={ATLAS_BASE}
          aria-current={current === null ? "page" : undefined}
          className={cn(
            "group relative flex shrink-0 items-center gap-2 border-r border-white/10 px-4 py-3 font-display text-sm font-bold tracking-wide transition-colors duration-500 ease-max sm:px-5",
            current === null ? "text-accent-300" : "text-white/80 hover:text-accent-300"
          )}
        >
          <span aria-hidden className="text-accent-400/80">✦</span>
          <span>{realm}</span>
          {current === null && <span aria-hidden className="absolute inset-x-4 bottom-0 h-0.5 bg-accent-400 sm:inset-x-5" />}
        </Link>
        <div ref={strip} className="flex min-w-0 flex-1 items-stretch overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [mask-image:linear-gradient(to_right,transparent,black_16px,black_calc(100%-32px),transparent)]">
          {places.map((p) => {
            const lit = p.slug === current
            return (
              <Link
                key={p.slug}
                href={p.href}
                data-current={lit ? "" : undefined}
                aria-current={lit ? "page" : undefined}
                className={cn(
                  "relative flex shrink-0 items-baseline gap-1.5 whitespace-nowrap px-3 py-3 font-display text-sm lg:px-2.5 transition-colors duration-500 ease-max first:pl-4",
                  lit ? "text-accent-300" : "text-white/55 hover:text-white"
                )}
              >
                <span>{p.name.replace(/^The /, "")}</span>
                {lit && <span aria-hidden className="absolute inset-x-3 bottom-0 h-0.5 bg-accent-400 lg:inset-x-2.5" />}
              </Link>
            )
          })}
          <span aria-hidden className="w-6 shrink-0" />
        </div>
      </div>
    </nav>
  )
}
