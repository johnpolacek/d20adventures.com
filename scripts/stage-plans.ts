// Builds every authored encounter's floor plan from its 3D set and staging, headless, and writes it as plain JSON into
// packages/stage/src/plans: one file per set (what is solid, the doorways, the labelled marks, the water to swim in) and one per encounter
// (where the cast starts, where the party stands, spare spots), with a generated index that reads them. The encounters
// are the desktop's scenes (each adventure's scenes.json), after their changes to the gate stagings. A set is planned as
// the game plays it (stage-played.ts): with what its played look joins to it, shuts or takes away.
//
//   pnpm stage:plans          # write the plans, and remove plan files that no longer belong
//   pnpm stage:plans:check    # fail, naming the files, when anything on disk is missing, stale or extra

import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { createStubLibrary } from "@d20/stage/materials/library"
import { buildSetGeometry, parseSet } from "@d20/stage/spec/build"
import { type EncounterPlan, encounterPlanSchema, type FloorLevel, joinPlan, type LevelConnector, type PlanDrop, type PlanTraversalLink, type Point, type SetPlan, type Solid, setPlanSchema } from "@d20/stage/spec/plan"
import { resolveCast } from "@d20/stage/spec/resolve"
import { stagingSpecSchema } from "@d20/stage/spec/staging"
import { doorways, onFootprint } from "@d20/stage/spec/walk"
import { aboard, adrift, type Drift, type DriftRule, driftOn, ROUNDS_ADRIFT, type Vessel } from "@d20/gm-core/sheet/drift"
import { floorFromMetres } from "@d20/gm-core/sheet/placement"
import { FEET_PER_METRE, inWater, type Point as Feet, pointInPolygon, type Solid as SolidInFeet } from "@d20/gm-core/sheet/space"
import type { EncounterTraversalRule } from "@d20/gm-core/sheet/traversal-types"
import { SCENES } from "./repo-scenes"
import { auditAdventureAndStagings } from "./stage-encounter-audit"
import { extractSetHazards } from "./stage-hazards"
import { extractSetLevels } from "./stage-levels"
import { asPlayed } from "./stage-played"
import { waterRings } from "./stage-water"
import { getAllLocalWikiAdventures, loadLocalWikiAdventureRuntime } from "../lib/wiki-adventures/local-runtime"

const ROOT = "packages/stage/src/plans"
const check = process.argv.includes("--check")

const round = (n: number) => {
  const r = Math.round(n * 1000) / 1000
  return Object.is(r, -0) ? 0 : r
}
const pt = (x: number, z: number): Point => ({ x: round(x), z: round(z) })
const fileFor = (setId: string) => setId.replaceAll("/", "-")

// JSON in the house style at a 200 column line width: an object of plain values, and an array that fits on its line,
// sit on one line, and everything else takes one key or item per line. `lead` is how far into its line the value starts
// and `tail` what follows it there (a comma). Keys keep the order they are built in, which is fixed below.
const WIDTH = 200
function stringify(v: unknown, indent = "", lead = 0, tail = 0): string {
  if (v === null || typeof v !== "object") return JSON.stringify(v)
  const inner = `${indent}  `
  if (Array.isArray(v)) {
    if (!v.length) return "[]"
    const flat = v.map((e) => stringify(e, inner, 0, 0))
    const line = `[${flat.join(", ")}]`
    if (!line.includes("\n") && lead + line.length + tail <= WIDTH) return line
    return `[\n${v.map((e, i) => inner + stringify(e, inner, inner.length, i < v.length - 1 ? 1 : 0)).join(",\n")}\n${indent}]`
  }
  const entries = Object.entries(v).filter(([, e]) => e !== undefined)
  if (!entries.length) return "{}"
  if (entries.every(([, e]) => e === null || typeof e !== "object")) return `{ ${entries.map(([k, e]) => `${JSON.stringify(k)}: ${JSON.stringify(e)}`).join(", ")} }`
  return `{\n${entries
    .map(([k, e], i) => {
      const key = `${inner}${JSON.stringify(k)}: `
      return key + stringify(e, inner, key.length, i < entries.length - 1 ? 1 : 0)
    })
    .join(",\n")}\n${indent}}`
}

const bySolid = (a: Solid, b: Solid) => a.kind.localeCompare(b.kind) || a.x - b.x || a.z - b.z || stringify(a).localeCompare(stringify(b))

function extractAnchorLinks(anchors: readonly { tag: string; x: number; y: number; z: number; meta?: { id?: string; label?: string; kind?: string; sill?: number; width?: number; height?: number; state?: "open" | "closed" | "locked"; cover?: "none" | "half" | "three-quarters" | "total" } }[]): PlanTraversalLink[] {
  const out: PlanTraversalLink[] = []
  const windows = anchors.filter((a) => a.tag === "window")
  for (let i = 0; i + 1 < windows.length; i += 2) {
    const a = windows[i]
    const b = windows[i + 1]
    const meta = a.meta ?? b.meta
    const idx = Math.floor(i / 2) + 1
    out.push({
      id: meta?.id ?? `window-${idx}`,
      label: meta?.label ?? `Window ${idx}`,
      kind: "window",
      from: { x: round(a.x), z: round(a.z), ...(Math.abs(a.y) > 0.01 ? { y: round(a.y) } : {}) },
      to: { x: round(b.x), z: round(b.z), ...(Math.abs(b.y) > 0.01 ? { y: round(b.y) } : {}) },
      ...(meta?.sill !== undefined ? { height: round(meta.sill) } : {}),
      ...(meta?.width !== undefined ? { width: round(meta.width) } : {}),
      ...(meta?.height !== undefined ? { clearance: round(meta.height) } : {}),
      methods: ["climb", "vault"],
      cost: { kind: "climb" },
      state: meta?.state ?? "open",
      cover: meta?.cover ?? "half",
      animation: "climb",
      source: "geometry",
    })
  }
  return out
}

function mergeById<T extends { id: string }>(base: readonly T[], extra: readonly T[] | undefined): T[] {
  if (!extra?.length) return [...base]
  const map = new Map<string, T>()
  for (const item of base) map.set(item.id, item)
  for (const item of extra) map.set(item.id, item)
  return [...map.values()]
}

function setPlan(raw: unknown, knownSetIds: ReadonlySet<string>) {
  const set = parseSet(raw)
  const built = buildSetGeometry(set, createStubLibrary(set.materials), { bank: true })
  const id = `${set.settingId}/${set.id}`
  const baseLocation = set.locationId && set.locationId !== set.id ? `${set.settingId}/${set.locationId}` : undefined
  const sameAs = baseLocation && knownSetIds.has(baseLocation) ? baseLocation : undefined
  const solids: Solid[] = built.footprints
    .map(
      (f): Solid =>
        f.kind === "circle"
          ? { kind: "circle", x: round(f.x), z: round(f.z), r: round(f.r), height: f.height === undefined ? undefined : round(f.height) }
          : {
              kind: "rect",
              x: round(f.x),
              z: round(f.z),
              hw: round(f.hw),
              hd: round(f.hd),
              ry: round(f.ry),
              top: f.top === undefined ? undefined : round(f.top),
              height: f.height === undefined ? undefined : round(f.height),
            }
    )
    .sort(bySolid)
  const doors = doorways(built.anchors).map(([a, b]): [Point, Point] => [pt(a.x, a.z), pt(b.x, b.z)])
  const places = Object.entries(set.marks)
    .flatMap(([mark, m]) => (m.label ? [{ id: mark, label: m.label, ...pt(m.at[0], m.at[1]), ...(m.obscured ? { obscured: true as const } : {}) }] : []))
    .sort((a, b) => a.id.localeCompare(b.id))
  // Water to swim in, round the set's marks and what its views look at, with room beyond them for a long swim.
  const spots = [...Object.values(set.marks).map((m) => m.at), ...Object.values(set.shots).map((s) => [s.target[0], s.target[2]])]
  const ROOM = 60
  const box: [number, number, number, number] = spots.length
    ? [Math.min(...spots.map((p) => p[0])) - ROOM, Math.min(...spots.map((p) => p[1])) - ROOM, Math.max(...spots.map((p) => p[0])) + ROOM, Math.max(...spots.map((p) => p[1])) + ROOM]
    : [set.camera.min[0], set.camera.min[2], set.camera.max[0], set.camera.max[2]]
  const { bank } = built
  const rings = (buckets: Parameters<typeof waterRings>[0]) => waterRings(buckets, set.materials, box).map((ring) => ring.map(([x, z]) => pt(x, z)))
  const water = rings(bank ? [...built.batch.entries(), ...bank.batch.entries()] : built.batch.entries())
  // The set's boat, and the river as it lies with the boat gone, for one that casts off in play (gm-core `sheet/drift.ts`).
  const boat = set.vessel
  const vessel = boat && bank ? { name: boat.name, outline: boat.outline.map(([x, z]) => pt(x, z)), water: rings(bank.batch.entries()), down: pt(...boat.down), out: pt(...boat.out) } : undefined
  if (vessel && bank) {
    const inFeet = ({ x, z }: { x: number; z: number }): Feet => ({ x: x * FEET_PER_METRE, y: z * FEET_PER_METRE })
    const hull: Vessel = { name: vessel.name, outline: vessel.outline.map(inFeet), water: vessel.water.map((ring) => ring.map(inFeet)), down: { x: 0, y: 0 }, out: { x: 0, y: 0 } }
    // The rules tell what is aboard by the outline, and the stage by what each part of the set says. They must agree.
    const astray = (what: string, all: readonly { x: number; z: number }[], ashore: readonly unknown[]) => {
      const land = new Set(ashore)
      for (const one of all) if (land.has(one) === aboard(hull, inFeet(one))) errors.push(`${id}: ${what} at (${round(one.x)}, ${round(one.z)}) is ${land.has(one) ? "ashore" : "aboard"} as built and not by the outline of ${vessel.name}`)
    }
    astray("a footprint", built.footprints, bank.footprints)
    astray("an anchor", built.anchors, bank.anchors)
  }
  const hazards = mergeById(extractSetHazards(set), set.traversal?.hazards)
  const extracted = extractSetLevels(set)
  const levels: FloorLevel[] = mergeById(extracted.levels, set.traversal?.levels)
  const connectors: LevelConnector[] = mergeById(extracted.connectors, set.traversal?.connectors)
  const links: PlanTraversalLink[] = mergeById(extractAnchorLinks(built.anchors), set.traversal?.links).sort((a, b) => a.id.localeCompare(b.id))
  const drops: PlanDrop[] = set.traversal?.drops ? [...set.traversal.drops] : []
  const waterDepth = set.traversal?.waterDepth
  const plan: SetPlan = setPlanSchema.parse({
    id,
    ...(sameAs ? { sameAs } : {}),
    title: set.title,
    solids,
    doors,
    places,
    ...(water.length ? { water } : {}),
    ...(waterDepth !== undefined ? { waterDepth: round(waterDepth) } : {}),
    ...(hazards.length ? { hazards } : {}),
    ...(levels.length ? { levels } : {}),
    ...(connectors.length ? { connectors } : {}),
    ...(links.length ? { links } : {}),
    ...(drops.length ? { drops } : {}),
    ...(vessel ? { vessel } : {}),
  })
  // The exact footprints, for the checks below, so rounding cannot move anyone across an edge.
  return { set, plan, footprints: built.footprints }
}

const cornersOf = (solid: SolidInFeet): Feet[] => {
  if (solid.kind === "circle") return [solid, ...[0, 1, 2, 3, 4, 5, 6, 7].map((k) => ({ x: solid.x + Math.cos((k * Math.PI) / 4) * solid.radius, y: solid.y + Math.sin((k * Math.PI) / 4) * solid.radius }))]
  const [c, s] = [Math.cos(solid.turn), Math.sin(solid.turn)]
  return [-1, -0.5, 0, 0.5, 1].flatMap((i) => [-1, 0, 1].map((j) => ({ x: solid.x + i * solid.halfWidth * c + j * solid.halfDepth * s, y: solid.y - i * solid.halfWidth * s + j * solid.halfDepth * c })))
}

// A boat adrift must have open water the whole way: no pile in her hull, and no bank under it.
function runsAground(encounterId: string, rule: DriftRule, plan: EncounterPlan, set: SetPlan) {
  const berth = floorFromMetres(joinPlan(plan, set))
  const { vessel } = berth
  if (!vessel) return void errors.push(`${encounterId}: it has a drift, and its set ${set.id} has no vessel`)
  const sides = vessel.outline.flatMap((a, i) => {
    const b = vessel.outline[(i + 1) % vessel.outline.length]
    return [0, 0.25, 0.5, 0.75].map((t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }))
  })
  let drift: Drift | undefined
  for (let round = 1; round <= ROUNDS_ADRIFT; round++) {
    drift = driftOn(rule, vessel, drift)
    const floor = adrift(berth, drift)
    for (const solid of floor.solids) if (!aboard(vessel, solid) && cornersOf(solid).some((at) => pointInPolygon(vessel.outline, at))) errors.push(`${encounterId}: in round ${round} adrift ${vessel.name} runs into something solid at (${solid.x.toFixed(1)}, ${solid.y.toFixed(1)}) feet`)
    const river = floor.water!.slice(0, -1)
    const aground = sides.find((at) => !inWater(river, at))
    if (aground) errors.push(`${encounterId}: in round ${round} adrift ${vessel.name} is aground at (${aground.x.toFixed(1)}, ${aground.y.toFixed(1)}) feet`)
  }
}

const files = new Map<string, string>()
const warnings: string[] = []
const errors: string[] = []
const sets = new Map<unknown, ReturnType<typeof setPlan>>()
const setFiles = new Map<string, unknown>()
const encounterSets = new Map<string, string>()
// The encounter's authored rules on its ways across, without their notes, which are the GM's.
function rulesOf(rules: readonly EncounterTraversalRule[] | undefined) {
  return rules?.length ? rules.map(({ note: _note, ...rule }) => rule) : undefined
}

async function main() {
  const knownSetIds = new Set(
    Object.values(SCENES).map((scene) => {
      const raw = scene.set as { settingId?: string; id?: string }
      return `${raw.settingId}/${raw.id}`
    })
  )
  const adventures = getAllLocalWikiAdventures().map((def) => loadLocalWikiAdventureRuntime(def.settingId, def.planId).artifacts)
  const authored = new Map(adventures.flatMap((artifacts) => Object.entries(artifacts.encounters)))
  for (const [encounterId, scene] of Object.entries(SCENES).sort(([a], [b]) => a.localeCompare(b))) {
    let built = sets.get(scene.set)
    if (!built) {
      built = setPlan(await asPlayed(scene.set), knownSetIds)
      sets.set(scene.set, built)
      const seen = setFiles.get(built.plan.id)
      if (seen && seen !== scene.set) errors.push(`two different sets are both ${built.plan.id}`)
      setFiles.set(built.plan.id, scene.set)
      files.set(`sets/${fileFor(built.plan.id)}.json`, `${stringify(built.plan)}\n`)
    }
    const { set, plan: sp, footprints } = built
    const staging = stagingSpecSchema.parse(scene.staging)
    if (`${staging.set}` !== sp.id) warnings.push(`${encounterId}: staging names set ${staging.set} but plays on ${sp.id}`)
    const cast = resolveCast(set, staging)
    const party = scene.party.flatMap((id) => {
      const c = cast.find((m) => m.id === id)
      if (!c) errors.push(`${encounterId}: party id ${id} is not in the cast`)
      return c ? [c] : []
    })
    const solid = (x: number, z: number, above?: number) => onFootprint(footprints, x, z, above)
    for (const c of cast) if (!c.y && solid(c.x, c.z, c.seated ? 1.05 : undefined)) warnings.push(`${encounterId}: ${c.id} starts inside something solid at (${round(c.x)}, ${round(c.z)})`)
    for (const [x, z] of scene.spare ?? []) if (solid(x, z)) warnings.push(`${encounterId}: spare spot (${x}, ${z}) is inside something solid`)
    const plan: EncounterPlan = encounterPlanSchema.parse({
      encounterId,
      set: sp.id,
      location: scene.location,
      where: scene.where,
      cast: cast.map((c) => ({ id: c.id, name: c.name, ...pt(c.x, c.z), raised: c.y ? round(c.y) : undefined, ...(c.seated ? { seated: true as const } : {}) })),
      party: party.map((c) => ({ id: c.id, ...pt(c.x, c.z), ...(c.y ? { raised: round(c.y) } : {}) })),
      spare: (scene.spare ?? []).map(([x, z]) => pt(x, z)),
      lighting: authored.get(encounterId)?.lighting,
      rules: rulesOf(authored.get(encounterId)?.traversal),
    })
    const drift = authored.get(encounterId)?.drift
    if (drift) runsAground(encounterId, drift, plan, sp)
    encounterSets.set(encounterId, sp.id)
    files.set(`encounters/${encounterId}.json`, `${stringify(plan)}\n`)
  }

  const missingPlans = Object.keys(SCENES).filter((id) => !files.has(`encounters/${id}.json`))
  if (missingPlans.length) errors.push(`no plan for ${missingPlans.join(", ")}`)

  // Cross-check compiled adventures against encounter stagings so intro visual exits cannot desync from live NPCs.
  const stagingsByEncounter = new Map(
    Object.entries(SCENES).map(([id, scene]) => [id, stagingSpecSchema.parse(scene.staging)] as const)
  )
  for (const artifacts of adventures) {
    for (const finding of auditAdventureAndStagings(artifacts, stagingsByEncounter)) {
      errors.push(finding.message)
    }
  }

  // An object key, bare when it can be.
  const key = (id: string) => (/^[A-Za-z_$][\w$]*$/.test(id) ? id : JSON.stringify(id))
  // The reader: a literal map of lazy imports, as the stage's SETS, so a bundler splits each plan into its own chunk.
  const setIds = [...setFiles.keys()].sort()
  const encounterIds = [...encounterSets.keys()].sort()
  files.set(
    "index.ts",
    `// Generated by scripts/stage-plans.ts. Do not edit: run \`pnpm stage:plans\`.
import { type EncounterPlan, type FloorPlan, joinPlan, parseEncounterPlan, parseSetPlan, type SetPlan } from "../spec/plan"

const SET_PLANS: Record<string, () => Promise<unknown>> = {
${setIds.map((id) => `  ${key(id)}: () => import("./sets/${fileFor(id)}.json").then((m) => m.default),`).join("\n")}
}

const ENCOUNTER_PLANS: Record<string, () => Promise<unknown>> = {
${encounterIds.map((id) => `  ${key(id)}: () => import("./encounters/${id}.json").then((m) => m.default),`).join("\n")}
}

export const FLOOR_PLAN_IDS: string[] = Object.keys(ENCOUNTER_PLANS)

export async function setPlanFor(setId: string): Promise<SetPlan | undefined> {
  const load = SET_PLANS[setId]
  return load && parseSetPlan(await load())
}

export async function encounterPlanFor(encounterId: string): Promise<EncounterPlan | undefined> {
  const load = ENCOUNTER_PLANS[encounterId]
  return load && parseEncounterPlan(await load())
}

// An encounter's floor plan joined with its set, or undefined when the encounter has no authored scene.
export async function floorPlanFor(encounterId: string): Promise<FloorPlan | undefined> {
  const encounter = await encounterPlanFor(encounterId)
  if (!encounter) return undefined
  const set = await setPlanFor(encounter.set)
  if (!set) throw new Error(\`floor plan \${encounterId} names unknown set \${encounter.set}\`)
  return joinPlan(encounter, set)
}
`
  )

  for (const w of warnings) console.log(`WARN ${w}`)
  if (errors.length) {
    for (const e of errors) console.error(`FAIL ${e}`)
    process.exit(1)
  }

  const onDisk = ["sets", "encounters"].flatMap((dir) => (existsSync(join(ROOT, dir)) ? readdirSync(join(ROOT, dir)).map((f) => `${dir}/${f}`) : []))
  const extra = onDisk.filter((f) => !files.has(f))
  const changed = [...files].filter(([f, text]) => !existsSync(join(ROOT, f)) || readFileSync(join(ROOT, f), "utf8") !== text).map(([f]) => f)

  if (check) {
    const stale = [...changed.map((f) => `${existsSync(join(ROOT, f)) ? "stale" : "missing"} ${f}`), ...extra.map((f) => `extra ${f}`)]
    if (stale.length) {
      for (const s of stale) console.error(`FAIL ${ROOT}/${s.slice(s.indexOf(" ") + 1)}: ${s.slice(0, s.indexOf(" "))}`)
      console.error("Run `pnpm stage:plans`.")
      process.exit(1)
    }
    console.log(`PASS plans: ${setIds.length} sets, ${encounterIds.length} encounters, up to date`)
  } else {
    for (const dir of ["sets", "encounters"]) mkdirSync(join(ROOT, dir), { recursive: true })
    for (const f of changed) writeFileSync(join(ROOT, f), files.get(f)!)
    for (const f of extra) rmSync(join(ROOT, f))
    console.log(`Wrote ${changed.length} and removed ${extra.length} plan files: ${setIds.length} sets, ${encounterIds.length} encounters`)
  }
}

main().catch((err) => {
  console.error(`FAIL ${err instanceof Error ? err.message : String(err)}`)
  process.exit(1)
})
