// Next can build successfully even when a tracing exclusion breaks every cold start.
// Check Vercel's packaged files before promotion. Local builds produce only route traces.
// Also fail when a function's files grow past a ceiling. A read of a dynamic path can pull the whole repo into every
// function, which once grew one deploy's functions to 9.4 GB of billed storage. They are 59 MB without it.
import { execFileSync } from "node:child_process"
import { existsSync, globSync, readFileSync, statSync } from "node:fs"
import { createRequire } from "node:module"
import { dirname, relative, resolve } from "node:path"

process.env.NODE_ENV = "production"
const require = createRequire(import.meta.url)
const before = new Set(Object.keys(require.cache))
const bootstrap = require.resolve("next/dist/build/adapter/setup-node-env.external")
require(bootstrap)
const dependencies = Object.keys(require.cache)
  .filter((file) => !before.has(file) && file !== bootstrap)
  .map((file) => relative(process.cwd(), file))
if (!dependencies.length) throw new Error("Could not identify Next.js startup dependencies")

const functions = ".next/output/functions"
const packaged = process.env.VERCEL === "1" || existsSync(functions)
// The adapter copies the startup script to the location its launcher requires.
if (packaged) {
  const next = dirname(require.resolve("next/package.json"))
  dependencies.push(relative(process.cwd(), resolve(next, "setup-node-env.js")))
}
const pattern = packaged ? `${functions}/**/.vc-config.json` : ".next/server/app/**/*.nft.json"
// Uncompressed. The largest route is about 60 MB, which Vercel stores as about 25 MB.
const MAX_MB = 100
// A local trace also lists files git ignores, such as test-results, which a deploy never carries.
const tracked = packaged ? null : new Set(execFileSync("git", ["ls-files", "-z"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).split("\0"))
const deployed = (file) => !tracked || tracked.has(file) || file.startsWith(".next/") || file.includes("node_modules/")
const sizes = new Map()
const sizeOf = (file) => {
  if (!sizes.has(file)) {
    const stat = statSync(file, { throwIfNoEntry: false })
    sizes.set(file, stat?.isFile() ? stat.size : 0)
  }
  return sizes.get(file)
}
const megabytes = (bytes) => (bytes / 1e6).toFixed(1)
let largest = { path: "", bytes: 0 }
let checked = 0
for (const path of globSync(pattern)) {
  const manifest = JSON.parse(readFileSync(path, "utf8"))
  if (packaged && manifest.launcherType !== "Nodejs") continue
  const files = packaged
    ? new Set(Object.keys(manifest.filePathMap))
    : new Set(manifest.files.map((file) => relative(process.cwd(), resolve(dirname(path), file))))
  const missing = dependencies.filter((file) => !files.has(file))
  if (missing.length) {
    throw new Error(
      `${path} is missing ${missing.length} Next.js startup file(s), including ${missing[0]}. Check outputFileTracingExcludes in next.config.ts.`
    )
  }
  const sources = packaged ? new Set(Object.values(manifest.filePathMap)) : files
  const carried = [...sources].filter(deployed)
  const bytes = carried.reduce((sum, file) => sum + sizeOf(file), 0)
  if (bytes > MAX_MB * 1e6) {
    const top = carried.sort((a, b) => sizeOf(b) - sizeOf(a)).slice(0, 5)
    throw new Error(
      `${path} carries ${megabytes(bytes)} MB of files, over the ${MAX_MB} MB ceiling. Leave out what it does not need with outputFileTracingExcludes in next.config.ts. Largest:\n${top.map((file) => `  ${megabytes(sizeOf(file))} MB ${file}`).join("\n")}`
    )
  }
  if (bytes > largest.bytes) largest = { path, bytes }
  checked++
}
if (!checked) throw new Error(`No Next.js runtime manifests checked under ${pattern}`)
console.log(`Verified ${dependencies.length} Next.js startup files across ${checked} ${packaged ? "Vercel functions" : "route traces"}.`)
console.log(`Largest function carries ${megabytes(largest.bytes)} MB of files, under the ${MAX_MB} MB ceiling: ${largest.path}`)
