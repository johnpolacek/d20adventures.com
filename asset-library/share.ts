// Resolves an Asset Library URL's query parameters to the specific place, character, prop or picture being shared,
// for both the page's Open Graph metadata and the 1200x630 share-card image route (/og/assets).

import { combatOutcome, combatQuery, combatScene, readAim } from "./combat"
import { effectCard, effectElement, effectImage, effectQuery } from "./effects"
import type { Character, Figure, Library } from "./types"

export type ShareParams = Record<string, string | string[] | undefined>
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

const one = (value: string | string[] | undefined): string | undefined => (Array.isArray(value) ? value[0] : value)
const versionsOf = (c: Character): Figure[] => c.versions ?? (c.figure ? [c.figure] : [])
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
  props: "Props",
  effects: "Spell Effects",
  images: "Images",
  sounds: "Sounds",
}

/** What an address of the library is called: the asset it opens, its tab, or the library. */
export function libraryTitle(library: Library, raw: ShareParams): string {
  const asset = resolveAssetShare(library, raw)
  if (asset) return asset.title
  const tab = TAB_TITLES[one(raw.tab) ?? ""]
  return tab ? `${tab} · Asset Library` : `Asset Library · ${library.settingName}`
}

export function resolveAssetShare(library: Library, raw: ShareParams): AssetShare | null {
  const home = `/settings/${library.setting}/assets`
  const card = effectCard(one(raw.effect), one(raw.spell), one(raw.weapon))
  if (card) {
    const combat = (card.spell || card.weapon) && one(raw.view) === "combat" ? combatScene(one(raw.scene)) : null
    const element = combat ? card.element : effectElement(card, one(raw.element))
    const query = combat ? combatQuery(card, combat, one(raw.swap) === "1", combatOutcome(one(raw.outcome)), {
      split: one(raw.split) === "1", fixed: one(raw.camera) === "fixed", aim: readAim(one(raw.aim)), tier: one(raw.tier),
    }) : effectQuery(card, element)
    return {
      title: combat ? `${card.name} · ${combat.name}` : `${card.name} · ${named(element ?? "steel")} Effect`,
      description: card.description,
      path: `${home}?${query}`,
      imagePath: effectImage(card),
      ogImagePath: effectImage(card),
      alt: card.name,
      frame: "studio",
    }
  }
  const propId = one(raw.prop)
  const imgSrc = one(raw.img)
  const id = one(raw.id)
  const version = one(raw.v)
  const as = one(raw.as)
  const rawEnv = one(raw.env)
  const envParam = rawEnv && !rawEnv.includes("/") ? `${library.setting}/${rawEnv}` : rawEnv
  const view = one(raw.view)
  const scene = one(raw.scene)

  // 1. Hero prop (?prop=...)
  if (propId) {
    const prop = (library.props ?? []).find((p) => p.id === propId)
    if (prop) {
      const file = prop.preview ?? prop.thumb
      const imagePath = file ? `/asset-library/props/${prop.id}/${file}` : null
      const tris = prop.lods[0]?.triangles ?? prop.checks.totalTris
      const trisText = tris ? ` (${tris.toLocaleString("en-US")} triangles)` : ""
      return {
        title: `${prop.name} · 3D Prop`,
        description: `${prop.kind} in ${library.settingName} — interactive 3D prop${trisText} in the Asset Library.`,
        path: `${home}${buildQuery([["prop", prop.id]])}`,
        imagePath,
        ogImagePath: imagePath ? `/og/assets${buildQuery([["setting", library.setting], ["prop", prop.id]])}` : null,
        alt: `${prop.name}, 3D prop from ${library.settingName}`,
        frame: "studio",
      }
    }
  }

  // 2. Picture (?img=...&v=...)
  if (imgSrc) {
    const picture = (library.pictures ?? []).find((p) => p.src === imgSrc)
    if (picture) {
      const earlier = version ? picture.earlier?.find((v) => v.made === version) : undefined
      const imagePath = earlier?.src ?? picture.src
      const title = named(picture.title)
      return {
        title: `${title} · ${picture.kind}`,
        description: `${picture.kind}${picture.of ? ` for ${named(picture.of)}` : ""} in ${library.settingName}.`,
        path: `${home}${buildQuery([["img", picture.src], ["v", earlier?.made]])}`,
        imagePath,
        ogImagePath: `/og/assets${buildQuery([["setting", library.setting], ["img", picture.src], ["v", earlier?.made]])}`,
        alt: `${title} (${picture.kind}) from ${library.settingName}`,
        frame: "auto",
      }
    }
  }

  // 3. Character or 3D figure (?id=...&v=...&as=card)
  if (version || id) {
    const has = (c: Character, figureId?: string) => !!figureId && versionsOf(c).some((f) => f.id === figureId)
    const character = version
      ? library.characters.find((c) => has(c, version))
      : id
        ? (library.characters.find((c) => c.id === id) ?? library.characters.find((c) => has(c, id)) ?? library.characters.find((c) => c.figure?.cast?.includes(id)))
        : undefined
    if (character) {
      const all = versionsOf(character)
      const figure = (version ? all.find((f) => f.id === version) : undefined) ?? (id && id !== character.id ? all.find((f) => f.id === id) : undefined) ?? character.figure
      const asCard = !figure || as === "card" || as === "reference"
      const charName = named(character.name)
      const role = named(figure?.role ?? character.role)
      const imagePath = !asCard && figure ? `/asset-library/characters/${figure.id}/${figure.thumb ?? figure.front}` : character.front || null
      const nonDefaultVersion = !asCard && figure && figure.id !== character.figure?.id ? figure.id : undefined
      const cardFlag = asCard && figure ? "card" : undefined
      return {
        title: `${charName} · ${asCard ? "Character" : "3D Figure"}`,
        description: `${role ? `${role} in ${library.settingName}. ` : ""}${asCard ? "Character art" : "Interactive 3D rigged figure"} in the D20 Adventures Asset Library.`,
        path: `${home}${buildQuery([["id", character.id], ["v", nonDefaultVersion], ["as", cardFlag]])}`,
        imagePath,
        ogImagePath: imagePath ? `/og/assets${buildQuery([["setting", library.setting], ["id", character.id], ["v", nonDefaultVersion], ["as", cardFlag]])}` : null,
        alt: `${charName}${role ? `, ${role}` : ""} — ${asCard ? "character art" : "3D figure"} from ${library.settingName}`,
        frame: "studio",
      }
    }
  }

  // 4. Place / Environment (?env=...&view=...&scene=...)
  if (envParam) {
    const place = library.places.find((p) => p.variants.some((v) => v.key === envParam))
    if (place) {
      const env = place.variants.find((v) => v.key === envParam) ?? place.variants[0]
      const shortEnv = env.key.startsWith(`${library.setting}/`) ? env.key.slice(library.setting.length + 1) : env.key
      const staging = scene === "empty" ? null : scene && env.stagings.includes(scene) ? scene : null
      const viewLabel = view === "iso" ? "isometric 3D" : view === "painted" ? "painted" : view === "stage" ? "3D stage" : "interactive 3D"
      const placeName = named(env.title)
      const imagePath = env.picture ?? place.picture ?? null
      const adventures = place.groups.filter((g) => g !== "unused").map(named)
      const title = staging ? `${placeName} · ${sceneName(staging)}` : `${placeName} · ${library.settingName}`
      const description = staging
        ? `Explore ${placeName} (${viewLabel} set) for ${sceneName(staging)} in ${adventureName(staging)}.`
        : `Explore ${placeName} (${viewLabel} set${adventures.length ? ` in ${adventures.join(", ")}` : ""}) in the ${library.settingName.replace(/^the\s+/i, "")} Asset Library.`
      const validView = view === "iso" || view === "stage" || view === "painted" ? view : undefined
      return {
        title,
        description,
        path: `${home}${buildQuery([["env", shortEnv], ["view", validView], ["scene", scene === "empty" ? "empty" : staging ?? undefined]])}`,
        imagePath,
        ogImagePath: imagePath ? `/og/assets${buildQuery([["setting", library.setting], ["env", shortEnv]])}` : null,
        alt: `${placeName}${staging ? ` — ${sceneName(staging)}` : ""} in ${library.settingName}`,
        frame: "cover",
      }
    }
  }

  return null
}
