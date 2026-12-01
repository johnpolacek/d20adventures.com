// The codex's data, read as the live setting page reads it.

import { PEOPLES } from "@d20/gm-core/character/peoples"
import { picture, pictureAt } from "@/lib/images"
import { getCachedSetting } from "@/lib/setting-cache"
import type { CodexData, CodexEntry } from "./codex"

const SETTING = "realm-of-myr"

// Where each people lives, as an entry of the codex. A short label of ours, not lore.
const HOMELANDS: Record<string, string> = {
  valkaran: "places/march-of-davos",
  asterian: "places/asterian-empire",
  lindrathil: "factions/lindrathil-elves",
  evervale: "places/evervale",
  hammerdeep: "places/hammerdeep",
  kaldrun: "places/kaldrun-hills",
  willowdale: "places/willowdale",
  bargefolk: "factions/mordava-bargefolk",
  glimmerhollow: "factions/gnomes-of-glimmerhollow",
  grukhar: "factions/grukhar-clans",
}

const slug = (name: string) =>
  name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/^the\s+/, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")

export async function load(): Promise<CodexData> {
  const setting = await getCachedSetting(SETTING)
  const art = (url: string, sizes: string) => ({ ...picture(url, sizes), thumb: pictureAt(url, 64) })
  const places: CodexEntry[] = []
  const factions: CodexEntry[] = []
  for (const location of setting.locations) {
    const placeSlug = slug(location.name)
    places.push({
      slug: placeSlug,
      name: location.name,
      image: art(location.image, "(min-width: 1024px) 66vw, 100vw"),
      description: location.description,
      history: location.history,
      inhabitants: location.inhabitants,
      related: location.organizations.map((org) => slug(org.name)),
    })
    for (const org of location.organizations) {
      factions.push({ slug: slug(org.name), name: org.name, image: art(org.image, "(min-width: 1024px) 66vw, 100vw"), description: org.description, seat: placeSlug, related: [] })
    }
  }
  return {
    name: setting.name,
    hero: picture(setting.image, "100vw"),
    description: setting.description,
    technology: setting.technology,
    magic: setting.magic,
    places,
    factions,
    peoples: PEOPLES.map((people) => {
      return { slug: people.id, name: people.name, species: people.species, summary: people.summary, home: HOMELANDS[people.id] }
    }),
  }
}

