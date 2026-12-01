// The Realm of Myr as a road: the realm itself, then each place in the order a hero from the March would reach it.
// A design exploration for the setting page. The words are the setting's, unchanged. The regions, the order of the
// road and which people call which place home are design labels laid over it here.
import { PEOPLES } from "@d20/gm-core/character/peoples"
import { picture, pictureAt } from "@/lib/images"
import type { Setting } from "@/types/setting"

export type Pic = { src: string; srcSet?: string; thumb: string; card: string }
export type Section = { title?: string; paragraphs: string[] }
export type Folk = { name: string; species: string; summary: string; home?: string; homeName?: string }

export type Order = { slug: string; name: string; paragraphs: string[]; lede: string; pic: Pic }

export type Stop = {
  slug: string
  name: string
  realm: boolean
  region: string
  lede: string
  sections: Section[]
  orders: Order[]
  folk: Folk[]
  pic: Pic
}

export const REGIONS = ["The Realm", "Where Adventures Begin", "Beyond the March", "The Far Realms"] as const

const REGION_OF: Record<string, (typeof REGIONS)[number]> = {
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

// Where each people of the hero creator comes from, by the place's name in the setting.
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

export function slugify(name: string) {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .replace(/^the-/, "")
}

const paragraphs = (text?: string) => (text ? text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean) : [])
const firstSentence = (text: string) => text.trim().split(/(?<=[.!?])\s+/)[0] ?? text

function pic(url: string): Pic {
  const { src, srcSet } = picture(url, "100vw")
  return { src, srcSet, thumb: pictureAt(url, 64), card: pictureAt(url, 200) }
}

export function buildRoad(setting: Setting): Stop[] {
  const order = REGIONS.slice(1)
  const located = setting.locations
    .map((location, index) => ({ location, index, region: REGION_OF[location.name] ?? "Beyond the March" }))
    .sort((a, b) => order.indexOf(a.region as (typeof order)[number]) - order.indexOf(b.region as (typeof order)[number]) || a.index - b.index)

  const folk = (homeName?: string): Folk[] =>
    PEOPLES.filter((p) => !homeName || HOME_OF[p.id] === homeName).map((p) => {
      const home = HOME_OF[p.id]
      return { name: p.name, species: p.species.join(", "), summary: p.summary, home: home ? slugify(home) : undefined, homeName: home }
    })

  const realm: Stop = {
    slug: "",
    name: setting.name,
    realm: true,
    region: "The Realm",
    lede: firstSentence(setting.description),
    sections: [
      { paragraphs: paragraphs(setting.description) },
      ...(setting.technology ? [{ title: "Technology", paragraphs: paragraphs(setting.technology) }] : []),
      ...(setting.magic ? [{ title: "Magic", paragraphs: paragraphs(setting.magic) }] : []),
    ],
    orders: [],
    folk: setting.id === "realm-of-myr" || setting.name === "Realm of Myr" ? folk() : [],
    pic: pic(setting.image),
  }

  return [
    realm,
    ...located.map(({ location, region }) => ({
      slug: slugify(location.name),
      name: location.name,
      realm: false,
      region,
      lede: firstSentence(location.description),
      sections: [
        { paragraphs: paragraphs(location.description) },
        ...(location.history ? [{ title: "History", paragraphs: paragraphs(location.history) }] : []),
        ...(location.inhabitants ? [{ title: "Inhabitants", paragraphs: paragraphs(location.inhabitants) }] : []),
      ],
      orders: location.organizations.map((org) => ({
        slug: slugify(org.name),
        name: org.name,
        paragraphs: paragraphs(org.description),
        lede: firstSentence(org.description),
        pic: pic(org.image),
      })),
      folk: folk(location.name),
      pic: pic(location.image),
    })),
  ]
}

/** The stop and, for an order, the order a slug names. */
export function findSlug(road: Stop[], slug: string) {
  for (const stop of road) {
    if (stop.slug === slug) return { stop, order: undefined }
    const order = stop.orders.find((o) => o.slug === slug)
    if (order) return { stop, order }
  }
  return null
}
