"use client"

// The running head: a book's top line, held under the site header. It says where the reader is (the book, the part,
// the chapter), keeps the contents one press away in a drawer, and turns to the previous or next chapter.
import Link from "next/link"
import { useEffect, useState } from "react"
import { ChevronLeft, ChevronRight, List, X } from "@d20/ui/pen-icons"
import { Drawer, DrawerClose, DrawerContent, DrawerTitle, DrawerTrigger } from "@d20/ui/drawer"
import { cn } from "@d20/ui/utils"
import { BOOK_BASE, type Toc } from "./book"
import { TocList } from "./toc-list"

type Turn = { href: string; name: string } | null

export function RunningHead({ toc, current, part, chapter, prev, next }: { toc: Toc; current: string | null; part?: string; chapter?: string; prev: Turn; next: Turn }) {
  const top = useHeaderHeight()
  const [open, setOpen] = useState(false)

  return (
    <>
    <div aria-hidden style={{ height: top }} />
    <nav aria-label="Running Head" className="sticky z-30 w-full border-b border-accent-400/15 bg-black/85 backdrop-blur-md" style={{ top }}>
      <div className="mx-auto flex h-12 max-w-[80rem] items-center gap-3 px-4 sm:gap-5 sm:px-6">
        <Drawer side="left" open={open} onOpenChange={setOpen} preventEdgeSwipe>
          <DrawerTrigger
            data-contents-trigger
            className="-ml-2 flex h-9 shrink-0 items-center gap-2 rounded-md px-2 font-mono text-2xs uppercase tracking-label text-accent-300 transition-colors duration-500 ease-max hover:bg-white/5 hover:text-accent-200"
          >
            <List aria-hidden className="size-4" />
            <span>Contents</span>
          </DrawerTrigger>
          <DrawerContent className="h-full w-[min(25rem,88vw)] overflow-y-auto border-accent-400/20 bg-zinc-950 px-7 pb-10 pt-6">
            <div className="mb-8 flex items-start justify-between gap-4">
              <div>
                <div className="font-mono text-3xs uppercase tracking-label text-accent-400/80">Contents</div>
                <DrawerTitle className="mt-1 font-display text-2xl font-bold text-white">
                  <Link href={BOOK_BASE} onClick={() => setOpen(false)} className="transition-colors duration-500 ease-max hover:text-accent-300">
                    {toc.title}
                  </Link>
                </DrawerTitle>
              </div>
              <DrawerClose aria-label="Close Contents" className="-mr-2 grid size-9 place-items-center rounded-md text-white/60 transition-colors duration-500 ease-max hover:bg-white/5 hover:text-white">
                <X className="size-5" />
              </DrawerClose>
            </div>
            <TocList toc={toc} current={current} size="drawer" onNavigate={() => setOpen(false)} />
          </DrawerContent>
        </Drawer>

        <span aria-hidden className="h-5 w-px shrink-0 bg-white/15" />

        {/* Where the reader is, as a book's running head puts it. */}
        <div className="flex min-w-0 flex-1 items-baseline gap-2 truncate font-display text-sm">
          <Link href={BOOK_BASE} className={cn("shrink-0 transition-colors duration-500 ease-max hover:text-accent-300", chapter ? "hidden text-white/55 md:inline" : "text-accent-300")}>
            {toc.title}
          </Link>
          {chapter && <span aria-hidden className="hidden text-accent-400/50 md:inline">/</span>}
          {part && (
            <>
              <span className="hidden shrink-0 text-white/55 lg:inline">{part}</span>
              <span aria-hidden className="hidden text-accent-400/50 lg:inline">/</span>
            </>
          )}
          {chapter && <span className="truncate font-bold text-accent-300">{chapter}</span>}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <TurnLink turn={prev} dir="prev" />
          <TurnLink turn={next} dir="next" />
        </div>
      </div>
    </nav>
    </>
  )
}

function TurnLink({ turn, dir }: { turn: Turn; dir: "prev" | "next" }) {
  const Icon = dir === "prev" ? ChevronLeft : ChevronRight
  const label = dir === "prev" ? "Previous Chapter" : "Next Chapter"
  if (!turn) {
    return (
      <span aria-hidden className="grid size-9 place-items-center text-white/15">
        <Icon className="size-4" />
      </span>
    )
  }
  return (
    <Link
      href={turn.href}
      rel={dir}
      aria-label={`${label}: ${turn.name}`}
      className={cn(
        "flex h-9 items-center gap-1 rounded-md px-2 font-display text-sm text-white/65 transition-colors duration-500 ease-max hover:bg-white/5 hover:text-accent-300",
        dir === "next" && "flex-row-reverse"
      )}
    >
      <Icon aria-hidden className="size-4" />
      <span className="hidden max-w-[11rem] truncate xl:inline">{turn.name}</span>
    </Link>
  )
}

/** The fixed site header's height at this width, so the running head sits right under it. */
function useHeaderHeight() {
  const [top, setTop] = useState(64)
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
