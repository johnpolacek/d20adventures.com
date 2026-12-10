import { type KnownLore, LORE_CATEGORIES, type LoreBlock, type LoreCategory, type LoreInline } from "../story/journal"

// The setting's lore book, cut from its lore files (content/settings/<setting>/lore/*.md) into the entries the player's
// journal indexes. Public text written for players, parsed at compile time. A file's category is its front matter
// `category`, or else its file name (history.md, faith.md, factions.md).
//
// The grain: each `## ` section is an entry. A section whose bullets each open with a bold name ("- **House Valtor:**
// ...") gives an entry for each named bullet instead, grouped under the section's heading, and keeps its own lead
// paragraphs, if it has any, as an entry of its own.

export type LoreFile = { path: string; frontmatter: Record<string, unknown>; body: string }

const slug = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")

/** A line of lore markdown as reading text: `**names**` in bold, the rest plain. */
export function loreInline(text: string): LoreInline[] {
  const out: LoreInline[] = []
  const parts = text.split(/\*\*(.+?)\*\*/g)
  parts.forEach((part, i) => {
    if (!part) return
    if (i % 2 === 1) out.push({ bold: part })
    else out.push(part.replace(/\*(.+?)\*/g, "$1"))
  })
  return out
}

type Section = { heading: string; blocks: LoreBlock[]; named: { name: string; text: LoreInline[] }[] }

function sections(body: string): Section[] {
  const out: Section[] = []
  let current: Section | null = null
  let paragraph: string[] = []
  let list: LoreInline[][] = []
  const flushParagraph = () => {
    if (current && paragraph.length) current.blocks.push({ kind: "paragraph", text: loreInline(paragraph.join(" ")) })
    paragraph = []
  }
  const flushList = () => {
    if (current && list.length) current.blocks.push({ kind: "list", items: list })
    list = []
  }
  for (const raw of body.split("\n")) {
    const line = raw.trim()
    const heading = line.match(/^##\s+(.+)$/)
    if (heading) {
      flushParagraph()
      flushList()
      current = { heading: heading[1].trim(), blocks: [], named: [] }
      out.push(current)
      continue
    }
    if (!current) continue
    if (!line) {
      flushParagraph()
      flushList()
      continue
    }
    const bullet = line.match(/^[-*]\s+(.+)$/)
    if (bullet) {
      flushParagraph()
      const named = bullet[1].match(/^\*\*(.+?):?\*\*:?\s*(.*)$/)
      if (named) current.named.push({ name: named[1].replace(/:$/, "").trim(), text: loreInline(named[2]) })
      else list.push(loreInline(bullet[1]))
      continue
    }
    flushList()
    paragraph.push(line)
  }
  flushParagraph()
  flushList()
  return out
}

function categoryOf(file: LoreFile): LoreCategory | null {
  const named = typeof file.frontmatter.category === "string" ? file.frontmatter.category : (file.path.split("/").pop() ?? "").replace(/\.md$/, "")
  return (LORE_CATEGORIES as readonly string[]).includes(named) ? (named as LoreCategory) : null
}

/** The lore book's entries, in the order the files and their sections give them. */
export function parseLore(files: readonly LoreFile[]): KnownLore[] {
  const order = (f: LoreFile) => LORE_CATEGORIES.indexOf(categoryOf(f) as LoreCategory)
  const entries: KnownLore[] = []
  for (const file of [...files].filter((f) => categoryOf(f)).sort((a, b) => order(a) - order(b))) {
    const category = categoryOf(file) as LoreCategory
    for (const section of sections(file.body)) {
      if (section.blocks.length) {
        entries.push({
          id: `${category}:${slug(section.heading)}`,
          category,
          title: section.heading,
          body: section.blocks,
        })
      }
      for (const item of section.named) {
        entries.push({
          id: `${category}:${slug(item.name)}`,
          category,
          title: item.name,
          group: section.heading,
          body: [{ kind: "paragraph", text: item.text }],
        })
      }
    }
  }
  return entries
}
