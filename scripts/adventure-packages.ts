/**
 * Gathers each adventure into one package: its story, its stage, and every file the stage names
 * (plans/adventure-packages.md).
 *
 *   pnpm packages:build                    every adventure in the catalog, into build/adventures/<id>/
 *   pnpm packages:build covert-cargo       that one alone
 *   pnpm packages:check                    gathers them all and writes nothing: fails on a file named but missing
 *   --stage-only                           writes no files/ and warns of a missing one, for the desktop build
 *   <id>                                   an internal adventure is gathered only when it is named
 *   --unfinished                           leaves whoever has no finished figure yet on their card, for the app in dev
 *
 * A package:
 *   package.json            id, version, title, setting, owner and license, its encounters, sets and figures with their credits, and every file with its hash
 *   story/pack.json         the story pack, as scripts/desktop-packs.ts makes it
 *   story/city-map.json     the city its encounters stand on, if it has one
 *   stage/sets/<setting>/<set>.json, stage/stagings/<encounter>.json, stage/plans/{sets,encounters}/…
 *   stage/scenes.json       each encounter's scene: its set and staging, place name and party spots (the app's scenes.ts)
 *   stage/portraits.json    card portraits for cast whose cards have none, and each character's painted portrait
 *   stage/looks.json        the played looks of its sets, by set id
 *   stage/figures.json      who stands as which figure (packages/stage/src/stagings/<adventure>/figures.json)
 *   stage/pronunciations.json  how the narrator says its setting's names (content/settings/<setting>/pronunciations.md)
 *   files/stage/…           every file its story and stage name, at the path the stage asks for it by
 *
 * Figures are not copied. They are named by id with the hash of their figure.json, and fetched from the shelf every
 * adventure shares. The stage's kit (textures, sounds, crowds, trees, heroes) is the app's own, not a package's.
 */
import { createHash } from "node:crypto"
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs"
import { dirname, join, resolve, sep } from "node:path"
import { makePack } from "@d20/gm-core/packs"
import type { CrowdFigures } from "@d20/stage/figures/crowd-figures"
import { figureFolder, HOUSE as HOUSE_OWNER, refOf } from "@d20/stage/figures/ref"
import { TRAVELS } from "@d20/stage/figures/travel"
import { emptyJoran, modelsForScene } from "@/asset-library/kordavos-props"
import { BAKED_WEAPONS } from "@d20/stage/figures/armory"
import { HERO_PROPS } from "@/asset-library/hero-props"
import { cityMapFor } from "@/lib/citymap"
import { CATALOG } from "@/lib/store/catalog"
import { settingPronunciations } from "@/lib/pronunciations"
import { discoverLocalWikiAdventures } from "@/lib/wiki-adventures/discovery"
import { loadLocalWikiAdventureRuntime } from "@/lib/wiki-adventures/local-runtime"
import { discoverAdventureStage } from "@/lib/wiki-adventures/stage-discovery"

const ROOT = process.cwd()
const PUBLIC = join(ROOT, "public")
const OUT = join(ROOT, "build/adventures")
// The paths the stage fetches through served() (packages/stage/src/served.ts).
const NAMED = /^\/(stage|stage-lab|hero-art|images\/app\/backgrounds)\/[^\s"']+$/
// The app's own: every adventure's stage uses them.
const KIT = ["stage/textures", "stage/sounds", "stage/crowd", "stage/trees", "stage/realm", "stage/heroes", "stage/photoreal.json"]

const args = process.argv.slice(2)
const check = args.includes("--check")
const stageOnly = args.includes("--stage-only")
const unfinished = args.includes("--unfinished")
const named = args.filter((a) => !a.startsWith("--"))

const sha = (body: Buffer | string) => createHash("sha256").update(body).digest("hex")
const kit = (path: string) => KIT.some((k) => path === k || path.startsWith(`${k}/`))

function strings(value: unknown, out: Set<string>) {
  if (typeof value === "string") {
    if (NAMED.test(value)) out.add(value.split(/[?#]/)[0])
  } else if (Array.isArray(value)) for (const v of value) strings(v, out)
  else if (value && typeof value === "object") for (const v of Object.values(value)) strings(v, out)
}

function collectHeroProps(setSpecs: unknown[], out: Set<string>) {
  const walk = (objs: unknown[]) => {
    for (const raw of objs) {
      if (!raw || typeof raw !== "object") continue
      const o = raw as { type?: string; children?: unknown[] }
      const def = typeof o.type === "string" ? HERO_PROPS[o.type] : undefined
      // A variant, such as the library's smaller candle stand, is a prop of its own.
      const variant = def?.variant?.(raw)
      if (def && o.type) out.add(variant && variant !== def.id ? variant : o.type)
      if (Array.isArray(o.children)) walk(o.children)
    }
  }
  for (const spec of setSpecs) {
    if (spec && typeof spec === "object" && Array.isArray((spec as { objects?: unknown[] }).objects)) {
      walk((spec as { objects: unknown[] }).objects)
    }
  }
}

function filesUnder(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.name.startsWith(".")) return []
    const path = join(dir, e.name)
    return e.isDirectory() ? filesUnder(path) : [path]
  })
}

// Ours, until a creator's package names its own in adventure.md (`owner`, `license`) or figure.json.
const HOUSE = { owner: HOUSE_OWNER, license: "LicenseRef-D20-Adventures" }

async function gather(id: string, settingId: string) {
  const missing: string[] = []
  const runtime = loadLocalWikiAdventureRuntime(settingId, id, { includeInternal: named.includes(id) })
  const story = await makePack(id, runtime)
  const cityMap = cityMapFor(id)

  // Every NPC in an encounter has written behavior, which drives its own turns.
  const encounters = (runtime as { artifacts?: { encounters?: Record<string, { npcRefs?: Array<{ id: string; behavior?: string }> }> } }).artifacts?.encounters ?? {}
  for (const [encounter, e] of Object.entries(encounters))
    for (const npc of e.npcRefs ?? []) if (!npc.behavior?.trim()) missing.push(`behavior for ${npc.id} (encounter ${encounter})`)

  // Its encounters' stagings, and the sets they and their looks stand on (v2 `<adventure>/stage/` or legacy `packages/stage/src/`).
  const resolvedStage = discoverAdventureStage(settingId, id, ROOT)
  const stagings: Record<string, unknown> = resolvedStage.stagings
  const scenes = resolvedStage.scenes
  for (const [encounter, scene] of Object.entries(scenes)) if (!stagings[scene.staging]) missing.push(`staging ${id}/${scene.staging} (scene ${encounter})`)
  const looks = resolvedStage.looks as Record<string, { join?: Array<{ set: string }>; figures?: Record<string, string>; crowdFigures?: CrowdFigures; buildId?: string }>
  const setIds = new Set([...Object.values(stagings).map((s) => (s as { set?: string }).set), ...Object.values(scenes).map((s) => s.set)].filter((s): s is string => !!s))
  for (const set of [...setIds]) for (const j of looks[set]?.join ?? []) setIds.add(j.set)
  const sets: Record<string, unknown> = {}
  for (const set of setIds) {
    const file = resolvedStage.setFiles[set]
    if (file && existsSync(file)) sets[set] = JSON.parse(readFileSync(file, "utf8"))
    else missing.push(`set ${set}`)
  }

  // The floor plans the rules read (packages/stage/AGENTS.md): one a set, one an encounter.
  const plans: Record<string, unknown> = {}
  for (const set of setIds) {
    if (resolvedStage.setPlans[set]) plans[`sets/${set.replace("/", "-")}.json`] = resolvedStage.setPlans[set]
  }
  for (const encounter of new Set([...Object.keys(stagings), ...Object.keys(scenes)])) {
    if (resolvedStage.encounterPlans[encounter]) plans[`encounters/${encounter}.json`] = resolvedStage.encounterPlans[encounter]
  }

  // Who stands as which figure: the adventure's own, and any a played look names.
  const made = (f: string) => existsSync(join(ROOT, "asset-library/characters", f, "figure.json"))
  const cast = unfinished ? Object.fromEntries(Object.entries(resolvedStage.figures).filter(([, f]) => made(f))) : resolvedStage.figures
  for (const [who, f] of Object.entries(resolvedStage.figures)) if (!cast[who]) console.warn(`${id}: ${who} stands on their card, since the figure ${f} is not finished.`)
  const extras = new Set(Object.values(looks).flatMap(l => (l.crowdFigures ?? []).map(f => f.id)))
  const actors = new Set([...Object.values(cast), ...Object.values(looks).flatMap(l => Object.values(l.figures ?? {}))])
  const figureIds = new Set([...actors, ...extras])
  const figures: Record<string, string> = {}
  // Who made each figure and on what terms, carried so a player's app can credit it (plans/adventure-packages.md, phase 6).
  const credits: Record<string, { owner: string; license: string; generator: string }> = {}
  // The files of each figure the app downloads, sized from its figure.json: the models are not in the workspace.
  const figureFiles: Record<string, { bytes: number }> = {}
  for (const f of [...figureIds].sort()) {
    const file = join(ROOT, "asset-library/characters", f, "figure.json")
    if (!made(f)) {
      missing.push(`figure ${f}`)
      continue
    }
    const body = readFileSync(file)
    figures[f] = sha(body)
    const figure = JSON.parse(body.toString("utf8")) as { lods?: { file: string; megabytes: number }[]; owner?: string; license?: string; source?: { generator?: string } }
    credits[refOf(f)] = { owner: figure.owner ?? HOUSE.owner, license: figure.license ?? HOUSE.license, generator: figure.source?.generator ?? "" }
    const lods = figure.lods ?? []
    figureFiles[`${figureFolder(f).slice(1)}/figure.json`] = { bytes: body.length }
    // How it climbs, jumps, swims and crawls (asset-library/pipeline/travel.ts), all of about one size.
    if (TRAVELS.has(f)) figureFiles[`${figureFolder(f).slice(1)}/moves.glb`] = { bytes: 210_000 }
    if (extras.has(f)) {
      for (const file of ["lod1.glb", "lod2.glb"]) if (!lods.some(l => l.file === file)) missing.push(`crowd figure ${f}/${file}`)
    }
    // The cast's lod2 stands in for them far off in a wide outdoor view (asset-library/play.ts).
    for (const l of lods) {
      if (l.file === "lod1.glb" || l.file === "lod2.glb" || (actors.has(f) && l.file === "lod0.glb")) {
        figureFiles[`${figureFolder(f).slice(1)}/${l.file}`] = { bytes: Math.round(l.megabytes * 1e6) }
      }
    }
  }

  // Hero hard-surface props (asset-library/props/<id>/) used by any set in this adventure.
  // Sized from report.json (which stays in git even when heavy GLBs are pruned), and downloaded on
  // demand from the shared asset host alongside figures (apps/desktop/runtime/files.ts).
  const setProps = new Set<string>()
  collectHeroProps(Object.values(sets), setProps)
  const propTypes = new Set<string>(["arming-sword", ...BAKED_WEAPONS, ...setProps])
  const props: Record<string, string> = {}
  const propFiles: Record<string, { bytes: number }> = {}
  const sceneModels = (encounter: string) => Object.values(modelsForScene(id, encounter))
  const storyModels = new Set(Object.keys(scenes).flatMap(sceneModels))
  const lightProp = (type: string) => setProps.has(type) && !HERO_PROPS[type]?.file && type !== "globe"
  const propPath = (type: string, lod = "lod0") => {
    const def = HERO_PROPS[type]
    return `asset-library/props/${def?.id ?? type}/${def?.file ?? lod + ".glb"}`
  }
  for (const type of [...new Set([...propTypes, ...storyModels])].sort()) {
    const def = HERO_PROPS[type] ?? { id: type }
    const reportFile = join(ROOT, "asset-library/props", def.id, "report.json")
    if (!existsSync(reportFile)) {
      missing.push(`prop ${def.id}`)
      continue
    }
    const body = readFileSync(reportFile)
    props[def.id] = sha(body)
    const report = JSON.parse(body.toString("utf8")) as {
      export?: { lod0?: { file?: string; bytes?: number }; lod1?: { file?: string; bytes?: number } }
    }
    // The app plays on Balanced, which draws a set's props (asset-library/hero-props.ts) and the story's from lod1.
    if (storyModels.has(type) || lightProp(type)) {
      const bytes = report.export?.lod1?.bytes
      if (bytes) propFiles[propPath(type, "lod1")] = { bytes }
      else missing.push(`prop ${type}/lod1.glb`)
    }
    const fileName = def.file ?? "lod0.glb"
    const entry = [report.export?.lod0, report.export?.lod1].find((e) => e?.file === fileName)
    const bytes = entry?.bytes ?? 0
    if (bytes > 0) propFiles[propPath(type)] = { bytes }
    else missing.push(`prop ${def.id}/${fileName}`)
  }

  // Every file named anywhere in it, and the adventure's own art by where it is kept.
  const paths = new Set<string>()
  strings([runtime, cityMap, stagings, scenes, sets, looks], paths)
  const files = new Set<string>()
  const take = (rel: string) => {
    if (kit(rel)) return
    const full = join(PUBLIC, rel)
    if (!existsSync(full)) return void missing.push(`/${rel}`)
    // A package names files as addresses, with forward slashes, on Windows too.
    if (statSync(full).isDirectory()) for (const f of filesUnder(full)) files.add(f.slice(PUBLIC.length + 1).split(sep).join("/"))
    else files.add(rel)
  }
  for (const p of paths) take(p.slice(1))
  for (const own of [`stage/fixtures/${id}`, `stage/art/${id}`]) if (existsSync(join(PUBLIC, own))) take(own)
  // Portraits. A cast member's card portrait, for one whose card has none (stagings/<adventure>/portraits.json), and
  // each character's painted one, at stage/portraits/<id>.webp (scripts/stage-encounter-art.ts).
  const cards = resolvedStage.cardPortraits
  const characters = new Set<string>()
  const ids = (v: unknown): void => {
    if (Array.isArray(v)) v.forEach(ids)
    else if (v && typeof v === "object") {
      if (typeof (v as { id?: unknown }).id === "string") characters.add((v as { id: string }).id)
      Object.values(v).forEach(ids)
    }
  }
  const artifacts = (runtime as { artifacts?: { characterSheets?: unknown; entities?: unknown } }).artifacts
  ids([artifacts?.characterSheets, artifacts?.entities])
  for (const staging of Object.values(stagings)) for (const c of (staging as { cast?: { id: string }[] }).cast ?? []) characters.add(c.id)
  const npcs = Object.fromEntries([...characters].sort().filter((c) => existsSync(join(PUBLIC, `stage/portraits/${c}.webp`))).map((c) => [c, `/stage/portraits/${c}.webp`]))
  const portraits = { cards, npcs }
  for (const p of Object.values(npcs)) take(p.slice(1))
  for (const p of Object.values(cards)) take(p.slice(1))
  for (const ext of ["jpg", "webp", "png"]) if (existsSync(join(PUBLIC, `stage/covers/${id}.${ext}`))) take(`stage/covers/${id}.${ext}`)

  const hashed = Object.fromEntries(
    [...files].sort().map((rel) => {
      const body = readFileSync(join(PUBLIC, rel))
      return [rel, { sha256: sha(body), bytes: body.length }]
    })
  )
  // What each scene needs before it shows: the files its set, staging and looks name, its art, and its cast's
  // portraits and figures. The app downloads these first (apps/desktop/runtime/files.ts).
  const needs: Record<string, string[]> = {}
  const looksOf = (set: string) => looks[set]
  for (const [encounter, scene] of Object.entries(scenes)) {
    const staging = stagings[scene.staging] as { cast?: { id: string }[] } | undefined
    const setsOf = [scene.set, ...(looksOf(scene.set)?.join ?? []).map((j) => j.set)]
    const named = new Set<string>()
    // Live builds always open in 3D. Keep the old paintings in the package for the gallery,
    // but don't make the first frame wait for files the played set drops.
    const live = !!looks[scene.set]?.buildId
    const firstSets = setsOf.map((s) => {
      if (!live || !sets[s]) return sets[s]
      const { painted: _, ...built } = sets[s] as Record<string, unknown>
      return built
    })
    const patchedCast = (scene.patch as { cast?: { id: string }[] } | undefined)?.cast
    const sceneCast = patchedCast ?? staging?.cast ?? []
    strings([staging, scene.patch, firstSets, setsOf.map((s) => looks[s])], named)
    const want = new Set([...named].map((p) => p.slice(1)))
    want.add(`stage/art/${id}/${encounter}.webp`)
    // The desktop opens a live build on Balanced. Its lod1 must arrive before the first frame.
    // Keep the larger model available in the background for the full-detail view.
    // Adventures whose stagings use generic party slots (hero-1..3) swap premade heroes into them at play time.
    const castIds = sceneCast.map((c) => c.id)
    const premades = (scene.party?.length ? (runtime.artifacts.manifest.premadeCharacterIds ?? []) : []).filter((p) => !castIds.includes(p))
    const standing = [...castIds, ...premades].map((c) => looks[scene.set]?.figures?.[c] ?? cast[c]).filter((f): f is string => !!f)
    const near = ["figure.json", "lod1.glb", ...(!live && standing.length <= 3 ? ["lod0.glb"] : [])]
    // Outdoors, a cast of more than three also asks for its distant models (asset-library/play.ts).
    const far = castIds.length + premades.length > 3 && !(sets[scene.set] as { rooms?: unknown[] } | undefined)?.rooms?.length ? ["lod2.glb"] : []
    for (const f of standing) for (const file of [...near, ...far, ...(TRAVELS.has(f) ? ["moves.glb"] : [])]) want.add(`${figureFolder(f).slice(1)}/${file}`)
    for (const { id } of looks[scene.set]?.crowdFigures ?? []) {
      for (const level of [1, 2]) want.add(`${figureFolder(id).slice(1)}/lod${level}.glb`)
    }
    const sceneProps = new Set<string>()
    collectHeroProps(setsOf.map((s) => sets[s]), sceneProps)
    for (const type of sceneProps) {
      want.add(propPath(type))
      if (lightProp(type)) want.add(propPath(type, "lod1"))
    }
    if (id === "welcome-to-kordavos" && encounter === "final-confrontation") {
      for (const card of Object.values(emptyJoran)) want.add(card.slice(1))
    }
    for (const model of sceneModels(encounter)) want.add(propPath(model, "lod1"))
    for (const c of sceneCast) {
      if (npcs[c.id]) want.add(npcs[c.id].slice(1))
      if (cards[c.id]) want.add(cards[c.id].slice(1))
    }
    for (const p of want) if (p.startsWith("asset-library/") && !figureFiles[p] && !propFiles[p]) missing.push(`${p} (scene ${encounter})`)
    needs[encounter] = [...want].filter((p) => hashed[p] || figureFiles[p] || propFiles[p]).sort()
  }
  const source = readFileSync(join(ROOT, "content/settings", settingId, "adventures", id, "adventure.md"), "utf8")
  const title = /^title:\s*"?([^"\n]+)"?\s*$/m.exec(source)?.[1] ?? id
  const front = /^---\n([\s\S]*?)\n---/.exec(source)?.[1] ?? ""
  const owner = /^owner:\s*"?([^"\n]+)"?\s*$/m.exec(front)?.[1] ?? HOUSE.owner
  const license = /^license:\s*"?([^"\n]+)"?\s*$/m.exec(front)?.[1] ?? HOUSE.license
  const pronunciations = settingPronunciations(settingId, ROOT)
  const contents = { owner, license, credits, story: story.version, scenes, portraits, stagings, sets, looks, plans, cast, figures, props, files: hashed, cityMap, pronunciations }
  const manifest = {
    format: "d20.adventure",
    formatVersion: 1,
    id,
    ref: refOf(`${owner}/${id}`),
    settingId,
    version: sha(JSON.stringify(contents)).slice(0, 16),
    title,
    owner,
    license,
    credits,
    story: story.version,
    encounters: Object.keys(stagings),
    sets: [...setIds].sort(),
    figures,
    props,
    files: hashed,
    figureFiles,
    propFiles,
    needs,
  }
  return { manifest, story, cityMap, stagings, sets, looks, plans, cast, scenes, portraits, pronunciations, missing }
}

function write(dir: string, rel: string, value: unknown) {
  const file = join(dir, rel)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`)
}

async function main() {
  const discovered = discoverLocalWikiAdventures(ROOT)
  const catalogEntries = CATALOG.map((e) => ({ id: e.id, settingId: e.settingId }))
  const extraStaged = discovered
    .filter((d) => !catalogEntries.some((c) => c.id === d.planId && c.settingId === d.settingId) && existsSync(join(ROOT, d.adventureDir, "stage")))
    .map((d) => ({ id: d.planId, settingId: d.settingId }))
  const allEntries = [...catalogEntries, ...extraStaged]
  const entries = named.length
    ? named.map((id) => {
        const match = allEntries.find((e) => e.id === id) ?? discovered.find((d) => d.planId === id)
        return match ? { id: "planId" in match ? match.planId : match.id, settingId: match.settingId } : { id, settingId: "realm-of-myr" }
      })
    : allEntries
  let failed = false
  for (const { id, settingId } of entries) {
    const p = await gather(id, settingId)
    const bytes = Object.values(p.manifest.files).reduce((n, f) => n + f.bytes, 0)
    if (p.missing.length) {
      failed = !stageOnly || p.missing.some((m) => !m.startsWith("/"))
      console.error(`${id}: ${p.missing.length} named but missing:\n${p.missing.map((m) => `  ${m}`).join("\n")}`)
      if (failed) continue
    }
    const propCount = Object.keys(p.manifest.props).length
    const summary = `${p.manifest.encounters.length} encounters, ${p.manifest.sets.length} sets, ${Object.keys(p.manifest.figures).length} figures${propCount ? `, ${propCount} ${propCount === 1 ? "prop" : "props"}` : ""}, ${Object.keys(p.manifest.files).length} files (${(bytes / 1e6).toFixed(1)} MB)`
    if (check) {
      console.log(`${id} ${p.manifest.version}: ${summary}`)
      continue
    }
    const dir = join(OUT, id)
    rmSync(dir, { recursive: true, force: true })
    write(dir, "package.json", p.manifest)
    write(dir, "story/pack.json", p.story)
    if (p.cityMap) write(dir, "story/city-map.json", p.cityMap)
    for (const [encounter, staging] of Object.entries(p.stagings)) write(dir, `stage/stagings/${encounter}.json`, staging)
    for (const [set, spec] of Object.entries(p.sets)) write(dir, `stage/sets/${set}.json`, spec)
    for (const [rel, plan] of Object.entries(p.plans)) write(dir, `stage/plans/${rel}`, plan)
    write(dir, "stage/scenes.json", p.scenes)
    write(dir, "stage/portraits.json", p.portraits)
    write(dir, "stage/looks.json", p.looks)
    write(dir, "stage/figures.json", p.cast)
    write(dir, "stage/pronunciations.json", p.pronunciations)
    for (const rel of stageOnly ? [] : Object.keys(p.manifest.files)) {
      mkdirSync(dirname(join(dir, "files", rel)), { recursive: true })
      cpSync(join(PUBLIC, rel), join(dir, "files", rel))
    }
    console.log(`${id} ${p.manifest.version}: ${summary} -> ${resolve(dir)}`)
  }
  if (failed) process.exit(1)
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err)
  process.exit(1)
})
