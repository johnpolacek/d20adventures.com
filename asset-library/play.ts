// A place played as built: the game's own stage, made from the set's look (looks.ts) and not from its paintings.
//
// A look marked `play` is the one the game plays in. The set is built, its paintings left out, so the camera is the
// game's and goes where its shots and the story send it. The look's light, sky, haze, cleared ground and modelled trees
// go into it as they go into the library's place (scene.ts), and every cast member with a figure stands as that figure:
// the game's own figures path (packages/stage/src/figures/models.ts), which plays the written clips, walks, holds what
// the skeleton says and falls. What the library adds for a visitor stays there: its free camera, the rings, its views.
//
// Figures are served at /asset-library/characters/<id>/: the site from the public bucket, the desktop app from its own
// bundle (apps/desktop/scripts/build-runtime.ts). Who stands as which is the adventure's figures.json (FIGURES in
// @d20/stage/sets), and how each moves is its own figure.json, fetched here.

import type { Flags, Stage, TierName } from "@d20/stage"
import { served } from "@d20/stage/served"
import { FIGURES } from "@d20/stage/sets"
import { iso, isoLamps } from "./iso"
import { LOOKS, type Look } from "./looks"
import { figureFolder } from "@d20/stage/figures/ref"
import type { Plays } from "./shipped"
import { markBuiltProps, standProps } from "./hero-props"
import { markBuiltTrees, standTrees } from "./trees"

const nums = (s: string | undefined) => s?.split(",").map(Number)

interface Part {
  type: string
  id?: string
  at?: number[]
  clear?: number[][]
  item?: { type: string }
  items?: { item: { type: string } }[]
}
export interface LookSet {
  objects: Part[]
  materials?: Record<string, { type?: string }>
  atmosphere?: Record<string, unknown>
  painted?: unknown
}

// The look's own switches, under its wide view: the view the light's direction is taken from.
export function lookParams(look: Look): Record<string, string> {
  const first = look.shots.wide ? "wide" : Object.keys(look.shots)[0]
  return { ...look.params, ...look.shots[first] }
}

// What a look changes in its set before it is built: parts left out that roof people over, trees cleared from where
// the place is seen from, its materials and its atmosphere.
export function applyLook(set: LookSet, look: Look | undefined, q: Record<string, string>) {
  if (q.isohide) set.objects = set.objects.filter((p) => !q.isohide.split(",").includes(p.type))
  // Trees left out where they would stand between the people and where the place is seen from, as an awning is: a
  // wood seen from above is all canopy. Circles of x,z,r, which a tree set by hand is dropped from and a scattered
  // wood keeps clear of. A scatter holds 256 circles at most.
  const glade = q.isoclear?.split(";").map((c) => c.split(",").map(Number))
  if (glade) {
    const trees = (p: Part) => [p.item, ...(p.items ?? []).map((i) => i.item)].some((i) => i?.type === "tree")
    set.objects = set.objects.filter((p) => !(p.type === "tree" && p.at && glade.some(([x, z, r]) => Math.hypot(p.at![0] - x, p.at![1] - z) < r)))
    for (const p of set.objects) if (p.type === "scatter" && trees(p)) p.clear = [...(p.clear ?? []), ...glade].slice(0, 256)
  }
  for (const [name, change] of Object.entries(look?.materials ?? {})) if (set.materials?.[name]) Object.assign(set.materials[name], change)
  for (const [name, change] of Object.entries(look?.atmosphere ?? {}))
    if (set.atmosphere) set.atmosphere[name] = typeof change === "object" ? { ...(set.atmosphere[name] as object), ...change } : change
}

// The look's changes to the set's parts by id: null leaves one out.
export function editLook(set: LookSet, look: Look | undefined) {
  for (const [id, change] of Object.entries(look?.edit ?? {})) {
    if (!change) set.objects = set.objects.filter((p) => p.id !== id)
    else Object.assign(set.objects.find((p) => p.id === id) ?? {}, change)
  }
}

// The look's light on a built stage: its exposure, its light from all round and from above, its lamps, how much of the
// camera's own light a night keeps, and its share of the haze. `keepCamera` leaves the camera to the game.
export function lightLook(stage: Stage, q: Record<string, string>, keepCamera = false, opts?: { keyShadow?: boolean }) {
  const [azimuth = 45, elevation = 35, distance = 40, fov = 24] = nums(q.iso) ?? []
  const [gain, ambient, key] = nums(q.isolight) ?? []
  return iso(stage, {
    azimuth,
    elevation,
    distance,
    fov,
    at: nums(q.isoat),
    box: nums(q.isobox),
    whole: !!q.isowhole,
    gain: gain || undefined,
    ambient: ambient || undefined,
    key: key || undefined,
    sky: q.isosky ? `#${q.isosky.replace("#", "")}` : undefined,
    lamps: isoLamps(q.isolamps),
    fill: q.isofill ? Number(q.isofill) : undefined,
    haze: q.isohaze ? Number(q.isohaze) : undefined,
    soft: q.isosoft ? Number(q.isosoft) : undefined,
    vignette: q.isovignette ? Number(q.isovignette) : undefined,
    keepCamera,
    ...(opts?.keyShadow !== undefined ? { keyShadow: opts.keyShadow } : {}),
  })
}

// Where the looks and each adventure's figures come from: the repo's own by default, as the site and the lab play
// them. The desktop app plays its packages' (apps/desktop/src/stage-data.ts).
let looks: Record<string, Look> = LOOKS
let castOf = async (adventure: string) => (await FIGURES[adventure]?.()) ?? {}
export function playFrom(from: { looks: Record<string, Look>; figures: (adventure: string) => Promise<Record<string, string>> }) {
  looks = from.looks
  castOf = from.figures
}

// The look the game plays a set in, if it has one.
export const playedLook = (set: string | undefined) => (set && looks[set]?.play ? looks[set] : null)

interface CastLike {
  id: string
  figure?: unknown
}
interface StagingLike {
  id?: string
  set?: string
  cast?: CastLike[]
  painted?: boolean
}

// The set, the staging and the flags for the game's stage in a played look, and what to do once it is built. Who has
// no figure is named in `cards`: the game plays on with their card.
// How a figure moves, from its figure.json. One that cannot be read plays the written clips.
const motions = new Map<string, Promise<Plays>>()
const motionOfFolder = (folder: string) => {
  if (!motions.has(folder))
    motions.set(
      folder,
      fetch(served(`${folder}/figure.json`))
        .then((r) => (r.ok ? (r.json() as Promise<{ motion?: Plays }>) : {}))
        .then((f) => ("motion" in f && f.motion) || {})
        .catch(() => ({}))
    )
  return motions.get(folder)!
}
const motionOf = (character: string) => motionOfFolder(figureFolder(character))

const folderFromModel = (model: string) => model.replace(/\/lod[012]\.glb$/, "")

export async function builtPlay(setSpec: unknown, stagingSpec: unknown, look: Look, opts?: { tier?: TierName | "auto" }) {
  const set = structuredClone(setSpec) as LookSet
  const staging = structuredClone(stagingSpec) as StagingLike
  delete set.painted
  staging.painted = false
  const q = lookParams(look)
  applyLook(set, look, q)
  // Edits paired with `join` clear room for the joined set (scene.ts); builtPlay plays this set alone.
  if (!look.join?.length) editLook(set, look)
  if (look.trees) markBuiltTrees(set)
  const props = markBuiltProps(set)
  const cast = staging.cast ?? []
  const adventure = staging.id?.split("/")[0]
  const shipped = adventure ? await castOf(adventure) : {}
  const figureOf = (id: string) => look.figures?.[id] ?? shipped[id]
  const presetOf = (c: CastLike) =>
    c.figure && typeof c.figure === "object" && "model" in c.figure && typeof (c.figure as { model?: unknown }).model === "string"
      ? (c.figure as Record<string, unknown> & { model: string })
      : null
  // A few figures stand at their full detail on high/ultra tiers. On balanced/mobile tiers (or crowds > 3), use lod1
  // (20k tris, 1024px textures instead of 4096px): ~16x less GPU/IOSurface memory per figure and ~5x faster decode.
  const lowTier = opts?.tier === "balanced" || opts?.tier === "mobile"
  const detail = !lowTier && cast.filter((c) => presetOf(c) || figureOf(c.id)).length <= 3 ? "lod0" : "lod1"
  const env = q.figenv ? Number(q.figenv) : 0.55
  // &figrim=8fa8c8,0.5: a light of that colour and strength along the figures' edges.
  const [edge, strength] = q.figrim?.split(",") ?? []
  const rim = edge ? { color: `#${edge.replace("#", "")}`, strength: Number(strength) || 0.5 } : null
  await Promise.all(
    cast.map(async (c) => {
      // A figure's own share of the rim light: a beast's fur turns every way and catches it all over.
      const edge = rim && { ...rim, strength: rim.strength * (look.rim?.[c.id] ?? 1) }
      const tint = look.tint?.[c.id]
      const preset = presetOf(c)
      if (preset) {
        const folder = folderFromModel(preset.model)
        c.figure = {
          ...(await motionOfFolder(folder)),
          ...preset,
          model: `${folder}/${detail}.glb`,
          env,
          ...(edge ? { rim: edge } : {}),
          ...(tint ? { tint } : {}),
        }
        return
      }
      const character = figureOf(c.id)
      if (character) c.figure = { model: `${figureFolder(character)}/${detail}.glb`, env, ...(edge ? { rim: edge } : {}), ...(tint ? { tint } : {}), ...(await motionOf(character)) }
    })
  )
  // On balanced/mobile tiers, let the quality tier keep bloom disabled (saves 10 HalfFloat targets + blur passes).
  const flags: Partial<Flags> = {
    figures: true,
    ...(q.paint === "0" ? { brush: 0 } : {}),
    ...(!lowTier && q.bloom ? { bloom: q.bloom === "on" } : {}),
  }
  return {
    set,
    staging,
    flags,
    cards: cast.filter((c) => !c.figure).map((c) => c.id),
    // Lights it as the look does, and stands its trees and hero props. Resolves to what takes it all down again.
    async dress(stage: Stage) {
      const lit = lightLook(stage, q, true, { keyShadow: !lowTier })
      const solid = (stage as unknown as { footprints: unknown }).footprints
      const [wood, heroProps] = await Promise.all([
        look.trees ? standTrees(stage, solid, set, look.trees) : null,
        props.length ? standProps(stage, props, { env }) : null,
      ])
      return () => {
        lit.dispose()
        wood?.stop()
        heroProps?.stop()
      }
    },
  }
}
