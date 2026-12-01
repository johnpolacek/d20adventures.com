// Design exploration "Regions" for the setting page, round two of the Atlas. The words are the setting's, read as the
// live page reads them. Everything hand-written lives here: which region a land lies in, what is next door to it and
// which way, and where each people of the hero creator calls home. These are design labels laid over the lore, drawn
// from what the lore says (the March's borders, "far to the east", "far beyond the Empire").
import { PEOPLES, type People } from "@d20/gm-core/character/peoples"
import type { Location, Organization, Setting } from "@/types/setting"

export const BASE = "/dev/realm/atlas-regions"
export const SETTING_ID = "realm-of-myr"

export type RegionId = "the-march" | "beyond-the-march" | "the-far-realms"

/** The regions, nearest the adventures first. A land the list does not name falls into the last region. */
const REGIONS: { id: RegionId; name: string; tagline: string; lands: string[] }[] = [
  { id: "the-march", name: "The March", tagline: "Where the Adventures Begin", lands: ["March of Davos", "Kordavos", "The Valkarr Forest"] },
  { id: "beyond-the-march", name: "Beyond the March", tagline: "Its Borders and Neighbors", lands: ["The Kaldrun Hills", "The Northern Wilds", "Hammerdeep", "Willowdale"] },
  { id: "the-far-realms", name: "The Far Realms", tagline: "Across the Sea and Beyond the Empire", lands: ["The Asterian Empire", "Evervale"] },
]

/** What lies next door to each land, and which way it lies from there. */
const NEIGHBORS: Record<string, { land: string; way: string }[]> = {
  "March of Davos": [
    { land: "Kordavos", way: "Its Capital" },
    { land: "The Valkarr Forest", way: "East" },
    { land: "The Northern Wilds", way: "North" },
    { land: "The Kaldrun Hills", way: "Toward the Mountains" },
    { land: "Willowdale", way: "Smallfolk Country" },
  ],
  Kordavos: [
    { land: "March of Davos", way: "Upriver" },
    { land: "The Kaldrun Hills", way: "Its Quarries" },
    { land: "The Asterian Empire", way: "By Sea" },
  ],
  "The Valkarr Forest": [
    { land: "March of Davos", way: "West" },
    { land: "Kordavos", way: "Downriver" },
  ],
  "The Kaldrun Hills": [
    { land: "March of Davos", way: "Below" },
    { land: "Hammerdeep", way: "The Mountains Above" },
    { land: "Kordavos", way: "Its Market" },
  ],
  "The Northern Wilds": [
    { land: "March of Davos", way: "South" },
    { land: "The Kaldrun Hills", way: "Toward the Mountains" },
  ],
  Hammerdeep: [
    { land: "The Kaldrun Hills", way: "Below the Mountains" },
    { land: "Kordavos", way: "Its Market" },
  ],
  Willowdale: [{ land: "March of Davos", way: "Up the Road" }],
  "The Asterian Empire": [
    { land: "Kordavos", way: "By Sea" },
    { land: "March of Davos", way: "Its Newest Frontier" },
    { land: "Evervale", way: "Far Beyond" },
  ],
  Evervale: [
    { land: "The Asterian Empire", way: "Between It and the March" },
    { land: "The Valkarr Forest", way: "Their Lindrathil Cousins" },
  ],
}

/** Where each people of the hero creator calls home, and the organization that is theirs, if one is. */
const HOMELANDS: Record<string, { land: string; org?: string }> = {
  valkaran: { land: "March of Davos", org: "The Church of Valkara" },
  asterian: { land: "The Asterian Empire", org: "The Imperial Church" },
  lindrathil: { land: "The Valkarr Forest", org: "The Lindrathil Elves" },
  evervale: { land: "Evervale" },
  hammerdeep: { land: "Hammerdeep" },
  kaldrun: { land: "The Kaldrun Hills" },
  willowdale: { land: "Willowdale" },
  bargefolk: { land: "Kordavos", org: "The Mordava Bargefolk" },
  glimmerhollow: { land: "The Valkarr Forest", org: "The Gnomes of Glimmerhollow" },
  grukhar: { land: "The Northern Wilds", org: "The Grukhar Clans" },
}

// ---------------------------------------------------------------- text

/** An address: a name in lowercase, without a leading "The". */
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

/** The first sentence of a description, for a card. */
export function firstSentence(text: string): string {
  const first = paragraphs(text)[0] ?? ""
  const end = first.search(/[.!?](\s|$)/)
  return end === -1 ? first : first.slice(0, end + 1)
}

/** "The Valkarr Forest" reads as "Valkarr Forest" where space is short. */
export const short = (name: string) => name.replace(/^The /, "")

// ---------------------------------------------------------------- the shape of the world

export type Folk = People & { home?: { name: string; href: string }; org?: { name: string; href: string } }

export type Land = {
  name: string
  slug: string
  href: string
  location: Location
  region: RegionView
  neighbors: { land: Land; way: string }[]
  peoples: Folk[]
  orgs: Organization[]
}

export type RegionView = { id: RegionId; name: string; tagline: string; href: string; lands: Land[] }

export type World = { regions: RegionView[]; lands: Land[]; peoples: Folk[]; orgCount: number }

export const landHref = (name: string) => `${BASE}/${slug(name)}`
export const orgHref = (land: string, org: string) => `${landHref(land)}#${slug(org)}`

export function buildWorld(setting: Setting): World {
  const regions: RegionView[] = REGIONS.map((r) => ({ id: r.id, name: r.name, tagline: r.tagline, href: `${BASE}#${r.id}`, lands: [] }))
  const byName = new Map<string, Land>()

  // Lands in the order the regions list them, then any the list does not know, in the setting's order.
  const ordered = [...setting.locations].sort((a, b) => rank(a.name) - rank(b.name))
  for (const location of ordered) {
    const regionIndex = REGIONS.findIndex((r) => r.lands.includes(location.name))
    const region = regions[regionIndex === -1 ? regions.length - 1 : regionIndex]
    const land: Land = { name: location.name, slug: slug(location.name), href: landHref(location.name), location, region, neighbors: [], peoples: [], orgs: location.organizations }
    region.lands.push(land)
    byName.set(location.name, land)
  }

  const peoples: Folk[] = PEOPLES.map((people) => {
    const at = HOMELANDS[people.id]
    const land = at && byName.get(at.land)
    // The people's organization may sit in another land: the Valkarans' church is seated in Kordavos.
    const seat = at?.org ? [...byName.values()].find((l) => l.orgs.some((o) => o.name === at.org)) : undefined
    const org = seat && at?.org ? { name: at.org, href: orgHref(seat.name, at.org) } : undefined
    return { ...people, home: land ? { name: land.name, href: land.href } : undefined, org }
  })

  for (const land of byName.values()) {
    land.neighbors = (NEIGHBORS[land.name] ?? []).flatMap((n) => {
      const other = byName.get(n.land)
      return other ? [{ land: other, way: n.way }] : []
    })
    land.peoples = peoples.filter((p) => p.home?.name === land.name)
  }

  const lands = regions.flatMap((r) => r.lands)
  return { regions: regions.filter((r) => r.lands.length > 0), lands, peoples, orgCount: lands.reduce((n, l) => n + l.orgs.length, 0) }
}

function rank(name: string) {
  const flat = REGIONS.flatMap((r) => r.lands)
  const i = flat.indexOf(name)
  return i === -1 ? flat.length : i
}

// ---------------------------------------------------------------- what the navigation needs, plain enough for the client

export type NavLand = { name: string; slug: string; href: string; thumb: string }
export type NavRegion = { id: RegionId; name: string; tagline: string; href: string; lands: NavLand[] }
export type NavHere = { region: RegionId; land: string; neighbors: { slug: string; way: string }[] } | null
