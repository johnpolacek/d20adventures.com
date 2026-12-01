// The codex's addresses. Shared by the server page and the client.

export const BASE = "/dev/realm/codex"
export const TABS = ["overview", "places", "peoples", "factions"] as const
export type Tab = (typeof TABS)[number]
export type View = { tab: Tab; slug?: string }

export function parsePath(path: string[] | undefined): View | null {
  const [tab, slug, ...rest] = path ?? []
  if (!tab) return { tab: "overview" }
  if (rest.length || tab === "overview" || !(TABS as readonly string[]).includes(tab)) return null
  return { tab: tab as Tab, slug }
}

export function viewFromPathname(pathname: string): View {
  const parts = pathname.startsWith(BASE) ? pathname.slice(BASE.length).split("/").filter(Boolean) : []
  return parsePath(parts) ?? { tab: "overview" }
}

export const href = (tab: Tab, slug?: string) => (tab === "overview" ? BASE : `${BASE}/${tab}${slug ? `/${slug}` : ""}`)
