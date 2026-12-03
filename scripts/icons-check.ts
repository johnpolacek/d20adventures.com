// Fails when /ui's Icon Set (app/ui/showcase.tsx) misses an icon a page draws, lists one no page draws any more, or
// says the wrong place it is used. Icons come from Lucide, Heroicons, and our own drawn sets in packages/ui.
import { execSync } from "node:child_process"
import { readFileSync } from "node:fs"

type Where = "Site" | "App" | "Shared" | "Bench" | "Dev"
const ORDER: Where[] = ["Site", "App", "Shared", "Bench", "Dev"]
const SHOWCASE = "app/ui/showcase.tsx"

// Our own icon modules: every export is an icon and must be listed, used or not.
const OWN = {
  "packages/ui/src/ledger/marks.tsx": "@d20/ui/ledger/marks",
  "packages/ui/src/ledger/ink.tsx": "@d20/ui/ledger/ink",
  "packages/ui/src/icons.tsx": "@d20/ui/icons",
} as const

function where(file: string): Where | null {
  if (file.startsWith("app/ui/")) return null
  if (file.startsWith("apps/desktop/")) return "App"
  if (file.startsWith("apps/bench/")) return "Bench"
  if (file.startsWith("packages/")) return "Shared"
  if (file.startsWith("app/dev/") || file.startsWith("lab/")) return "Dev"
  return "Site"
}

// Which module an import names, if it is one that holds icons.
function source(from: string, file: string): { kind: "lucide" | "drawn"; strip: boolean } | null {
  if (from === "lucide-react") return { kind: "lucide", strip: true }
  if (from.startsWith("@heroicons/")) return { kind: "drawn", strip: true }
  if (Object.values(OWN).includes(from as never)) return { kind: "drawn", strip: false }
  if (from.startsWith(".")) {
    const dir = file.split("/").slice(0, -1)
    for (const part of from.split("/")) part === ".." ? dir.pop() : part !== "." && dir.push(part)
    if (`${dir.join("/")}.tsx` in OWN) return { kind: "drawn", strip: false }
  }
  return null
}

const used = { lucide: new Map<string, Set<Where>>(), drawn: new Map<string, Set<Where>>() }
const files = execSync("git ls-files -- '*.ts' '*.tsx'", { encoding: "utf8" }).split("\n").filter(Boolean)
for (const file of files) {
  const place = where(file)
  if (!place) continue
  let text: string
  try {
    text = readFileSync(file, "utf8")
  } catch {
    continue // deleted in the working tree
  }
  for (const m of text.matchAll(/import\s*\{([^}]*)\}\s*from\s*"([^"]+)"/g)) {
    const src = source(m[2], file)
    if (!src) continue
    for (const raw of m[1].split(",")) {
      const name = raw.trim().split(/\s+as\s+/)[0]
      if (!name || name.startsWith("type ") || /^Lucide/.test(name)) continue
      const key = src.strip ? name.replace(/Icon$/, "") : name
      const map = used[src.kind]
      if (!map.has(key)) map.set(key, new Set())
      map.get(key)!.add(place)
    }
  }
}
for (const file of Object.keys(OWN)) {
  for (const m of readFileSync(file, "utf8").matchAll(/export (?:const|function) (\w+)/g)) if (!used.drawn.has(m[1])) used.drawn.set(m[1], new Set())
}

// What the showcase lists: `{ name: "X", ... where: [...] }` inside each list.
function listed(list: string) {
  const text = readFileSync(SHOWCASE, "utf8")
  const start = text.indexOf(`const ${list}`)
  const body = text.slice(start, text.indexOf("\n]\n", start))
  return new Map([...body.matchAll(/\{ name: "(\w+)".*?where: \[([^\]]*)\]/g)].map((m) => [m[1], new Set(m[2].match(/\w+/g) ?? [])]))
}

const problems: string[] = []
for (const [kind, list] of [["lucide", "lucideIcons"], ["drawn", "drawnIcons"]] as const) {
  const shown = listed(list)
  const actual = used[kind]
  for (const [name, places] of actual) {
    const want = ORDER.filter((w) => places.has(w))
    const have = shown.get(name)
    if (!have) problems.push(`${list} is missing ${name} (${want.join(", ") || "unused"})`)
    else if (want.join() !== ORDER.filter((w) => have.has(w)).join()) problems.push(`${list}: ${name} should say ${want.join(", ") || "nothing"}`)
  }
  for (const name of shown.keys()) if (!actual.has(name)) problems.push(`${list} lists ${name}, which no page draws`)
}

if (problems.length) {
  console.error(`/ui's Icon Set is out of date (${SHOWCASE}):\n  ${problems.join("\n  ")}`)
  process.exit(1)
}
console.log(`icons: ${used.lucide.size} Lucide and ${used.drawn.size} drawn, all on /ui`)
