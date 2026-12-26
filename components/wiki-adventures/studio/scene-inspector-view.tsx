"use client"

import {
  ArrowRight,
  Box,
  Compass,
  ExternalLink,
  FileCode2,
  MapPin,
  Pin,
  Save,
  Search,
  Sparkles,
  Swords,
  Users,
} from "@d20/ui/pen-icons"
import * as React from "react"
import { Button } from "@d20/ui/button"
import { Input } from "@d20/ui/input"
import NativeImage from "@d20/ui/native-image"
import { Textarea } from "@d20/ui/textarea"
import { Studio3DModal, StudioFigure3DViewer, StudioScene3DViewer } from "./studio-3d-viewers"
import type { PinNoteTarget, StudioAdventureModel, StudioEncounterDetail } from "./types"

type ActiveFigure3D = { name: string; figureId: string; modelUrl: string }

const INLINE_CUE_RE = /\{(actor|speaker|place):\s*([^,}]+?)(?:,\s*([^}]+?))?\}\s*/g

function renderIntroWithCues(intro: string, nameById: Map<string, string>) {
  const paragraphs = intro.split(/\n{2,}/).filter((p) => p.trim().length > 0)
  return (
    <div className="space-y-3">
      {paragraphs.map((para, idx) => {
        const cues: Array<{ kind: string; label: string; extra?: string }> = []
        const cleaned = para.replace(INLINE_CUE_RE, (_full, kind: string, rawTarget: string, rawExtra?: string) => {
          const target = rawTarget.trim()
          const resolved = nameById.get(target) ?? target
          cues.push({ kind, label: resolved, extra: rawExtra?.trim() })
          return ""
        })
        return (
          <div key={idx} className="space-y-1">
            {cues.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {cues.map((c, ci) => (
                  <span key={ci} className="up-tag">
                    {c.kind}: <strong>{c.label}</strong>
                    {c.extra ? ` · ${c.extra.replace(/private:\s*true/i, "private").replace(/delivery:\s*/i, "")}` : ""}
                  </span>
                ))}
              </div>
            )}
            <p className="whitespace-pre-wrap font-serif text-base leading-7 text-(--up-strong)">{cleaned.trim()}</p>
          </div>
        )
      })}
    </div>
  )
}

export function SceneInspectorView({
  model,
  selectedEncounterId,
  busy,
  onSelectEncounter,
  onPinNote,
  onSaveFile,
}: {
  model: StudioAdventureModel
  selectedEncounterId: string
  busy: boolean
  onSelectEncounter: (id: string) => void
  onPinNote: (target: PinNoteTarget) => void
  onSaveFile: (path: string, content: string) => Promise<boolean>
}) {
  const [search, setSearch] = React.useState("")
  const [rightMode, setRightMode] = React.useState<"floorplan" | "stage3d" | "source">("floorplan")
  const [activeHotspotId, setActiveHotspotId] = React.useState<string | null>(null)
  const [activeFigure, setActiveFigure] = React.useState<ActiveFigure3D | null>(null)

  const nameById = React.useMemo(() => {
    const map = new Map<string, string>()
    for (const c of model.cast) map.set(c.id, c.name)
    for (const h of model.worldState.premadeCharacters) map.set(h.id, h.name)
    return map
  }, [model.cast, model.worldState.premadeCharacters])

  const encounter: StudioEncounterDetail | undefined =
    model.encounters[selectedEncounterId] ?? Object.values(model.encounters)[0]

  const sourceFile = React.useMemo(
    () => model.files.find((f) => f.path === encounter?.sourcePath),
    [model.files, encounter?.sourcePath]
  )
  const [draftContent, setDraftContent] = React.useState(sourceFile?.content ?? "")
  const isDirty = sourceFile ? draftContent !== sourceFile.content : false

  React.useEffect(() => {
    setDraftContent(sourceFile?.content ?? "")
    setActiveHotspotId(null)
  }, [sourceFile?.path, sourceFile?.content])

  const groupedEncounters = React.useMemo(() => {
    const q = search.trim().toLowerCase()
    const map = new Map<string, typeof model.graph.nodes>()
    for (const node of model.graph.nodes) {
      if (q && !node.title.toLowerCase().includes(q) && !node.id.toLowerCase().includes(q) && !node.group.toLowerCase().includes(q)) {
        continue
      }
      const list = map.get(node.group) ?? []
      list.push(node)
      map.set(node.group, list)
    }
    return Array.from(map.entries())
  }, [model.graph.nodes, search])

  if (!encounter) return null

  return (
    <div className="grid h-full min-h-0 min-w-0 grid-cols-1 lg:grid-cols-[200px_minmax(0,1fr)_320px] xl:grid-cols-[220px_minmax(0,1fr)_360px]">
      {/* Left Encounter Rail */}
      <aside className="flex min-h-0 min-w-0 flex-col border-b border-(--up-line) bg-(--up-bg) lg:border-r lg:border-b-0">
        <div className="border-b border-(--up-line) p-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-(--up-muted)" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Jump to scene..."
              plain
              className="up-field !h-8 !pl-8 !text-xs"
            />
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-2">
          {groupedEncounters.map(([group, nodes]) => (
            <div key={group} className="mb-3">
              <div className="px-2 py-1 font-sans text-[10px] font-semibold uppercase tracking-[0.08em] text-(--up-faint)">
                {group} ({nodes.length})
              </div>
              <div className="space-y-0.5">
                {nodes.map((node) => {
                  const active = node.id === encounter.id
                  return (
                    <button
                      key={node.id}
                      type="button"
                      onClick={() => onSelectEncounter(node.id)}
                      className={`flex w-full items-center justify-between gap-2 rounded px-2.5 py-1.5 text-left text-xs transition-colors ${
                        active
                          ? "bg-(--up-accent) text-(--up-on-accent) font-medium"
                          : "text-(--up-text) hover:bg-(--up-raise)"
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        {node.mode === "combat" ? (
                          <Swords className="size-3 shrink-0 opacity-75" />
                        ) : (
                          <Compass className="size-3 shrink-0 opacity-75" />
                        )}
                        <span className="truncate">{node.title}</span>
                      </span>
                      <span
                        className="size-1.5 shrink-0 rounded-full"
                        style={{
                          backgroundColor: active
                            ? "currentColor"
                            : node.lookStatus === "play"
                              ? "#2f855a"
                              : node.lookStatus === "blockout"
                                ? "#b7791f"
                                : "#c53030",
                        }}
                      />
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      </aside>

      {/* Center Encounter Detail */}
      <section className="min-h-0 min-w-0 overflow-y-auto bg-(--up-raise) p-4">
        <div className="mx-auto max-w-3xl space-y-5">
          {/* Header */}
          <div className="rounded-md border border-(--up-line) bg-(--up-bg) p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="up-tag">{encounter.group}</span>
                  <span className="up-tag">{encounter.mode}</span>
                  {encounter.level && <span className="up-pill is-accent">Milestone Level {encounter.level}</span>}
                  {encounter.rest && <span className="up-tag">{encounter.rest} rest</span>}
                  {encounter.roundBudget && <span className="up-tag">Budget: {encounter.roundBudget} rds</span>}
                  {encounter.landmarkId && (
                    <span className="up-tag">
                      <MapPin className="mr-1 inline size-3" />
                      {encounter.landmarkId}
                    </span>
                  )}
                </div>
                <h2 className="mt-2 font-serif text-2xl font-semibold text-(--up-strong)">{encounter.title}</h2>
                <div className="mt-1 font-mono text-[11px] text-(--up-faint)">{encounter.sourcePath}</div>
              </div>
              <div className="flex shrink-0 flex-wrap gap-1.5">
                <Button
                  type="button"
                  variant="plain"
                  onClick={() =>
                    onPinNote({
                      targetType: "encounter",
                      targetId: encounter.id,
                      targetLabel: encounter.title,
                      sourcePath: encounter.sourcePath,
                    })
                  }
                  className="up-btn is-xs"
                >
                  <Pin className="size-3.5" />
                  Pin Note
                </Button>
                <Button
                  type="button"
                  variant="plain"
                  onClick={() => setRightMode(rightMode === "source" ? "floorplan" : "source")}
                  className="up-btn is-xs"
                >
                  <FileCode2 className="size-3.5" />
                  {rightMode === "source" ? "View Stage" : "Edit File"}
                </Button>
              </div>
            </div>

            {encounter.stage.where && (
              <p className="mt-3 border-t border-(--up-line) pt-3 text-xs leading-5 text-(--up-muted)">
                <strong className="uppercase tracking-[0.06em] text-(--up-strong)">Stage framing: </strong>
                {encounter.stage.where}
              </p>
            )}
          </div>

          {/* Intro & Stage Cues */}
          <div className="rounded-md border border-(--up-line) bg-(--up-bg) p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-sans text-2xs font-semibold uppercase tracking-[0.08em] text-(--up-muted)">
                Read Aloud / Intro
              </h3>
              {encounter.introCues.length > 0 && (
                <span className="font-mono text-[11px] text-(--up-faint)">{encounter.introCues.length} director cues</span>
              )}
            </div>
            {encounter.intro ? (
              renderIntroWithCues(encounter.intro, nameById)
            ) : (
              <p className="font-serif text-base text-(--up-faint)">No intro prose.</p>
            )}
          </div>

          {/* GM Notes */}
          <div className="rounded-md border border-(--up-line) bg-(--up-bg) p-5">
            <h3 className="mb-2 font-sans text-2xs font-semibold uppercase tracking-[0.08em] text-(--up-muted)">
              GM Notes & Rules Guidance
            </h3>
            {encounter.gmNotes ? (
              <div className="whitespace-pre-wrap text-sm leading-6 text-(--up-text)">{encounter.gmNotes}</div>
            ) : (
              <div className="text-xs italic text-(--up-faint)">No GM Notes section in this encounter.</div>
            )}
            {encounter.checks && (
              <div className="mt-4 border-t border-(--up-line) pt-3">
                <div className="mb-1 font-sans text-2xs font-semibold uppercase tracking-[0.08em] text-(--up-muted)">
                  Checks
                </div>
                <div className="whitespace-pre-wrap text-sm leading-6 text-(--up-text)">{encounter.checks}</div>
              </div>
            )}
          </div>

          {/* Cast */}
          <div className="rounded-md border border-(--up-line) bg-(--up-bg) p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 font-sans text-2xs font-semibold uppercase tracking-[0.08em] text-(--up-muted)">
                <Users className="size-3.5" />
                Encounter Cast ({encounter.npcs.length})
              </h3>
            </div>
            {encounter.npcs.length === 0 ? (
              <div className="text-xs text-(--up-faint)">No NPCs authored in this encounter.</div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {encounter.npcs.map((npc) => (
                  <div key={npc.id} className="rounded border border-(--up-line) bg-(--up-raise) p-3">
                    <div className="flex items-start gap-2.5">
                      <div className="flex shrink-0 items-start gap-1">
                        {npc.portraitUrl ? (
                          <div className="relative size-11 shrink-0 overflow-hidden rounded border border-(--up-line) bg-(--up-bg)">
                            <NativeImage src={npc.portraitUrl} alt={npc.name} fill className="object-cover" />
                          </div>
                        ) : (
                          <div className="grid size-11 shrink-0 place-items-center rounded border border-(--up-line) bg-(--up-bg) font-serif text-sm font-semibold text-(--up-muted)">
                            {npc.name.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        {npc.figureThumbUrl && npc.figureId && npc.figureModelUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              setActiveFigure({
                                name: npc.name,
                                figureId: npc.figureId!,
                                modelUrl: npc.figureModelUrl!,
                              })
                            }
                            title={`Inspect 3D figure (${npc.figureId})`}
                            className="relative size-11 shrink-0 cursor-pointer overflow-hidden rounded border border-(--up-line) bg-[#14110d] hover:border-(--up-accent)"
                          >
                            <NativeImage src={npc.figureThumbUrl} alt={`${npc.name} 3D`} fill className="object-cover" />
                            <span className="absolute bottom-0.5 right-0.5 rounded bg-black/75 px-1 font-mono text-[8px] font-semibold text-[#f2c97a]">
                              3D
                            </span>
                          </button>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="truncate font-serif text-sm font-semibold text-(--up-strong)">{npc.name}</span>
                          <div className="flex shrink-0 items-center gap-1">
                            {npc.figureId && npc.figureModelUrl && (
                              <button
                                type="button"
                                onClick={() =>
                                  setActiveFigure({
                                    name: npc.name,
                                    figureId: npc.figureId!,
                                    modelUrl: npc.figureModelUrl!,
                                  })
                                }
                                className="text-(--up-accent) hover:underline font-mono text-[10px] font-semibold"
                                title="Inspect 3D figure"
                              >
                                3D
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                onPinNote({
                                  targetType: "npc",
                                  targetId: npc.id,
                                  targetLabel: `${npc.name} (in ${encounter.title})`,
                                  sourcePath: encounter.sourcePath,
                                })
                              }
                              className="text-(--up-muted) hover:text-(--up-strong)"
                              title="Pin note to NPC"
                            >
                              <Pin className="size-3" />
                            </button>
                          </div>
                        </div>
                        <div className="mt-1 flex flex-wrap gap-1">
                          <span className={`up-tag ${npc.side === "foe" ? "!text-red-700" : npc.side === "party" ? "!text-emerald-700" : ""}`}>
                            {npc.side}
                          </span>
                          {npc.waits && <span className="up-tag">waits</span>}
                          {npc.proactive && <span className="up-tag">proactive</span>}
                          {npc.silent && <span className="up-tag">silent</span>}
                          {npc.figureId ? (
                            <span className="up-tag">{npc.figureExists ? "3D" : "3D missing"}</span>
                          ) : (
                            <span className="up-tag opacity-70">card</span>
                          )}
                          {!npc.onStage && encounter.stage.hasStaging && (
                            <span className="up-tag !text-amber-700">off-stage</span>
                          )}
                        </div>
                        {(npc.ac || npc.hp || npc.cr) && (
                          <div className="mt-1 font-mono text-[10px] text-(--up-faint)">
                            {npc.ac ? `AC ${npc.ac}` : ""} {npc.hp ? `· HP ${npc.hp}` : ""} {npc.cr ? `· CR ${npc.cr}` : ""}
                          </div>
                        )}
                      </div>
                    </div>
                    {npc.behavior && (
                      <p className="mt-2 line-clamp-3 text-xs leading-5 text-(--up-text)">{npc.behavior}</p>
                    )}
                    {npc.limits && npc.limits.length > 0 && (
                      <ul className="mt-2 space-y-0.5 border-t border-(--up-line) pt-1.5 text-[11px] text-(--up-muted)">
                        {npc.limits.map((lim, i) => (
                          <li key={i}>• {lim}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Hotspots & Loot */}
          {(encounter.hotspots.length > 0 || encounter.loot.length > 0) && (
            <div className="rounded-md border border-(--up-line) bg-(--up-bg) p-5 space-y-4">
              {encounter.hotspots.length > 0 && (
                <div>
                  <h3 className="mb-2 flex items-center gap-1.5 font-sans text-2xs font-semibold uppercase tracking-[0.08em] text-(--up-muted)">
                    <Sparkles className="size-3.5" />
                    Clickable Stage Hotspots ({encounter.hotspots.length})
                  </h3>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {encounter.hotspots.map((hs, index) => {
                      const active = activeHotspotId === hs.id
                      return (
                        <button
                          key={`${hs.id}-${index}`}
                          type="button"
                          onClick={() => {
                            setActiveHotspotId(active ? null : hs.id)
                            setRightMode("floorplan")
                          }}
                          className={`rounded border p-2.5 text-left transition-colors ${
                            active
                              ? "border-(--up-accent) bg-(--up-accent)/10"
                              : "border-(--up-line) bg-(--up-raise) hover:border-(--up-accent)/60"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-serif text-sm font-semibold text-(--up-strong)">{hs.label}</span>
                            <span className="up-tag">{hs.kind}</span>
                          </div>
                          <div className="mt-1 text-xs text-(--up-muted)">“{hs.prompt}”</div>
                          {hs.note && <div className="mt-1 text-[11px] leading-4 text-(--up-faint)">{hs.note}</div>}
                          {hs.to && <div className="mt-1 font-mono text-[10px] text-(--up-accent)">→ {Array.isArray(hs.to) ? hs.to.join(" / ") : hs.to}</div>}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              {encounter.loot.length > 0 && (
                <div>
                  <h3 className="mb-2 font-sans text-2xs font-semibold uppercase tracking-[0.08em] text-(--up-muted)">
                    Authored Loot ({encounter.loot.length})
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {encounter.loot.map((l, i) => (
                      <span key={i} className="up-pill is-accent">
                        {l.item} ({l.when}
                        {l.to ? ` → ${l.to}` : ""})
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Transitions */}
          <div className="rounded-md border border-(--up-line) bg-(--up-bg) p-5">
            <h3 className="mb-3 font-sans text-2xs font-semibold uppercase tracking-[0.08em] text-(--up-muted)">
              Transitions ({encounter.incoming.length} in · {encounter.outgoing.length} out)
            </h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-(--up-faint)">Incoming</div>
                {encounter.incoming.length === 0 ? (
                  <div className="text-xs text-(--up-faint)">None</div>
                ) : (
                  <div className="space-y-1.5">
                    {encounter.incoming.map((edge) => (
                      <button
                        key={edge.id}
                        type="button"
                        onClick={() => onSelectEncounter(edge.from)}
                        className="block w-full rounded border border-(--up-line) bg-(--up-raise) px-3 py-2 text-left hover:border-(--up-accent)"
                      >
                        <div className="font-serif text-sm font-semibold text-(--up-strong)">
                          ← {model.encounters[edge.from]?.title ?? edge.from}
                        </div>
                        {edge.condition && <div className="mt-0.5 line-clamp-2 text-xs text-(--up-muted)">{edge.condition}</div>}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div>
                <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-(--up-faint)">Outgoing</div>
                {encounter.outgoing.length === 0 ? (
                  <div className="text-xs text-(--up-faint)">Terminal encounter (ending)</div>
                ) : (
                  <div className="space-y-1.5">
                    {encounter.outgoing.map((edge) => (
                      <div key={edge.id} className="rounded border border-(--up-line) bg-(--up-raise) px-3 py-2">
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => onSelectEncounter(edge.to)}
                            className="flex items-center gap-1 font-serif text-sm font-semibold text-(--up-accent) hover:underline"
                          >
                            {model.encounters[edge.to]?.title ?? edge.to}
                            <ArrowRight className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onPinNote({
                                targetType: "edge",
                                targetId: `${edge.from}->${edge.to}`,
                                targetLabel: `${encounter.title} → ${model.encounters[edge.to]?.title ?? edge.to}`,
                                sourcePath: encounter.sourcePath,
                              })
                            }
                            className="text-(--up-muted) hover:text-(--up-strong)"
                            title="Pin note to this transition"
                          >
                            <Pin className="size-3" />
                          </button>
                        </div>
                        {edge.condition && <div className="mt-0.5 text-xs text-(--up-muted)">{edge.condition}</div>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Right Stage / Floorplan / Inline File Editor */}
      <aside className="flex min-h-0 min-w-0 flex-col border-t border-(--up-line) bg-(--up-bg) lg:border-t-0 lg:border-l">
        <div className="flex shrink-0 items-center justify-between border-b border-(--up-line) bg-(--up-raise) px-3 py-2">
          <div className="flex gap-1">
            <button
              type="button"
              onClick={() => setRightMode("floorplan")}
              className={`up-pill cursor-pointer ${rightMode === "floorplan" ? "is-accent" : ""}`}
            >
              Floorplan
            </button>
            <button
              type="button"
              onClick={() => setRightMode("stage3d")}
              className={`up-pill cursor-pointer ${rightMode === "stage3d" ? "is-accent" : ""}`}
            >
              <Box className="size-3" />
              3D Stage
            </button>
            <button
              type="button"
              onClick={() => setRightMode("source")}
              className={`up-pill cursor-pointer ${rightMode === "source" ? "is-accent" : ""}`}
            >
              Markdown{isDirty ? " •" : ""}
            </button>
          </div>
          {encounter.stage.devStageUrl && (
            <a
              href={encounter.stage.devStageUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-sans text-[11px] font-semibold text-(--up-accent) hover:underline"
            >
              /dev/stage
              <ExternalLink className="size-3" />
            </a>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          {rightMode === "floorplan" && (
            <div className="space-y-3">
              {encounter.artUrl && (
                <div className="relative aspect-[16/9] w-full overflow-hidden rounded border border-(--up-line) bg-[#14110d]">
                  <NativeImage src={encounter.artUrl} alt={encounter.title} fill className="object-cover" />
                  {encounter.stage.setId && (
                    <button
                      type="button"
                      onClick={() => setRightMode("stage3d")}
                      className="absolute bottom-2 right-2 inline-flex h-6 cursor-pointer items-center gap-1 rounded border border-[#f2c97a]/70 bg-black/75 px-2 text-[10px] font-semibold text-[#f2c97a] backdrop-blur-xs hover:bg-black/90"
                    >
                      <Box className="size-3" />
                      Open 3D Stage
                    </button>
                  )}
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="truncate font-mono text-[11px] text-(--up-muted)">{encounter.stage.setId ?? "No set assigned"}</span>
                <span className="up-tag">look: {encounter.stage.lookStatus}</span>
              </div>
              <StudioFloorplanSvg
                encounter={encounter}
                activeHotspotId={activeHotspotId}
                onSelectHotspot={setActiveHotspotId}
              />
              {encounter.probes.checkProbes.length + encounter.probes.sceneProbes.length + encounter.probes.playtestPlans.length > 0 && (
                <div className="rounded border border-(--up-line) bg-(--up-raise) p-3">
                  <div className="font-sans text-[10px] font-semibold uppercase tracking-[0.08em] text-(--up-muted)">
                    Linked Playtest Coverage
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {encounter.probes.checkProbes.map((p) => (
                      <span key={p.id} className="up-tag">
                        probe: {p.id}
                      </span>
                    ))}
                    {encounter.probes.sceneProbes.map((p) => (
                      <span key={p.id} className="up-tag">
                        scene: {p.id}
                      </span>
                    ))}
                    {encounter.probes.playtestPlans.map((id) => (
                      <span key={id} className="up-tag">
                        plan: {id}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {rightMode === "stage3d" && (
            <div className="flex h-full min-h-[420px] flex-col gap-2">
              {encounter.stage.setId ? (
                <StudioScene3DViewer
                  setId={encounter.stage.setId}
                  stagingKey={encounter.stage.stagingKey ?? null}
                  figures={model.stageFigures}
                  title={encounter.title}
                  devStageUrl={encounter.stage.devStageUrl}
                  className="h-[440px]"
                />
              ) : (
                <div className="rounded border border-dashed border-(--up-line) p-6 text-center text-xs text-(--up-muted)">
                  No 3D staging exists for this encounter yet.
                </div>
              )}
            </div>
          )}

          {rightMode === "source" && (
            <div className="flex h-full min-h-[480px] flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-mono text-[11px] text-(--up-muted)">{encounter.sourcePath}</span>
                {model.meta.isLocalEditable ? (
                  <Button
                    type="button"
                    variant="plain"
                    disabled={busy || !isDirty || !sourceFile}
                    onClick={async () => {
                      if (!sourceFile) return
                      await onSaveFile(sourceFile.path, draftContent)
                    }}
                    className="up-btn is-primary is-xs"
                  >
                    <Save className="size-3.5" />
                    Save to Disk
                  </Button>
                ) : (
                  <span className="up-tag">Read-only</span>
                )}
              </div>
              <Textarea
                value={draftContent}
                onChange={(e) => setDraftContent(e.target.value)}
                disabled={busy || !model.meta.isLocalEditable}
                plain
                className="up-field min-h-[460px] flex-1 resize-none !font-mono !text-xs !leading-5"
              />
            </div>
          )}
        </div>
      </aside>

      {activeFigure && (
        <Studio3DModal
          title={activeFigure.name}
          subtitle={`3D Figure · ${activeFigure.figureId}`}
          onClose={() => setActiveFigure(null)}
        >
          <StudioFigure3DViewer
            figureId={activeFigure.figureId}
            name={activeFigure.name}
            modelUrl={activeFigure.modelUrl}
            settingId={model.meta.settingId}
          />
        </Studio3DModal>
      )}
    </div>
  )
}

function StudioFloorplanSvg({
  encounter,
  activeHotspotId,
  onSelectHotspot,
}: {
  encounter: StudioEncounterDetail
  activeHotspotId: string | null
  onSelectHotspot: (id: string | null) => void
}) {
  const { setPlan, encounterPlan } = encounter.stage
  if (!setPlan || !encounterPlan) {
    return (
      <div className="rounded border border-dashed border-(--up-line) bg-(--up-raise) p-6 text-center text-xs leading-5 text-(--up-muted)">
        No generated floorplan found for this encounter.
        <br />
        Run <code>pnpm stage:plans</code> once its set and staging exist.
      </div>
    )
  }

  const cast = (encounterPlan.cast ?? []).filter((c) => Number.isFinite(c.x) && Number.isFinite(c.z))
  const partyIds = new Set((encounterPlan.party ?? []).map((p) => p.id))
  const rawPlaces = setPlan.places
  const places: Array<{ id: string; label?: string; x: number; z: number }> = Array.isArray(rawPlaces)
    ? rawPlaces.filter((p) => Boolean(p) && typeof p.id === "string" && Number.isFinite(p.x) && Number.isFinite(p.z))
    : Object.entries(rawPlaces ?? {})
        .map(([id, pt]) => ({
          id,
          x: Array.isArray(pt) ? Number(pt[0]) : NaN,
          z: Array.isArray(pt) ? Number(pt[1]) : NaN,
        }))
        .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.z))

  const placeById = new Map(places.map((p) => [p.id, p]))

  const hotspots = encounter.hotspots
    .map((hs) => {
      const place = placeById.get(hs.id)
      const x = hs.at ? Number(hs.at[0]) : place ? place.x : NaN
      const z = hs.at ? Number(hs.at[1]) : place ? place.z : NaN
      return Number.isFinite(x) && Number.isFinite(z) ? { ...hs, x, z } : null
    })
    .filter((h): h is NonNullable<typeof h> => h !== null)

  // Compute tight viewBox around cast, places, and hotspots.
  const pts: Array<[number, number]> = [
    ...cast.map((c): [number, number] => [c.x, c.z]),
    ...places.map((p): [number, number] => [p.x, p.z]),
    ...hotspots.map((h): [number, number] => [h.x, h.z]),
  ]
  if (pts.length === 0) pts.push([-10, -10], [10, 10])

  const minX = Math.min(...pts.map((p) => p[0])) - 6
  const maxX = Math.max(...pts.map((p) => p[0])) + 6
  const minZ = Math.min(...pts.map((p) => p[1])) - 6
  const maxZ = Math.max(...pts.map((p) => p[1])) + 6
  const w = Math.max(12, maxX - minX)
  const h = Math.max(12, maxZ - minZ)
  const unit = Math.max(w, h) / 360

  const waterRings = Array.isArray(setPlan.water) ? setPlan.water : []

  return (
    <div className="overflow-hidden rounded border border-(--up-line) bg-[#241f18]">
      <svg viewBox={`${minX} ${minZ} ${w} ${h}`} className="block aspect-square w-full">
        <rect x={minX} y={minZ} width={w} height={h} fill="#2c261e" />

        {/* Water */}
        {waterRings.length > 0 && (
          <path
            d={waterRings
              .map((ring) =>
                ring
                  .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.z))
                  .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.z}`)
                  .join(" ") + " Z"
              )
              .join(" ")}
            fill="#1f3a4d"
            fillRule="evenodd"
            opacity={0.78}
          />
        )}

        {/* Solids */}
        {(setPlan.solids ?? []).map((s, idx) => {
          const kind = String(s.kind ?? "")
          const x = Number(s.x ?? 0)
          const z = Number(s.z ?? 0)
          if (!Number.isFinite(x) || !Number.isFinite(z)) return null
          const tall = Number(s.height ?? 0) >= 2.2
          const fill = tall ? "#120f0b" : "#5a4a37"
          const stroke = tall ? "#4a3f30" : "#877052"
          if (kind === "circle") {
            const r = Number(s.r ?? 0.5)
            if (!Number.isFinite(r) || r <= 0) return null
            return <circle key={idx} cx={x} cy={z} r={r} fill={fill} stroke={stroke} strokeWidth={unit} />
          }
          const hw = Number(s.hw ?? 1)
          const hd = Number(s.hd ?? 1)
          const ry = Number(s.ry ?? 0)
          if (!Number.isFinite(hw) || !Number.isFinite(hd) || !Number.isFinite(ry)) return null
          const deg = ((ry * 180) / Math.PI) * -1
          return (
            <rect
              key={idx}
              x={-hw}
              y={-hd}
              width={hw * 2}
              height={hd * 2}
              transform={`translate(${x} ${z}) rotate(${deg})`}
              fill={fill}
              stroke={stroke}
              strokeWidth={unit}
            />
          )
        })}

        {/* Places */}
        {places.map((p) => (
          <g key={p.id}>
            <circle cx={p.x} cy={p.z} r={2.2 * unit} fill="#d9c9a3" opacity={0.75} />
            <text
              x={p.x}
              y={p.z - 4 * unit}
              textAnchor="middle"
              fontSize={8.5 * unit}
              fill="#d9c9a3"
              opacity={0.75}
            >
              {p.id}
            </text>
          </g>
        ))}

        {/* Hotspots */}
        {hotspots.map((hs, index) => {
          const active = activeHotspotId === hs.id
          return (
            <g
              key={`${hs.id}-${index}`}
              onClick={() => onSelectHotspot(active ? null : hs.id)}
              className="cursor-pointer"
            >
              <circle
                cx={hs.x}
                cy={hs.z}
                r={Math.max(hs.radius ?? 1.4, 5 * unit)}
                fill={active ? "rgba(251, 191, 36, 0.32)" : "rgba(251, 191, 36, 0.14)"}
                stroke="#fbbf24"
                strokeWidth={active ? 2.2 * unit : 1.2 * unit}
                strokeDasharray={hs.kind === "exit" ? `${3 * unit} ${2 * unit}` : undefined}
              />
              <text
                x={hs.x}
                y={hs.z + 12 * unit}
                textAnchor="middle"
                fontSize={9 * unit}
                fontWeight={600}
                fill="#fde68a"
                stroke="#141009"
                strokeWidth={2.5 * unit}
                paintOrder="stroke"
              >
                {hs.label}
              </text>
            </g>
          )
        })}

        {/* Cast tokens */}
        {cast.map((c) => {
          const isParty = partyIds.has(c.id)
          return (
            <g key={c.id}>
              <circle
                cx={c.x}
                cy={c.z}
                r={5.5 * unit}
                fill={isParty ? "#2c4a72" : "#7c2d27"}
                stroke={isParty ? "#8ec5ff" : "#f5a097"}
                strokeWidth={1.6 * unit}
              />
              <text
                x={c.x}
                y={c.z - 8 * unit}
                textAnchor="middle"
                fontSize={9 * unit}
                fontWeight={600}
                fill="#f8f2e4"
                stroke="#141009"
                strokeWidth={2.5 * unit}
                paintOrder="stroke"
              >
                {c.name ?? c.id}
              </text>
            </g>
          )
        })}
      </svg>
      <div className="flex items-center justify-between bg-[#1c1813] px-3 py-1.5 font-mono text-[10px] text-[#d9c9a3]">
        <span>● Blue: Party · ● Red: NPC</span>
        <span>◯ Gold: Hotspots ({hotspots.length})</span>
      </div>
    </div>
  )
}
