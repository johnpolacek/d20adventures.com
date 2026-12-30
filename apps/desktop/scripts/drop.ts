import { spawn, spawnSync } from "node:child_process"
import { constants, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { homedir, tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { getPlaytestPersona, personaWithGoal, type PlaytestPersona } from "@d20/gm-core/playtest"
import type { Packs } from "../runtime/game"
import { discoverAdventureStage } from "../../../lib/wiki-adventures/stage-discovery"
import { dropSpec, type Drop, playSize } from "./drop-spec"
import { SKIRMISHES, skirmishProblems } from "./skirmish"
import { stopApp } from "./stop-app"
import { probeCost, usageGate } from "./usage-gate"

// Drops into any encounter with any heroes and opens the game there (runtime/drop-in.ts). A skirmish (skirmish.ts) is
// an encounter that belongs to no story, such as temple-skirmish.
// pnpm drop <encounter or a name in drops.json> [--party thalbern,lyra,poppen] [--ai lyra] [--flag id=value] [--story "..."]
//   [--level 3] [--strangers] [--model claude-opus-5-6] [--record] [--live] [--no-music] [--seconds 600]
// The game keeps its saves in a folder of its own, so real saves are never touched. Each drop archives the one before,
// and Home lists it. --record opens the 16:9 window and records until the app is quit (record-playthrough.ts). With
// --live too, the heroes' lines come from reply.json files instead of the keyboard (src/autopilot.ts), and --seconds
// ends the recording.
// An AI plays the heroes while you watch: pnpm drop <encounter> --persona faithful --goal "Shove a cultist." --rounds 3 --yes
// It takes every hero not on --ai, who are the game's own companions. The personas are in @d20/gm-core/playtest. It stops
// after that many rounds, and --max-calls is a hard stop for it and the GM together. The app then closes on its own, or
// stays open to look around with --stay.

const args = process.argv.slice(2)
const all = (name: string) => args.flatMap((a, i) => (a === name && args[i + 1] !== undefined ? [args[i + 1]] : []))
const option = (name: string) => all(name)[0]
const list = (text?: string) => text?.split(",").map((s) => s.trim()).filter(Boolean)
const desktop = resolve(fileURLToPath(import.meta.url), "../..")
const PORT = 1424
// Replies past one a round for each hero, for turns the GM hands back.
const SPARE_REPLIES = 6

async function main() {
  const drops: Record<string, Drop> = JSON.parse(readFileSync(join(desktop, "scripts/drops.json"), "utf8"))
  const name = args[0]
  if (!name || name.startsWith("--")) throw new Error(`Usage: pnpm drop <encounter or ${Object.keys(drops).join(", ")}> [--party a,b] [--ai a] [--flag id=value] [--story "..."] [--record] [--persona faithful --goal "..." --rounds 3 [--stay]]`)
  const persona = option("--persona") || option("--goal") ? personaWithGoal(getPlaytestPersona(option("--persona") ?? "faithful"), option("--goal")) : undefined
  if (persona && args.includes("--record")) throw new Error("--persona plays in a window you watch. To record one, use --record --live and run playtest:live beside it.")
  const rounds = Number(option("--rounds") ?? 3)
  if (!Number.isInteger(rounds) || rounds < 1) throw new Error("--rounds takes a whole number from 1.")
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
  const size = playSize(packs, spec, rounds)
  if (persona) {
    if (!size.replies) throw new Error("Every hero is on --ai, so the persona has no one to play. Leave at least one off it.")
    const unit = probeCost()
    const maxCalls = Number(option("--max-calls") ?? size.calls * 2)
    await usageGate(
      `${persona.name} plays ${spec.dropIn.encounter} in the app, up to ${rounds} ${rounds === 1 ? "round" : "rounds"}. It stops at ${maxCalls} model calls, whatever happens.`,
      { calls: size.calls, ...(unit ? { fresh: unit.fresh! * size.calls, cached: unit.cached! * size.calls } : {}) },
      [],
      { maxCalls }
    )
  }
  const mode = persona ? { live: true, watched: true, rounds, maxReplies: size.replies + SPARE_REPLIES } : args.includes("--live") ? { live: true } : { hand: true }
  const play = JSON.stringify({ ...spec, ...(model ? { model } : {}), ...mode, ...(args.includes("--no-music") ? { quiet: true } : {}) })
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
  const bridge = persona ? mkdtempSync(join(tmpdir(), "d20-drop-live-")) : undefined
  const app = spawn("pnpm", ["tauri", "dev", "--config", JSON.stringify(config)], {
    cwd: desktop,
    // An AI's drop closes its own app, which takes a group of its own. Ctrl-C then reaches it through this script.
    ...(persona ? { detached: true, stdio: ["ignore", "inherit", "inherit"] as const } : { stdio: "inherit" as const }),
    env: { ...process.env, D20_DATA_DIR: data, VITE_D20_AUTOPILOT: play, ...(bridge ? { D20_AUTOPILOT_DIR: bridge } : {}) },
  })
  const closed = new AbortController()
  const quit = new Promise<number>((done) =>
    app.on("exit", (code) => {
      closed.abort()
      done(code ?? 0)
    })
  )
  if (!persona || !bridge) process.exit(await quit)
  const stop = () => stopApp(app, PORT)
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) process.on(signal, stop)
  const played = await watch(persona, bridge, join(data, "adventure.sqlite"), packs[spec.adventure].artifacts.manifest.premise, size.replies + SPARE_REPLIES, closed.signal)
  const stays = args.includes("--stay") && !closed.signal.aborted
  console.log(stays ? "The window stays open. Quit it when you have seen enough." : "Closing the app. Home lists this game the next time you drop in.")
  if (!stays) stop()
  await quit
  rmSync(bridge, { recursive: true, force: true })
  process.exit(played ? 0 : 1)
}

// The persona's play, and what its save shows went wrong. Whether it was played to its end.
async function watch(persona: PlaytestPersona, dir: string, save: string, premise: string | undefined, maxReplies: number, signal: AbortSignal): Promise<boolean> {
  // Loaded now, since the scenes it reads are built by the drop itself.
  const { playFaults, playLive } = await import("./playtest-live")
  const { readSave } = await import("../runtime/store")
  try {
    // The app counts the rounds and says when it is done.
    const { handled, stoppedBy } = await playLive({ dir, persona, maxReplies, save, premise, model: option("--player-model"), signal })
    if (signal.aborted) return false
    const faults = playFaults(existsSync(save) ? readSave(save) : null)
    console.log(`\nThe AI player made ${handled} moves and stopped (${stoppedBy}).`)
    console.log(faults.length ? `The save shows ${faults.length} to look at:\n${faults.map((fault) => `- ${fault}`).join("\n")}` : "The save shows no silent turns and no lost damage.")
    return stoppedBy !== "failed"
  } catch (error) {
    console.error(`The AI player stopped: ${error instanceof Error ? error.message : error}`)
    return false
  }
}

void main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
