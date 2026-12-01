// The Compendium exploration of the setting page: everything in the Realm of Myr gets its own page.
//
// The words are the setting's and the hero creator's, read as the live page reads them. The regions, which people
// call which land home, and which organizations a people belongs to are design labels laid over them here.

import { PEOPLES, type People } from "@d20/gm-core/character/peoples"
import { getCachedSetting } from "@/lib/setting-cache"
import type { Location, Organization, Setting } from "@/types/setting"

export const BASE = "/dev/realm/atlas-compendium"
export const SETTING_ID = "realm-of-myr"

// ---------------------------------------------------------------- hand-written groupings

/** Where the lands sit, as a reader of the March would group them. Lands read in this order everywhere. */
export const REGIONS = [
  { name: "Where Adventures Begin", blurb: "The March of Davos and its frontier, where every adventure starts." },
  { name: "Beyond the March", blurb: "The mountains, dells, wilds and empire that press on the frontier." },
  { name: "The Far Realms", blurb: "Lands far from home, known to most only in stories." },
] as const
export type RegionName = (typeof REGIONS)[number]["name"]

const REGION_OF: Record<string, RegionName> = {
  "March of Davos": "Where Adventures Begin",
  Kordavos: "Where Adventures Begin",
  "The Valkarr Forest": "Where Adventures Begin",
  "The Kaldrun Hills": "Where Adventures Begin",
  Hammerdeep: "Beyond the March",
  Willowdale: "Beyond the March",
  "The Northern Wilds": "Beyond the March",
  "The Asterian Empire": "Beyond the March",
  Evervale: "The Far Realms",
}

/** The land each people of the hero creator comes from, by its name in the setting. */
const HOME_OF: Record<string, string> = {
  valkaran: "March of Davos",
  asterian: "The Asterian Empire",
  lindrathil: "The Valkarr Forest",
  evervale: "Evervale",
  hammerdeep: "Hammerdeep",
  kaldrun: "The Kaldrun Hills",
  willowdale: "Willowdale",
  bargefolk: "Kordavos",
  glimmerhollow: "The Valkarr Forest",
  grukhar: "The Northern Wilds",
}

/** The organizations a people belongs to or keeps, by the organization's name in the setting. */
const ORGS_OF: Record<string, string[]> = {
  valkaran: ["The Church of Valkara"],
  asterian: ["The Imperial Church", "The Sunfire Order"],
  lindrathil: ["The Lindrathil Elves"],
  bargefolk: ["The Mordava Bargefolk"],
  glimmerhollow: ["The Gnomes of Glimmerhollow"],
  grukhar: ["The Grukhar Clans"],
}

// ---------------------------------------------------------------- text helpers

/** An address: the name in lowercase, without a leading "The". */
export function slug(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/^the\s+/, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
}

/** Lore is written with blank lines between paragraphs. */
export function paragraphs(text: string | undefined): string[] {
  return (text ?? "")
    .split(/\n\s*\n|\n/)
    .map((p) => p.trim())
    .filter(Boolean)
}

/** The first sentence of a text, for a card. */
export function firstSentence(text: string): string {
  const first = paragraphs(text)[0] ?? ""
  const end = first.search(/[.!?](\s|$)/)
  return end === -1 ? first : first.slice(0, end + 1)
}

/** "The Valkarr Forest" reads "Valkarr Forest" in tight places. */
export const short = (name: string) => name.replace(/^The /, "")

// ---------------------------------------------------------------- the compendium

export type SectionId = "lands" | "organizations" | "peoples" | "ways"

export const SECTIONS: { id: SectionId; label: string; one: string; href: string }[] = [
  { id: "lands", label: "Lands", one: "Land", href: `${BASE}/lands` },
  { id: "organizations", label: "Organizations", one: "Organization", href: `${BASE}/organizations` },
  { id: "peoples", label: "Peoples", one: "People", href: `${BASE}/peoples` },
  { id: "ways", label: "Ways of Myr", one: "Ways of Myr", href: `${BASE}/ways` },
]

export type Land = { kind: "lands"; slug: string; href: string; name: string; region: RegionName; location: Location; orgs: Org[]; peoples: Folk[] }
export type Org = { kind: "organizations"; slug: string; href: string; name: string; org: Organization; seat: Land; peoples: Folk[] }
export type Folk = { kind: "peoples"; slug: string; href: string; name: string; people: People; home?: Land; orgs: Org[] }
export type Entry = Land | Org | Folk

export type Compendium = {
  setting: Setting
  lands: Land[]
  orgs: Org[]
  peoples: Folk[]
}

export async function loadCompendium(): Promise<Compendium> {
  const setting = await getCachedSetting(SETTING_ID)
  const regionIndex = (l: Location) => REGIONS.findIndex((r) => r.name === (REGION_OF[l.name] ?? "Beyond the March"))
  const located = setting.locations.map((location, index) => ({ location, index })).sort((a, b) => regionIndex(a.location) - regionIndex(b.location) || a.index - b.index)

  const lands: Land[] = located.map(({ location }) => {
    const s = slug(location.name)
    return { kind: "lands", slug: s, href: `${BASE}/lands/${s}`, name: location.name, region: REGION_OF[location.name] ?? "Beyond the March", location, orgs: [], peoples: [] }
  })
  const orgs: Org[] = lands.flatMap((land) =>
    land.location.organizations.map((org) => {
      const s = slug(org.name)
      const entry: Org = { kind: "organizations", slug: s, href: `${BASE}/organizations/${s}`, name: org.name, org, seat: land, peoples: [] }
      land.orgs.push(entry)
      return entry
    })
  )
  const peoples: Folk[] = PEOPLES.map((people) => {
    const home = lands.find((l) => l.name === HOME_OF[people.id])
    const folk: Folk = { kind: "peoples", slug: people.id, href: `${BASE}/peoples/${people.id}`, name: people.name, people, home, orgs: orgs.filter((o) => ORGS_OF[people.id]?.includes(o.name)) }
    home?.peoples.push(folk)
    for (const o of folk.orgs) o.peoples.push(folk)
    return folk
  })
  return { setting, lands, orgs, peoples }
}

/** The picture that stands for an entry. A people has none of its own, so it wears its homeland's. */
export function imageOf(entry: Entry): string | undefined {
  if (entry.kind === "lands") return entry.location.image
  if (entry.kind === "organizations") return entry.org.image
  return entry.home?.location.image
}

export function listOf(c: Compendium, section: SectionId): Entry[] {
  return section === "lands" ? c.lands : section === "organizations" ? c.orgs : section === "peoples" ? c.peoples : []
}

/** The entries either side of one, in its section's order, wrapping round. */
export function neighbors(c: Compendium, entry: Entry): { prev: Entry; next: Entry; at: number; of: number } {
  const list = listOf(c, entry.kind)
  const i = list.findIndex((e) => e.slug === entry.slug)
  return { prev: list[(i - 1 + list.length) % list.length], next: list[(i + 1) % list.length], at: i, of: list.length }
}

// ---------------------------------------------------------------- what the navigation needs, small enough for the client

export type NavLink = { name: string; href: string; group?: string }
export type NavSection = { id: SectionId; label: string; href: string; entries: NavLink[] }
export type NavModel = { realm: string; home: string; sections: NavSection[] }
export type NavPlace = {
  section: SectionId | null
  /** The entry's address, when the page is one entry. */
  entry?: string
  title: string
  prev?: NavLink
  next?: NavLink
}

export function navModel(c: Compendium): NavModel {
  return {
    realm: c.setting.name,
    home: BASE,
    sections: SECTIONS.map((s) => ({
      id: s.id,
      label: s.label,
      href: s.href,
      entries:
        s.id === "lands"
          ? c.lands.map((l) => ({ name: l.name, href: l.href, group: l.region }))
          : s.id === "organizations"
            ? c.orgs.map((o) => ({ name: o.name, href: o.href, group: o.seat.name }))
            : s.id === "peoples"
              ? c.peoples.map((p) => ({ name: p.name, href: p.href }))
              : [
                  { name: "Technology", href: `${BASE}/ways#technology` },
                  { name: "Magic", href: `${BASE}/ways#magic` },
                ],
    })),
  }
}
