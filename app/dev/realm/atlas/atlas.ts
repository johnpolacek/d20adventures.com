// The Atlas exploration of the setting page: names, addresses and small text helpers.
import type { Location, Setting } from "@/types/setting"

export const ATLAS_BASE = "/dev/realm/atlas"
export const SETTING_ID = "realm-of-myr"

/** A place's address: its name in lowercase, without a leading "The". */
export function slug(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/^the\s+/, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
}

export const placeHref = (location: Location) => `${ATLAS_BASE}/${slug(location.name)}`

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

export type AtlasPlace = { name: string; slug: string; href: string; index: number }

export function atlasPlaces(setting: Setting): AtlasPlace[] {
  return setting.locations.map((l, index) => ({ name: l.name, slug: slug(l.name), href: placeHref(l), index }))
}

export const ordinal = (n: number) => String(n + 1).padStart(2, "0")
