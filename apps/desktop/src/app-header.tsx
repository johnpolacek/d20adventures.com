import type { ReactNode } from "react"
import Parchment from "@d20/ui/graphics/parchment"
import { paper } from "@d20/ui/graphics/styles"
import { Button } from "@d20/ui/button"
import { Settings } from "@d20/ui/pen-icons"
import { Presence } from "@d20/ui/presence"
import { Tip } from "@d20/ui/tooltip"
import { cn } from "@/lib/utils"
import type { Page } from "./pages"

// The Characters page holds the heroes the hero creator makes.
const PAGES = [
  ["adventures", "Play"],
  ["characters", "Characters"],
] as const

// The website's parchment header, on every screen outside play: the logo goes home on the left, and the pages,
// settings, account and fullscreen sit together on the right. The title screen uses the large form. Without onNavigate
// (before the app has loaded, or at the link step) it shows the logo alone.
export function AppHeader(props: { page: Page | "home" | null; big?: boolean; notice?: ReactNode; account?: ReactNode; trailing?: ReactNode; onNavigate?: (page: Page | "home") => void }) {
  const { big, onNavigate } = props
  return (
    <header
      className={cn(
        paper.className,
        "relative z-10 flex w-full shrink-0 select-none items-center border-b-8 border-[rgba(0,0,0,.25)]",
        big ? "py-4 pl-12 pr-5" : "pl-8 pr-3"
      )}
      style={paper.style}
    >
      <Parchment />
      <Button
        variant="plain"
        type="button"
        disabled={!onNavigate}
        onClick={() => onNavigate?.("home")}
        aria-label="D20 Adventures, home"
        className="flex items-center gap-2 font-display mix-blend-multiply transition-opacity duration-150 ease-snap enabled:hover:opacity-80 enabled:active:opacity-60 disabled:cursor-default"
      >
        <img className={cn("-mt-1 inline", big ? "h-[72px] w-[72px]" : "h-8 w-8")} alt="" src="/images/d20.jpg" />
        <span aria-hidden="true" className={cn("whitespace-nowrap", !big && "-ml-12 scale-[.6] font-semibold")}>
          <span className="mr-1 text-4xl text-primary-600">D20</span>
          <span className="relative -top-px text-3xl text-primary-500">A</span>
          <span className="relative -top-[3px] text-2xl text-primary-500">dventures</span>
        </span>
      </Button>
      <div className="flex flex-1 items-center justify-end gap-2">
        {props.notice}
        <Presence show={Boolean(onNavigate)} motion="fade" asChild>
          <nav className="flex items-center gap-5" aria-label="Pages">
            {PAGES.map(([page, label]) => (
              <Button
                variant="plain"
                key={page}
                type="button"
                aria-current={props.page === page ? "page" : undefined}
                onClick={() => onNavigate?.(page)}
                className={cn(
                  "font-display text-sm font-bold tracking-wide underline decoration-2 underline-offset-8 transition-[color,text-decoration-color,opacity] duration-150 ease-snap active:opacity-60",
                  props.page === page ? "text-primary-600" : "text-accent-950/80 decoration-transparent hover:text-accent-950"
                )}
              >
                {label}
              </Button>
            ))}
            <Tip label="Settings">
              <Button
                variant="plain"
                type="button"
                aria-label="Settings"
                aria-current={props.page === "settings" ? "page" : undefined}
                onClick={() => onNavigate?.("settings")}
                className={cn(
                  "grid h-8 w-8 place-items-center transition-[color,opacity,scale] duration-150 ease-snap active:scale-90",
                  props.page === "settings" ? "text-primary-600 opacity-100" : "text-accent-950 opacity-70 hover:opacity-100"
                )}
              >
                <Settings aria-hidden="true" className="h-5 w-5" strokeWidth={1.75} />
              </Button>
            </Tip>
          </nav>
        </Presence>
        {props.account}
        {props.trailing}
      </div>
    </header>
  )
}
