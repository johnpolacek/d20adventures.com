// Resolve a place before an independent art pass. Only print story references and gameplay metadata.
import { existsSync, readFileSync } from "node:fs"
import { relative } from "node:path"
import { STAGINGS } from "@d20/stage/sets"
import { discoverLocalWikiAdventures } from "../lib/wiki-adventures/discovery"
import { discoverAdventureStage } from "../lib/wiki-adventures/stage-discovery"

const normalize = (name: string) => name.toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9]+/g, " ").trim().replace(/^the /, "")
const input = process.argv.slice(2).join(" ").trim()
const query = normalize(input)
if (!query) throw new Error('Usage: pnpm stage:brief "Old Standing Stones" or pnpm stage:brief <setting>/<set>')

const adventures = discoverLocalWikiAdventures().map(({ settingId, planId, adventureDir }) => ({
  planId,
  adventureDir,
  stage: discoverAdventureStage(settingId, planId),
}))
type SetInfo = { title?: string; locationId?: string; shots?: Record<string, unknown> }
const metadata = new Map<string, SetInfo>()
const matches = new Set<string>()
for (const { stage } of adventures) {
  for (const [id, file] of Object.entries(stage.setFiles)) {
    if (!metadata.has(file)) {
      const { title, locationId, shots } = JSON.parse(readFileSync(file, "utf8")) as SetInfo
      metadata.set(file, { title, locationId, shots })
    }
    const names = [metadata.get(file)?.title, id.split("/").pop()]
    if (input.includes("/") ? id === input : names.some((s) => s && normalize(s) === query)) matches.add(id)
  }
}

if (matches.size !== 1) {
  console.error(matches.size ? `Use a full set id. Matches for "${input}" include ${[...matches].join(", ")}.` : `No set found for "${input}".`)
  process.exit(1)
}
const [set] = matches
const [setting, slug] = set.split("/")
const brief = `.agents/skills/stage-dream-loop/references/${setting}/${slug}.md`
console.log(`Set ${set}`)
if (existsSync(brief)) console.log(`Brief ${brief}`)
console.log(`Art direction content/settings/${setting}/art-direction.md`)
console.log("For live interiors, start with asset-library/README.md#lighting-an-interior and verify with --interior")

for (const { planId, adventureDir, stage } of adventures) {
  const file = stage.setFiles[set]
  if (!file) continue
  const { locationId, shots } = metadata.get(file)!
  const scenes = Object.entries(stage.scenes).filter(([, scene]) => scene.set === set)
  const ids = new Set(scenes.map(([, scene]) => scene.staging))
  for (const [id, staging] of Object.entries(stage.stagings)) if (staging.set === set) ids.add(id)
  if (!ids.size) continue

  console.log(`\nAdventure ${adventureDir}/adventure.md`)
  const location = `${adventureDir}/locations/${locationId ?? slug}.md`
  if (existsSync(location)) console.log(`Location ${location}`)
  console.log(`Set file ${relative(process.cwd(), file)}`)
  console.log(`Played in 3D ${stage.looks[set]?.play === true}`)
  for (const id of ids) {
    const staging = stage.stagings[id]
    const key = `${planId}/${id}`
    const local = `${adventureDir}/stage/stagings/${id}.json`
    const source = existsSync(local) ? local : `packages/stage/src/stagings/${key}.json`
    const registered = Object.hasOwn(STAGINGS, key)
    console.log(`\n${key} (${registered ? "registered" : "package only"})`)
    for (const [encounter, scene] of scenes) {
      if (scene.staging === id) console.log(`Encounter ${adventureDir}/encounters/${encounter}.md`)
    }
    if (!staging || staging.set !== set) throw new Error(`Check missing or conflicting staging ${source}`)
    console.log(`Staging ${source}`)
    if (registered && source === local) console.log("Check the desktop override as well as the registered staging.")
    console.log(`Cast ${staging.cast?.map((c) => c.id).join(", ") || "none"}`)
    console.log(`Opening ${staging.shot ?? "see director"}`)
    console.log(`Cameras ${[...new Set([...Object.keys(shots ?? {}), ...Object.keys(staging.shots ?? {})])].join(", ")}`)
  }
}
