import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

export type ReviewNoteTargetType = "adventure" | "encounter" | "edge" | "location" | "npc" | "finding"

export type ReviewNote = {
  id: string
  targetType: ReviewNoteTargetType
  targetId: string
  targetLabel: string
  sourcePath?: string
  text: string
  createdAt: string
  resolved?: boolean
}

const REVIEW_DIR = ".d20-review"

function reviewFilePath(settingId: string, planId: string, rootDir = process.cwd()): string {
  const safeSetting = settingId.replace(/[^a-zA-Z0-9_-]/g, "_")
  const safePlan = planId.replace(/[^a-zA-Z0-9_-]/g, "_")
  return join(rootDir, REVIEW_DIR, `${safeSetting}__${safePlan}.json`)
}

export function readReviewNotes(settingId: string, planId: string, rootDir = process.cwd()): ReviewNote[] {
  const file = reviewFilePath(settingId, planId, rootDir)
  if (!existsSync(file)) return []
  try {
    const parsed = JSON.parse(readFileSync(file, "utf8"))
    return Array.isArray(parsed) ? (parsed as ReviewNote[]) : []
  } catch {
    return []
  }
}

export function writeReviewNotes(settingId: string, planId: string, notes: ReviewNote[], rootDir = process.cwd()): ReviewNote[] {
  const dir = join(rootDir, REVIEW_DIR)
  mkdirSync(dir, { recursive: true })
  const file = reviewFilePath(settingId, planId, rootDir)
  writeFileSync(file, `${JSON.stringify(notes, null, 2)}\n`, "utf8")
  return notes
}

export function addReviewNote(
  settingId: string,
  planId: string,
  input: Omit<ReviewNote, "id" | "createdAt" | "resolved">,
  rootDir = process.cwd()
): ReviewNote[] {
  const notes = readReviewNotes(settingId, planId, rootDir)
  const note: ReviewNote = {
    ...input,
    id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
    resolved: false,
  }
  return writeReviewNotes(settingId, planId, [note, ...notes], rootDir)
}

export function toggleReviewNoteResolved(
  settingId: string,
  planId: string,
  noteId: string,
  rootDir = process.cwd()
): ReviewNote[] {
  const notes = readReviewNotes(settingId, planId, rootDir).map((note) =>
    note.id === noteId ? { ...note, resolved: !note.resolved } : note
  )
  return writeReviewNotes(settingId, planId, notes, rootDir)
}

export function deleteReviewNote(
  settingId: string,
  planId: string,
  noteId: string,
  rootDir = process.cwd()
): ReviewNote[] {
  const notes = readReviewNotes(settingId, planId, rootDir).filter((note) => note.id !== noteId)
  return writeReviewNotes(settingId, planId, notes, rootDir)
}

export function formatReviewNotesPrompt(adventureTitle: string, adventureDir: string, notes: ReviewNote[]): string {
  const open = notes.filter((n) => !n.resolved)
  if (open.length === 0) return ""
  const lines = [
    `Update the adventure **${adventureTitle}** (\`${adventureDir}\`) to address these review notes:`,
    "",
  ]
  open.forEach((note, index) => {
    const fileRef = note.sourcePath ? ` (\`${note.sourcePath}\`)` : ""
    lines.push(`${index + 1}. **[${note.targetType}: ${note.targetLabel} — \`${note.targetId}\`]${fileRef}**`)
    lines.push(`   ${note.text.replace(/\n/g, "\n   ")}`)
  })
  lines.push("")
  lines.push("After editing, verify with `pnpm packages:check` and report which files changed.")
  return lines.join("\n")
}
