import type { ReactNode } from "react"
import Parchment from "../graphics/parchment"
import { paper } from "../graphics/styles"
import Image from "../native-image"
import { cn } from "../utils"
import { LedgerThemeToggle } from "./theme-toggle"

/**
 * The header strip of a site that is all Ledger, as D20 Bench is: the die, the site's name in the display face, and
 * the light and dark switch. It wears the game site's header attributes, so ledger.css draws it as that header's
 * quiet strip and turns the mark light by night. `children` sit before the switch.
 */
export function LedgerBar({ name, href = "/", children }: { name: ReactNode; href?: string; children?: ReactNode }) {
  return (
    <header
      data-site-header
      className={cn(paper.className, "fixed top-0 z-raised flex w-full max-w-[100vw] select-none items-center gap-4 border-b-8 border-[rgba(0,0,0,.25)] px-4 sm:px-8")}
      style={{ ...paper.style, viewTransitionName: "site-header" }}
    >
      <Parchment containerClass="site-header-parchment" />
      <a data-site-brand href={href} className="relative flex flex-1 items-center gap-2 font-display mix-blend-multiply">
        <Image className="-mt-1 h-9 w-9" width={36} height={36} alt="" src="/images/d20.jpg" />
        <div className="text-2xl font-semibold text-primary-600">{name}</div>
      </a>
      <div className="relative flex items-center gap-4 sm:gap-8">
        {children}
        <LedgerThemeToggle />
      </div>
    </header>
  )
}
