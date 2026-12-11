"use client"

import { ArrowRight, Compass, Flag, Maximize2, Pin, Search, ShieldAlert, Swords, ZoomIn, ZoomOut } from "@d20/ui/pen-icons"
import * as React from "react"
import { Button } from "@d20/ui/button"
import { Input } from "@d20/ui/input"
import type { PinNoteTarget, StudioAdventureModel, StudioGraphEdge, StudioGraphNode } from "./types"

type FilterKind = "all" | "branching" | "combat" | "exploration" | "endings" | "unstaged" | "uncovered"

const NODE_W = 210
const NODE_H = 74
const COL_GAP = 84
const ROW_GAP = 22
const PAD_X = 40
const PAD_Y = 40

type LayoutPos = { x: number; y: number }

function computeDagLayout(nodes: StudioGraphNode[]): {
  positions: Map<string, LayoutPos>
  width: number
  height: number
} {
  const byDepth = new Map<number, StudioGraphNode[]>()
  for (const node of nodes) {
    const bucket = byDepth.get(node.depth) ?? []
    bucket.push(node)
    byDepth.set(node.depth, bucket)
  }

  const depths = Array.from(byDepth.keys()).sort((a, b) => a - b)
  const positions = new Map<string, LayoutPos>()
  let maxRows = 1

  depths.forEach((depth, colIdx) => {
    const colNodes = (byDepth.get(depth) ?? []).sort((a, b) => a.moduleOrder - b.moduleOrder || a.title.localeCompare(b.title))
    maxRows = Math.max(maxRows, colNodes.length)
    colNodes.forEach((node, rowIdx) => {
      positions.set(node.id, {
        x: PAD_X + colIdx * (NODE_W + COL_GAP),
        y: PAD_Y + rowIdx * (NODE_H + ROW_GAP),
      })
    })
  })

  const width = Math.max(800, PAD_X * 2 + depths.length * NODE_W + Math.max(0, depths.length - 1) * COL_GAP)
  const height = Math.max(520, PAD_Y * 2 + maxRows * NODE_H + Math.max(0, maxRows - 1) * ROW_GAP)
  return { positions, width, height }
}

export function FlowGraphView({
  model,
  selectedEncounterId,
  onSelectEncounter,
  onInspectEncounter,
  onPinNote,
}: {
  model: StudioAdventureModel
  selectedEncounterId: string
  onSelectEncounter: (id: string) => void
  onInspectEncounter: (id: string) => void
  onPinNote: (target: PinNoteTarget) => void
}) {
  const [filter, setFilter] = React.useState<FilterKind>("all")
  const [query, setQuery] = React.useState("")
  const [zoom, setZoom] = React.useState(0.85)
  const [pan, setPan] = React.useState({ x: 16, y: 16 })
  const [hoveredId, setHoveredId] = React.useState<string | null>(null)
  const draggingRef = React.useRef<{ x: number; y: number; panX: number; panY: number } | null>(null)

  const layout = React.useMemo(() => computeDagLayout(model.graph.nodes), [model.graph.nodes])
  const coveredSet = React.useMemo(() => new Set(model.playtest.coveredEncounterIds), [model.playtest.coveredEncounterIds])

  const matchingIds = React.useMemo(() => {
    const q = query.trim().toLowerCase()
    const set = new Set<string>()
    for (const n of model.graph.nodes) {
      if (filter === "branching" && n.outDegree < 2) continue
      if (filter === "combat" && n.mode !== "combat") continue
      if (filter === "exploration" && n.mode !== "exploration") continue
      if (filter === "endings" && !n.isEnding) continue
      if (filter === "unstaged" && n.hasStaging) continue
      if (filter === "uncovered" && coveredSet.has(n.id)) continue
      if (q && !n.title.toLowerCase().includes(q) && !n.id.toLowerCase().includes(q) && !n.group.toLowerCase().includes(q)) continue
      set.add(n.id)
    }
    return set
  }, [model.graph.nodes, filter, query, coveredSet])

  const focusId = hoveredId ?? selectedEncounterId
  const connectedIds = React.useMemo(() => {
    const set = new Set<string>()
    if (!focusId) return set
    set.add(focusId)
    for (const e of model.graph.edges) {
      if (e.from === focusId) set.add(e.to)
      if (e.to === focusId) set.add(e.from)
    }
    return set
  }, [focusId, model.graph.edges])

  const selectedNode = model.graph.nodes.find((n) => n.id === selectedEncounterId) ?? model.graph.nodes[0]
  const selectedDetail = selectedNode ? model.encounters[selectedNode.id] : undefined

  const stats = React.useMemo(() => {
    const nodes = model.graph.nodes
    return {
      total: nodes.length,
      branching: nodes.filter((n) => n.outDegree >= 2).length,
      combat: nodes.filter((n) => n.mode === "combat").length,
      exploration: nodes.filter((n) => n.mode === "exploration").length,
      endings: nodes.filter((n) => n.isEnding).length,
      unstaged: nodes.filter((n) => !n.hasStaging).length,
      uncovered: nodes.filter((n) => !coveredSet.has(n.id)).length,
    }
  }, [model.graph.nodes, coveredSet])

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if ((e.target as HTMLElement).closest("[data-node-card]")) return
    draggingRef.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y }
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!draggingRef.current) return
    setPan({
      x: draggingRef.current.panX + (e.clientX - draggingRef.current.x),
      y: draggingRef.current.panY + (e.clientY - draggingRef.current.y),
    })
  }

  function onPointerUp() {
    draggingRef.current = null
  }

  function resetView() {
    setZoom(0.85)
    setPan({ x: 16, y: 16 })
  }

  return (
    <div className="grid h-full min-h-0 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="flex min-h-0 flex-col overflow-hidden">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-2 border-b border-(--up-line) bg-(--up-bg) px-4 py-2.5">
          <div className="relative min-w-[190px] flex-1 max-w-xs">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-(--up-muted)" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter encounters..."
              plain
              className="up-field !h-8 !pl-8 !text-xs"
            />
          </div>
          <div className="flex flex-wrap items-center gap-1">
            {(
              [
                ["all", `All (${stats.total})`],
                ["branching", `Branching (${stats.branching})`],
                ["exploration", `Explore (${stats.exploration})`],
                ["combat", `Combat (${stats.combat})`],
                ["endings", `Endings (${stats.endings})`],
                ["unstaged", `Unstaged (${stats.unstaged})`],
                ["uncovered", `No Probes (${stats.uncovered})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`up-pill cursor-pointer ${filter === key ? "is-accent" : ""}`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="ml-auto flex items-center gap-1">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.35, +(z - 0.12).toFixed(2)))}
              className="up-btn is-xs !px-2"
              title="Zoom out"
            >
              <ZoomOut className="size-3.5" />
            </button>
            <span className="w-11 text-center font-mono text-[11px] text-(--up-muted)">{Math.round(zoom * 100)}%</span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.5, +(z + 0.12).toFixed(2)))}
              className="up-btn is-xs !px-2"
              title="Zoom in"
            >
              <ZoomIn className="size-3.5" />
            </button>
            <button type="button" onClick={resetView} className="up-btn is-xs !px-2" title="Reset view">
              <Maximize2 className="size-3.5" />
            </button>
          </div>
        </div>

        {/* Pan/Zoom DAG Canvas */}
        <div
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          className="relative min-h-0 flex-1 cursor-grab overflow-hidden bg-(--up-raise) active:cursor-grabbing select-none"
          style={{
            backgroundImage: "radial-gradient(circle, var(--up-line) 1px, transparent 1px)",
            backgroundSize: "22px 22px",
          }}
        >
          <div
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              transformOrigin: "0 0",
              width: layout.width,
              height: layout.height,
            }}
            className="relative"
          >
            {/* Edges SVG */}
            <svg width={layout.width} height={layout.height} className="pointer-events-none absolute inset-0 overflow-visible">
              <defs>
                <marker id="studio-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="var(--up-muted)" />
                </marker>
                <marker id="studio-arrow-accent" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="var(--up-accent)" />
                </marker>
              </defs>
              {model.graph.edges.map((edge: StudioGraphEdge) => {
                const fromPos = layout.positions.get(edge.from)
                const toPos = layout.positions.get(edge.to)
                if (!fromPos || !toPos) return null
                const isHighlighted = edge.from === focusId || edge.to === focusId
                const isDimmed =
                  (filter !== "all" || query.trim() !== "") && !matchingIds.has(edge.from) && !matchingIds.has(edge.to)

                const x1 = fromPos.x + NODE_W
                const y1 = fromPos.y + NODE_H / 2
                const x2 = toPos.x
                const y2 = toPos.y + NODE_H / 2
                const dx = Math.max(40, Math.abs(x2 - x1) * 0.45)

                const d = edge.isBackEdge
                  ? `M ${x1} ${y1} C ${x1 + 55} ${y1 - 48}, ${x2 - 55} ${y2 - 48}, ${x2} ${y2}`
                  : `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`

                return (
                  <path
                    key={edge.id}
                    d={d}
                    fill="none"
                    stroke={isHighlighted ? "var(--up-accent)" : edge.isRescue ? "#c27828" : "var(--up-muted)"}
                    strokeWidth={isHighlighted ? 2.4 : 1.3}
                    strokeDasharray={edge.isBackEdge ? "5 4" : undefined}
                    opacity={isDimmed ? 0.14 : isHighlighted ? 0.95 : 0.42}
                    markerEnd={isHighlighted ? "url(#studio-arrow-accent)" : "url(#studio-arrow)"}
                  />
                )
              })}
            </svg>

            {/* Nodes */}
            {model.graph.nodes.map((node) => {
              const pos = layout.positions.get(node.id)
              if (!pos) return null
              const isSelected = node.id === selectedEncounterId
              const isMatched = matchingIds.has(node.id)
              const isRelated = connectedIds.has(node.id)
              const dimmed = !isMatched || (hoveredId !== null && !isRelated)
              const lookDotColor =
                node.lookStatus === "play" ? "#2f855a" : node.lookStatus === "blockout" ? "#b7791f" : "#c53030"

              return (
                <button
                  key={node.id}
                  type="button"
                  data-node-card
                  onClick={() => onSelectEncounter(node.id)}
                  onDoubleClick={() => onInspectEncounter(node.id)}
                  onMouseEnter={() => setHoveredId(node.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  style={{ left: pos.x, top: pos.y, width: NODE_W, height: NODE_H }}
                  className={`absolute flex flex-col justify-between rounded-md border px-3 py-2 text-left shadow-xs transition-[border-color,box-shadow,opacity] duration-150 ease-snap ${
                    isSelected
                      ? "border-(--up-accent) bg-(--up-bg) ring-2 ring-(--up-accent)/30"
                      : "border-(--up-line) bg-(--up-bg) hover:border-(--up-accent)/70"
                  } ${dimmed ? "opacity-25" : "opacity-100"}`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="flex items-center gap-1 font-sans text-[10px] font-semibold uppercase tracking-[0.07em] text-(--up-muted)">
                      {node.mode === "combat" ? (
                        <Swords className="size-3 text-red-600/80" />
                      ) : (
                        <Compass className="size-3 text-emerald-700/80" />
                      )}
                      {node.isStart ? "Start" : node.isEnding ? "Ending" : node.isRescue ? "Rescue" : node.mode}
                    </span>
                    <div className="flex items-center gap-1">
                      {node.level && (
                        <span className="rounded bg-(--up-accent)/15 px-1 font-mono text-[9px] font-semibold text-(--up-accent)">
                          L{node.level}
                        </span>
                      )}
                      {node.rest && (
                        <span className="rounded bg-(--up-raise) px-1 font-mono text-[9px] text-(--up-muted)">
                          {node.rest === "long" ? "LR" : "SR"}
                        </span>
                      )}
                      {node.isUnreachable && <ShieldAlert className="size-3 text-amber-600" />}
                      <span
                        className="size-2 rounded-full"
                        style={{ backgroundColor: lookDotColor }}
                        title={`Stage look: ${node.lookStatus}`}
                      />
                    </div>
                  </div>

                  <div className="truncate font-serif text-sm font-semibold leading-tight text-(--up-strong)">
                    {node.title}
                  </div>

                  <div className="flex items-center justify-between font-mono text-[10px] text-(--up-faint)">
                    <span>
                      {node.npcCount} NPC · {node.hotspotCount} HS
                    </span>
                    <span>
                      {node.outDegree}→ {node.probeCount > 0 ? `· ${node.probeCount}p` : ""}
                    </span>
                  </div>
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {/* Selected Node Quick Inspector */}
      <aside className="flex min-h-0 flex-col border-t border-(--up-line) bg-(--up-bg) lg:border-t-0 lg:border-l">
        {selectedNode && selectedDetail ? (
          <>
            <div className="border-b border-(--up-line) bg-(--up-raise) p-4">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="up-tag">{selectedNode.group}</span>
                <span className="up-tag">{selectedNode.mode}</span>
                {selectedNode.isStart && <span className="up-pill is-accent">Start</span>}
                {selectedNode.isEnding && (
                  <span className="up-pill is-accent">
                    <Flag className="size-3" /> Ending
                  </span>
                )}
              </div>
              <h3 className="mt-2 font-serif text-xl font-semibold text-(--up-strong)">{selectedDetail.title}</h3>
              <div className="mt-1 font-mono text-[11px] text-(--up-faint)">{selectedDetail.id}</div>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="plain"
                  onClick={() => onInspectEncounter(selectedDetail.id)}
                  className="up-btn is-primary is-xs"
                >
                  Open Scene Inspector
                  <ArrowRight className="size-3.5" />
                </Button>
                <Button
                  type="button"
                  variant="plain"
                  onClick={() =>
                    onPinNote({
                      targetType: "encounter",
                      targetId: selectedDetail.id,
                      targetLabel: selectedDetail.title,
                      sourcePath: selectedDetail.sourcePath,
                    })
                  }
                  className="up-btn is-xs"
                >
                  <Pin className="size-3.5" />
                  Pin Note
                </Button>
              </div>
            </div>

            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 text-sm">
              <div className="grid grid-cols-2 gap-2">
                <Metric label="Stage" value={selectedDetail.stage.hasStaging ? selectedDetail.stage.lookStatus : "Missing"} />
                <Metric label="Hotspots" value={String(selectedDetail.hotspots.length)} />
                <Metric label="NPCs" value={String(selectedDetail.npcs.length)} />
                <Metric
                  label="Probes"
                  value={String(selectedDetail.probes.checkProbes.length + selectedDetail.probes.sceneProbes.length)}
                />
              </div>

              {selectedDetail.intro && (
                <div>
                  <div className="mb-1 font-sans text-2xs font-semibold uppercase tracking-[0.08em] text-(--up-muted)">
                    Intro Preview
                  </div>
                  <p className="line-clamp-5 font-serif text-sm leading-6 text-(--up-text)">{selectedDetail.intro}</p>
                </div>
              )}

              <div>
                <div className="mb-1.5 font-sans text-2xs font-semibold uppercase tracking-[0.08em] text-(--up-muted)">
                  Outgoing ({selectedDetail.outgoing.length})
                </div>
                {selectedDetail.outgoing.length === 0 ? (
                  <div className="text-xs text-(--up-faint)">No outgoing transitions (terminal scene).</div>
                ) : (
                  <div className="space-y-1.5">
                    {selectedDetail.outgoing.map((edge) => {
                      const target = model.encounters[edge.to]
                      return (
                        <div key={edge.id} className="rounded border border-(--up-line) bg-(--up-raise) p-2">
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => onSelectEncounter(edge.to)}
                              className="truncate font-serif text-sm font-semibold text-(--up-accent) hover:underline"
                            >
                              → {target?.title ?? edge.to}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onPinNote({
                                  targetType: "edge",
                                  targetId: `${edge.from}->${edge.to}`,
                                  targetLabel: `${selectedDetail.title} → ${target?.title ?? edge.to}`,
                                  sourcePath: selectedDetail.sourcePath,
                                })
                              }
                              className="text-(--up-muted) hover:text-(--up-strong)"
                              title="Pin note to this transition"
                            >
                              <Pin className="size-3" />
                            </button>
                          </div>
                          {edge.condition && <p className="mt-1 text-xs leading-4 text-(--up-muted)">{edge.condition}</p>}
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>

              <div>
                <div className="mb-1.5 font-sans text-2xs font-semibold uppercase tracking-[0.08em] text-(--up-muted)">
                  Incoming ({selectedDetail.incoming.length})
                </div>
                {selectedDetail.incoming.length === 0 ? (
                  <div className="text-xs text-(--up-faint)">None ({selectedNode.isStart ? "start encounter" : "unreachable"}).</div>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {selectedDetail.incoming.map((edge) => (
                      <button
                        key={edge.id}
                        type="button"
                        onClick={() => onSelectEncounter(edge.from)}
                        className="up-pill cursor-pointer hover:border-(--up-accent)"
                      >
                        ← {model.encounters[edge.from]?.title ?? edge.from}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </>
        ) : null}
      </aside>
    </div>
  )
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded border border-(--up-line) bg-(--up-raise) px-2.5 py-2">
      <div className="font-sans text-[10px] font-semibold uppercase tracking-[0.08em] text-(--up-faint)">{label}</div>
      <div className="mt-0.5 font-serif text-base font-semibold capitalize text-(--up-strong)">{value}</div>
    </div>
  )
}
