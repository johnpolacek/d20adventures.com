// The asset library's addresses, read and written. The path names what is open, and the query keeps how it is seen:
//
//   /settings/realm-of-myr/assets                               the library, opened on its places
//   /settings/realm-of-myr/assets/characters?group=covert-cargo a tab, narrowed
//   /settings/realm-of-myr/assets/characters/reinhard?clip=Walk a character, in a clip
//   /settings/realm-of-myr/assets/places/dragonbone-inn         a place, by its set
//   /settings/realm-of-myr/assets/props/barrel                  a prop
//   /settings/realm-of-myr/assets/effects/fireball?view=combat  a spell, a weapon's strike or a plain effect
//   /settings/realm-of-myr/assets/images?img=/stage/...         a picture, by its file, since many share a title
//
// Past this file an address is one flat set of fields, which is the query the library was addressed by at first
// (?id=reinhard&clip=Walk). A link of that kind still reads as it is, and the page sends it on to its path.

import { effectCard, type EffectCard } from "./effects"
import type { Character, Fields, Figure, Library, Picture, Place, Prop } from "./types"

// The tabs in the order they are shown: the library opens on the first.
export const TABS = ["environments", "characters", "weapons", "equipment", "movement", "props", "effects", "images", "sounds"] as const
export type Tab = (typeof TABS)[number]
const segmentOf = (tab: Tab) => (tab === "environments" ? "places" : tab)

export type Asset = { character: Character } | { place: Place } | { prop: Prop } | { picture: Picture } | { effect: EffectCard }

// Every figure made of a character, the one that stands for them now first. An index published before figures were
// kept together has the one alone.
export const versionsOf = (c: Character): Figure[] => c.versions ?? (c.figure ? [c.figure] : [])

const homeOf = (library: Library) => `/settings/${library.setting}/assets`

/** What the fields open, or null for a tab. */
export function findAsset(library: Library, { id, v, env, prop, img, effect, spell, weapon }: Fields): Asset | null {
  const card = effectCard(effect, spell, weapon)
  if (card) return { effect: card }
  const object = prop ? library.props?.find((p) => p.id === prop) : undefined
  if (object) return { prop: object }
  const picture = img ? library.pictures?.find((p) => p.src === img) : undefined
  if (picture) return { picture }
  // A character by their own id, or by a figure made of them: `v` names a figure, and so does an `id` no character has.
  const has = (c: Character, figure: string) => !c.standIn && versionsOf(c).some((f) => f.id === figure)
  const { characters } = library
  const character = v
    ? characters.find((c) => has(c, v))
    : id
      ? (characters.find((c) => c.id === id || c.aliases?.includes(id)) ?? characters.find((c) => has(c, id)) ?? characters.find((c) => c.figure?.cast?.includes(id)))
      : undefined
  if (character) return { character }
  const place = env ? library.places.find((p) => p.variants.some((e) => e.key === fullKey(library, env))) : undefined
  return place ? { place } : null
}

/** The figure of a character the fields name, or the one that stands for them now. */
export function figureOf(character: Character, { id, v }: Fields): Figure | null {
  const all = versionsOf(character)
  return all.find((f) => f.id === v) ?? (id !== character.id ? all.find((f) => f.id === id) : undefined) ?? character.figure
}

/** The tab an asset is shown under. */
export const tabOf = (asset: Asset): Tab =>
  "effect" in asset ? "effects" : "prop" in asset ? "props" : "picture" in asset ? "images" : "place" in asset ? "environments" : "characters"

// A set's key carries its setting. An address leaves it out, since the page is already under it.
const fullKey = (library: Library, env: string) => (env.includes("/") ? env : `${library.setting}/${env}`)

const slugged = (name: string) =>
  name
    .normalize("NFD")
    .replace(/[\u0300-\u036f’']/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
const numbered = (c: Character) => /\d{6,}/.test(c.id)

/** A character's part of the path: their id, or their name when the id is an old number. A taken name adds its last digits. */
function slugOf(library: Library, character: Character): string {
  if (!numbered(character)) return character.id
  const slug = slugged(character.name)
  const taken = library.characters.some((c) => c !== character && (c.id === slug || (numbered(c) && slugged(c.name) === slug)))
  return taken || !slug ? `${slug}-${character.id.slice(-4)}` : slug
}

/** The fields an address holds, or null when its path names nothing in the library. `path` is what follows /assets. */
export function readAddress(library: Library, path: string[], query: Fields): Fields | null {
  const [segment, slug, ...more] = path
  if (!segment) return query.env ? { ...query, env: fullKey(library, query.env) } : query
  const tab = TABS.find((t) => segmentOf(t) === segment)
  if (!tab || more.length) return null
  if (!slug) return { ...query, tab }
  // The path says what is open, so only how it is seen is taken from the query.
  const { tab: _tab, id: _id, env: _env, prop: _prop, img: _img, effect: _effect, spell: _spell, weapon: _weapon, ...seen } = query
  if (tab === "characters") {
    // A link to a record since joined to another went by its character's whole name.
    const id = (library.characters.find((c) => slugOf(library, c) === slug) ?? library.characters.find((c) => c.aliases && slugged(c.name) === slug))?.id ?? slug
    const v = seen.v && findAsset(library, { v: seen.v }) ? seen.v : undefined
    return findAsset(library, { id }) ? { ...seen, id, v } : null
  }
  const card = tab === "effects" ? effectCard(slug, slug, slug) : undefined
  const fields: Fields | null = card
    ? (card.weapon ? { weapon: slug } : card.spell ? { spell: slug } : { effect: slug })
    : tab === "environments" ? { env: fullKey(library, slug) } : tab === "props" ? { prop: slug } : null
  return fields && findAsset(library, fields) ? { ...seen, ...fields } : null
}

/** The one address for these fields. A field left undefined is at its default, and stays out of it. */
export function libraryAddress(library: Library, fields: Fields): string {
  const { tab, id, v, env, prop: _prop, img: _img, effect: _effect, spell: _spell, weapon: _weapon, ...seen } = fields
  const at = (path: string[], query: Fields) => {
    const given = Object.entries(query).filter((e): e is [string, string] => e[1] !== undefined)
    // A slash or a comma needs no escape in a query, and a scene's reads better without one.
    const search = new URLSearchParams(given).toString().replaceAll("%2F", "/").replaceAll("%2C", ",")
    return [homeOf(library), ...path].join("/") + (search ? `?${search}` : "")
  }
  const asset = findAsset(library, fields)
  if (!asset) {
    const opened = TABS.find((t) => t === tab) ?? (seen.group || seen.q || seen.only ? TABS[0] : undefined)
    return at(opened ? [segmentOf(opened)] : [], seen)
  }
  const folder = segmentOf(tabOf(asset))
  if ("effect" in asset) return at([folder, asset.effect.weapon ?? asset.effect.spell ?? asset.effect.kind], seen)
  if ("prop" in asset) return at([folder, asset.prop.id], seen)
  if ("picture" in asset) return at([folder], { img: asset.picture.src, v, ...seen })
  if ("place" in asset) return at([folder, fullKey(library, env ?? "").split("/").slice(1).join("/")], seen)
  const figure = figureOf(asset.character, { id, v })
  return at([folder, slugOf(library, asset.character)], { v: figure?.id === asset.character.figure?.id ? undefined : figure?.id, ...seen })
}

// What the query named before the path did.
const MOVED = ["tab", "id", "env", "prop", "effect", "spell", "weapon"]

/** Where to send a visitor whose link is not the address of what it opens: an old query link, or a figure's id in the path. */
export function movedTo(library: Library, path: string[], query: Fields, fields: Fields): string | null {
  const to = libraryAddress(library, fields)
  const moved = to.split("?")[0] !== [homeOf(library), ...path].join("/") || MOVED.some((k) => query[k] !== undefined)
  return moved ? to : null
}

/** The fields the browser's address holds now. */
export const fieldsAt = (library: Library, pathname: string, search: URLSearchParams): Fields =>
  readAddress(library, pathname.slice(homeOf(library).length).split("/").filter(Boolean), Object.fromEntries(search)) ?? {}
