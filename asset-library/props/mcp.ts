// Memory-safe Blender Lab MCP runner for the hero-prop workflow.
//
// Two headless modes (no Blender GUI, no Metal viewport overhead on 8 GB RAM):
//   pnpm props:mcp:server               Mode 1: stdio MCP server (0 MB resident Blender;
//                                       bundled Blender 5.x docs + ephemeral *_for_cli tools)
//   pnpm props:mcp [file.blend]         Mode 2: on-demand headless background socket server
//                                       (~227 MB idle, ~441 MB after Cycles; Ctrl+C when done)
//   pnpm props:mcp --setup              Clone/update ~/.local/share/blender-mcp and install
//                                       the isolated Blender extension (never touches personal prefs)
//
// Blender Lab MCP is GPL-3.0-or-later and lives outside this repo at BLENDER_MCP_HOME
// (default ~/.local/share/blender-mcp).

import { execFileSync, spawn } from "node:child_process"
import { existsSync, mkdirSync, readdirSync } from "node:fs"
import { homedir } from "node:os"
import { join, resolve } from "node:path"

const BLENDER = process.env.BLENDER || "/Applications/Blender.app/Contents/MacOS/Blender"
const MCP_HOME = process.env.BLENDER_MCP_HOME || join(homedir(), ".local", "share", "blender-mcp")
const MCP_BIN = join(MCP_HOME, "mcp", ".venv", "bin", "blender-mcp")
const USER_RESOURCES = join(MCP_HOME, "user-resources")
const DIST_DIR = join(MCP_HOME, "dist")
const ADDON_SRC = join(MCP_HOME, "addon", "blender_mcp_addon")
const REPO_URL = "https://projects.blender.org/lab/blender_mcp.git"
const PROPS_DIR = resolve("asset-library/props")
const DEFAULT_BLEND = resolve(PROPS_DIR, "wear-library.blend")
const DEFAULT_PORT = process.env.BLENDER_MCP_PORT || "9876"

const args = process.argv.slice(2)

function usage() {
  console.log("Usage:")
  console.log("  pnpm props:mcp:server                 # Mode 1: stdio MCP server (0 MB resident Blender)")
  console.log("  pnpm props:mcp [file.blend] [--port=N] # Mode 2: headless background Blender socket")
  console.log("  pnpm props:mcp --setup                # Install/update ~/.local/share/blender-mcp")
}

function requireBlender() {
  if (!existsSync(BLENDER)) {
    console.error(`Blender not found at ${BLENDER}. Set BLENDER=/path/to/Blender.`)
    process.exit(1)
  }
}

function installExtension() {
  requireBlender()
  mkdirSync(USER_RESOURCES, { recursive: true })
  mkdirSync(DIST_DIR, { recursive: true })
  const env = { ...process.env, BLENDER_USER_RESOURCES: USER_RESOURCES }
  execFileSync(
    BLENDER,
    ["--command", "extension", "build", `--source-dir=${ADDON_SRC}`, `--output-dir=${DIST_DIR}`],
    { stdio: "inherit", env },
  )
  const zip = readdirSync(DIST_DIR)
    .filter((f) => f.startsWith("mcp-") && f.endsWith(".zip"))
    .sort()
    .at(-1)
  if (!zip) {
    console.error(`Extension build produced no mcp-*.zip in ${DIST_DIR}`)
    process.exit(1)
  }
  execFileSync(
    BLENDER,
    [
      "--online-mode",
      "--background",
      "--factory-startup",
      "--command",
      "extension",
      "install-file",
      join(DIST_DIR, zip),
      "--repo",
      "user_default",
      "--enable",
    ],
    { stdio: "inherit", env },
  )
}

function setup() {
  requireBlender()
  mkdirSync(resolve(MCP_HOME, ".."), { recursive: true })
  if (existsSync(join(MCP_HOME, ".git"))) {
    console.log(`Updating ${MCP_HOME}...`)
    execFileSync("git", ["-C", MCP_HOME, "pull", "--ff-only"], { stdio: "inherit" })
  } else {
    console.log(`Cloning ${REPO_URL} into ${MCP_HOME}...`)
    execFileSync("git", ["clone", "--depth", "1", REPO_URL, MCP_HOME], { stdio: "inherit" })
  }
  console.log("Syncing blender-mcp Python environment with uv...")
  execFileSync("uv", ["--directory", join(MCP_HOME, "mcp"), "sync"], { stdio: "inherit" })
  console.log(`Installing isolated Blender extension into ${USER_RESOURCES}...`)
  installExtension()
  console.log("Blender Lab MCP setup complete.")
}

function runStdioServer() {
  if (!existsSync(MCP_BIN)) {
    console.error(`Blender Lab MCP is not installed at ${MCP_HOME}.`)
    console.error("Run: pnpm props:mcp --setup")
    process.exit(1)
  }
  const env = {
    ...process.env,
    BLENDER_PATH: process.env.BLENDER_PATH || BLENDER,
    BLENDER_MCP_PORT: DEFAULT_PORT,
  }
  const child = spawn(MCP_BIN, args.slice(1), { stdio: "inherit", env })
  const forward = (sig: NodeJS.Signals) => child.kill(sig)
  process.on("SIGINT", () => forward("SIGINT"))
  process.on("SIGTERM", () => forward("SIGTERM"))
  child.on("exit", (code, sig) => process.exit(sig ? 1 : (code ?? 0)))
}

function runHeadlessSocket() {
  requireBlender()
  if (!existsSync(ADDON_SRC)) {
    console.error(`Blender Lab MCP is not installed at ${MCP_HOME}.`)
    console.error("Run: pnpm props:mcp --setup")
    process.exit(1)
  }

  let port = DEFAULT_PORT
  let blendArg: string | undefined
  for (const a of args) {
    if (a.startsWith("--port=")) port = a.slice("--port=".length)
    else if (!a.startsWith("-")) blendArg = a
  }

  const blendFile = blendArg ? resolve(blendArg) : DEFAULT_BLEND
  if (!blendArg && !existsSync(DEFAULT_BLEND)) {
    console.log("Building wear-library.blend first...")
    execFileSync(BLENDER, ["-b", "-P", resolve(PROPS_DIR, "wear_library.py"), "--", "--no-render"], {
      stdio: "inherit",
    })
  } else if (!existsSync(blendFile)) {
    console.error(`Blend file not found: ${blendFile}`)
    process.exit(1)
  }

  if (!existsSync(join(USER_RESOURCES, "extensions", "user_default", "mcp"))) {
    installExtension()
  }

  console.error(
    `[props:mcp] Starting headless Blender socket on 127.0.0.1:${port} (${blendFile})\n` +
      `[props:mcp] RAM note: ~227 MB idle, ~441 MB after Cycles renders. Ctrl+C when done; avoid running alongside pnpm dev or Playwright.`,
  )

  const env = { ...process.env, BLENDER_USER_RESOURCES: USER_RESOURCES }
  const child = spawn(
    BLENDER,
    ["--online-mode", "--background", blendFile, "--command", "blender_mcp", "--port", port],
    { stdio: "inherit", env },
  )

  const shutdown = (sig: NodeJS.Signals) => {
    if (!child.killed) child.kill(sig)
  }
  process.on("SIGINT", () => shutdown("SIGINT"))
  process.on("SIGTERM", () => shutdown("SIGTERM"))
  child.on("exit", (code, sig) => process.exit(sig ? 0 : (code ?? 0)))
}

if (args.includes("--help") || args.includes("-h")) {
  usage()
  process.exit(0)
}

if (args.includes("--setup")) {
  setup()
  process.exit(0)
}

if (args[0] === "server") {
  runStdioServer()
} else {
  runHeadlessSocket()
}
