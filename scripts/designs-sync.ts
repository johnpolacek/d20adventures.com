// Copies the design explorations in lab/*-designs to public/designs/<slug>, where the site serves them as static
// files and /designs (app/designs) links them. A lab page is written to be opened from disk, so it reaches the site's
// pictures as ../../public/...; the copy names them from the site's root instead, where a deploy serves them itself or
// from the bucket (next.config.ts rewrites /stage and /images). Each copied page asks to be left out of search, since
// many repeat a post word for word.
//
//   pnpm designs:sync     # write public/designs from lab/*-designs
//   pnpm designs:check    # fail when the copy is stale, or app/designs/catalog.ts and the folders disagree

import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { dirname, extname, join, relative } from "node:path"
import { EXPLORATIONS } from "../app/designs/catalog"

const LAB = "lab"
const OUT = "public/designs"
const SUFFIX = "-designs"
const TEXT = new Set([".html", ".css", ".js"])
const check = process.argv.includes("--check")
const faults: string[] = []

// What a lab page names that the site keeps elsewhere, or no longer keeps.
const MOVED: [from: string, to: string][] = [
  ["../../apps/desktop/src-tauri/icons/icon.png", "/images/app-icon.png"],
  ["../../public/images/favicon.svg", "/images/favicon.png"],
  ["http://localhost:3000", "https://d20adventures.com"],
]

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : e.name.startsWith(".") ? [] : [join(dir, e.name)]))
    .sort()
}

/** A lab page's text as the site serves it. */
function published(text: string, file: string): string {
  for (const [from, to] of MOVED) text = text.replaceAll(from, to)
  text = text.replaceAll("../../public/", "/")
  if (text.includes("../../")) faults.push(`${file}: still reaches outside its folder with ../../`)
  // Every picture named from the site's root must be one the site has.
  for (const [, path] of text.matchAll(/["'(](\/(?:images|stage)\/[^"')\s?#]+)/g)) {
    if (!existsSync(join("public", path))) faults.push(`${file}: ${path} is not in public/`)
  }
  if (extname(file) === ".html") {
    if (!/<head[^>]*>/i.test(text)) faults.push(`${file}: no <head> to mark noindex in`)
    text = text.replace(/<head[^>]*>/i, (head) => `${head}\n<meta name="robots" content="noindex">`)
  }
  return text
}

const folders = readdirSync(LAB, { withFileTypes: true })
  .filter((e) => e.isDirectory() && e.name.endsWith(SUFFIX))
  .map((e) => e.name.slice(0, -SUFFIX.length))
  .sort()

// The catalog and the folders name the same explorations, and every file the catalog names is there.
for (const slug of folders) if (!EXPLORATIONS.some((x) => x.slug === slug)) faults.push(`${LAB}/${slug}${SUFFIX} has no entry in app/designs/catalog.ts`)
for (const x of EXPLORATIONS) {
  const dir = join(LAB, `${x.slug}${SUFFIX}`)
  if (!folders.includes(x.slug)) {
    faults.push(`app/designs/catalog.ts names ${x.slug}, and ${dir} is not there`)
    continue
  }
  const named = [x.overview, "preview.jpg", ...(x.pages ?? []).flatMap((p) => (p.thumb ? [p.file, p.thumb] : [p.file]))]
  for (const file of named) if (!existsSync(join(dir, file))) faults.push(`${dir}/${file} is named in app/designs/catalog.ts and is not there`)
  const pages = walk(dir).filter((f) => extname(f) === ".html").map((f) => relative(dir, f))
  for (const page of pages) if (page !== x.overview && !x.pages?.some((p) => p.file === page)) faults.push(`${dir}/${page} is not listed in app/designs/catalog.ts`)
}

// What public/designs should hold.
const want = new Map<string, Buffer>()
for (const slug of folders) {
  const dir = join(LAB, `${slug}${SUFFIX}`)
  for (const file of walk(dir)) {
    const raw = readFileSync(file)
    want.set(join(OUT, slug, relative(dir, file)), TEXT.has(extname(file)) ? Buffer.from(published(raw.toString("utf8"), file)) : raw)
  }
}

if (check) {
  const have = existsSync(OUT) ? walk(OUT) : []
  for (const [path, body] of want) {
    if (!existsSync(path)) faults.push(`${path} is missing`)
    else if (!readFileSync(path).equals(body)) faults.push(`${path} differs from its lab page`)
  }
  for (const path of have) if (!want.has(path)) faults.push(`${path} has no lab page`)
} else if (faults.length === 0) {
  rmSync(OUT, { recursive: true, force: true })
  for (const [path, body] of want) {
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, body)
  }
}

if (faults.length > 0) {
  console.error(`designs: ${faults.length} issue(s) found${check ? ". Run pnpm designs:sync after changing lab/*-designs" : ""}:\n  - ${faults.join("\n  - ")}`)
  process.exit(1)
}
console.log(`designs: ${check ? "ok" : `wrote ${want.size} files to ${OUT}`} (${folders.length} explorations)`)
