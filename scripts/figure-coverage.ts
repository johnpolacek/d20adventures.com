// Compare the compiled cast with local exports. The GLBs live outside git, so
// this is an explicit shelf check, separate from the portable packages:check.
import { closeSync, existsSync, openSync, readFileSync, readSync } from "node:fs"
import { CATALOG } from "@/lib/store/catalog"
import { loadLocalWikiAdventureRuntime } from "@/lib/wiki-adventures/local-runtime"
import { discoverAdventureStage } from "@/lib/wiki-adventures/stage-discovery"
import { STOCK_3D_FIGURES } from "../packages/gm-core/src/host/figures"
import { MOVE_KINDS } from "@d20/stage/figures/uses"
import { stagingSpecSchema } from "../packages/stage/src/spec/staging"
import { hasPackedModel } from "@d20/stage/figures/gltf"
import type { FigureSpec } from "@d20/stage/figures/models"

// Only read the JSON chunk. A shelf check should not unpack hundreds of MB of textures.
function clips(file: string): string[] {
  const fd = openSync(file, "r")
  try {
    const header = Buffer.alloc(20)
    if (readSync(fd, header) !== 20 || header.toString("ascii", 0, 4) !== "glTF" || header.toString("ascii", 16) !== "JSON") throw Error("Invalid GLB")
    const json = Buffer.alloc(header.readUInt32LE(12))
    if (readSync(fd, json) !== json.length) throw Error("Truncated GLB")
    return (JSON.parse(json.toString()).animations ?? []).filter((a: { channels: unknown[] }) => a.channels.length).map((a: { name: string }) => a.name)
  } finally {
    closeSync(fd)
  }
}

const roster = CATALOG.map(({ settingId, id }) => {
  const { premadeCharacters, npcs } = loadLocalWikiAdventureRuntime(settingId, id).artifacts.characterSheets
  const { stagings, looks, figures, scenes } = discoverAdventureStage(settingId, id, process.cwd())
  const sheets = { ...npcs, ...premadeCharacters }
  const rows = new Map<string, { id: string; name: string; source: string; models: string[]; cards: string[] }>()
  // Match the desktop's castIdFor, preferring exact IDs over legacy first names.
  const aliases = new Map<string, string>()
  for (const [key, { sheet }] of Object.entries(sheets)) {
    const first = sheet.name.split(" ")[0].toLowerCase()
    if (!(first in sheets)) aliases.set(first, aliases.has(first) ? "" : key)
    rows.set(key, { id: key, name: sheet.name, source: "sheet", models: [], cards: [] })
  }
  const assigned = new Set<string>(Object.values(figures))
  for (const [encounter, scene] of Object.entries(scenes)) {
    const look = looks[scene.set] as { figures?: Record<string, string> } | undefined
    const cast = stagings[scene.staging]?.cast ?? []
    for (const { id: slot, name } of cast) {
      if (/^hero-\d+$/.test(slot)) continue
      const key = aliases.get(slot) || slot
      const row = rows.get(key) ?? { id: key, name: name ?? slot, source: "stage", models: [], cards: [] }
      const model = look?.figures?.[slot] ?? figures[slot]
      if (model) {
        assigned.add(model)
        if (!row.models.includes(model)) row.models.push(model)
      } else row.cards.push(encounter)
      rows.set(key, row)
    }
  }
  for (const row of rows.values()) {
    if (!row.models.length && figures[row.id]) row.models.push(figures[row.id])
  }
  const characters = [...rows.values()]
  return { id, assigned: [...assigned], characters, covered: characters.filter(r => r.models.length && !r.cards.length).length }
})
const stock = STOCK_3D_FIGURES.map(f => f.id)
const assigned = new Set(roster.flatMap(r => r.assigned))
const beasts = new Set(["draft-horse-1", "draft-horse-2", "pack-horse-1", "pack-horse-2", "forest-drake", "owlbear-hi3d-polish"])
const models = [...new Set([...assigned, ...stock])].sort().map(id => {
  const dir = `asset-library/characters/${id}`
  const issues: string[] = []
  const file = `${dir}/figure.json`
  const spec: { motion?: FigureSpec; clips?: string[] } = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {}
  const m: Partial<FigureSpec> = spec.motion ?? {}
  const parsed = stagingSpecSchema.shape.cast.element.shape.figure.safeParse({ ...m, model: `/asset-library/characters/${id}/lod1.glb` })
  if (!parsed.success) issues.push(parsed.error.message)
  const person = !beasts.has(id)
  const moves = m.moves ?? {}
  const required = [m.idle, m.walk, m.hit, m.fall, ...Object.values(moves), ...Object.values(m.gaits ?? {}).map(g => g.clip)]
  if (!spec.motion || !m.idle || !m.walk || !m.hit || !m.fall) issues.push("incomplete base motion")
  if (person && !moves.dodge) issues.push("no dodge")
  if (!id.includes("horse-") && !MOVE_KINDS.some(k => moves[k])) issues.push("no attack or spell")
  const gaits = (["sneak", "walk", "run", "sprint"] as const).filter(k => (m.gaits?.[k]?.speed ?? 0) > 0)
  if (person && gaits.length !== 4) issues.push("incomplete gaits")
  const files = [0, 1, 2].flatMap(i => [`lod${i}.glb`, ...(hasPackedModel(`characters/${id}/lod${i}`) ? [`lod${i}.ktx2.glb`] : [])])
  for (const name of files) {
    try {
      const have = clips(`${dir}/${name}`)
      const missing = [...new Set([...required, ...(spec.clips ?? [])])].filter(c => c && !have.includes(c))
      if (missing.length) issues.push(`${name} missing ${missing.join(", ")}`)
    } catch (error) {
      issues.push(`${name}: ${(error as Error).message}`)
    }
  }
  const unmapped = spec.clips?.filter(c => !required.includes(c))
  return { id, person, stock: stock.includes(id), adventure: assigned.has(id), files, gaits, moves, unmapped, issues }
})
const failed = models.filter(m => m.issues.length)
if (process.argv.includes("--json")) console.log(JSON.stringify({ roster, models }, null, 2))
else {
  for (const { id, characters, covered } of roster) {
    console.log(`${id}: ${covered}/${characters.length} roster entries mapped`)
    console.log("  Cards or unassigned:", characters.filter(r => !r.models.length || r.cards.length).map(r => r.id).join(", ") || "none")
  }
  const people = models.filter(m => m.person)
  console.log(`${assigned.size} adventure models, ${stock.length} stock choices, ${models.length} distinct models, ${models.flatMap(m => m.files).length} exports checked`)
  console.log(`${people.filter(m => m.gaits.length === 4).length}/${people.length} people with four measured gaits, ${models.filter(m => MOVE_KINDS.some(k => m.moves[k])).length} models with attacks or spells`)
  for (const { id, issues } of failed) console.error(id, issues.join(", "))
}
if (failed.length) process.exitCode = 1

// A local page with only the assets it needs. No running dev server or game account.
async function playback() {
  const { chromium } = await import("@playwright/test")
  const { build } = await import("esbuild")
  const bundle = await build({
    entryPoints: ["scripts/figure-playback.ts"], bundle: true, format: "iife", write: false,
    define: { "import.meta.url": "window.location.href", "process.env.NODE_ENV": '"production"' },
  })
  const browser = await chromium.launch({ channel: "chrome", args: ["--enable-unsafe-swiftshader"] })
  try {
    const page = await browser.newPage()
    const errors: string[] = []
    page.on("console", msg => { if (msg.type() === "error") errors.push(msg.text()) })
    page.on("pageerror", e => errors.push(e.message))
    page.on("console", msg => { if (msg.type() === "warning" && msg.text().includes("[stage]")) console.warn(msg.text()) })
    await page.route("**/*", route => {
      const path = new URL(route.request().url()).pathname.slice(1)
      if (!path) return route.fulfill({ contentType: "text/html", body: "<body></body>" })
      if (/^asset-library\/characters\/[a-z0-9-]+\/(figure\.json|lod[012](\.ktx2)?\.glb)$/.test(path)) return route.fulfill({ path })
      if (/^stage\/basis\/basis_transcoder\.(js|wasm)$/.test(path)) return route.fulfill({ path: "public/" + path })
      if (/^asset-library\/props\/[a-z0-9-]+\/lod0\.glb$/.test(path)) return route.fulfill({ path })
      return route.abort()
    })
    await page.goto("http://localhost/")
    await page.addScriptTag({ content: bundle.outputFiles[0].text })
    for (const { id, person, stock } of models) {
      const arms = process.argv.includes("--weapons") && stock
      const outfit = process.argv.includes("--equipment") && stock
      await page.evaluate(({ id, person, arms, outfit }) => window.playFigure(id, person, arms, outfit), { id, person, arms, outfit })
      if (errors.length) throw Error(`${id}: ${errors.join("\n")}`)
      console.log("PASS", id, arms ? "including weapons" : "", outfit ? "including equipment" : "")
    }
  } finally {
    await browser.close()
  }
}

if (!failed.length && process.argv.includes("--play")) playback().catch(error => {
  console.error(error)
  process.exitCode = 1
})
