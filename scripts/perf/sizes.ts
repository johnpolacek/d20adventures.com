import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { gzipSync } from "node:zlib"
import { build, type Plugin } from "esbuild"
import { measurePrompts, type PromptKind, readPacks } from "./prompts"

// What the game sends, counted and not timed, so it comes out the same on any computer: the play page's first download,
// the files each encounter needs before it shows, and the game master's instructions in each. CI runs this on a push.

const ROOT = join(import.meta.dirname, "../..")
const RESOURCES = join(ROOT, "apps/desktop/src-tauri/resources")

export type EncounterSize = { megabytes?: number } & Partial<Record<PromptKind, number>>
export type Sizes = { download: Record<string, number>; encounters: Record<string, EncounterSize> }

const PAGES = { hosted: "components/hosted/hosted-play.tsx", demo: "components/site/site-play.tsx" }

// Next.js sends a stub in place of a server action, so its code is not in the download.
const serverActions: Plugin = {
  name: "server-actions",
  setup(b) {
    b.onLoad({ filter: /\.tsx?$/ }, ({ path }) => {
      if (path.includes("node_modules")) return
      const text = readFileSync(path, "utf8")
      if (!/^\s*(\/\/[^\n]*\n\s*)*["']use server["']/.test(text)) return
      const names = [...text.matchAll(/export (?:async function|const) (\w+)/g)].map((m) => m[1])
      return { contents: names.map((n) => `export const ${n} = async () => {}`).join("\n"), loader: "js" }
    })
  },
}

/** Each play page's own code as it first loads, in KB as sent. React, Next.js, Clerk and Convex are left out. */
async function downloads(): Promise<Record<string, number>> {
  const asset = Object.fromEntries([".png", ".jpg", ".webp", ".svg", ".css", ".woff2", ".glb", ".mp3"].map((ext) => [ext, "empty" as const]))
  const { metafile, outputFiles } = await build({
    absWorkingDir: ROOT,
    entryPoints: PAGES,
    bundle: true,
    splitting: true,
    format: "esm",
    platform: "browser",
    jsx: "automatic",
    minify: true,
    write: false,
    metafile: true,
    outdir: "perf",
    tsconfig: "tsconfig.json",
    logLevel: "error",
    define: { "process.env.NODE_ENV": '"production"' },
    loader: asset,
    external: ["next/*", "react", "react-dom", "@clerk/*", "convex/*", "node:*", "fs", "path", "crypto"],
    plugins: [serverActions],
  })
  const sent = new Map(outputFiles.map((f) => [f.path.split(/[\\/]/).pop()!, gzipSync(f.contents).length]))
  const sizes: Record<string, number> = {}
  for (const [name, entry] of Object.entries(PAGES)) {
    // What the page imports at once, and what those import. Code it asks for later is not in the first download.
    const seen = new Set([Object.keys(metafile.outputs).find((out) => metafile.outputs[out].entryPoint === entry)!])
    for (const out of seen) for (const i of metafile.outputs[out].imports) if (i.kind === "import-statement" && metafile.outputs[i.path]) seen.add(i.path)
    sizes[name] = Math.round([...seen].reduce((sum, out) => sum + sent.get(out.split("/").pop()!)!, 0) / 1024)
  }
  return sizes
}

/** The files each encounter needs before it shows, in MB, from the packages `prepare:runtime` builds. */
function sceneFiles(): Record<string, number> {
  const out: Record<string, number> = {}
  const folder = join(RESOURCES, "adventures")
  for (const adventure of readdirSync(folder)) {
    const file = join(folder, adventure, "package.json")
    if (!existsSync(file)) continue
    const p = JSON.parse(readFileSync(file, "utf8")) as { needs: Record<string, string[]> } & Record<"files" | "figureFiles" | "propFiles", Record<string, { bytes: number }>>
    const bytes = (path: string) => (p.files[path] ?? p.figureFiles[path] ?? p.propFiles[path])?.bytes ?? 0
    for (const [encounter, needs] of Object.entries(p.needs)) out[`${adventure}/${encounter}`] = Math.round(needs.reduce((sum, path) => sum + bytes(path), 0) / 1e5) / 10
  }
  return out
}

export async function measureSizes(): Promise<Sizes> {
  if (!existsSync(join(RESOURCES, "packs.json"))) throw new Error("The adventures are not built yet. Run pnpm --filter @d20/desktop prepare:runtime first.")
  const [download, prompts] = await Promise.all([downloads(), measurePrompts(readPacks(RESOURCES))])
  const files = sceneFiles()
  const encounters = Object.fromEntries(Object.entries(prompts).map(([key, row]) => [key, { ...(files[key] === undefined ? {} : { megabytes: files[key] }), ...row }]))
  return { download, encounters }
}
