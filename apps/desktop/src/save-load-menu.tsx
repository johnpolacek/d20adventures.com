import { difficultyDisplayLabel, difficultyOf, difficultyProfile, isSingleSaveLocked } from "@d20/gm-core/sheet/difficulty"
import { Button } from "@d20/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@d20/ui/dialog"
import { Input } from "@d20/ui/input"
import { Lock, RotateCcw, Save as SaveIcon, ShieldAlert, Trash2 } from "@d20/ui/pen-icons"
import { siteLabel } from "@d20/ui/site"
import { Tip } from "@d20/ui/tooltip"
import { useState } from "react"
import { cn } from "@/lib/utils"
import type { CheckpointSummary, Save } from "../runtime/store"

const formatTimestamp = (ms: number) =>
  new Date(ms).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })

/**
 * In-game Save / Load & Turn Rewind control for local adventures.
 * - On Story, Balanced, Tactician, or Dishonoured runs: lets the player save named checkpoints
 *   ("Save before risky choice"), load a checkpoint with confirmation, rewind to an earlier turn,
 *   or delete a manual slot.
 * - On active Honour Mode runs: displays a clear "Single Save Active" indicator and locks manual
 *   save slots and turn rewind.
 */
export function SaveLoadMenu(props: {
  save: Save
  checkpoints: CheckpointSummary[]
  busy: boolean
  onSaveCheckpoint: (label?: string) => Promise<boolean>
  onLoadCheckpoint: (id: string) => Promise<boolean>
  onRewindToTurn: (turnId: string) => Promise<boolean>
  onDeleteCheckpoint: (id: string) => Promise<boolean>
}) {
  const [open, setOpen] = useState(false)
  const [label, setLabel] = useState("")
  const [confirmLoadId, setConfirmLoadId] = useState<string | null>(null)
  const [confirmRewindId, setConfirmRewindId] = useState<string | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [pendingAction, setPendingAction] = useState<string | null>(null)

  const difficulty = difficultyOf(props.save.difficulty ?? props.save.adventure.difficulty)
  const honour = props.save.honour ?? props.save.adventure.honour
  const locked = isSingleSaveLocked(difficulty, honour)
  const dishonoured = difficulty === "honour" && Boolean(honour?.failed)
  const modeLabel = difficultyDisplayLabel(difficulty, honour)
  const profile = difficultyProfile(difficulty)
  const currentTurn = props.save.turns.find((t) => t._id === props.save.adventure.currentTurnId)
  const earlierTurns = props.save.turns
    .filter((t) => t._id !== props.save.adventure.currentTurnId)
    .slice()
    .reverse()

  const resetConfirmations = () => {
    setConfirmLoadId(null)
    setConfirmRewindId(null)
    setConfirmDeleteId(null)
  }

  const handleOpenChange = (next: boolean) => {
    setOpen(next)
    if (!next) resetConfirmations()
  }

  const handleSave = async () => {
    setPendingAction("save")
    try {
      const ok = await props.onSaveCheckpoint(label.trim() || undefined)
      if (ok) setLabel("")
    } finally {
      setPendingAction(null)
    }
  }

  const handleLoad = async (id: string) => {
    setPendingAction(`load:${id}`)
    try {
      const ok = await props.onLoadCheckpoint(id)
      if (ok) {
        resetConfirmations()
        setOpen(false)
      }
    } finally {
      setPendingAction(null)
    }
  }

  const handleRewind = async (turnId: string) => {
    setPendingAction(`rewind:${turnId}`)
    try {
      const ok = await props.onRewindToTurn(turnId)
      if (ok) {
        resetConfirmations()
        setOpen(false)
      }
    } finally {
      setPendingAction(null)
    }
  }

  const handleDelete = async (id: string) => {
    setPendingAction(`delete:${id}`)
    try {
      await props.onDeleteCheckpoint(id)
      setConfirmDeleteId(null)
    } finally {
      setPendingAction(null)
    }
  }

  const disabled = props.busy || pendingAction !== null

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <Tip label={locked ? "Honour Mode · Single Save Active" : "Save / Load Checkpoints"}>
        <DialogTrigger
          aria-label={locked ? "Honour Mode single save status" : "Save or load checkpoints"}
          className={cn(
            "inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-xs font-medium drop-shadow-[0_1px_6px_#000] transition-[opacity,scale,color] duration-150 ease-snap active:scale-95",
            locked ? "text-accent-300 opacity-95 hover:opacity-100" : "text-white opacity-85 hover:opacity-100"
          )}
        >
          {locked ? <Lock aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} /> : <SaveIcon aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />}
          <span className="font-mono text-3xs uppercase tracking-label">{locked ? "Honour" : "Saves"}</span>
        </DialogTrigger>
      </Tip>
      <DialogContent className="max-h-[82vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <div className="flex items-center justify-between gap-3 pr-6">
            <DialogTitle>{locked ? "Honour Mode" : "Save & Load"}</DialogTitle>
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-3xs uppercase tracking-label",
                locked
                  ? "border-accent-400/50 bg-accent-500/15 text-accent-300"
                  : dishonoured
                    ? "border-amber-500/40 bg-amber-950/50 text-amber-200"
                    : "border-white/15 bg-white/5 text-white/75"
              )}
            >
              {locked && <Lock aria-hidden="true" className="h-3 w-3" />}
              {modeLabel}
            </span>
          </div>
          <DialogDescription>
            {currentTurn ? `${currentTurn.title} · Turn ${currentTurn.order}` : props.save.adventure.title}
          </DialogDescription>
        </DialogHeader>

        {locked ? (
          <div className="space-y-4">
            <div className="rounded-md border border-accent-400/35 bg-accent-500/10 p-4">
              <div className="flex items-center gap-2 font-display text-sm text-accent-300">
                <ShieldAlert aria-hidden="true" className="h-4 w-4 shrink-0" />
                <span>Single Save Active</span>
              </div>
              <p className="mt-2 text-sm text-white/80">
                Your adventure auto-saves every turn. Manual save slots and reloading earlier turns are locked while Honour Mode holds.
              </p>
            </div>
            <div className="space-y-1.5">
              <div className={siteLabel}>Active Rules</div>
              <ul className="space-y-1 text-xs text-white/70">
                {profile.details.map((line) => (
                  <li key={line}>• {line}</li>
                ))}
              </ul>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            {dishonoured && (
              <div className="rounded-md border border-amber-500/35 bg-amber-950/35 px-3 py-2.5 text-xs text-amber-200/90">
                Honour was lost when the party fell. You are continuing in Dishonoured mode — manual save slots and turn rewind are unlocked.
              </div>
            )}

            <div className="space-y-2">
              <div className={siteLabel}>Save Before a Risky Choice</div>
              <div className="flex items-center gap-2">
                <Input
                  value={label}
                  maxLength={120}
                  disabled={disabled}
                  placeholder="Checkpoint name (optional)…"
                  aria-label="Checkpoint name"
                  onChange={(e) => setLabel(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !disabled) void handleSave()
                  }}
                  className="flex-1"
                />
                <Button
                  variant="epic"
                  size="sm"
                  disabled={disabled}
                  loading={pendingAction === "save"}
                  loadingLabel="Saving…"
                  onClick={() => void handleSave()}
                >
                  Save Slot
                </Button>
              </div>
              <p className="text-xs text-white/55">Auto-saves every turn. Loading any checkpoint backs up your current turn first.</p>
            </div>

            <div className="space-y-2">
              <div className={siteLabel}>Saved Checkpoints ({props.checkpoints.length})</div>
              {props.checkpoints.length === 0 ? (
                <p className="rounded-md border border-white/10 bg-white/[0.03] px-3 py-3 text-xs text-white/55">
                  No manual checkpoints yet. Save one above before a tough fight or risky bargain.
                </p>
              ) : (
                <ul className="space-y-2">
                  {props.checkpoints.map((cp) => {
                    const confirmingLoad = confirmLoadId === cp.id
                    const confirmingDelete = confirmDeleteId === cp.id
                    return (
                      <li key={cp.id} className="flex items-center gap-3 rounded-md border border-white/10 bg-white/[0.03] px-3 py-2.5">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-sm font-medium text-white">{cp.label}</span>
                            {cp.kind === "backup" && (
                              <span className="shrink-0 rounded border border-white/15 px-1.5 py-0.5 font-mono text-3xs uppercase tracking-label text-white/60">
                                Backup
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 font-mono text-3xs text-white/55">
                            {cp.encounterTitle} · Turn {cp.turnOrder} · {formatTimestamp(cp.createdAt)}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {confirmingLoad ? (
                            <>
                              <Button
                                variant="epic"
                                size="xs"
                                disabled={disabled}
                                loading={pendingAction === `load:${cp.id}`}
                                loadingLabel="Loading…"
                                onClick={() => void handleLoad(cp.id)}
                              >
                                Confirm
                              </Button>
                              <Button variant="outline" size="xs" disabled={disabled} onClick={() => setConfirmLoadId(null)}>
                                Cancel
                              </Button>
                            </>
                          ) : (
                            <Button
                              variant="outline"
                              size="xs"
                              disabled={disabled}
                              onClick={() => {
                                resetConfirmations()
                                setConfirmLoadId(cp.id)
                              }}
                            >
                              Load
                            </Button>
                          )}
                          <Button
                            variant="destructive"
                            size="xs"
                            disabled={disabled}
                            aria-label={confirmingDelete ? `Confirm delete ${cp.label}` : `Delete ${cp.label}`}
                            onBlur={() => confirmingDelete && setConfirmDeleteId(null)}
                            onClick={() => {
                              if (confirmingDelete) void handleDelete(cp.id)
                              else {
                                resetConfirmations()
                                setConfirmDeleteId(cp.id)
                              }
                            }}
                            className={confirmingDelete ? "px-2 font-mono text-3xs" : "w-7 px-0"}
                          >
                            {confirmingDelete ? "Delete" : <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />}
                          </Button>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>

            {earlierTurns.length > 0 && (
              <div className="space-y-2">
                <div className={siteLabel}>Rewind to Earlier Turn</div>
                <ul className="max-h-44 space-y-1.5 overflow-y-auto pr-1">
                  {earlierTurns.map((t) => {
                    const confirming = confirmRewindId === t._id
                    return (
                      <li key={t._id} className="flex items-center justify-between gap-3 rounded-md border border-white/10 bg-white/[0.02] px-3 py-2">
                        <div className="min-w-0">
                          <div className="truncate text-sm text-white/90">{t.title}</div>
                          <div className="font-mono text-3xs text-white/55">Turn {t.order}</div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {confirming ? (
                            <>
                              <Button
                                variant="epic"
                                size="xs"
                                disabled={disabled}
                                loading={pendingAction === `rewind:${t._id}`}
                                loadingLabel="Rewinding…"
                                onClick={() => void handleRewind(t._id)}
                              >
                                Confirm
                              </Button>
                              <Button variant="outline" size="xs" disabled={disabled} onClick={() => setConfirmRewindId(null)}>
                                Cancel
                              </Button>
                            </>
                          ) : (
                            <Button
                              variant="outline"
                              size="xs"
                              disabled={disabled}
                              onClick={() => {
                                resetConfirmations()
                                setConfirmRewindId(t._id)
                              }}
                            >
                              <RotateCcw aria-hidden="true" className="mr-1 h-3 w-3" />
                              Rewind
                            </Button>
                          )}
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
