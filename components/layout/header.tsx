"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import Image from "@d20/ui/native-image"
import { cn, reverseSlugify } from "@/lib/utils"
import Parchment from "@d20/ui/graphics/parchment"
import { paper } from "@d20/ui/graphics/styles"
import { Presence } from "@d20/ui/presence"
import AuthButtons from "../nav/auth-buttons"
import { SiteMenu } from "../nav/site-menu"
import { LedgerThemeToggle } from "@d20/ui/ledger/theme-toggle"

const nav = "text-xs sm:text-sm font-normal font-display tracking-wide [-webkit-text-stroke:0.05em_currentColor] transition-[color,opacity] duration-150 hover:text-accent-950 active:opacity-70"

export default function Header() {
  const path = usePathname()
  const isBig = path === "" || path === "/" || path === "/start" || path === "/join"
  let settingSlug = null
  if (path.includes("/settings/")) {
    settingSlug = path.split("/")[2]
  }

  return (
    <header
      data-site-header
      className={cn(
        paper.className,
        "fixed top-0 select-none z-raised flex sm:gap-1 items-center pl-[env(safe-area-inset-left,0px)] pr-[max(0.5rem,env(safe-area-inset-right,0px))] sm:px-8 md:px-12 pt-[max(0.25rem,env(safe-area-inset-top,0px))] sm:py-4 sm:pt-[max(1rem,env(safe-area-inset-top,0px))] w-full max-w-[100vw] border-b-8 border-[rgba(0,0,0,.25)]",
        !isBig && "md:px-8 sm:py-0 sm:pt-[env(safe-area-inset-top,0px)]"
      )}
      style={{ ...paper.style, viewTransitionName: "site-header" }}
    >
      <Parchment containerClass="site-header-parchment" />
      <div className="flex flex-1 max-sm:min-w-0 justify-start items-center">
        <Link data-site-brand className="cursor-pointer flex items-center font-display scale-90 sm:scale-100 gap-1 sm:gap-2 mix-blend-multiply transition-opacity duration-150 hover:opacity-85 active:opacity-70" href="/">
          <Image
            className={cn("inline -mt-1 scale-90 sm:scale-100 w-10 h-10 sm:w-12 sm:h-12", isBig ? "sm:w-[72px] sm:h-[72px]" : "sm:w-8 sm:h-8")}
            width={isBig ? 72 : 36}
            height={isBig ? 72 : 36}
            alt=""
            src="/images/d20.jpg"
          />
          <div className="flex flex-col">
            {/* The display face has one weight (400), so a stroke in currentColor sets it bold cleanly across sizes and themes. */}
            {/* The home page's large name draws a little smaller on a tablet, to leave air before the buttons. */}
            <div className={cn("font-normal", isBig ? "sm:max-xl:origin-left sm:max-xl:scale-90" : "scale-[.8] sm:scale-[.6] -ml-5 sm:-ml-12")}>
              <span className="sr-only">D20 Adventures</span>
              <span aria-hidden="true">
                <span className={cn("text-xl sm:text-4xl text-primary-600 mr-1 [-webkit-text-stroke:0.04em_currentColor]", !isBig && "text-2xl")}>D20</span>
                <span className={cn("text-lg sm:text-3xl text-primary-500 relative -top-px [-webkit-text-stroke:0.04em_currentColor]", !isBig && "text-xl")}>A</span>
                <span className={cn("text-base sm:text-2xl text-primary-500 relative -top-[3px] [-webkit-text-stroke:0.04em_currentColor]", !isBig && "text-sm")}>dventures</span>
              </span>
            </div>
          </div>
        </Link>
        <Presence show={Boolean(settingSlug)} initial={false} asChild motion="left">
          {settingSlug && (
            <Link
              data-site-nav
              href={`/settings/${settingSlug}`}
              className="text-sm -ml-2 font-display hidden sm:block whitespace-nowrap text-accent-950/80 hover:text-accent-950/90 active:opacity-70 font-bold tracking-wide transition-[color,opacity] duration-150"
            >
              {reverseSlugify(settingSlug)}
            </Link>
          )}
        </Presence>
      </div>
      <div className="flex flex-none justify-end items-center scale-90 sm:scale-100 -mt-1 sm:-mt-0 gap-1.5 sm:gap-4 lg:gap-8 sm:pl-4">
        <Link
          data-site-nav
          href="/about"
          className={cn(nav, "hidden lg:inline", path === "/about" ? "text-accent-950" : "text-accent-950/70")}
        >
          About
        </Link>
        <Link data-site-nav href="/updates" className={cn(nav, "hidden lg:inline", path.startsWith("/updates") ? "text-accent-950" : "text-accent-950/70")}>
          Updates
        </Link>
        <a data-site-nav href="https://github.com/johnpolacek/d20adventures.com" target="_blank" rel="noopener noreferrer" className={cn(nav, "hidden lg:inline text-accent-950/70")}>
          GitHub
        </a>
        <AuthButtons />
        {/* Shown only on a page in Ledger, which also draws this header as a quiet strip (@d20/ui/ledger/ledger.css). */}
        <LedgerThemeToggle />
        <SiteMenu />
      </div>
    </header>
  )
}
