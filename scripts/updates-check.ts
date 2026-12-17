// Fails when any /updates post has a missing or overly long frontmatter `description`.
// The title-page engraving leaves open center room for two balanced lines (~100-145 chars, hard max 155).
import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"

const UPDATES_DIR = path.join(process.cwd(), "content/updates")
const FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---/
const MAX_DESCRIPTION_CHARS = 155

const files = readdirSync(UPDATES_DIR)
  .filter((file) => file.endsWith(".md"))
  .sort()

const problems: string[] = []
let longest = 0

for (const file of files) {
  const text = readFileSync(path.join(UPDATES_DIR, file), "utf8")
  const match = text.match(FRONTMATTER_RE)
  if (!match) {
    problems.push(`content/updates/${file}: missing frontmatter`)
    continue
  }
  const descLine = match[1].split(/\r?\n/).find((line) => /^description:\s*/.test(line))
  const description = descLine ? descLine.replace(/^description:\s*/, "").trim().replace(/^["']|["']$/g, "") : ""
  if (!description) {
    problems.push(`content/updates/${file}: missing frontmatter description`)
    continue
  }
  if (description.length > longest) longest = description.length
  if (description.length > MAX_DESCRIPTION_CHARS) {
    problems.push(
      `content/updates/${file}: description is ${description.length} chars (max ${MAX_DESCRIPTION_CHARS}; target 100-145 chars so it fits cleanly in two lines inside the title engraving)`,
    )
  }
}

if (problems.length) {
  console.error(`Update header intros exceed ${MAX_DESCRIPTION_CHARS} chars:\n  ${problems.join("\n  ")}`)
  process.exit(1)
}

console.log(`updates: ${files.length} posts checked, longest description ${longest}/${MAX_DESCRIPTION_CHARS} chars`)
