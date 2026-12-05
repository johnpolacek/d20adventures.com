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
import { resolve } from "node:path"

const BLENDER = process.env.BLENDER || "/Applications/Blender.app/Contents/MacOS/Blender"
const PROPS_DIR = resolve("asset-library/props")

const args = process.argv.slice(2)
const cmd = args[0]

if (!cmd || cmd === "--help" || cmd === "-h") {
  console.log("Usage:")
  console.log("  pnpm props:wear [--no-render]")
  console.log("  pnpm props:build <prop-id> [--check] [--no-render]")
  process.exit(0)
}

if (!existsSync(BLENDER)) {
  console.error(`Blender not found at ${BLENDER}. Set BLENDER=/path/to/Blender.`)
  process.exit(1)
}

function runBlender(scriptPath: string, extraArgs: string[]) {
  try {
    execFileSync(BLENDER, ["-b", "-P", scriptPath, "--", ...extraArgs], { stdio: "inherit" })
  } catch (err) {
    const status = (err as { status?: number }).status ?? 1
    process.exit(status)
  }
}

if (cmd === "wear") {
  const pass = args.slice(1)
  runBlender(resolve(PROPS_DIR, "wear_library.py"), pass)
  process.exit(0)
}

const propId = cmd
const propDir = resolve(PROPS_DIR, propId)
const buildScript = resolve(propDir, "build.py")
const partsFile = resolve(propDir, "parts.json")

if (!existsSync(buildScript) || !existsSync(partsFile)) {
  console.error(`Prop "${propId}" not found under ${propDir} (expected parts.json and build.py)`)
  process.exit(1)
}

// Ensure wear-library.blend exists before building a prop
if (!existsSync(resolve(PROPS_DIR, "wear-library.blend"))) {
  runBlender(resolve(PROPS_DIR, "wear_library.py"), ["--no-render"])
}

const checkOnly = args.includes("--check")
const noRender = args.includes("--no-render")
const blenderArgs = ["--strict"]
if (checkOnly) blenderArgs.push("--no-bake", "--no-render")
else if (noRender) blenderArgs.push("--no-render")

runBlender(buildScript, blenderArgs)
