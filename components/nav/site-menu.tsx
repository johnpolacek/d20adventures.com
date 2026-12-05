"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useClerk, useUser } from "@clerk/nextjs"
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@d20/ui/menu"
import { Menu as MenuIcon } from "@d20/ui/pen-icons"
import { cn } from "@/lib/utils"

const LINKS = [
  { href: "/about", label: "About" },
  { href: "/updates", label: "Updates" },
  { href: "/playtest", label: "Become a Playtester" },
]

const item = "min-h-10 font-display tracking-wide text-base"

/** The header's links on a phone, where the row has room only for the name and the account corner. Hidden from `sm` up. */
export function SiteMenu() {
  const path = usePathname()
  const { isLoaded, isSignedIn } = useUser()
  const clerk = useClerk()

  return (
    <Menu>
      <MenuTrigger
        data-site-menu-trigger
        aria-label="Menu"
        className="sm:hidden relative -mr-1 flex size-[45px] shrink-0 items-center justify-center rounded-md text-accent-950/80 transition-[color,opacity] duration-150 hover:text-accent-950 active:opacity-70 data-open:text-accent-950"
      >
        <MenuIcon className="size-6" aria-hidden="true" />
      </MenuTrigger>
      <MenuContent data-site-menu align="end" className="sm:hidden min-w-52 bg-black">
        {LINKS.map(({ href, label }) => {
          const current = href === "/updates" ? path.startsWith(href) : path === href
          return (
            <MenuItem
              key={href}
              render={<Link href={href} aria-current={current ? "page" : undefined} />}
              className={item}
            >
              <span className={cn("size-1.5 shrink-0 rounded-full", current ? "bg-current" : "bg-transparent")} aria-hidden="true" />
              {label}
            </MenuItem>
          )
        })}
        <MenuItem render={<a href="https://github.com/johnpolacek/d20adventures.com" target="_blank" rel="noopener noreferrer" />} className={item}>
          <span className="size-1.5 shrink-0" aria-hidden="true" />
          GitHub
        </MenuItem>
        {isLoaded && !isSignedIn && (
          <>
            <MenuSeparator data-auth-signed-out />
            <MenuItem data-auth-signed-out value="sign-in" onSelect={() => clerk.openSignIn()} className={item}>
              <span className="size-1.5 shrink-0" aria-hidden="true" />
              Sign In
            </MenuItem>
            <MenuItem data-auth-signed-out value="sign-up" onSelect={() => clerk.openSignUp()} className={cn(item, "min-[360px]:hidden")}>
              <span className="size-1.5 shrink-0" aria-hidden="true" />
              Sign Up
            </MenuItem>
          </>
        )}
      </MenuContent>
    </Menu>
  )
}
