import { createHash } from "node:crypto"
import { execFileSync } from "node:child_process"
import { relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { buildSync } from "esbuild"

// The game's version: a fingerprint of the files that decide how an eval plays, so two runs on commits that differ
// only elsewhere (an update post, the bench site) count as the same game (plans/bench.md, "Game version").
// The files are every source file the playtest and check-probe scripts bundle, found by esbuild, so a new import is
// covered without a list to keep, plus the data they read at run time: the adventures and the plan and probe files.
// The fingerprint hashes git's blob ids for those files at a commit, so it can be worked out for any past commit.
//   pnpm --dir apps/desktop exec tsx scripts/game-version.ts [rev...]

const here = fileURLToPath(new URL(".", import.meta.url))
const root = resolve(here, "../../..")
const git = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).trim()

// Read at run time, not imported, so esbuild cannot see them. scene-probes.json is omitted: bench suites never read it.
const dataPaths = [
  "content/settings",
  "packages/stage/src/plans",
  "packages/stage/src/sets",
  "packages/stage/src/stagings",
  "apps/desktop/scripts/playtest-plans.json",
  "apps/desktop/scripts/check-probes.json",
  "apps/desktop/scripts/bench/heroes",
]
// scene-judge.ts loads the adventure compiler through createRequire, which esbuild does not follow, so it is an entry too.
const entries = [resolve(here, "playtest-sweep.ts"), resolve(here, "bench/results.ts"), resolve(here, "playtest.ts"), resolve(here, "check-probe.ts"), resolve(root, "lib/wiki-adventures/local-runtime.ts")]

let cached: string[] | undefined
/** The repo paths that make up the game, sorted. */
export function gamePaths(): string[] {
  if (cached) return cached
  const { metafile } = buildSync({ entryPoints: entries, bundle: true, write: false, outdir: "out", platform: "node", format: "esm", metafile: true, logLevel: "silent" })
  const sources = Object.keys(metafile!.inputs)
    .map((p) => relative(root, resolve(process.cwd(), p.replace(/^[a-z-]+:/, ""))))
    .filter((p) => !p.startsWith("..") && !p.includes("node_modules/"))
  cached = [...new Set([...sources, ...dataPaths])].sort()
  return cached
}

/** Audited no-op gameVersion aliases: commits that touched a bundled file with zero change to gameplay, prompts, schemas, adventures, grading, or existing providers. */
export const equivalentGameVersions: Record<string, string> = {
  // 2238bcbb: deletes temp dirs and ephemeral Antigravity conversations in finally{} after runs finish.
  b23836fefdc7: "7edc4d4c379a",
  // 505dc123: adds OpenCode ACP provider adapter; zero change to gameplay, prompts, schemas, grading, or existing providers.
  "2b70ddf654de": "7edc4d4c379a",
  // 46d414f7: sweeps orphaned OpenCode temp data dirs; zero change to gameplay, prompts, schemas, grading, or existing providers.
  "2e4f165850fe": "7edc4d4c379a",
  // c9b7e017: tightens provider-specific model-slug validation in desktop start/hero schemas; zero change to gameplay, prompts, or grading.
  a9d7d6f66932: "7edc4d4c379a",
  // a6ea96af: registers uncached OpenRouter models in opencodeLockdown(); zero change to gameplay, prompts, grading, or existing providers.
  f35530b09a44: "7edc4d4c379a",
  // 9c1b7196: post-run grading bugfixes only (allow watch-intervened on kord-pushback, per-encounter dead-turn cap); zero gameplay/prompt change.
  "4680171b51a1": "7edc4d4c379a",
  // 1986189a: adds 3D stock figures in runtime/paint.ts and gm-core/src/host/figures.ts; zero change to gameplay, prompts, rules, or grading.
  a921bb2489e0: "7edc4d4c379a",
  // 2e4e5ec6: post-run grading bugfix only (require b.w.size >= 5 in repeatsOf); zero gameplay/prompt change.
  dcdf52c0dc38: "7edc4d4c379a",
  // 0eec1d9d, ed24ba78, 98385a7c: hero name generator and lobby hero-art wizard in character/host/figures; zero gameplay, prompt, rules, or grading change.
  f97c6fb6e818: "7edc4d4c379a",
  b41cf59a3cc2: "7edc4d4c379a",
  "3e68a4e2e68b": "7edc4d4c379a",
  // ff686c2d: adds the portrait repaint limit's constants and lobby type to gm-core/src/host/figures; zero gameplay, prompt, rules, or grading change.
  "00c506d3765d": "7edc4d4c379a",
}
export const canonicalGame = (v: string | undefined) => (v ? (equivalentGameVersions[v] ?? v) : v)

/** The game's fingerprint at a commit: 12 hex characters. */
export function gameVersion(rev = "HEAD"): string {
  const tree = git("ls-tree", "-r", rev, "--", ...gamePaths())
  return createHash("sha256").update(tree).digest("hex").slice(0, 12)
}

/** Whether any game file has uncommitted changes. Edits elsewhere in the repo leave a run clean. */
export const gameDirty = () => git("status", "--porcelain", "--untracked-files=no", "--", ...gamePaths()).length > 0

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const revs = process.argv.slice(2).filter((a) => a !== "--json")
  // run-stamp.ts reads this, since a bundled eval script cannot run esbuild itself.
  if (process.argv.includes("--json")) {
    console.log(JSON.stringify({ gameVersion: gameVersion(), gameDirty: gameDirty() }))
    process.exit(0)
  }
  console.log(`${gamePaths().length} game files${gameDirty() ? ", some with uncommitted changes" : ""}`)
  for (const rev of revs.length ? revs : ["HEAD"]) console.log(`${rev}: game ${gameVersion(rev)}`)
}
