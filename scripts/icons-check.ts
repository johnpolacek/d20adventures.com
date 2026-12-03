// Fails when /ui's Icon Set (app/ui/showcase.tsx) misses an icon a page draws, lists one no page draws any more, or
// says the wrong place it is used. Icons come from the pen's set (packages/ui/src/pen-icons.tsx, written by
// `pnpm icons:draw`), Heroicons, and our own drawn sets in packages/ui. It also fails when a page takes an icon
// straight from Lucide, or when the pen's set no longer matches what pages import.
import { execSync } from "node:child_process"
import { readFileSync } from "node:fs"

type Where = "Site" | "App" | "Shared" | "Bench" | "Dev"
const ORDER: Where[] = ["Site", "App", "Shared", "Bench", "Dev"]
const SHOWCASE = "app/ui/showcase.tsx"
const PEN = "packages/ui/src/pen-icons.tsx"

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

// Which module an import names, if it is one that holds icons. A name from the pen's set or Heroicons may end in `Icon`.
function source(from: string, file: string): { kind: "pen" | "drawn"; strip: boolean } | null {
  if (from === "@d20/ui/pen-icons") return { kind: "pen", strip: true }
  if (from.startsWith("@heroicons/")) return { kind: "drawn", strip: true }
  if (Object.values(OWN).includes(from as never)) return { kind: "drawn", strip: false }
  if (from.startsWith(".")) {
    const dir = file.split("/").slice(0, -1)
    for (const part of from.split("/")) part === ".." ? dir.pop() : part !== "." && dir.push(part)
    if (`${dir.join("/")}.tsx` === PEN) return { kind: "pen", strip: true }
    if (`${dir.join("/")}.tsx` in OWN) return { kind: "drawn", strip: false }
  }
  return null
}

const problems: string[] = []
const used = { pen: new Map<string, Set<Where>>(), drawn: new Map<string, Set<Where>>() }
const files = execSync("git ls-files -- '*.ts' '*.tsx'", { encoding: "utf8" }).split("\n").filter(Boolean)
for (const file of files) {
  const place = where(file)
  if (!place || file === PEN) continue
  let text: string
  try {
    text = readFileSync(file, "utf8")
  } catch {
    continue // deleted in the working tree
  }
  for (const m of text.matchAll(/import\s*\{([^}]*)\}\s*from\s*"([^"]+)"/g)) {
    if (m[2] === "lucide-react" && !file.startsWith("scripts/")) problems.push(`${file} imports lucide-react: take the icon from @d20/ui/pen-icons and run pnpm icons:draw`)
    const src = source(m[2], file)
    if (!src) continue
    for (const raw of m[1].split(",")) {
      const name = raw.trim().split(/\s+as\s+/)[0]
      if (!name || name.startsWith("type ")) continue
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

// The pen's set holds a drawing for each icon pages import, and no others.
const drawn = new Set([...readFileSync(PEN, "utf8").matchAll(/export const (\w+) = \/\*/g)].map((m) => m[1]))
const missing = [...used.pen.keys()].filter((name) => !drawn.has(name))
const spare = [...drawn].filter((name) => !used.pen.has(name))
if (missing.length || spare.length) problems.push(`${PEN} is out of date (${[...missing.map((n) => `no ${n}`), ...spare.map((n) => `${n} unused`)].join(", ")}): run pnpm icons:draw`)

// What the showcase lists: `{ name: "X", ... where: [...] }` inside each list.
function listed(list: string) {
  const text = readFileSync(SHOWCASE, "utf8")
  const start = text.indexOf(`const ${list}`)
  const body = text.slice(start, text.indexOf("\n]\n", start))
  return new Map([...body.matchAll(/\{ name: "(\w+)".*?where: \[([^\]]*)\]/g)].map((m) => [m[1], new Set(m[2].match(/\w+/g) ?? [])]))
}

for (const [kind, list] of [["pen", "penIcons"], ["drawn", "drawnIcons"]] as const) {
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
console.log(`icons: ${used.pen.size} drawn by the pen and ${used.drawn.size} by hand, all on /ui`)
