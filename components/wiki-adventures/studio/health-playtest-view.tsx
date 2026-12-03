"use client"

import { AlertCircle, AlertTriangle, CheckCircle2, ClipboardCopy, Info, Pin, Terminal } from "@d20/ui/pen-icons"
import * as React from "react"
import { toast } from "@d20/ui/toast"
import type { PinNoteTarget, StudioAdventureModel, StudioHealthFinding } from "./types"

export function HealthPlaytestView({
  model,
  onInspectEncounter,
  onPinNote,
}: {
  model: StudioAdventureModel
  onInspectEncounter: (id: string) => void
  onPinNote: (target: PinNoteTarget) => void
}) {
  const [severityFilter, setSeverityFilter] = React.useState<"all" | "error" | "warning" | "info">("all")

  const errorCount = model.healthFindings.filter((f) => f.severity === "error").length
  const warningCount = model.healthFindings.filter((f) => f.severity === "warning").length
  const infoCount = model.healthFindings.filter((f) => f.severity === "info").length

  const filteredFindings = React.useMemo(() => {
    if (severityFilter === "all") return model.healthFindings
    return model.healthFindings.filter((f) => f.severity === severityFilter)
  }, [model.healthFindings, severityFilter])

  const totalEncounters = model.graph.nodes.length
  const coveredSet = new Set(model.playtest.coveredEncounterIds)
  const coveredCount = model.graph.nodes.filter((n) => coveredSet.has(n.id)).length
  const coveragePct = totalEncounters > 0 ? Math.round((coveredCount / totalEncounters) * 100) : 0
  const uncoveredNodes = model.graph.nodes.filter((n) => !coveredSet.has(n.id))

  const commands = [
    { label: "Validate packages", cmd: `pnpm packages:check` },
    { label: "Validate stage plans", cmd: `pnpm stage:plans:check` },
    { label: "Validate all probes (0 tokens)", cmd: `pnpm --dir apps/desktop eval:check` },
    ...(model.playtest.plans[0]
      ? [{ label: `Run playtest (${model.playtest.plans[0].id})`, cmd: `pnpm --dir apps/desktop playtest ${model.playtest.plans[0].id}` }]
      : []),
  ]

  async function copyCommand(cmd: string) {
    await navigator.clipboard.writeText(cmd)
    toast.success(`Copied: ${cmd}`)
  }

  return (
    <div className="grid h-full min-h-0 grid-cols-1 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      {/* Left: Health & Validation Findings */}
      <section className="flex min-h-0 flex-col border-b border-(--up-line) bg-(--up-bg) lg:border-r lg:border-b-0">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-(--up-line) bg-(--up-raise) px-5 py-3">
          <div className="flex items-center gap-2">
            <span className="font-serif text-base font-semibold text-(--up-strong)">Health Audit</span>
            <span className="up-tag capitalize">{model.validation.status}</span>
          </div>
          <div className="flex flex-wrap gap-1">
            {(
              [
                ["all", `All (${model.healthFindings.length})`],
                ["error", `Errors (${errorCount})`],
                ["warning", `Warnings (${warningCount})`],
                ["info", `Info (${infoCount})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setSeverityFilter(key)}
                className={`up-pill cursor-pointer ${severityFilter === key ? "is-accent" : ""}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-5">
          {filteredFindings.length === 0 ? (
            <div className="flex items-center gap-2 rounded-md border border-(--up-line) bg-(--up-raise) p-5 text-sm text-emerald-700">
              <CheckCircle2 className="size-4" />
              No findings in this filter.
            </div>
          ) : (
            filteredFindings.map((finding: StudioHealthFinding) => (
              <div key={finding.id} className="rounded-md border border-(--up-line) bg-(--up-raise) p-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-2">
                    {finding.severity === "error" ? (
                      <AlertCircle className="mt-0.5 size-4 shrink-0 text-red-600" />
                    ) : finding.severity === "warning" ? (
                      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
                    ) : (
                      <Info className="mt-0.5 size-4 shrink-0 text-(--up-muted)" />
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="up-tag">{finding.category}</span>
                        {finding.targetType === "encounter" && finding.targetId && (
                          <button
                            type="button"
                            onClick={() => onInspectEncounter(finding.targetId!)}
                            className="font-mono text-[11px] font-semibold text-(--up-accent) hover:underline"
                          >
                            {finding.targetId}
                          </button>
                        )}
                      </div>
                      <p className="mt-1 text-sm leading-5 text-(--up-strong)">{finding.message}</p>
                      {finding.sourcePath && (
                        <div className="mt-1 truncate font-mono text-[10px] text-(--up-faint)">{finding.sourcePath}</div>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onPinNote({
                        targetType: "finding",
                        targetId: finding.targetId ?? finding.id,
                        targetLabel: `${finding.category}: ${finding.targetId ?? finding.severity}`,
                        sourcePath: finding.sourcePath,
                      })
                    }
                    className="up-btn is-xs shrink-0"
                    title="Pin note for agent"
                  >
                    <Pin className="size-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Right: Playtest & Probe Coverage */}
      <section className="min-h-0 space-y-5 overflow-y-auto bg-(--up-raise) p-5">
        <div className="rounded-md border border-(--up-line) bg-(--up-bg) p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-serif text-lg font-semibold text-(--up-strong)">Playtest & Probe Coverage</h3>
            <span className="font-mono text-sm font-semibold text-(--up-accent)">
              {coveredCount}/{totalEncounters} ({coveragePct}%)
            </span>
          </div>
          <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-(--up-raise)">
            <div className="h-full bg-(--up-accent)" style={{ width: `${coveragePct}%` }} />
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            <StatCard label="Check Probes" value={model.playtest.checkProbes.length} />
            <StatCard label="Scene Probes" value={model.playtest.sceneProbes.length} />
            <StatCard label="Playtest Plans" value={model.playtest.plans.length} />
          </div>
        </div>

        {/* Copyable CLI Checks */}
        <div className="rounded-md border border-(--up-line) bg-(--up-bg) p-5">
          <h3 className="mb-2.5 flex items-center gap-1.5 font-sans text-2xs font-semibold uppercase tracking-[0.08em] text-(--up-muted)">
            <Terminal className="size-3.5" />
            Quick CLI Verification Commands
          </h3>
          <div className="space-y-2">
            {commands.map((c) => (
              <div key={c.cmd} className="flex items-center justify-between gap-2 rounded border border-(--up-line) bg-(--up-raise) px-3 py-2">
                <div className="min-w-0">
                  <div className="text-[11px] text-(--up-muted)">{c.label}</div>
                  <code className="block truncate font-mono text-xs text-(--up-strong)">{c.cmd}</code>
                </div>
                <button
                  type="button"
                  onClick={() => copyCommand(c.cmd)}
                  className="up-btn is-xs shrink-0"
                  title="Copy command"
                >
                  <ClipboardCopy className="size-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Playtest Plans */}
        {model.playtest.plans.length > 0 && (
          <div className="rounded-md border border-(--up-line) bg-(--up-bg) p-5">
            <h3 className="mb-2.5 font-sans text-2xs font-semibold uppercase tracking-[0.08em] text-(--up-muted)">
              Scripted Playtest Plans ({model.playtest.plans.length})
            </h3>
            <div className="space-y-2">
              {model.playtest.plans.map((plan) => (
                <div key={plan.id} className="rounded border border-(--up-line) bg-(--up-raise) p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-semibold text-(--up-strong)">{plan.id}</span>
                    <span className="up-tag">hero: {plan.hero}</span>
                  </div>
                  <div className="mt-1.5 text-[11px] text-(--up-muted)">
                    Covers {plan.encounters.length} scripted encounter{plan.encounters.length === 1 ? "" : "s"}.
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Uncovered Encounters */}
        <div className="rounded-md border border-(--up-line) bg-(--up-bg) p-5">
          <h3 className="mb-2.5 font-sans text-2xs font-semibold uppercase tracking-[0.08em] text-(--up-muted)">
            Encounters Without Probes or Plans ({uncoveredNodes.length})
          </h3>
          {uncoveredNodes.length === 0 ? (
            <div className="text-xs text-emerald-700">Every encounter has at least one linked probe or playtest step.</div>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {uncoveredNodes.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => onInspectEncounter(n.id)}
                  className="up-pill cursor-pointer hover:border-(--up-accent)"
                >
                  {n.title}
                </button>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  )
}

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded border border-(--up-line) bg-(--up-raise) p-2.5">
      <div className="font-serif text-xl font-semibold text-(--up-strong)">{value}</div>
      <div className="font-sans text-[10px] uppercase tracking-[0.06em] text-(--up-muted)">{label}</div>
    </div>
  )
}
