import type { ReviewNote, ReviewNoteTargetType } from "@/lib/wiki-adventures/review-notes"
import type {
  StudioAdventureModel,
  StudioCastMember,
  StudioEncounterDetail,
  StudioGraphEdge,
  StudioGraphNode,
  StudioHealthFinding,
  StudioLocationRecord,
} from "@/lib/wiki-adventures/studio-loader"

export type {
  ReviewNote,
  ReviewNoteTargetType,
  StudioAdventureModel,
  StudioCastMember,
  StudioEncounterDetail,
  StudioGraphEdge,
  StudioGraphNode,
  StudioHealthFinding,
  StudioLocationRecord,
}

export type StudioTab = "graph" | "scene" | "locations" | "cast" | "health"

export type PinNoteTarget = {
  targetType: ReviewNoteTargetType
  targetId: string
  targetLabel: string
  sourcePath?: string
}

export function formatAgentReviewPrompt(adventureTitle: string, adventureDir: string, notes: ReviewNote[]): string {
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
