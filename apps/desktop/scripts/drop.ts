import { spawn, spawnSync } from "node:child_process"
import { constants, cpSync, existsSync, mkdirSync, readFileSync } from "node:fs"
import { homedir } from "node:os"
import { join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import type { Packs } from "../runtime/game"
import { discoverAdventureStage } from "../../../lib/wiki-adventures/stage-discovery"
import { dropSpec, type Drop } from "./drop-spec"
import { SKIRMISHES, skirmishProblems } from "./skirmish"

// Drops into any encounter with any heroes and opens the game there (runtime/drop-in.ts). A skirmish (skirmish.ts) is
// an encounter that belongs to no story, such as temple-skirmish.
// pnpm drop <encounter or a name in drops.json> [--party thalbern,lyra,poppen] [--ai lyra] [--flag id=value] [--story "..."]
//   [--level 3] [--strangers] [--model claude-opus-5-6] [--record] [--live] [--no-music] [--seconds 600]
// The game keeps its saves in a folder of its own, so real saves are never touched. Each drop archives the one before,
// and Home lists it. --record opens the 16:9 window and records until the app is quit (record-playthrough.ts). With
// --live too, the heroes' lines come from reply.json files instead of the keyboard (src/autopilot.ts), and --seconds
// ends the recording.

const args = process.argv.slice(2)
const all = (name: string) => args.flatMap((a, i) => (a === name && args[i + 1] !== undefined ? [args[i + 1]] : []))
const option = (name: string) => all(name)[0]
const list = (text?: string) => text?.split(",").map((s) => s.trim()).filter(Boolean)
const desktop = resolve(fileURLToPath(import.meta.url), "../..")
const PORT = 1424

function main() {
  const drops: Record<string, Drop> = JSON.parse(readFileSync(join(desktop, "scripts/drops.json"), "utf8"))
  const name = args[0]
  if (!name || name.startsWith("--")) throw new Error(`Usage: pnpm drop <encounter or ${Object.keys(drops).join(", ")}> [--party a,b] [--ai a] [--flag id=value] [--story "..."] [--record]`)
  // The adventures and skirmishes as the game will play them, built from the content as it stands.
  const built = spawnSync("pnpm", ["prepare:runtime", "--skirmishes"], { cwd: desktop, stdio: "inherit" })
  if (built.status) process.exit(built.status)
  const packs: Packs = JSON.parse(readFileSync(join(desktop, "src-tauri/resources/packs.json"), "utf8"))
  const flags = Object.fromEntries(
    all("--flag").map((pair) => {
      const [id, ...rest] = pair.split("=")
      const text = rest.join("=")
      return [id, text === "" || text === "true" ? true : text === "false" ? false : text.trim() !== "" && !Number.isNaN(Number(text)) ? Number(text) : text]
    })
  )
  const level = option("--level")
  const preset = Object.hasOwn(drops, name) ? drops[name] : { encounter: name }
  const spec = dropSpec(packs, {
    ...preset,
    ...(list(option("--party")) ? { party: list(option("--party")) } : {}),
    ...(list(option("--ai")) ? { ai: list(option("--ai")) } : {}),
    ...(option("--story") ? { story: option("--story") } : {}),
    ...(level ? { level: Number(level) } : {}),
    ...(args.includes("--strangers") ? { strangers: true } : {}),
    ...(Object.keys(flags).length ? { flags: { ...("flags" in preset ? preset.flags : {}), ...flags } } : {}),
  })
  if (spec.adventure === SKIRMISHES) {
    const { encounters, manifest } = packs[SKIRMISHES].artifacts
    const problems = skirmishProblems(encounters[spec.dropIn.encounter], discoverAdventureStage(manifest.settingId, SKIRMISHES, resolve(desktop, "../..")))
    if (problems.length) throw new Error(`The skirmish “${spec.dropIn.encounter}” ${problems.join(", ")}.`)
  }
  const model = option("--model")
  const play = JSON.stringify({ ...spec, ...(model ? { model } : {}), ...(args.includes("--live") ? { live: true } : { hand: true }), ...(args.includes("--no-music") ? { quiet: true } : {}) })
  if (args.includes("--record")) {
    const recorder = spawn("pnpm", ["exec", "tsx", "scripts/record-playthrough.ts", name, "--spec", play, ...(option("--seconds") ? ["--seconds", option("--seconds")!] : [])], { cwd: desktop, stdio: "inherit" })
    recorder.on("exit", (code) => process.exit(code ?? 1))
    return
  }
  const data = join(homedir(), "Library/Application Support/com.d20adventures.desktop.drop")
  mkdirSync(data, { recursive: true })
  // The narrator's voice and the art already downloaded, copied as clones, which take no room of their own.
  const installed = join(homedir(), "Library/Application Support/com.d20adventures.desktop")
  for (const folder of ["models", "files"])
    if (!existsSync(join(data, folder)) && existsSync(join(installed, folder))) cpSync(join(installed, folder), join(data, folder), { recursive: true, mode: constants.COPYFILE_FICLONE })
  const config = { build: { devUrl: `http://127.0.0.1:${PORT}`, beforeDevCommand: `vite --host 127.0.0.1 --port ${PORT} --strictPort` } }
  const app = spawn("pnpm", ["tauri", "dev", "--config", JSON.stringify(config)], { cwd: desktop, stdio: "inherit", env: { ...process.env, D20_DATA_DIR: data, VITE_D20_AUTOPILOT: play } })
  app.on("exit", (code) => process.exit(code ?? 0))
}

try {
  main()
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
}
