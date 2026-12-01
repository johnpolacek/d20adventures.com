// Design exploration, "Codex": the Realm of Myr as an in-game codex. One screen, sections you switch between.
//
//   /dev/realm/codex                          Overview
//   /dev/realm/codex/places[/kordavos]        Places, a list beside the open entry
//   /dev/realm/codex/peoples[/valkaran]       Peoples
//   /dev/realm/codex/factions[/sunfire-order] Factions, the organizations hung under their places
//
// The codex itself is drawn by the layout, so it stays mounted while its address changes. This page only checks
// the address and names the tab. Gated to development: notFound() elsewhere.

import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { isDev } from "@/lib/auth-utils"
import { load } from "../data"
import { parsePath } from "../routes"

export async function generateMetadata(props: { params: Promise<{ path?: string[] }> }): Promise<Metadata> {
  if (!isDev()) return {}
  const data = await load()
  const view = parsePath((await props.params).path)
  const entry = view && view.slug ? [...data.places, ...data.factions, ...data.peoples].find((e) => e.slug === view.slug) : undefined
  const tab = view && view.tab !== "overview" ? `${view.tab[0].toUpperCase()}${view.tab.slice(1)} · ` : ""
  return { title: entry ? `${entry.name} · ${data.name} Codex` : `${tab}${data.name} Codex` }
}

export default async function CodexPage(props: { params: Promise<{ path?: string[] }> }) {
  if (!isDev()) notFound()
  const data = await load()
  const view = parsePath((await props.params).path)
  if (!view) notFound()
  if (view.slug) {
    const list = view.tab === "places" ? data.places : view.tab === "factions" ? data.factions : data.peoples
    if (!list.some((e) => e.slug === view.slug)) notFound()
  }
  return null
}
