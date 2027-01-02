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
import { FIGURES, SETS } from "@d20/stage/sets"
import { MADE } from "./alternatives/made"
import { iso, isoLamps } from "./iso"
import { strangers } from "./crowds"
import { GATE_AND_SQUARE, LOOKS, type Look } from "./looks"
import { figureFolder } from "@d20/stage/figures/ref"
import type { Plays } from "./shipped"
import { prepareStoryProps, showOffering, standStoryProps } from "./kordavos-props"
import { markBuiltProps, standProps } from "./hero-props"
import { containsTree, markBuiltTrees, standTrees } from "./trees"

const nums = (s: string | undefined) => s?.split(",").map(Number)

interface Part {
  materials?: Record<string, string>
  type: string
  id?: string
  at?: number[]
  from?: number[]
  to?: number[]
  area?: number[]
  corners?: number[][]
  count?: number
  clear?: number[][]
  item?: { type: string }
  items?: number | { item: { type: string } }[]
}

interface People {
  type: string
  area?: number[]
  count?: number
  density?: { rect: number[]; factor?: number }[]
  face?: { toward?: number[] }
  from?: number[]
  to?: number[]
  path?: unknown
}
export interface LookSet {
  id?: string
  objects: Part[]
  rooms?: object[]
  life?: { dust?: { count: number; color?: string } }
  materials?: Record<string, { type?: string }>
  atmosphere?: Record<string, unknown>
  ground?: unknown
  painted?: unknown
  crowd?: { library?: string; groups?: People[] }
}

// The look's own switches, under its wide view: the view the light's direction is taken from.
export function lookParams(look: Look): Record<string, string> {
  const first = look.shots.wide ? "wide" : Object.keys(look.shots)[0]
  return { ...look.params, ...look.shots[first] }
}

export function applySurfaces(set: LookSet, look?: Look) {
  for (const [name, change] of Object.entries(look?.surfaces ?? {})) {
    const original = set.materials?.[name]
    if (original && change.type && change.type !== original.type) throw new Error(`Surface ${name} would replace a ${original.type} material`)
    if (original) Object.assign(original, change)
    else if (set.materials && change.type === "decal") set.materials[name] = { ...change, type: "decal" }
    else throw new Error(`Unknown surface ${name}`)
  }
  for (const patch of look?.decals ?? []) set.objects.push({ type: "decal", ...patch })
}

// What a look changes in its set before it is built: parts left out that roof people over, trees cleared from where
// the place is seen from, its materials and its atmosphere.
export function applyLook(set: LookSet, look: Look | undefined, q: Record<string, string>) {
  // An unlit camera needs no shader slot, even where a room supplies its own fill.
  if (q.isofill === "0" && set.atmosphere) delete set.atmosphere.fill
  // Replace lighting as a unit. A dated point-only look must not inherit a newer probe or spots.
  look?.roomLights?.forEach((rig, i) => {
    const room = set.rooms?.[i]
    if (!room || !rig) return
    const { lights, spots, probe } = Array.isArray(rig) ? { lights: rig, spots: undefined, probe: undefined } : rig
    Object.assign(room, structuredClone({ lights, spots, probe }))
  })
  if (q.isohide) set.objects = set.objects.filter((p) => !q.isohide.split(",").includes(p.type))
  // Trees left out where they would stand between the people and where the place is seen from, as an awning is: a
  // wood seen from above is all canopy. Circles of x,z,r, which a tree set by hand is dropped from and a scattered
  // wood keeps clear of. A scatter holds 256 circles at most.
  const glade = q.isoclear?.split(";").map((c) => c.split(",").map(Number))
  if (glade) {
    set.objects = set.objects.filter((p) => !(p.type === "tree" && p.at && glade.some(([x, z, r]) => Math.hypot(p.at![0] - x, p.at![1] - z) < r)))
    for (const p of set.objects) if (p.type === "scatter" && containsTree(p)) p.clear = [...(p.clear ?? []), ...glade].slice(0, 256)
  }
  for (const [name, change] of Object.entries(look?.materials ?? {})) if (set.materials?.[name]) Object.assign(set.materials[name], change)
  applySurfaces(set, look)
  if (look?.ground) set.ground = structuredClone(look.ground)
  if (set.atmosphere) {
    for (const [name, change] of Object.entries(look?.atmosphere ?? {})) {
      // Light lists replace the set's list. Only named properties like sun and fog merge.
      set.atmosphere[name] = typeof change === "object" && !Array.isArray(change) ? { ...(set.atmosphere[name] as object), ...change } : change
    }
  }
}

// The look's changes to the set's parts by id: null leaves one out.
export function editLook(set: LookSet, look: Look | undefined) {
  for (const [id, change] of Object.entries(look?.edit ?? {})) {
    if (!change) set.objects = set.objects.filter((p) => p.id !== id)
    else Object.assign(set.objects.find((p) => p.id === id) ?? {}, change)
  }
}

type Box = [number, number, number, number]
const overlap = (a: number[], b: number[]) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]))
const within = (p: number[] | undefined, b: number[]) => !!p && p[0] >= b[0] && p[0] <= b[2] && p[1] >= b[1] && p[1] <= b[3]
// A point on the ground, from a part's `at`: x,z or x,y,z.
const onGround = (v: number[]) => (v.length > 2 ? [v[0], v[2]] : [v[0], v[1]])

// Whether a part stands in a box of its own set's ground, as far as it says where it stands: over an area, along a
// run from one point to another, between corners, or at a point. One that says nothing stands at the set's middle.
function stands(p: Part, box: number[]) {
  if (p.area?.length === 4) return overlap(p.area, box) > 0
  if (p.corners?.length) return p.corners.some((c) => within(onGround(c), box))
  if (p.from && p.to) {
    const [ax, az] = onGround(p.from)
    const [bx, bz] = onGround(p.to)
    let t0 = 0
    let t1 = 1
    for (const [d, lo, hi] of [
      [bx - ax, box[0] - ax, box[2] - ax],
      [bz - az, box[1] - az, box[3] - az],
    ]) {
      if (Math.abs(d) < 1e-9) {
        if (lo > 0 || hi < 0) return false
      } else {
        t0 = Math.max(t0, Math.min(lo / d, hi / d))
        t1 = Math.min(t1, Math.max(lo / d, hi / d))
      }
    }
    return t0 <= t1
  }
  return within(onGround(p.at ?? [0, 0]), box)
}

// A scattered crowd cut to a box: its area, and its people thinned by the share of the area that is left.
function cutScatter<T extends { area?: number[]; count?: number }>(g: T, box: number[]): T | null {
  if (!g.area || !g.count) return g
  const share = overlap(g.area, box) / Math.max(1e-6, (g.area[2] - g.area[0]) * (g.area[3] - g.area[1]))
  const count = Math.round(g.count * share)
  if (count < 1) return null
  return { ...g, area: [Math.max(g.area[0], box[0]), Math.max(g.area[1], box[1]), Math.min(g.area[2], box[2]), Math.min(g.area[3], box[3])], count }
}

// Ground a look empties of the set's own people: a scattered crowd keeps out of it and is thinned to match, and a
// rank or a walk with an end in it is left out.
function emptyCrowd(set: LookSet, boxes: Box[] | undefined) {
  if (!boxes?.length || !set.crowd?.groups) return
  set.crowd.groups = set.crowd.groups.flatMap((g) => {
    let left = g
    for (const box of boxes) {
      if (left.type === "scatter" && left.area && left.count) {
        const share = overlap(left.area, box) / Math.max(1e-6, (left.area[2] - left.area[0]) * (left.area[3] - left.area[1]))
        if (share > 0.999) return []
        if (share > 0) left = { ...left, density: [...(left.density ?? []), { rect: box, factor: 0 }].slice(0, 24), count: Math.max(1, Math.round(left.count * (1 - share))) }
      } else if (left.type === "line" && (within(left.from, box) || within(left.to, box))) return []
      else if (left.type === "walkers" && Array.isArray(left.path) && (left.path as number[][]).some((pt) => within(pt, box))) return []
    }
    return [left]
  })
}

// Sets that share this one's world are built into it where they stand: their parts as one group, moved there, and
// their scattered crowds with them. Each comes as its own played look dresses it, by that look's materials, edits and
// emptied ground, less the parts it `leaves` and whatever stands outside `keep`. A material both sets name keeps this
// set's. This set's own people leave its emptied ground first, and the people the look adds take their places. The
// game (builtPlay) and the library's place (scene.ts) both join here.
export async function joinLook(set: LookSet, look: Look | undefined, sets: Record<string, () => Promise<unknown>> = SETS) {
  emptyCrowd(set, look?.empty)
  if (look?.crowdLibrary && set.crowd) set.crowd.library = look.crowdLibrary
  if (look?.people) set.crowd?.groups?.push(...(look.people as unknown as People[]))
  for (const [i, j] of (look?.join ?? []).entries()) {
    const other = structuredClone(await sets[j.set]()) as LookSet
    // The gate and the square stand in each other by the layout every build of them shares. Its own dressing comes after.
    const own = GATE_AND_SQUARE[j.set] ?? LOOKS[j.set]
    if (own?.play) {
      for (const [name, change] of Object.entries(own.materials ?? {})) if (other.materials?.[name]) Object.assign(other.materials[name], change)
      editLook(other, own)
      emptyCrowd(other, own.empty)
    }
    const [dx, dz] = j.at
    const keep = j.keep && [j.keep[0] - dx, j.keep[1] - dz, j.keep[2] - dx, j.keep[3] - dz]
    const children = other.objects
      .filter((p) => !j.leave.includes(p.type) && (!keep || stands(p, keep)))
      .flatMap((p) => (keep && p.type === "scatter" ? [cutScatter(p, keep)].filter((c) => c !== null) : [p]))
      .map(({ id: _, ...p }) => p)
    set.objects.push({ type: "group", id: `join-${j.set.split("/").pop()}${i ? `-${i + 1}` : ""}`, at: [dx, 0, dz], children } as unknown as Part)
    set.materials = { ...other.materials, ...set.materials }
    const moved = (r: number[]) => [r[0] + dx, r[1] + dz, r[2] + dx, r[3] + dz]
    for (const scattered of other.crowd?.groups ?? []) {
      const g = scattered.type === "scatter" && scattered.area ? (keep ? cutScatter(scattered, keep) : scattered) : null
      if (!g?.area) continue
      set.crowd?.groups?.push({
        ...g,
        area: moved(g.area),
        ...(g.density ? { density: g.density.map((d) => ({ ...d, rect: moved(d.rect) })) } : {}),
        ...(g.face?.toward ? { face: { ...g.face, toward: [g.face.toward[0] + dx, g.face.toward[1] + dz] } } : {}),
      })
    }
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
  shot?: string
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

// Floor plans, sight checks and the renderer must see the same objects. Keep the base spec for
// Fable and its earlier looks. Astra replaces the wood, retaining the set's marks and cameras.
export async function playedSet(setSpec: unknown, look: Look) {
  const layout = look.valkarr ? (await import("./alternatives/valkarr-forest-trail/layout.json")).default : undefined
  const set = structuredClone(layout ? { ...(setSpec as object), ...layout } : setSpec) as LookSet
  if (look.longhouse) {
    // The room lights, streets outside the windows and story marks belong to the played inn.
    const houses = set.objects.filter(part => part.type === "house")
    set.objects = structuredClone(look.longhouse.objects)
    set.objects.splice(set.objects.findIndex(part => part.id === "hearth"), 0, ...houses)
    set.materials = { ...set.materials, ...structuredClone(look.longhouse.materials) }
  }
  if (look.grandHall) (await import("./alternatives/grand-library")).buildHall(set)
  if (look.auctionHall) {
    set.materials = { ...set.materials, ...structuredClone(look.auctionHall) }
    for (const part of set.objects) {
      if (part.type === "rotunda") Object.assign(part, { lanterns: true, materials: { ...part.materials, halo: "lampWash" } })
      if (part.type === "ringGallery") Object.assign(part, { swags: true })
      if (part.type === "lectern") Object.assign(part, { fitted: true, materials: { ...part.materials, endGrain: "blockFace" } })
      if (part.type === "theatreChair") Object.assign(part, { upholstered: true, materials: { trim: "gilt" } })
      if (part.type === "chandelier") Object.assign(part, { style: "forged", tier: 5, halo: true, materials: { timber: "brass", halo: "candleHalo" } })
      if (part.type === "curtain") Object.assign(part, { braid: true })
    }
  }
  if (look.blackMarket) {
    set.materials = { ...set.materials, ...structuredClone(look.blackMarket) }
    const { dressBlackMarket } = await import("./alternatives/black-market")
    dressBlackMarket(set)
  }
  if (look.watchhouse?.materials) {
    set.materials = { ...set.materials, ...structuredClone(look.watchhouse.materials) }
    set.objects.push({ type: "watchAshlar", at: [0, -4] })
    const desk = set.objects.find(o => o.type === "ledgerTable")
    if (desk) set.objects.push({ type: "watchTallies", at: desk.at })
  }
  // Replace complete specs where the street changes material type. Keep the original tenements and their footprints.
  if (look.lowerDistricts) {
    set.materials = { ...set.materials, ...structuredClone(look.lowerDistricts) }
    const { dressLowerDistricts } = await import("./alternatives/lower-districts")
    dressLowerDistricts(set)
  }
  if (look.silverhandHideout) {
    set.materials = { ...set.materials, ...structuredClone(look.silverhandHideout) }
    const { dressHideout } = await import("./alternatives/silverhand-hideout")
    dressHideout(set)
  }
  if (look.grandSquare) {
    set.materials = { ...set.materials, ...structuredClone(look.grandSquare) }
    ;(await import("./alternatives/grand-square")).dressGrandSquare(set)
  }
  if (look.undercity) {
    set.materials = { ...set.materials, ...structuredClone(look.undercity.materials) }
    ;(await import("./alternatives/catacombs")).undercity(set, look.undercity.room)
  }
  if (look.mansion) {
    set.materials = { ...set.materials, ...structuredClone(look.mansion.materials) }
    ;(await import("./alternatives/mansion")).mansionInterior(set, look.mansion.room)
  }
  if (look.blackthorn) {
    set.materials = { ...set.materials, ...structuredClone(look.blackthorn.materials) }
    ;(await import("./alternatives/blackthorn-grounds")).buildEstate(set)
  }
  if (look.ambushLanes) (await import("./alternatives/ambush-lanes")).dressAmbushLanes(set)
  if (look.nightLanes) (await import("./alternatives/night-lanes")).dressNightLanes(set)
  if (look.riverfront) {
    set.materials = { ...set.materials, ...structuredClone(look.riverfront) }
    ;(await import("./alternatives/riverfront")).dressRiverfront(set)
  }
  if (look.waterfront) {
    set.materials = { ...set.materials, ...structuredClone(look.waterfront) }
    const { dressWaterfront } = await import("./alternatives/waterfront")
    dressWaterfront(set)
  }
  if (look.kordavosDocks) (await import("./alternatives/kordavos-docks")).dressDocks(set)
  if (look.silverSerpent) (await import("./alternatives/silver-serpent-tavern")).dressTavern(set)
  applyLook(set, look, lookParams(look))
  if (look.libraryFittings) {
    if (set.life?.dust) Object.assign(set.life.dust, { count: 145, color: "#c09962" })
    for (const part of set.objects) {
      if (part.type === "armchair") Object.assign(part, { upholstered: true })
      if (part.type === "desk") Object.assign(part, { bindings: true })
      if (part.type === "bookcase") Object.assign(part, { bindings: true })
    }
  }
  await joinLook(set, look)
  editLook(set, look)
  if (look.harvestFair) {
    set.materials = { ...set.materials, ...structuredClone(look.harvestFair.materials) }
    if (look.harvestFair.gates) await (await import("./alternatives/gates-fair")).dressGates(set, look.harvestFair.ownTable)
    else if (!look.harvestFair.alone) (await import("./alternatives/harvest-fair")).dressFair(set)
  }
  if (look.willowBerth) {
    set.materials = { ...set.materials, ...structuredClone(look.willowBerth) }
    ;(await import("./alternatives/willow-berth")).dressBerth(set)
  }
  if (look.wildWood) {
    set.materials = { ...set.materials, ...structuredClone(look.wildWood) }
    ;(await import("./alternatives/wild-wood")).dressWild(set)
  }
  if (look.oathStones) {
    set.materials = { ...set.materials, ...structuredClone(look.oathStones) }
    ;(await import("./alternatives/oath-stones")).dressOath(set)
  }
  if (look.homestead) {
    set.materials = { ...set.materials, ...structuredClone(look.homestead) }
    ;(await import("./alternatives/homestead")).dressHome(set)
  }
  if (look.highRoad) {
    set.materials = { ...set.materials, ...structuredClone(look.highRoad) }
    const road = await import("./alternatives/high-road")
    ;(set.id === "marquis-road-fortune" ? road.dressFortune : road.dressRoad)(set)
  }
  if (look.made) {
    set.materials = { ...set.materials, ...structuredClone(look.made.materials) }
    ;(await MADE[look.made.place]()).dress(set)
  }
  if (look.elderPath) {
    set.materials = { ...set.materials, ...structuredClone(look.elderPath) }
    ;(await import("./alternatives/elder-path")).dressElder(set)
  }
  if (look.wyrmHall) {
    set.materials = { ...set.materials, ...structuredClone(look.wyrmHall) }
    ;(await import("./alternatives/wyrm-hall")).dressWyrm(set, look.wyrmCompany)
  }
  // Only dress the square in its own encounters. The Gates join its distant
  // rows without the close-up fittings. Replace whole masonry specs so the
  // image materials inherit no block or mortar fields.
  if (look.harvestSquare) {
    set.materials = { ...set.materials, ...structuredClone(look.harvestSquare) }
    for (const part of set.objects) {
      if (part.item?.type === "house") Object.assign(part, { item: { ...part.item, leaded: true } })
      if (part.id === "karim-stall") Object.assign(part, { trestle: true, backCloth: "tentBlack", materials: { table: "karimTable" } })
    }
  }
  return set
}

export async function builtPlay(setSpec: unknown, stagingSpec: unknown, look: Look, opts?: { tier?: TierName | "auto"; changes?: string[] }) {
  const set = await playedSet(setSpec, look)
  const staging = structuredClone(stagingSpec) as StagingLike
  const made = look.made ? await MADE[look.made.place]() : null
  const opening = made?.visit?.(set, staging.id ?? "", opts?.changes ?? [])
  if (opening) staging.shot = opening
  if (look.riverfront) (await import("./alternatives/riverfront")).visitRiverfront(set, staging.id)
  if (look.undercity) {
    const shot = (await import("./alternatives/catacombs")).visitUndercity(set, look.undercity.room, staging.id, opts?.changes ?? [])
    if (shot) staging.shot = shot
  }
  if (look.watchhouse && opts?.changes?.includes("loose-drain-grate:found")) {
    const pallet = set.objects.find(o => o.id === "pallet")
    if (pallet?.at) pallet.at = [pallet.at[0], pallet.at[1] - 1.26]
    staging.shot = "pallet"
  }
  if (look.mansion && opts?.changes?.length) {
    const shot = (await import("./alternatives/mansion")).showDiscovery(set, look.mansion.room, staging.id, opts.changes)
    if (shot) staging.shot = shot
  }
  if (look.mansion?.room === "ballroom-drake") {
    // The nose-to-tail length is 2.95 times its standing height. Set it
    // diagonally inside the 3.4 by 2.8 m cage, keeping the authored centre.
    const drake = staging.cast?.find(c => c.id === "forest-drake")
    if (drake) Object.assign(drake, { height: 1.24, facing: 51 })
  }
  if (look.blackthorn) (await import("./alternatives/blackthorn-grounds")).prepareVisit(set, staging.id)
  delete set.painted
  staging.painted = false
  const q = lookParams(look)
  if (look.trees) markBuiltTrees(set)
  showOffering(set, staging, opts?.changes ?? [])
  const story = prepareStoryProps(set, staging.id, opts?.changes ?? [])
  if (story.places.some(p => p.id === "oath-stone")) staging.shot = "oathStone"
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
  const few = !look.lean && cast.filter((c) => presetOf(c) || figureOf(c.id)).length <= 3
  const detailOf = (id: string) => (!lowTier && (few || look.close?.includes(id)) ? "lod0" : "lod1")
  // Only outdoor ensembles can fill a wide shot with tiny background skins.
  const far = lowTier && !set.rooms?.length && cast.length > 3
  const packaged = new Set([...Object.values(shipped), ...Object.values(look.figures ?? {})].map((f) => figureFolder(f)))
  const env = q.figenv ? Number(q.figenv) : 0.55
  // &figrim=8fa8c8,0.5: a light of that colour and strength along the figures' edges.
  const [edge, strength] = q.figrim?.split(",") ?? []
  const rim = edge ? { color: `#${edge.replace("#", "")}`, strength: Number(strength) || 0.5 } : null
  await Promise.all(
    cast.map(async (c) => {
      // A figure's own share of the rim light: a beast's fur turns every way and catches it all over.
      const edge = rim && { ...rim, strength: rim.strength * (look.rim?.[c.id] ?? 1) }
      const tint = look.tint?.[c.id]
      const envOutside = look.outside?.[c.id] ?? look.outside?.["*"]
      const preset = presetOf(c)
      if (preset) {
        const folder = folderFromModel(preset.model)
        c.figure = {
          ...(await motionOfFolder(folder)),
          ...preset,
          model: `${folder}/${detailOf(c.id)}.glb`,
          // Only the adventure's own figures ship one. A player's own hero has no lod2.
          ...(far && packaged.has(folder) ? { farModel: `${folder}/lod2.glb` } : {}),
          env,
          ...(envOutside !== undefined ? { envOutside } : {}),
          ...(edge ? { rim: edge } : {}),
          ...(tint ? { tint } : {}),
          ...(look.plainFigures ? { plain: true } : {}),
        }
        return
      }
      const character = figureOf(c.id)
      if (character) c.figure = { ...(far ? { farModel: `${figureFolder(character)}/lod2.glb` } : {}), model: `${figureFolder(character)}/${detailOf(c.id)}.glb`, env, ...(envOutside !== undefined ? { envOutside } : {}), ...(edge ? { rim: edge } : {}), ...(tint ? { tint } : {}), ...(look.plainFigures ? { plain: true } : {}), ...(await motionOf(character)) }
    })
  )
  // Balanced can opt in to the smaller bloom pyramid. Leave mobile off.
  const flags: Partial<Flags> = {
    figures: true,
    ...(cast.length && look.crowdFigures ? { crowdFigures: strangers(look.crowdFigures, cast.map((c) => figureOf(c.id))), crowdEnv: env } : {}),
    // The desktop game runs Balanced. Keep the trail's distance blur there, leaving Mobile alone.
    ...((look.valkarr || look.standingStones) && opts?.tier === "balanced" ? { dof: true } : {}),
    ...(q.dof ? { dof: q.dof === "on" } : {}),
    ...(q.dofReach ? { dofReach: Number(q.dofReach) } : {}),
    ...(q.paint === "0" ? { brush: 0 } : {}),
    ...(opts?.tier !== "mobile" && q.bloom ? { bloom: q.bloom === "on" } : {}),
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
      const [wood, heroProps, removeStory] = await Promise.all([
        look.trees ? standTrees(stage, solid, set, look.trees) : null,
        props.length ? standProps(stage, props, { env }) : null,
        Object.keys(story.models).length ? standStoryProps(stage, story) : null,
      ])
      const removeForest = look.valkarr ? await (await import("./alternatives/valkarr-forest-trail")).dress(stage, look.valkarr) : null
      const removeStones = look.standingStones
        ? await (await import("./alternatives/standing-stones")).dress(stage, set, look.standingStones)
        : null
      const removeHome = look.forestHome ? await (await import("./alternatives/forest-home")).dress(stage, look.forestHome) : null
      const removeHall = look.grandHall ? (await import("./alternatives/grand-library")).dressHall(stage, set) : null
      const removeDocks = look.kordavosDocks ? await (await import("./alternatives/kordavos-docks")).lightDocks(stage, set, look.kordavosDocks) : null
      const removeTavern = look.silverSerpent ? (await import("./alternatives/silver-serpent-tavern")).lightTavern(stage, set) : null
      const removeBall = look.mansion?.room.startsWith("ballroom")
        ? await (await import("./alternatives/masquerade")).dressBall(stage, staging.id, look.mansion)
        : null
      const removeCell = look.watchhouse
        ? await (await import("./alternatives/watchhouse")).dressWatchhouse(stage, set, look.watchhouse.grate)
        : null
      const removeGrate = look.blackthorn
        ? await (await import("./alternatives/blackthorn-drain")).installDrain(stage, look.blackthorn.lid, look.blackthorn.hemp)
        : null
      const removeMade = (await made?.light?.(stage, set, staging.id ?? "")) ?? null
      const fair = look.harvestFair && made?.finish ? made.finish(look.harvestFair, staging.id ?? "") : look.harvestFair
      const removeFair = fair ? await (await import("./alternatives/harvest-fair-surfaces")).finishFair(stage, fair) : null
      const removeCompany = look.wyrmCompany ? await (await import("./alternatives/wyrm-company")).seatCompany(stage, look.wyrmCompany, env) : null
      if (look.buildId) stage.scene.userData.buildId = look.buildId
      return () => {
        if (look.buildId) delete stage.scene.userData.buildId
        removeMade?.()
        removeCompany?.()
        removeFair?.()
        removeBall?.()
        removeCell?.()
        removeGrate?.()
        removeDocks?.()
        removeTavern?.()
        removeHall?.()
        removeHome?.()
        removeStones?.()
        removeForest?.()
        lit.dispose()
        wood?.stop()
        removeStory?.()
        heroProps?.stop()
      }
    },
  }
}
