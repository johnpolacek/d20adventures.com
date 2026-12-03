"use client"

import {
  Activity,
  ClipboardList,
  GitBranch,
  Layers,
  Map as MapIcon,
  Pin,
  RefreshCw,
  ShieldCheck,
  Users,
} from "@d20/ui/pen-icons"
import Link from "next/link"
import * as React from "react"
import { toast } from "@d20/ui/toast"
import {
  addReviewNoteAction,
  deleteReviewNoteAction,
  loadStudioAdventureAction,
  saveStudioFileAction,
  toggleReviewNoteAction,
} from "@/app/_actions/wiki-adventures/studio-actions"
import { CastWorldView } from "./cast-world-view"
import { FlowGraphView } from "./flow-graph-view"
import { HealthPlaytestView } from "./health-playtest-view"
import { LocationsMapView } from "./locations-map-view"
import { ReviewNotesDrawer } from "./review-notes-drawer"
import { SceneInspectorView } from "./scene-inspector-view"
import type { PinNoteTarget, ReviewNote, StudioAdventureModel, StudioTab } from "./types"

export function AdventureStudio({ initialModel }: { initialModel: StudioAdventureModel }) {
  const [model, setModel] = React.useState(initialModel)
  const [tab, setTab] = React.useState<StudioTab>("graph")
  const [selectedEncounterId, setSelectedEncounterId] = React.useState(
    initialModel.meta.startEncounterId || initialModel.graph.nodes[0]?.id || ""
  )
  const [notesOpen, setNotesOpen] = React.useState(false)
  const [draftTarget, setDraftTarget] = React.useState<PinNoteTarget | null>(null)
  const [busy, setBusy] = React.useState(false)
  const [refreshing, setRefreshing] = React.useState(false)

  const openNoteCount = model.reviewNotes.filter((n) => !n.resolved).length
  const errorCount = model.healthFindings.filter((f) => f.severity === "error").length
  const warningCount = model.healthFindings.filter((f) => f.severity === "warning").length

  async function refreshFromDisk(silent = false) {
    setRefreshing(true)
    try {
      const next = await loadStudioAdventureAction(model.meta.settingId, model.meta.planId)
      setModel(next)
      if (!silent) toast.success("Reloaded adventure from local disk")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to reload adventure")
    } finally {
      setRefreshing(false)
    }
  }

  // Refresh automatically when returning to the tab after an agent edits files on disk.
  React.useEffect(() => {
    const onFocus = () => {
      if (model.meta.isLocalEditable) void refreshFromDisk(true)
    }
    window.addEventListener("focus", onFocus)
    return () => window.removeEventListener("focus", onFocus)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model.meta.settingId, model.meta.planId, model.meta.isLocalEditable])

  function handleInspectEncounter(id: string) {
    setSelectedEncounterId(id)
    setTab("scene")
  }

  function handlePinNote(target: PinNoteTarget) {
    setDraftTarget(target)
    setNotesOpen(true)
  }

  async function handleSaveFile(path: string, content: string): Promise<boolean> {
    setBusy(true)
    try {
      const res = await saveStudioFileAction({
        settingId: model.meta.settingId,
        planId: model.meta.planId,
        path,
        content,
      })
      if (!res.ok) {
        toast.error(res.error)
        return false
      }
      setModel(res.model)
      toast.success(`Saved ${path} to disk`)
      return true
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Save failed")
      return false
    } finally {
      setBusy(false)
    }
  }

  async function handleAddNote(target: PinNoteTarget, text: string) {
    setBusy(true)
    try {
      const nextNotes = await addReviewNoteAction({
        settingId: model.meta.settingId,
        planId: model.meta.planId,
        ...target,
        text,
      })
      setModel((prev) => ({ ...prev, reviewNotes: nextNotes }))
      toast.success("Pinned review note")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to save note")
    } finally {
      setBusy(false)
    }
  }

  async function handleToggleResolved(noteId: string) {
    setBusy(true)
    try {
      const nextNotes = await toggleReviewNoteAction({
        settingId: model.meta.settingId,
        planId: model.meta.planId,
        noteId,
      })
      setModel((prev) => ({ ...prev, reviewNotes: nextNotes }))
    } finally {
      setBusy(false)
    }
  }

  async function handleDeleteNote(noteId: string) {
    setBusy(true)
    try {
      const nextNotes = await deleteReviewNoteAction({
        settingId: model.meta.settingId,
        planId: model.meta.planId,
        noteId,
      })
      setModel((prev) => ({ ...prev, reviewNotes: nextNotes }))
    } finally {
      setBusy(false)
    }
  }

  function handleJumpToNote(note: ReviewNote) {
    if (note.targetType === "encounter" && model.encounters[note.targetId]) {
      handleInspectEncounter(note.targetId)
    } else if (note.targetType === "edge") {
      const fromId = note.targetId.split("->")[0]
      if (fromId && model.encounters[fromId]) handleInspectEncounter(fromId)
    } else if (note.targetType === "location") {
      setTab("locations")
    } else if (note.targetType === "npc") {
      setTab("cast")
    } else if (note.targetType === "finding") {
      setTab("health")
    }
  }

  return (
    <div className="up-plan-editor sticky top-[59px] flex h-[calc(100dvh-59px)] w-full max-w-full min-w-0 flex-col overflow-hidden border-x border-(--up-line) bg-(--up-bg) text-(--up-text)">
      {/* Header */}
      <header className="shrink-0 border-b border-(--up-line) bg-(--up-bg) px-5 pt-3.5 pb-2.5">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5">
            <h1 className="!m-0 truncate !text-2xl leading-none md:!text-3xl">{model.meta.title}</h1>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="up-tag">{model.meta.layout}</span>
              <span className="up-tag">stage: {model.meta.stageSource}</span>
              <span className="up-tag">{model.graph.nodes.length} scenes</span>
              <span className="up-tag">{model.locations.length} locations</span>
              <span className="up-tag">{model.cast.length} NPCs</span>
              {model.meta.level && <span className="up-tag">Lvl {model.meta.level}+</span>}
            </div>
          </div>

          <div className="ml-auto flex shrink-0 flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => void refreshFromDisk(false)}
              disabled={refreshing}
              className="up-btn is-xs"
              title="Reload from local repo files"
            >
              <RefreshCw className={`size-3.5 ${refreshing ? "animate-spin" : ""}`} />
              Reload
            </button>
            <button
              type="button"
              onClick={() => setNotesOpen((v) => !v)}
              className={`up-btn is-xs ${notesOpen || openNoteCount > 0 ? "is-primary" : ""}`}
            >
              <Pin className="size-3.5" />
              Notes {openNoteCount > 0 ? `(${openNoteCount})` : ""}
            </button>
            <Link href="/admin/adventure-plans" className="up-btn is-xs">
              <ClipboardList className="size-3.5" />
              Plans
            </Link>
            <Link href="/admin" className="up-btn is-xs">
              <ShieldCheck className="size-3.5" />
              Admin
            </Link>
          </div>
        </div>

        {/* 5 Studio Tabs */}
        <nav aria-label="Adventure Studio Views" className="mt-3 flex flex-wrap items-center gap-1.5">
          {(
            [
              ["graph", "Flow Graph", GitBranch, null],
              ["scene", "Scene Inspector", Layers, null],
              ["locations", "Locations & Map", MapIcon, null],
              ["cast", "Cast & World State", Users, null],
              [
                "health",
                "Health & Playtest",
                Activity,
                errorCount > 0 ? `${errorCount} err` : warningCount > 0 ? `${warningCount} warn` : "ok",
              ],
            ] as const
          ).map(([id, label, Icon, badge]) => {
            const active = tab === id
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded border px-3 font-sans text-xs font-semibold transition-colors ${
                  active
                    ? "border-(--up-accent) bg-(--up-accent) text-(--up-on-accent)"
                    : "border-(--up-line) bg-(--up-raise) text-(--up-text) hover:border-(--up-accent)/60 hover:text-(--up-strong)"
                }`}
              >
                <Icon className="size-3.5" />
                {label}
                {badge && (
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                      active ? "bg-black/20 text-white" : "bg-(--up-bg) text-(--up-muted)"
                    }`}
                  >
                    {badge}
                  </span>
                )}
              </button>
            )
          })}
          <span className="ml-auto hidden font-mono text-[11px] text-(--up-faint) xl:inline">
            {model.meta.adventureDir}
          </span>
        </nav>
      </header>

      {/* Main Content + Optional Review Notes Drawer */}
      <main className="flex min-h-0 flex-1 overflow-hidden">
        <div className="min-h-0 min-w-0 flex-1 overflow-hidden">
          {tab === "graph" && (
            <FlowGraphView
              model={model}
              selectedEncounterId={selectedEncounterId}
              onSelectEncounter={setSelectedEncounterId}
              onInspectEncounter={handleInspectEncounter}
              onPinNote={handlePinNote}
            />
          )}
          {tab === "scene" && (
            <SceneInspectorView
              model={model}
              selectedEncounterId={selectedEncounterId}
              busy={busy}
              onSelectEncounter={setSelectedEncounterId}
              onPinNote={handlePinNote}
              onSaveFile={handleSaveFile}
            />
          )}
          {tab === "locations" && (
            <LocationsMapView
              model={model}
              onInspectEncounter={handleInspectEncounter}
              onPinNote={handlePinNote}
            />
          )}
          {tab === "cast" && (
            <CastWorldView
              model={model}
              onInspectEncounter={handleInspectEncounter}
              onPinNote={handlePinNote}
            />
          )}
          {tab === "health" && (
            <HealthPlaytestView
              model={model}
              onInspectEncounter={handleInspectEncounter}
              onPinNote={handlePinNote}
            />
          )}
        </div>

        <ReviewNotesDrawer
          open={notesOpen}
          adventureTitle={model.meta.title}
          adventureDir={model.meta.adventureDir}
          notes={model.reviewNotes}
          draftTarget={draftTarget}
          busy={busy}
          onClose={() => setNotesOpen(false)}
          onClearDraftTarget={() => setDraftTarget(null)}
          onAddNote={handleAddNote}
          onToggleResolved={handleToggleResolved}
          onDeleteNote={handleDeleteNote}
          onJumpToNote={handleJumpToNote}
        />
      </main>
    </div>
  )
}
