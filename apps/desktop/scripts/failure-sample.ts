import { mkdirSync, writeFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { discoverLocalWikiAdventures } from "../../../lib/wiki-adventures/discovery"
import { authoredScene, loadPack, root, roundScript, say } from "./scene-judge"
import { asRound, desktop, roundsIn, savesSince, stratified } from "./round-sample"

// Draws rounds at random from recent playthroughs to read for what goes wrong, before any judge or probe picks them, so
// the common failures surface and not only the loud ones. Even across the Myr adventures and across fights, talk and
// exploration. Takes no model call.
//   pnpm --dir apps/desktop failure:sample [--since 2026-11-26] [--per 15] [--seed 1] [--out dir] [--adventures a,b] [--include-internal]
// Writes sample.json (the rounds, whole) and rounds.md (each round as the judge reads it, under its scene's notes).
// The notes and the failures they group into go in scripts/failure-samples/<date>.json.

const DEFAULT_ADVENTURES = ["the-midnight-summons", "covert-cargo", "the-road-to-kordavos", "welcome-to-kordavos"]

const argv = process.argv.slice(2)
const opt = (k: string) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : undefined)
const includeInternal = argv.includes("--include-internal")
const explicitAdventures = opt("--adventures")
  ?.split(",")
  .map((s) => s.trim())
  .filter(Boolean)
const ADVENTURES = explicitAdventures?.length
  ? explicitAdventures
  : includeInternal
    ? [
        ...DEFAULT_ADVENTURES,
        ...discoverLocalWikiAdventures(root, { includeInternal: true })
          .filter((d) => d.internal)
          .map((d) => d.planId),
      ]
    : DEFAULT_ADVENTURES
const since = new Date(opt("--since") ?? new Date(Date.now() - 5 * 86400000).toISOString().slice(0, 10))
const per = Number(opt("--per") ?? 15)
const seed = Number(opt("--seed") ?? 1)
const out = resolve(opt("--out") ?? join(desktop, ".logs/failure-sample", new Date().toISOString().slice(0, 10)))

const saves = savesSince(since).filter((s) => ADVENTURES.includes(s.adventure))
const rounds = saves.flatMap((s) => roundsIn(s.path))
const sample = stratified(rounds, ADVENTURES, per, seed)
mkdirSync(out, { recursive: true })
writeFileSync(join(out, "sample.json"), `${JSON.stringify({ since: since.toISOString().slice(0, 10), seed, per, rounds: sample }, null, 2)}\n`)
const packs = new Map<string, ReturnType<typeof loadPack>>()
const scene = (adventure: string, encounter: string) => {
  if (!packs.has(adventure)) packs.set(adventure, loadPack(adventure))
  return authoredScene(packs.get(adventure)!.artifacts, encounter)
}
writeFileSync(
  join(out, "rounds.md"),
  sample
    .map(
      (r, i) =>
        `# ${i + 1}. ${r.id} (${r.adventure}, ${r.kind}${r.sceneRound ? `, round ${r.sceneRound} of the scene` : ""})\n\n<details><summary>Scene</summary>\n\n${scene(r.adventure, r.encounterId)}\n\n</details>\n\n${roundScript(asRound(r))}`
    )
    .join("\n\n---\n\n")
)
const count = (adventure: string, kind?: string) => sample.filter((r) => r.adventure === adventure && (!kind || r.kind === kind)).length
say(`${saves.length} saves since ${since.toISOString().slice(0, 10)}, ${rounds.length} rounds. Sampled ${sample.length}:`)
for (const a of ADVENTURES) say(`  ${a}: ${count(a)} (${count(a, "combat")} combat, ${count(a, "social")} social, ${count(a, "exploration")} exploration)`)
say(`Wrote ${out}`)
