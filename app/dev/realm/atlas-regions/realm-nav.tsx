"use client"

// The realm's bar, held right under the site header from the first screen on. It says where the reader is as a trail
// (realm, region, land), shows the land's region beside it, steps to the land before and after, and opens every land
// by region in a sheet that marks "You Are Here" and what is next door. A region of twenty lands still fits the sheet.
import { ChevronLeft, ChevronRight, Map as MapIcon } from "@d20/ui/pen-icons"
import Link from "next/link"
import { useEffect, useRef, useState } from "react"
import { Drawer, DrawerClose, DrawerContent, DrawerTitle, DrawerTrigger } from "@d20/ui/drawer"
import { Tip } from "@d20/ui/tooltip"
import { cn } from "@d20/ui/utils"
import type { NavHere, NavLand, NavRegion } from "./regions"

type Props = { realm: string; hub: string; regions: NavRegion[]; here: NavHere }

export function RealmNav({ realm, hub, regions, here }: Props) {
  const [top, setTop] = useState(64)
  const [open, setOpen] = useState(false)
  const strip = useRef<HTMLOListElement>(null)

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
    el.scrollLeft += lit.getBoundingClientRect().left - el.getBoundingClientRect().left - 24
  }, [here?.land])

  const lands = regions.flatMap((r) => r.lands)
  const region = here ? regions.find((r) => r.id === here.region) : undefined
  const land = here ? lands.find((l) => l.slug === here.land) : undefined
  const at = land ? lands.indexOf(land) : -1
  const prev = at > 0 ? lands[at - 1] : undefined
  const next = at >= 0 && at < lands.length - 1 ? lands[at + 1] : undefined

  return (
    <nav aria-label={`${realm} Lands`} className="sticky z-30 w-full border-b border-white/10 bg-black/90 backdrop-blur-md" style={{ top }}>
      <div className="mx-auto flex h-12 max-w-7xl items-center gap-3 px-4 sm:h-14 sm:gap-5">
        {/* Where the reader is. */}
        <ol className="flex min-w-0 shrink items-center gap-1.5 font-display text-sm sm:gap-2">
          <li className="shrink-0">
            <Link
              href={hub}
              aria-current={here ? undefined : "page"}
              className={cn("flex items-center gap-1.5 font-bold transition-colors duration-500 ease-max", here ? "text-white/70 hover:text-accent-300" : "text-accent-300")}
            >
              <span aria-hidden className="text-accent-400/80">
                ✦
              </span>
              <span className={cn(here && "hidden md:inline")}>{realm}</span>
            </Link>
          </li>
          {region && (
            <li className="hidden min-w-0 shrink-0 items-center gap-1.5 sm:flex sm:gap-2">
              <Crumb />
              <Link href={region.href} className="whitespace-nowrap text-white/70 transition-colors duration-500 ease-max hover:text-accent-300">
                {region.name}
              </Link>
            </li>
          )}
          {land && (
            <li className="flex min-w-0 items-center gap-1.5 lg:hidden">
              <Crumb />
              <span aria-current="page" className="truncate font-bold text-accent-300">
                {land.name}
              </span>
            </li>
          )}
        </ol>

        {/* What sits beside it: the region's lands on a land, the regions on the hub. */}
        <div className="hidden min-w-0 flex-1 self-stretch lg:flex">
          <span aria-hidden className="my-auto mr-4 h-5 w-px shrink-0 bg-white/15" />
          <ol
            ref={strip}
            className="flex min-w-0 flex-1 items-stretch overflow-x-auto [scrollbar-width:none] [mask-image:linear-gradient(to_right,black_calc(100%-32px),transparent)] [&::-webkit-scrollbar]:hidden"
          >
            {region
              ? region.lands.map((l) => {
                  const lit = l.slug === land?.slug
                  return (
                    <li key={l.slug} className="flex shrink-0">
                      <Link
                        href={l.href}
                        data-current={lit ? "" : undefined}
                        aria-current={lit ? "page" : undefined}
                        className={cn(
                          "relative flex items-center whitespace-nowrap px-3 font-display text-sm transition-colors duration-500 ease-max",
                          lit ? "font-bold text-accent-300" : "text-white/55 hover:text-white"
                        )}
                      >
                        {l.name}
                        {lit && <span aria-hidden className="absolute inset-x-3 bottom-0 h-0.5 bg-accent-400" />}
                      </Link>
                    </li>
                  )
                })
              : regions.map((r) => (
                  <li key={r.id} className="flex shrink-0">
                    <a href={`#${r.id}`} className="flex items-center gap-2 whitespace-nowrap px-3 font-display text-sm text-white/60 transition-colors duration-500 ease-max hover:text-white">
                      {r.name}
                      <span className="font-mono text-3xs text-accent-400/80">{r.lands.length}</span>
                    </a>
                  </li>
                ))}
            <li aria-hidden className="w-8 shrink-0" />
          </ol>
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
          {here && (
            <div className="hidden items-center sm:flex">
              <Step land={prev} label="Previous Land" icon={<ChevronLeft className="size-4" />} />
              <Step land={next} label="Next Land" icon={<ChevronRight className="size-4" />} />
            </div>
          )}
          <Drawer side="right" open={open} onOpenChange={setOpen} preventEdgeSwipe>
            <DrawerTrigger
              data-lands-trigger
              className="flex h-8 items-center gap-2 rounded-full border border-accent-400/40 bg-accent-400/10 px-3 font-display text-sm font-bold text-accent-200 transition-[background-color,border-color] duration-500 ease-max hover:border-accent-400/80 hover:bg-accent-400/20 sm:h-9 sm:px-4"
            >
              <MapIcon aria-hidden className="size-4" />
              <span>
                <span className="hidden sm:inline">All </span>Lands
              </span>
              <span className="font-mono text-3xs text-accent-300/80">{lands.length}</span>
            </DrawerTrigger>
            <DrawerContent className="h-full w-[min(24rem,100vw)] bg-zinc-950">
              <LandsSheet realm={realm} hub={hub} regions={regions} here={here} close={() => setOpen(false)} />
            </DrawerContent>
          </Drawer>
        </div>
      </div>
    </nav>
  )
}

function Crumb() {
  return (
    <span aria-hidden className="shrink-0 text-accent-400/60">
      ›
    </span>
  )
}

function Step({ land, label, icon }: { land?: NavLand; label: string; icon: React.ReactNode }) {
  const className = "flex size-8 items-center justify-center rounded-full transition-colors duration-500 ease-max"
  if (!land) {
    return (
      <span aria-hidden className={cn(className, "text-white/20")}>
        {icon}
      </span>
    )
  }
  return (
    <Tip label={`${label}: ${land.name}`} side="bottom">
      <Link href={land.href} aria-label={`${label}: ${land.name}`} className={cn(className, "text-white/70 hover:bg-white/10 hover:text-accent-300")}>
        {icon}
      </Link>
    </Tip>
  )
}

/** Every land, by region. The reader's land is lit and its neighbors say which way they lie. */
function LandsSheet({ realm, hub, regions, here, close }: Props & { close: () => void }) {
  const near = new Map(here?.neighbors.map((n) => [n.slug, n.way]))
  return (
    <>
      <div className="flex items-start justify-between gap-4 border-b border-white/10 px-5 pb-4 pt-5">
        <div>
          <DrawerTitle className="font-display text-2xl font-bold text-accent-300">Lands of Myr</DrawerTitle>
          <Link href={hub} onClick={close} className="mt-1 inline-block font-mono text-3xs uppercase tracking-label text-white/50 transition-colors duration-500 ease-max hover:text-accent-300">
            ✦ {realm} Overview
          </Link>
        </div>
        <DrawerClose aria-label="Close" className="-mr-2 flex size-9 items-center justify-center rounded-full text-xl text-white/60 transition-colors duration-500 ease-max hover:bg-white/10 hover:text-white">
          ×
        </DrawerClose>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-8 pt-2">
        {regions.map((r) => (
          <section key={r.id} className="mt-4">
            <Link href={r.href} onClick={close} className="group block px-2 pb-2">
              <span className="block font-display text-base font-bold text-white transition-colors duration-500 ease-max group-hover:text-accent-300">{r.name}</span>
              <span className="block font-mono text-3xs uppercase tracking-label text-accent-400/70">{r.tagline}</span>
            </Link>
            <ul className="ml-2 border-l border-white/10 pl-1">
              {r.lands.map((l) => {
                const lit = l.slug === here?.land
                const way = near.get(l.slug)
                return (
                  <li key={l.slug}>
                    <Link
                      href={l.href}
                      onClick={close}
                      aria-current={lit ? "page" : undefined}
                      className={cn(
                        "group flex items-center gap-3 rounded-md px-2 py-1.5 transition-colors duration-500 ease-max",
                        lit ? "bg-accent-400/10" : "hover:bg-white/5"
                      )}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={l.thumb} alt="" loading="lazy" className={cn("size-10 shrink-0 rounded object-cover ring-2", lit ? "ring-accent-400" : "ring-black")} />
                      <span className="min-w-0 flex-1">
                        <span className={cn("block truncate font-display text-sm", lit ? "font-bold text-accent-300" : "text-white/85 group-hover:text-white")}>{l.name}</span>
                        {(lit || way) && (
                          <span className={cn("block font-mono text-3xs uppercase tracking-label", lit ? "text-accent-400" : "text-white/45")}>
                            {lit ? "You Are Here" : `Next Door · ${way}`}
                          </span>
                        )}
                      </span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </div>
    </>
  )
}
