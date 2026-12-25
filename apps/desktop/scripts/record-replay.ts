import { spawn } from "node:child_process"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { DatabaseSync } from "node:sqlite"
import { fileURLToPath } from "node:url"
import type { Save } from "../runtime/store"
import { LocalStore } from "../runtime/store"
import { readSave } from "./scene-judge"

// Records rounds of a saved game being read again in the app, with no GM, so a shot can be taken as often as it needs.
// pnpm --dir apps/desktop record:replay <save.sqlite> <name> --turns 0-1 [--archive 2] [--keep-raw] [--no-audio] [--no-music] [--seconds 60]
// --turns counts from 0, as the save lists them. --archive reads an archived adventure by its row instead of the one in
// play. The save is only read: the app plays a copy that holds those rounds and is over, so nothing asks the GM.

const args = process.argv.slice(2)
const option = (name: string) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined)
const desktop = resolve(fileURLToPath(import.meta.url), "../..")

function load(path: string, archive?: string): Save {
  if (!archive) return readSave(path)
  const db = new DatabaseSync(path, { readOnly: true })
  try {
    const row = db.prepare("SELECT json FROM archive WHERE id=?").get(Number(archive)) as { json: string } | undefined
    if (!row) throw new Error(`No archived adventure ${archive} in ${path}`)
    return JSON.parse(row.json)
  } finally {
    db.close()
  }
}

const [path, name] = args
const [first, last = first] = (option("--turns") ?? "").split("-").map(Number)
if (!path || !name || !Number.isInteger(first) || !Number.isInteger(last)) throw new Error("Usage: record:replay <save.sqlite> <name> --turns 0-1 [--archive 2]")
const save = load(resolve(path), option("--archive"))
const turns = [...save.turns].sort((a, b) => a.order - b.order).slice(first, last + 1)
if (!turns.length) throw new Error(`The save has ${save.turns.length} rounds.`)
const end = turns.at(-1)!
const dir = mkdtempSync(join(tmpdir(), "d20-replay-"))
const copy = join(dir, "adventure.sqlite")
const store = new LocalStore(copy)
store.replace({ ...save, turns, adventure: { ...save.adventure, status: "completed", currentTurnId: end._id, currentEncounterId: end.encounterId } })
store.close()
const passed = args.filter((a) => ["--keep-raw", "--no-audio", "--fullscreen"].includes(a))
if (option("--seconds")) passed.push("--seconds", option("--seconds")!)
const recorder = spawn("pnpm", ["exec", "tsx", "scripts/record-playthrough.ts", name, "--spec", JSON.stringify({ watch: true, quiet: args.includes("--no-music"), adventure: save.adventure.planId }), "--save", copy, ...passed], { cwd: desktop, stdio: "inherit" })
recorder.on("exit", (code) => {
  rmSync(dir, { recursive: true, force: true })
  process.exit(code ?? 1)
})
