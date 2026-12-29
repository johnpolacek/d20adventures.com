"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import type { ReactNode } from "react"
import { Activity, BoxesIcon, PaletteIcon, ClipboardListIcon, Gamepad2Icon, HandCoinsIcon, HomeIcon, InboxIcon, MessageSquareIcon, UsersIcon } from "@d20/ui/pen-icons"
import type { PenIcon } from "@d20/ui/pen-icon"

type Item = { href: string; label: string; icon: PenIcon }
type Group = { label?: string; items: Item[] }

// The content queue is files on this machine, so its link shows only in development.
const groups = (local: boolean): Group[] => [
  {
    items: [
      { href: "/admin", label: "Overview", icon: HomeIcon },
      ...(local ? [{ href: "/admin/content", label: "Content Queue", icon: InboxIcon }] : []),
    ],
  },
  {
    label: "Play",
    items: [
      { href: "/admin/adventures", label: "Games", icon: Gamepad2Icon },
      { href: "/admin/playtesting", label: "Playtesting", icon: Activity },
      { href: "/admin/users", label: "Players", icon: UsersIcon },
      { href: "/admin/feedback", label: "Feedback", icon: MessageSquareIcon },
      { href: "/admin/sponsors", label: "Sponsors", icon: HandCoinsIcon },
    ],
  },
  {
    label: "Build",
    items: [
      { href: "/admin/adventure-plans", label: "Adventure Plans", icon: ClipboardListIcon },
      { href: "/settings/realm-of-myr/assets", label: "Asset Library", icon: BoxesIcon },
      { href: "/ui", label: "UI", icon: PaletteIcon },
    ],
  },
]

export function AdminSidebar({ local, feedbackBadge }: { local: boolean; feedbackBadge?: ReactNode }) {
  const pathname = usePathname()
  const isOn = (href: string) => (href === "/admin" ? pathname === href : pathname.startsWith(href))

  return (
    <nav aria-label="Admin">
      {groups(local).map((group, i) => [
        group.label && (
          <p key={`label-${i}`} className="up-label">
            {group.label}
          </p>
        ),
        ...group.items.map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} aria-current={isOn(href) ? "page" : undefined}>
            <Icon />
            {label}
            {href === "/admin/feedback" && feedbackBadge}
          </Link>
        )),
      ])}
    </nav>
  )
}
