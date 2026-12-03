"use client"

import { Check, CheckCircle2, ClipboardCopy, Pin, Plus, Trash2, X } from "@d20/ui/pen-icons"
import * as React from "react"
import { Button } from "@d20/ui/button"
import { Textarea } from "@d20/ui/textarea"
import { toast } from "@d20/ui/toast"
import { formatAgentReviewPrompt, type PinNoteTarget, type ReviewNote } from "./types"

export function ReviewNotesDrawer({
  open,
  adventureTitle,
  adventureDir,
  notes,
  draftTarget,
  busy,
  onClose,
  onClearDraftTarget,
  onAddNote,
  onToggleResolved,
  onDeleteNote,
  onJumpToNote,
}: {
  open: boolean
  adventureTitle: string
  adventureDir: string
  notes: ReviewNote[]
  draftTarget: PinNoteTarget | null
  busy: boolean
  onClose: () => void
  onClearDraftTarget: () => void
  onAddNote: (target: PinNoteTarget, text: string) => Promise<void>
  onToggleResolved: (noteId: string) => Promise<void>
  onDeleteNote: (noteId: string) => Promise<void>
  onJumpToNote: (note: ReviewNote) => void
}) {
  const [text, setText] = React.useState("")
  const [filter, setFilter] = React.useState<"open" | "all">("open")
  const [copied, setCopied] = React.useState(false)

  const openNotes = notes.filter((n) => !n.resolved)
  const visible = filter === "open" ? openNotes : notes

  const target: PinNoteTarget = draftTarget ?? {
    targetType: "adventure",
    targetId: adventureDir,
    targetLabel: adventureTitle,
    sourcePath: `${adventureDir}/adventure.md`,
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!text.trim()) return
    await onAddNote(target, text.trim())
    setText("")
  }

  async function copyPrompt() {
    const prompt = formatAgentReviewPrompt(adventureTitle, adventureDir, notes)
    if (!prompt) {
      toast.info("No open review notes to copy.")
      return
    }
    await navigator.clipboard.writeText(prompt)
    setCopied(true)
    toast.success(`Copied ${openNotes.length} open note${openNotes.length === 1 ? "" : "s"} as agent prompt`)
    window.setTimeout(() => setCopied(false), 1800)
  }

  if (!open) return null

  return (
    <aside className="flex h-full w-full max-w-[390px] shrink-0 flex-col border-l border-(--up-line) bg-(--up-bg) text-(--up-text)">
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-(--up-line) bg-(--up-raise) px-4">
        <div className="flex items-center gap-2">
          <Pin className="size-3.5 text-(--up-accent)" />
          <span className="font-sans text-2xs font-semibold uppercase tracking-[0.08em] text-(--up-strong)">
            Review Notes
          </span>
          <span className="up-tag">{openNotes.length} open</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close review notes"
          className="grid size-7 place-items-center rounded border border-transparent text-(--up-muted) hover:border-(--up-line) hover:text-(--up-strong)"
        >
          <X className="size-4" />
        </button>
      </div>

      <div className="border-b border-(--up-line) bg-(--up-raise)/60 p-4">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="font-sans text-2xs font-semibold uppercase tracking-[0.08em] text-(--up-muted)">
              Pinning to {target.targetType}
            </div>
            <div className="truncate font-serif text-sm font-semibold text-(--up-strong)">
              {target.targetLabel}
            </div>
          </div>
          {draftTarget && (
            <button
              type="button"
              onClick={onClearDraftTarget}
              className="font-sans text-2xs uppercase tracking-[0.08em] text-(--up-muted) underline hover:text-(--up-strong)"
            >
              Reset
            </button>
          )}
        </div>
        <form onSubmit={handleSubmit} className="space-y-2">
          <Textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Write feedback for the agent (e.g. add a non-combat way past the sentry, fix missing staging)..."
            rows={3}
            disabled={busy}
            plain
            className="up-field !min-h-20 resize-none !text-sm !leading-5"
          />
          <div className="flex items-center gap-2">
            <Button
              type="submit"
              variant="plain"
              disabled={busy || !text.trim()}
              className="up-btn is-primary is-xs flex-1"
            >
              <Plus className="size-3.5" />
              Pin Note
            </Button>
            <Button
              type="button"
              variant="plain"
              disabled={openNotes.length === 0}
              onClick={copyPrompt}
              className="up-btn is-xs"
            >
              {copied ? <Check className="size-3.5" /> : <ClipboardCopy className="size-3.5" />}
              Copy Agent Prompt
            </Button>
          </div>
        </form>
      </div>

      <div className="flex shrink-0 items-center justify-between border-b border-(--up-line) px-4 py-2">
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => setFilter("open")}
            className={`up-pill cursor-pointer ${filter === "open" ? "is-accent" : ""}`}
          >
            Open ({openNotes.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter("all")}
            className={`up-pill cursor-pointer ${filter === "all" ? "is-accent" : ""}`}
          >
            All ({notes.length})
          </button>
        </div>
        <span className="font-mono text-[10px] text-(--up-faint)">.d20-review/</span>
      </div>

      <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-4">
        {visible.length === 0 ? (
          <div className="rounded border border-dashed border-(--up-line) p-4 text-center text-xs leading-5 text-(--up-muted)">
            {filter === "open"
              ? "No open review notes. Click Pin Note on any encounter, transition, location, NPC, or finding to queue feedback for your agent."
              : "No review notes yet."}
          </div>
        ) : (
          visible.map((note) => (
            <div
              key={note.id}
              className={`rounded-md border p-3 transition-colors ${
                note.resolved
                  ? "border-(--up-line)/60 bg-(--up-bg) opacity-65"
                  : "border-(--up-line) bg-(--up-raise)"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onJumpToNote(note)}
                  className="min-w-0 text-left hover:underline"
                >
                  <div className="flex items-center gap-1.5">
                    <span className="up-tag">{note.targetType}</span>
                    <span className="truncate font-serif text-sm font-semibold text-(--up-strong)">
                      {note.targetLabel}
                    </span>
                  </div>
                  {note.sourcePath && (
                    <div className="mt-0.5 truncate font-mono text-[10px] text-(--up-faint)">
                      {note.sourcePath}
                    </div>
                  )}
                </button>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onToggleResolved(note.id)}
                    title={note.resolved ? "Reopen note" : "Mark resolved"}
                    className={`grid size-6 place-items-center rounded border border-(--up-line) ${
                      note.resolved ? "bg-(--up-accent) text-(--up-on-accent)" : "text-(--up-muted) hover:text-(--up-strong)"
                    }`}
                  >
                    <CheckCircle2 className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onDeleteNote(note.id)}
                    title="Delete note"
                    className="grid size-6 place-items-center rounded border border-(--up-line) text-(--up-muted) hover:text-red-500"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </div>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-5 text-(--up-text)">{note.text}</p>
            </div>
          ))
        )}
      </div>
    </aside>
  )
}
