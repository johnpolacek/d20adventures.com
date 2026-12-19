// The runtime's scenes, read from the adventure packages beside it: resources/adventures/<id>/stage, which
// scripts/build-runtime.ts writes. Importing this loads them, so the GM knows each set's named places.
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { type AdventureStage, addScenes, type SceneEntry, sceneFiles } from "../src/scenes"

export * from "../src/scenes"

// Bundled, the runtime sits in resources beside adventures/. Run from source (tests, tsx, or bundled eval scripts from
// any working directory), resolve src-tauri/resources/adventures relative to this file before falling back to cwd.
export function stageRoot() {
  const beside = typeof __dirname !== "undefined" ? join(__dirname, "adventures") : ""
  if (beside && existsSync(beside)) return beside
  const fromModule =
    typeof import.meta !== "undefined" && typeof import.meta.url === "string"
      ? resolve(dirname(fileURLToPath(import.meta.url)), "../src-tauri/resources/adventures")
      : ""
  if (fromModule && existsSync(fromModule)) return fromModule
  const fromCwd = join(process.cwd(), "src-tauri/resources/adventures")
  if (existsSync(fromCwd)) return fromCwd
  const fromRepo = join(process.cwd(), "apps/desktop/src-tauri/resources/adventures")
  return existsSync(fromRepo) ? fromRepo : fromCwd
}

const read = (file: string) => JSON.parse(readFileSync(file, "utf8")) as unknown

// Where packages' stages are: the bundled ones, then a creator's (useCreator).
export const stageRoots = [stageRoot()]

function addStage(base: string, id: string) {
  if (!existsSync(join(base, "scenes.json"))) return
  const scenes = read(join(base, "scenes.json")) as Record<string, SceneEntry>
  const need = sceneFiles(scenes)
  const load = (dir: string, names: string[]) => Object.fromEntries(names.filter((n) => existsSync(join(base, dir, `${n}.json`))).map((n) => [n, read(join(base, dir, `${n}.json`))]))
  const portraits = existsSync(join(base, "portraits.json")) ? (read(join(base, "portraits.json")) as AdventureStage["portraits"]) : undefined
  addScenes({ id, scenes, sets: load("sets", need.sets), stagings: load("stagings", need.stagings), portraits })
}

const root = stageRoot()
// In the catalog's order (index.json), which decides where a portrait is found first.
const order = existsSync(join(root, "index.json")) ? (read(join(root, "index.json")) as string[]) : existsSync(root) ? readdirSync(root) : []
for (const id of order) addStage(join(root, id, "stage"), id)

/** Adds a creator's packages in the data folder (creator.ts): their scenes, and their floor plans for floor.ts. */
export function useCreator(data: string) {
  const dir = join(data, "creator")
  if (!existsSync(dir) || stageRoots.includes(dir)) return
  stageRoots.push(dir)
  for (const id of readdirSync(dir).sort()) addStage(join(dir, id, "stage"), id)
}
