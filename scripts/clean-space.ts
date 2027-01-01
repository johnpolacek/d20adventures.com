// pnpm clean:space: frees disk the dev loop fills. Lab captures and test results older than a week are deleted.
// Playthrough videos older than 3 days, and the models of figures untouched for a week, go once the private bucket
// holds them. So do the pictures in AI chats idle for a week (scripts/chat-media.ts). Then the
// weekly cleanup runs: playtest pictures, old lab art, Next's dev build and T3 Code's worktrees (scripts/clean-weekly.ts).
// pnpm clean:space --rust also runs cargo clean, about 5 GB, which makes the next `pnpm dev:app` a full Rust build.

import { execSync } from "node:child_process"
import { prunePlaythroughs } from "../apps/desktop/scripts/playthrough-prune"
import { pruneCaptures } from "../lab/stage-art/prune"
import { pruneTestResults } from "./test-results-prune"

const running = (pattern: string) => {
  try {
    return execSync(`pgrep -f '${pattern}'`, { stdio: ["ignore", "pipe", "ignore"] }).toString().trim().length > 0
  } catch {
    return false
  }
}
const size = (path: string) => {
  try {
    return execSync(`du -sh '${path}'`, { stdio: ["ignore", "pipe", "ignore"] }).toString().split("\t")[0]
  } catch {
    return "0"
  }
}

async function main() {
  await pruneCaptures()
  await pruneTestResults()
  prunePlaythroughs()
  try {
    execSync("pnpm assets:archive --prune --idle=7", { stdio: "inherit" })
  } catch {
    console.error("could not archive every figure, so what is left stays on disk")
  }

  try {
    execSync("pnpm chats:media", { stdio: "inherit" })
  } catch {
    console.error("could not clear every chat's pictures, so what is left stays on disk")
  }

  try {
    execSync("pnpm clean:weekly", { stdio: "inherit" })
  } catch {
    console.error("could not finish the weekly cleanup, so what is left stays on disk")
  }

  if (!process.argv.includes("--rust")) return
  if (running("[c]argo |[t]auri dev|[s]rc-tauri/target/")) console.log("skipped Rust build output: cargo, tauri dev or the dev app is running")
  else {
    console.log(`cargo clean, ${size("apps/desktop/src-tauri/target")}`)
    execSync("cargo clean", { cwd: "apps/desktop/src-tauri", stdio: "inherit" })
  }
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
