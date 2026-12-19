// Next can build successfully even when a tracing exclusion breaks every cold start.
// Check Vercel's packaged files before promotion. Local builds produce only route traces.
import { existsSync, globSync, readFileSync } from "node:fs"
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
  checked++
}
if (!checked) throw new Error(`No Next.js runtime manifests checked under ${pattern}`)
console.log(`Verified ${dependencies.length} Next.js startup files across ${checked} ${packaged ? "Vercel functions" : "route traces"}.`)
