"use client"

// The Compendium's one navigation, held under the site header on every page.
//
//   Phone:   ✦ / Lands / Kordavos ..................  ‹  ›  [Contents]
//   Desktop: ✦ Realm of Myr | Lands  Organizations  Peoples  Ways of Myr .... ‹ Previous   Next ›  [Contents]
//
// The trail says where the reader is and is the way back up. The arrows step through the section. Contents opens a
// sheet with every entry of every section, the current one lit: from the foot of the screen on a phone, from the
// right on a wide screen.

import Link from "next/link"
import { useEffect, useRef, useState } from "react"
import { ChevronLeft, ChevronRight, X } from "@d20/ui/pen-icons"
import { Drawer, DrawerClose, DrawerContent, DrawerTitle, DrawerTrigger } from "@d20/ui/drawer"
import { cn } from "@d20/ui/utils"
import type { NavModel, NavPlace } from "./data"

function useHeaderHeight() {
  const [top, setTop] = useState<number | null>(null)
  useEffect(() => {
    const header = document.querySelector<HTMLElement>("[data-site-header]")
    if (!header) return
    const measure = () => setTop(Math.round(header.getBoundingClientRect().height))
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(header)
    return () => observer.disconnect()
  }, [])
  return top
}

function useWide() {
  const [wide, setWide] = useState(false)
  useEffect(() => {
    const query = window.matchMedia("(min-width: 1024px)")
    const update = () => setWide(query.matches)
    update()
    query.addEventListener("change", update)
    return () => query.removeEventListener("change", update)
  }, [])
  return wide
}

const crumb = "shrink-0 transition-colors duration-500 ease-max hover:text-accent-300"
const iconButton =
  "flex size-9 shrink-0 items-center justify-center rounded-md border border-white/10 text-white/70 transition-[color,border-color,background-color] duration-500 ease-max hover:border-white/25 hover:bg-white/5 hover:text-accent-300"

export function CompendiumNav({ model, place }: { model: NavModel; place: NavPlace }) {
  const top = useHeaderHeight()
  const wide = useWide()
  const section = model.sections.find((s) => s.id === place.section)

  return (
    <nav
      aria-label="Compendium"
      className="sticky top-[62px] z-30 mt-[62px] w-full border-b border-white/10 bg-black/90 backdrop-blur-md sm:top-[46px] sm:mt-[46px]"
      // The site header is fixed over the page, so the bar starts below it as well as sticking there.
      style={{ ...(top !== null ? { top, marginTop: top } : {}), viewTransitionName: "compendium-nav" }}
    >
      <div className="mx-auto flex h-12 max-w-7xl items-center gap-2 px-4 sm:h-14 sm:gap-3 lg:px-6">
        {/* The trail. On a wide screen the sections stand as tabs, so the trail is only the realm. */}
        <ol className="flex min-w-0 flex-1 items-center gap-2 font-display text-sm text-white/60 lg:flex-none">
          <li className="shrink-0">
            <Link href={model.home} aria-current={place.section === null ? "page" : undefined} className={cn(crumb, "flex items-center gap-2 font-bold", place.section === null ? "text-accent-300" : "text-white/85")}>
              <span aria-hidden className="text-accent-400">✦</span>
              <span className={cn(place.section !== null && "max-sm:sr-only")}>{model.realm}</span>
            </Link>
          </li>
          {section && !place.entry && (
            <li className="flex min-w-0 shrink-0 items-center gap-2 lg:hidden">
              <span aria-hidden className="text-white/25">/</span>
              <span aria-current="page" className="text-accent-300">
                {section.label}
              </span>
            </li>
          )}
          {section && place.entry && (
            // On an entry the hero carries its name, so the trail is the way back up to its section.
            <li className="flex min-w-0 items-center gap-2 lg:hidden">
              <span aria-hidden className="text-white/25">/</span>
              <Link href={section.href} className={cn(crumb, "flex min-w-0 items-center gap-1 text-white/80")}>
                <ChevronLeft aria-hidden className="size-4 shrink-0 text-accent-400" />
                <span className="truncate">{section.label}</span>
              </Link>
            </li>
          )}
        </ol>

        <div aria-hidden className="hidden h-6 w-px bg-white/10 lg:block" />
        <ul className="hidden items-stretch self-stretch lg:flex">
          {model.sections.map((s) => {
            const lit = s.id === place.section
            return (
              <li key={s.id} className="flex">
                <Link
                  href={s.href}
                  aria-current={lit && !place.entry ? "page" : undefined}
                  className={cn("relative flex items-center px-3 font-display text-sm transition-colors duration-500 ease-max xl:px-4", lit ? "text-accent-300" : "text-white/60 hover:text-white")}
                >
                  {s.label}
                  {lit && <span aria-hidden className="absolute inset-x-3 bottom-0 h-0.5 bg-accent-400 xl:inset-x-4" />}
                </Link>
              </li>
            )
          })}
        </ul>

        <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
          {place.prev && (
            <Link href={place.prev.href} className={cn(iconButton, "max-sm:hidden xl:w-auto xl:max-w-[13rem] xl:gap-1 xl:pl-1.5 xl:pr-3")} aria-label={`Previous: ${place.prev.name}`}>
              <ChevronLeft aria-hidden className="size-4 shrink-0" />
              <span className="hidden truncate font-display text-sm xl:inline">{place.prev.name}</span>
            </Link>
          )}
          {place.next && (
            <Link href={place.next.href} className={cn(iconButton, "max-sm:hidden xl:w-auto xl:max-w-[13rem] xl:gap-1 xl:pl-3 xl:pr-1.5")} aria-label={`Next: ${place.next.name}`}>
              <span className="hidden truncate font-display text-sm xl:inline">{place.next.name}</span>
              <ChevronRight aria-hidden className="size-4 shrink-0" />
            </Link>
          )}
          <Contents model={model} place={place} side={wide ? "right" : "bottom"} />
        </div>
      </div>
    </nav>
  )
}

function Contents({ model, place, side }: { model: NavModel; place: NavPlace; side: "right" | "bottom" }) {
  const list = useRef<HTMLDivElement>(null)
  const current = place.entry ?? (place.section ? model.sections.find((s) => s.id === place.section)?.href : model.home)

  return (
    <Drawer
      side={side}
      onOpenChangeComplete={(open: boolean) => {
        // Bring the lit entry into the sheet's view.
        if (open) list.current?.querySelector<HTMLElement>("[aria-current]")?.scrollIntoView({ block: "center" })
      }}
    >
      <DrawerTrigger
        data-contents
        className="flex h-9 shrink-0 items-center gap-2 rounded-md border border-accent-400/40 bg-accent-400/10 px-3 font-display text-sm font-bold text-accent-200 transition-[border-color,background-color,color] duration-500 ease-max hover:border-accent-300 hover:bg-accent-400/20 hover:text-accent-100"
      >
        <span aria-hidden className="flex flex-col gap-[3px]">
          <span className="block h-px w-3.5 bg-current" />
          <span className="block h-px w-3.5 bg-current" />
          <span className="block h-px w-2.5 bg-current" />
        </span>
        Contents
      </DrawerTrigger>
      <DrawerContent className={cn(side === "right" ? "h-full w-[24rem] max-w-[92vw] bg-zinc-950" : "max-h-[86svh] w-full bg-zinc-950")}>
        {side === "bottom" && <div aria-hidden className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-white/25" />}
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-white/10 px-5 py-4">
          <DrawerTitle className="font-display text-lg font-bold text-white">
            <Link href={model.home} aria-current={current === model.home ? "page" : undefined} className="flex items-center gap-2 transition-colors duration-500 ease-max hover:text-accent-300 aria-[current]:text-accent-300">
              <span aria-hidden className="text-accent-400">✦</span>
              {model.realm}
            </Link>
          </DrawerTitle>
          <DrawerClose aria-label="Close" className={iconButton}>
            <X aria-hidden className="size-4" />
          </DrawerClose>
        </div>
        <div ref={list} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-10 pt-2">
          {model.sections.map((s) => {
            let group: string | undefined
            return (
              <section key={s.id} className="mt-5">
                <Link
                  href={s.href}
                  aria-current={current === s.href ? "page" : undefined}
                  className="group flex items-baseline justify-between gap-3 border-b border-accent-400/25 pb-1.5 font-display text-xs font-bold uppercase tracking-label text-accent-400 transition-colors duration-500 ease-max hover:text-accent-200 aria-[current]:text-accent-200"
                >
                  {s.label}
                  <span className="font-mono text-3xs font-normal text-white/40 group-hover:text-accent-200">{s.id === "ways" ? "Read" : `All ${s.entries.length}`} →</span>
                </Link>
                <ul className="mt-1">
                  {s.entries.map((e) => {
                    const lit = e.href === current
                    const head = s.id === "lands" && e.group !== group ? (group = e.group) : undefined
                    return (
                      <li key={e.href}>
                        {head && <div className="mt-3 mb-0.5 font-mono text-3xs uppercase tracking-label text-white/35">{head}</div>}
                        <Link
                          href={e.href}
                          aria-current={lit ? "page" : undefined}
                          className={cn(
                            "-mx-2 flex items-baseline justify-between gap-3 rounded-md px-2 py-2 font-display text-[15px] transition-colors duration-500 ease-max lg:py-1.5",
                            lit ? "bg-accent-400/10 text-accent-300" : "text-white/80 hover:bg-white/5 hover:text-white"
                          )}
                        >
                          <span>{e.name}</span>
                          {s.id === "organizations" && e.group && <span className="shrink-0 font-mono text-3xs uppercase tracking-label text-white/35">{e.group.replace(/^The /, "")}</span>}
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              </section>
            )
          })}
        </div>
      </DrawerContent>
    </Drawer>
  )
}
