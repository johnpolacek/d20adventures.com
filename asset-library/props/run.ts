// Headless Blender hero-prop CLI runner.
//
//   pnpm props:wear                     build wear-library.blend (+ swatches.png)
//   pnpm props:build strongbox          build, verify (0 mm gap + budget), bake 1K PBR, export GLBs, render preview
//   pnpm props:build strongbox --check  assembly check only (no bake, no render, ~2 seconds)
//
// Runs inside scripts/heavy-lock.mjs when invoked via package.json so heavy Blender jobs
// serialize cleanly on 8 GB RAM machines.

import { execFileSync } from "node:child_process"
import { existsSync } from "node:fs"
import { readFile, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { gltfIO, packGlbFile } from "../pipeline/gltf"

const BLENDER = process.env.BLENDER || "/Applications/Blender.app/Contents/MacOS/Blender"
const PROPS_DIR = resolve("asset-library/props")

const args = process.argv.slice(2)
const cmd = args[0]

if (!cmd || cmd === "--help" || cmd === "-h") {
  console.log("Usage:")
  console.log("  pnpm props:wear [--no-render]")
  console.log("  pnpm props:build <prop-id> [--check] [--no-render] [--pack-only]")
  process.exit(0)
}

function runBlender(scriptPath: string, extraArgs: string[]) {
  if (!existsSync(BLENDER)) {
    console.error(`Blender not found at ${BLENDER}. Set BLENDER=/path/to/Blender.`)
    process.exit(1)
  }
  try {
    execFileSync(BLENDER, ["-b", "--python-exit-code", "1", "-P", scriptPath, "--", ...extraArgs], { stdio: "inherit" })
  } catch (err) {
    const status = (err as { status?: number }).status ?? 1
    process.exit(status)
  }
}

async function packPropDir(dir: string, id: string) {
  const io = await gltfIO()
  const reportPath = resolve(dir, "report.json")
  const report = existsSync(reportPath)
    ? (JSON.parse(await readFile(reportPath, "utf8")) as { export?: { lod0?: { file?: string; bytes?: number }; lod1?: { file?: string; bytes?: number } } })
    : null
  const summary: string[] = []
  let changed = false

  for (const key of ["lod0", "lod1"] as const) {
    const fileName = report?.export?.[key]?.file ?? `${key}.glb`
    const filePath = resolve(dir, fileName)
    if (!existsSync(filePath)) continue
    const res = await packGlbFile(filePath, { io })
    if (report?.export?.[key] && report.export[key].bytes !== res.after) {
      report.export[key].bytes = res.after
      changed = true
    }
    const pct = res.before > 0 ? Math.round((1 - res.after / res.before) * 100) : 0
    summary.push(
      res.skipped
        ? `${fileName} already packed (${Math.round(res.after / 1024)} KB)`
        : `${fileName} ${Math.round(res.before / 1024)} KB -> ${Math.round(res.after / 1024)} KB (-${pct}%)`,
    )
  }

  if (report && changed) {
    await writeFile(reportPath, JSON.stringify(report, null, 2))
  }
  if (summary.length) console.log(`Meshopt (${id}): ${summary.join(", ")}`)
}

async function main() {
  if (cmd === "wear") {
    const pass = args.slice(1)
    runBlender(resolve(PROPS_DIR, "wear_library.py"), pass)
    return
  }

  const propId = cmd
  const propDir = resolve(PROPS_DIR, propId)
  const baku = existsSync(resolve(propDir, "baku-source.blend"))
  const buildScript = baku ? resolve(PROPS_DIR, "baku_bake.py") : resolve(propDir, "build.py")
  const partsFile = resolve(propDir, "parts.json")

  if (!existsSync(buildScript) || !existsSync(partsFile)) {
    console.error(`Prop "${propId}" not found under ${propDir} (expected parts.json and build.py)`)
    process.exit(1)
  }

  const packOnly = args.includes("--pack-only")
  const checkOnly = args.includes("--check")
  const noRender = args.includes("--no-render")

  if (!packOnly) {
    // Ensure wear-library.blend exists before building a prop
    if (!existsSync(resolve(PROPS_DIR, "wear-library.blend"))) {
      runBlender(resolve(PROPS_DIR, "wear_library.py"), ["--no-render"])
    }

    const blenderArgs = ["--strict"]
    if (checkOnly) blenderArgs.push("--no-bake", "--no-render")
    else if (noRender) blenderArgs.push("--no-render")

    runBlender(buildScript, baku ? [propDir, ...blenderArgs] : blenderArgs)
  }

  if (!checkOnly) {
    await packPropDir(propDir, propId)
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err))
  process.exit(1)
})
