"use client"

// The contents of the setting page: a sticky rail beside the text on wide screens, and a bar at the foot of a phone
// that opens the same list in a drawer. Both follow the reader and link to every section.

import Link from "next/link"
import { useCallback, useEffect, useRef, useState } from "react"
import { buttonClassName, buttonStyle } from "@d20/ui/button"
import { Drawer, DrawerContent, DrawerTitle } from "@d20/ui/drawer"
import { cn } from "@/lib/utils"

export type Entry = {
  id: string
  label: string
  /** -1 a group label, 0 a section, 1 a part of the one above. */
  depth: -1 | 0 | 1
  /** A place's numeral. */
  mark?: string
  /** For an organization, its place. */
  parent?: string
}

/** The section the reader is in: the last whose top has passed a line a third of the way down. */
function useActive(ids: string[]) {
  const [active, setActive] = useState(ids[0])
  const [progress, setProgress] = useState(0)
  useEffect(() => {
    let frame = 0
    const read = () => {
      frame = 0
      const line = window.innerHeight * 0.3
      let current = ids[0]
      for (const id of ids) {
        const el = document.getElementById(id)
        if (el && el.getBoundingClientRect().top <= line) current = id
      }
      // At the very bottom, the last section is the one being read.
      const doc = document.documentElement
      if (window.scrollY + window.innerHeight >= doc.scrollHeight - 4) current = ids[ids.length - 1]
      setActive(current)
      const start = document.getElementById(ids[0])?.getBoundingClientRect().top ?? 0
      const total = doc.scrollHeight - window.innerHeight - (start + window.scrollY - line)
      setProgress(Math.min(1, Math.max(0, (line - start) / Math.max(1, total))))
    }
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(read)
    }
    read()
    window.addEventListener("scroll", onScroll, { passive: true })
    window.addEventListener("resize", onScroll)
    return () => {
      window.removeEventListener("scroll", onScroll)
      window.removeEventListener("resize", onScroll)
      if (frame) cancelAnimationFrame(frame)
    }
  }, [ids])
  return { active, progress }
}

function go(id: string) {
  const el = document.getElementById(id)
  if (!el) return
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
  el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" })
  history.replaceState(null, "", `#${id}`)
}

function List({ entries, active, onPick, compact }: { entries: Entry[]; active: string; onPick: (id: string) => void; compact?: boolean }) {
  const activeEntry = entries.find((e) => e.id === active)
  const activePlace = activeEntry?.parent ?? active
  return (
    <ol className="relative">
      {entries.map((e) => {
        if (e.depth === -1)
          return (
            <li key={e.id} className="mb-2 mt-6 font-mono text-3xs uppercase tracking-label text-white/40">
              {e.label}
            </li>
          )
        // A place's organizations open in the rail while the reader is in that place.
        if (e.depth === 1 && e.parent && e.parent !== activePlace && !compact) return null
        const on = e.id === active
        const within = !on && e.depth === 0 && e.id === activePlace
        return (
          <li key={e.id} data-entry={e.id} className={cn(e.parent && !compact && "enter-left")}>
            <a
              href={`#${e.id}`}
              aria-current={on ? "location" : undefined}
              onClick={(ev) => {
                ev.preventDefault()
                onPick(e.id)
              }}
              className={cn(
                "group relative flex items-baseline gap-2.5 rounded-sm border-l-2 transition-[color,border-color,background-color] duration-200",
                e.depth === 0 ? "py-[5px] pl-3 font-serif text-[0.925rem]" : "py-[3px] pl-7 font-serif text-[0.825rem] italic",
                compact && e.depth === 0 && "py-2.5 text-base",
                e.depth === 0 && !e.mark && "font-display text-[0.8rem] font-bold tracking-wide",
                compact && e.depth === 1 && "py-2",
                on ? "border-accent-400 bg-accent-400/[0.07] text-accent-200" : within ? "border-accent-400/40 text-white" : "border-white/10 text-white/55 hover:border-white/30 hover:text-white/90"
              )}
            >
              {e.mark && <span className={cn("w-7 shrink-0 font-mono text-3xs font-normal tracking-wide", on || within ? "text-accent-400" : "text-white/30")}>{e.mark}</span>}
              {e.depth === 1 && <span aria-hidden className={cn("absolute left-3.5 top-1/2 h-px w-2", on ? "bg-accent-400" : "bg-white/20")} />}
              <span className="leading-snug">{e.label}</span>
            </a>
          </li>
        )
      })}
    </ol>
  )
}

export function Contents({ entries, adventuresHref, settingName }: { entries: Entry[]; adventuresHref: string; settingName: string }) {
  const [ids] = useState(() => entries.filter((e) => e.depth !== -1).map((e) => e.id))
  const { active, progress } = useActive(ids)
  const railRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [pastHero, setPastHero] = useState(false)

  // Keep the lit entry in view when the rail is taller than the window.
  useEffect(() => {
    const rail = railRef.current
    const item = rail?.querySelector<HTMLElement>(`[data-entry="${active}"]`)
    if (!rail || !item) return
    const top = item.offsetTop - rail.clientHeight / 2
    rail.scrollTo({ top, behavior: "smooth" })
  }, [active])

  useEffect(() => {
    const read = () => setPastHero(window.scrollY > window.innerHeight * 0.55)
    read()
    window.addEventListener("scroll", read, { passive: true })
    return () => window.removeEventListener("scroll", read)
  }, [])

  const pick = useCallback((id: string) => {
    setOpen(false)
    // Let the drawer let go of the page before scrolling it.
    requestAnimationFrame(() => go(id))
  }, [])

  const current = entries.find((e) => e.id === active)
  const parent = current?.parent ? entries.find((e) => e.id === current.parent) : undefined

  return (
    <>
      {/* Wide screens: the rail. */}
      <nav aria-label="Contents" className="hidden pt-14 lg:block">
        <div className="sticky top-[104px] flex max-h-[calc(100vh-128px)] flex-col">
          <div className="flex items-center justify-between">
            <span className="font-mono text-3xs uppercase tracking-label text-accent-400/80">Contents</span>
            <span className="font-mono text-3xs text-white/35">{Math.round(progress * 100)}%</span>
          </div>
          <div className="mt-2 h-px w-full bg-white/10">
            <div className="h-px origin-left bg-accent-400 transition-transform duration-200 ease-out" style={{ transform: `scaleX(${progress})` }} />
          </div>
          <div ref={railRef} className="rail-scroll -mr-3 mt-4 min-h-0 flex-1 overflow-y-auto pr-3 [scrollbar-width:thin]">
            <List entries={entries} active={active} onPick={go} />
          </div>
          <div className="mt-6 border-t border-white/10 pt-5">
            <Link href={adventuresHref} className={buttonClassName("epic", "xs", "w-full whitespace-nowrap py-2")} style={buttonStyle("epic", "xs")}>
              Go to Adventures
            </Link>
          </div>
        </div>
      </nav>

      {/* Phones and tablets: a bar at the foot of the screen once the title has scrolled away. */}
      <div
        className={cn(
          "fixed inset-x-0 bottom-0 z-30 px-3 pb-[max(12px,env(safe-area-inset-bottom))] transition-[transform,opacity] duration-300 ease-out lg:hidden",
          pastHero ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-full opacity-0"
        )}
      >
        <div className="mx-auto flex max-w-xl items-center gap-2 rounded-xl border border-white/15 bg-black/85 p-1.5 shadow-2xl backdrop-blur-md">
          <button type="button" onClick={() => setOpen(true)} className="flex min-w-0 flex-1 flex-col items-start rounded-lg px-3 py-1.5 text-left transition-colors hover:bg-white/5" aria-haspopup="dialog">
            <span className="font-mono text-3xs uppercase tracking-label text-accent-400/80">{parent ? parent.label : "Contents"}</span>
            <span className="w-full truncate font-serif text-[15px] text-white">
              {current?.mark && <span className="mr-1.5 font-mono text-3xs font-normal text-accent-400">{current.mark}</span>}
              {current?.label ?? settingName}
            </span>
            <span className="mt-1 h-px w-full bg-white/10">
              <span className="block h-px origin-left bg-accent-400" style={{ transform: `scaleX(${progress})` }} />
            </span>
          </button>
          <Link href={adventuresHref} className={buttonClassName("epic", "xs", "shrink-0 px-3 text-[11px]")} style={buttonStyle("epic", "xs")}>
            Adventures
          </Link>
        </div>
      </div>

      <Drawer side="bottom" open={open} onOpenChange={setOpen}>
        <DrawerContent className="max-h-[85vh] w-full px-5 pb-[max(20px,env(safe-area-inset-bottom))] pt-3">
          <div aria-hidden className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/25" />
          <DrawerTitle className="font-mono text-3xs uppercase tracking-label text-accent-400/80">{settingName} Contents</DrawerTitle>
          <div className="mt-2 min-h-0 flex-1 overflow-y-auto">
            <List entries={entries} active={active} onPick={pick} compact />
          </div>
          <Link href={adventuresHref} className={buttonClassName("epic", "sm", "mt-4 w-full")} style={buttonStyle("epic", "sm")}>
            Go to Adventures
          </Link>
        </DrawerContent>
      </Drawer>
    </>
  )
}
