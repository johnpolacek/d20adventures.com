// The setting page as a gallery: its addresses, its pictures, and the groupings a setting may add by hand.
// The words are the setting's own, unchanged. A setting with no entry in GALLERIES hangs its lands in the order
// they are stored, with no regions and no peoples.
import { PEOPLES } from "@d20/gm-core/character/peoples"
import { pictureAt } from "@/lib/images"
import type { Location, Organization, Setting } from "@/types/setting"

type Gallery = {
  /** The world's short name, as its headings say it: "The Lands of Myr". */
  short: string
  /** Where a land lies, nearest the adventures first. The gallery hangs the lands in this order. */
  regions: string[]
  regionOf: Record<string, string>
  /** The region of a land the list above does not name yet. */
  elsewhere: string
  /** Where each people of the hero creator comes from, by the land's name in the setting. */
  homeOf: Record<string, string>
}

const GALLERIES: Record<string, Gallery> = {
  "realm-of-myr": {
    short: "Myr",
    regions: ["Where Adventures Begin", "Beyond the March", "The Far Realms"],
    regionOf: {
      "March of Davos": "Where Adventures Begin",
      Kordavos: "Where Adventures Begin",
      "The Valkarr Forest": "Where Adventures Begin",
      "The Kaldrun Hills": "Where Adventures Begin",
      Faelendar: "Where Adventures Begin",
      Verodyn: "Where Adventures Begin",
      Hammerdeep: "Beyond the March",
      Willowdale: "Beyond the March",
      "The Northern Wilds": "Beyond the March",
      "The Asterian Empire": "Beyond the March",
      "The Ironclad Mountains": "Beyond the March",
      "The Free Cities of Corvanne": "Beyond the March",
      "The Sarkhan Waste": "The Far Realms",
      Evervale: "The Far Realms",
    },
    elsewhere: "Beyond the March",
    homeOf: {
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
    },
  },
}

/** The world's short name for a heading, when the setting has one. */
export const shortName = (settingId: string): string | undefined => GALLERIES[settingId]?.short

export const settingHref = (settingId: string) => `/settings/${settingId}`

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

/** The first sentence of a description, for a caption. */
export function firstSentence(text: string): string {
  const first = paragraphs(text)[0] ?? ""
  const end = first.search(/[.!?](\s|$)/)
  return end === -1 ? first : first.slice(0, end + 1)
}

/** A land as the gallery hangs it. `thumb` and `card` are small pictures of it. */
export type Land = {
  location: Location
  name: string
  slug: string
  href: string
  /** Missing where the setting names no regions. */
  region?: string
  thumb: string
  card: string
}

export function hangLands(setting: Setting, settingId: string): Land[] {
  const gallery = GALLERIES[settingId]
  const order = (region: string | undefined) => (gallery && region ? gallery.regions.indexOf(region) : 0)
  return (setting.locations ?? [])
    .map((location, index) => ({ location, index, region: gallery ? (gallery.regionOf[location.name] ?? gallery.elsewhere) : undefined }))
    .sort((a, b) => order(a.region) - order(b.region) || a.index - b.index)
    .map(({ location, region }) => ({
      location: { ...location, organizations: location.organizations ?? [] },
      name: location.name,
      slug: slug(location.name),
      href: `${settingHref(settingId)}/lands/${slug(location.name)}`,
      region,
      thumb: pictureAt(location.image, 96),
      card: pictureAt(location.image, 320),
    }))
}

export const orgHref = (land: Land, org: Organization) => `${land.href}#${slug(org.name)}`

export type Folk = { id: string; name: string; species: string[]; summary: string; home?: Land }

/** The peoples a hero can come from, as the hero creator offers them (packages/gm-core/src/character/peoples.ts).
    They are the peoples of Myr, so another setting shows none. */
export function peoples(lands: Land[], settingId: string): Folk[] {
  const gallery = GALLERIES[settingId]
  if (!gallery) return []
  return PEOPLES.map((p) => ({ id: p.id, name: p.name, species: p.species, summary: p.summary, home: lands.find((l) => l.name === gallery.homeOf[p.id]) }))
}
