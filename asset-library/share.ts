// Resolves the fields of an Asset Library address (address.ts) to the specific place, character, prop or picture being
// shared, for both the page's Open Graph metadata and the 1200x630 share-card image route (/og/assets).

import { figureOf, findAsset, libraryAddress } from "./address"
import { combatFields, combatOutcome, combatScene, readAim } from "./combat"
import { effectElement, effectFields, effectImage } from "./effects"
import type { Fields, Library } from "./types"

export type CardFrame = "cover" | "studio" | "auto"

export interface AssetShare {
  title: string
  description: string
  /** Site-relative page address (used for og:url). */
  path: string
  /** Source image path or URL from the library, or null when the asset has no preview picture. */
  imagePath: string | null
  /** Canonical /og/assets address for the 1200x630 JPEG share card, or null when falling back to the library banner. */
  ogImagePath: string | null
  alt: string
  frame: CardFrame
}

const SMALL = new Set(["a", "an", "and", "at", "by", "for", "in", "of", "on", "or", "the", "to", "with"])

export function named(s: string): string {
  return s
    .replaceAll("-", " ")
    .split(" ")
    .map((w, i, all) => (i > 0 && i < all.length - 1 && !all[i - 1].endsWith(":") && SMALL.has(w.toLowerCase()) ? w.toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(" ")
}

const sceneName = (staging: string) => named(staging.split("/")[1] ?? staging)
const adventureName = (staging: string) => named(staging.split("/")[0] ?? staging)

function buildQuery(entries: [string, string | undefined][]): string {
  const sp = new URLSearchParams()
  for (const [k, v] of entries) if (v) sp.set(k, v)
  const s = sp.toString()
  return s ? `?${s}` : ""
}

const TAB_TITLES: Record<string, string> = {
  environments: "Places",
  characters: "Characters",
  weapons: "Weapons",
  equipment: "Equipment",
  movement: "Movement",
  props: "Props",
  effects: "Spell Effects",
  images: "Images",
  sounds: "Sounds",
}

/** What an address of the library is called: the asset it opens, its tab, or the library. */
export function libraryTitle(library: Library, fields: Fields): string {
  const asset = resolveAssetShare(library, fields)
  if (asset) return asset.title
  const tab = TAB_TITLES[fields.tab ?? ""]
  return tab ? `${tab} · Asset Library` : `Asset Library · ${library.settingName}`
}

export function resolveAssetShare(library: Library, fields: Fields): AssetShare | null {
  const asset = findAsset(library, fields)
  if (!asset) return null
  const { view, scene, as } = fields
  if ("effect" in asset) {
    const card = asset.effect
    const combat = (card.spell || card.weapon) && view === "combat" ? combatScene(scene) : null
    const element = combat ? card.element : effectElement(card, fields.element)
    const shared = combat ? combatFields(card, combat, fields.swap === "1", combatOutcome(fields.outcome), {
      split: fields.split === "1", fixed: fields.camera === "fixed", aim: readAim(fields.aim), tier: fields.tier,
    }) : effectFields(card, element)
    return {
      title: combat ? `${card.name} · ${combat.name}` : `${card.name} · ${named(element ?? "steel")} Effect`,
      description: card.description,
      path: libraryAddress(library, shared),
      imagePath: effectImage(card),
      ogImagePath: effectImage(card),
      alt: card.name,
      frame: "studio",
    }
  }

  if ("prop" in asset) {
    const { prop } = asset
    const file = prop.preview ?? prop.thumb
    const imagePath = file ? `/asset-library/props/${prop.id}/${file}` : null
    const tris = prop.lods[0]?.triangles ?? prop.checks.totalTris
    const trisText = tris ? ` (${tris.toLocaleString("en-US")} triangles)` : ""
    return {
      title: `${prop.name} · 3D Prop`,
      description: `${prop.kind} in ${library.settingName} — interactive 3D prop${trisText} in the Asset Library.`,
      path: libraryAddress(library, { prop: prop.id }),
      imagePath,
      ogImagePath: imagePath ? `/og/assets${buildQuery([["setting", library.setting], ["prop", prop.id]])}` : null,
      alt: `${prop.name}, 3D prop from ${library.settingName}`,
      frame: "studio",
    }
  }

  // A set painting that was replaced is shared as it stood on the day `v` names.
  if ("picture" in asset) {
    const { picture } = asset
    const earlier = fields.v ? picture.earlier?.find((e) => e.made === fields.v) : undefined
    const title = named(picture.title)
    return {
      title: `${title} · ${picture.kind}`,
      description: `${picture.kind}${picture.of ? ` for ${named(picture.of)}` : ""} in ${library.settingName}.`,
      path: libraryAddress(library, { img: picture.src, v: earlier?.made }),
      imagePath: earlier?.src ?? picture.src,
      ogImagePath: `/og/assets${buildQuery([["setting", library.setting], ["img", picture.src], ["v", earlier?.made]])}`,
      alt: `${title} (${picture.kind}) from ${library.settingName}`,
      frame: "auto",
    }
  }

  // A character, as a 3D figure or as their card.
  if ("character" in asset) {
    const { character } = asset
    const figure = figureOf(character, fields)
    const asCard = !figure || as === "card" || as === "reference"
    const charName = named(character.name)
    const role = named(figure?.role ?? character.role)
    const imagePath = !asCard && figure ? `/asset-library/characters/${figure.id}/${figure.thumb ?? figure.front}` : character.front || null
    const nonDefaultVersion = !asCard && figure && figure.id !== character.figure?.id ? figure.id : undefined
    const cardFlag = asCard && figure ? "card" : undefined
    return {
      title: `${charName} · ${asCard ? "Character" : "3D Figure"}`,
      description: `${role ? `${role} in ${library.settingName}. ` : ""}${asCard ? "Character art" : "Interactive 3D rigged figure"} in the D20 Adventures Asset Library.`,
      path: libraryAddress(library, { id: character.id, v: nonDefaultVersion, as: cardFlag }),
      imagePath,
      ogImagePath: imagePath ? `/og/assets${buildQuery([["setting", library.setting], ["id", character.id], ["v", nonDefaultVersion], ["as", cardFlag]])}` : null,
      alt: `${charName}${role ? `, ${role}` : ""} — ${asCard ? "character art" : "3D figure"} from ${library.settingName}`,
      frame: "studio",
    }
  }

  const { place } = asset
  const env = place.variants.find((e) => e.key === fields.env || e.key === `${library.setting}/${fields.env}`) ?? place.variants[0]
  const shortEnv = env.key.startsWith(`${library.setting}/`) ? env.key.slice(library.setting.length + 1) : env.key
  const staging = scene && env.stagings.includes(scene) ? scene : null
  const viewLabel = view === "iso" ? "isometric 3D" : view === "painted" ? "painted" : view === "stage" ? "3D stage" : "interactive 3D"
  const placeName = named(env.title)
  const imagePath = env.picture ?? place.picture ?? null
  const adventures = place.groups.filter((g) => g !== "unused").map(named)
  return {
    title: staging ? `${placeName} · ${sceneName(staging)}` : `${placeName} · ${library.settingName}`,
    description: staging
      ? `Explore ${placeName} (${viewLabel} set) for ${sceneName(staging)} in ${adventureName(staging)}.`
      : `Explore ${placeName} (${viewLabel} set${adventures.length ? ` in ${adventures.join(", ")}` : ""}) in the ${library.settingName.replace(/^the\s+/i, "")} Asset Library.`,
    path: libraryAddress(library, { env: env.key, view: view === "iso" || view === "stage" || view === "painted" ? view : undefined, scene: scene === "empty" ? "empty" : (staging ?? undefined) }),
    imagePath,
    ogImagePath: imagePath ? `/og/assets${buildQuery([["setting", library.setting], ["env", shortEnv]])}` : null,
    alt: `${placeName}${staging ? ` — ${sceneName(staging)}` : ""} in ${library.settingName}`,
    frame: "cover",
  }
}
