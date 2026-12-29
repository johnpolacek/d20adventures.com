import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@d20/ui/alert-dialog"
import { Button, Steady } from "@d20/ui/button"
import { Check, Copy, Download, ExternalLink, RefreshCw, Trash2 } from "@d20/ui/pen-icons"
import { Presence } from "@d20/ui/presence"
import { Switch } from "@d20/ui/switch"
import { cn } from "@/lib/utils"
import { useEffect, useState } from "react"
import { openSite } from "./bridge"
import { clearDiagnostics, exportDiagnosticsBundle, getDiagnostics, subscribeDiagnostics } from "./diagnostics"
import type { PlaytestingHook } from "./playtesting"

function formatTime(ms: number | undefined): string {
  if (!ms) return "Never"
  return new Date(ms).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })
}

export function PlaytestingSettingsSection(props: { playtesting: PlaytestingHook }) {
  const { playtesting } = props
  const [diagEntries, setDiagEntries] = useState(() => getDiagnostics())
  const [inspectOpen, setInspectOpen] = useState(false)
  const [copiedId, setCopiedId] = useState(false)
  const [copiedDiag, setCopiedDiag] = useState(false)
  const [exportedDiag, setExportedDiag] = useState(false)

  useEffect(() => subscribeDiagnostics((next) => setDiagEntries([...next])), [])

  const { preferences, queue, installationId, env } = playtesting
  const hasQueued = queue.pendingEvents > 0 || queue.pendingTranscripts > 0
  const anyEnabled = preferences.statsAndDiagnostics || preferences.transcripts

  const copyInstallId = () => {
    if (!installationId) return
    void navigator.clipboard?.writeText(installationId).then(() => {
      setCopiedId(true)
      setTimeout(() => setCopiedId(false), 1800)
    })
  }

  const buildExportJson = () =>
    JSON.stringify(
      exportDiagnosticsBundle({
        appVersion: env.appVersion,
        os: env.os,
        osVersion: env.osVersion,
        arch: env.arch,
        gpuRenderer: env.gpuRenderer,
        sessionId: playtesting.activeSessionId ?? undefined,
      }),
      null,
      2
    )

  const copyDiagnostics = () => {
    void navigator.clipboard?.writeText(buildExportJson()).then(() => {
      setCopiedDiag(true)
      setTimeout(() => setCopiedDiag(false), 1800)
    })
  }

  const exportDiagnosticsFile = () => {
    try {
      const blob = new Blob([buildExportJson()], { type: "application/json" })
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = `d20-diagnostics-${new Date().toISOString().slice(0, 10)}.json`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
      setExportedDiag(true)
      setTimeout(() => setExportedDiag(false), 1800)
    } catch {}
  }

  return (
    <div className="mt-4 space-y-3 rounded-xl border border-white/10 bg-black/55 p-5">
      <div className="flex items-start justify-between gap-4 rounded-lg border border-white/10 bg-white/[0.03] px-3.5 py-3">
        <div className="min-w-0 space-y-1">
          <div id="settings-stats-label" className="font-display text-base text-white">
            Share gameplay statistics &amp; technical diagnostics
          </div>
          <p className="font-sans text-xs leading-relaxed text-white/65">
            Helps us spot broken encounters, slow models, slow scenes, and rendering errors (WebAssembly, Meshopt, KTX2, WebGL, asset loading). Uses random pseudonymous IDs — never collects API keys, credentials, private file paths, or complete saves.
          </p>
        </div>
        <Switch
          checked={preferences.statsAndDiagnostics}
          disabled={playtesting.savingPrefs || playtesting.deleting}
          aria-labelledby="settings-stats-label"
          onCheckedChange={(checked) =>
            void playtesting.updatePreferences({
              statsAndDiagnostics: checked,
              transcripts: preferences.transcripts,
              markPrompted: true,
            })
          }
          className="mt-1 shrink-0"
        />
      </div>

      <div className="flex items-start justify-between gap-4 rounded-lg border border-white/10 bg-white/[0.03] px-3.5 py-3">
        <div className="min-w-0 space-y-1">
          <div id="settings-transcripts-label" className="font-display text-base text-white">
            Share solo adventure transcripts (AI GM improvement)
          </div>
          <p className="font-sans text-xs leading-relaxed text-white/65">
            Shares structured solo story beats (your actions, GM narration, NPC dialogue, dice rolls, outcomes, transitions, and timing) privately with D20 maintainers. Multiplayer games are excluded, and transcripts are not automatically sent to external AI providers.
          </p>
          <p className="font-sans text-3xs text-accent-200/85">
            Not anonymous: written player actions may contain personal information.
          </p>
        </div>
        <Switch
          checked={preferences.transcripts}
          disabled={playtesting.savingPrefs || playtesting.deleting}
          aria-labelledby="settings-transcripts-label"
          onCheckedChange={(checked) =>
            void playtesting.updatePreferences({
              statsAndDiagnostics: preferences.statsAndDiagnostics,
              transcripts: checked,
              markPrompted: true,
            })
          }
          className="mt-1 shrink-0"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-white/[0.02] px-3.5 py-2.5 font-sans text-xs text-white/65">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <span>Installation ID:</span>
            <code className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-3xs text-white/85">
              {installationId || "Not initialized"}
            </code>
            {installationId && (
              <Button variant="plain" size="xs" type="button" onClick={copyInstallId} className="inline-flex items-center gap-1 text-3xs text-accent-300 hover:text-accent-200">
                <Steady busy={copiedId} label={<><Check aria-hidden="true" className="size-3" /> Copied</>}>
                  <Copy aria-hidden="true" className="size-3" /> Copy
                </Steady>
              </Button>
            )}
          </div>
          <div className="text-3xs text-white/50">
            {anyEnabled ? (
              <>
                Queued: {queue.pendingEvents} events, {queue.pendingTranscripts} transcripts · Last upload: {formatTime(queue.lastUploadedAt)}
                {queue.lastError ? ` · Deferred: ${queue.lastError}` : ""}
              </>
            ) : (
              "Sharing is off. Nothing is queued or sent to D20 Adventures."
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {anyEnabled && hasQueued && (
            <Button
              variant="outline"
              size="xs"
              type="button"
              loading={playtesting.flushing}
              loadingLabel="Uploading…"
              onClick={() => void playtesting.flushNow()}
            >
              <RefreshCw aria-hidden="true" className="size-3" />
              Upload now
            </Button>
          )}
          <Button variant="outline" size="xs" type="button" onClick={() => void openSite("/privacy")}>
            <ExternalLink aria-hidden="true" className="size-3" />
            Privacy Policy
          </Button>
          <AlertDialog>
            <AlertDialogTrigger
              render={
                <Button variant="outline" size="xs" type="button" disabled={playtesting.deleting} className="border-red-400/35 text-red-200 hover:border-red-400/60 hover:bg-red-500/10">
                  <Trash2 aria-hidden="true" className="size-3" />
                  Delete my shared data
                </Button>
              }
            />
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete shared playtesting data?</AlertDialogTitle>
                <AlertDialogDescription>
                  This permanently removes all playtesting statistics, technical diagnostics, and shared transcripts stored for this installation ID, clears any unsent local queue, rotates your pseudonymous ID, and turns sharing off. Your local saved games and heroes stay untouched.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction variant="destructive" onClick={() => void playtesting.deleteSharedData()}>
                  Delete shared data
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>

      {playtesting.deleteMessage && (
        <p role="status" className="px-1 font-sans text-xs text-accent-200">
          {playtesting.deleteMessage}
        </p>
      )}

      {/* Local Diagnostic Buffer — always available locally even when telemetry sharing is disabled. */}
      <div className="space-y-2.5 rounded-lg border border-white/10 bg-white/[0.03] px-3.5 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="font-display text-base text-white">Local Diagnostic Buffer</div>
            <p className="font-sans text-xs text-white/60">
              {diagEntries.length} sanitized technical {diagEntries.length === 1 ? "event" : "events"} stored locally on this device (max 200). Inspect, copy, or export anytime — even with sharing off.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button variant="outline" size="xs" type="button" onClick={() => setInspectOpen((v) => !v)}>
              {inspectOpen ? "Hide log" : "Inspect"}
            </Button>
            <Button
              variant="outline"
              size="xs"
              type="button"
              onClick={copyDiagnostics}
              className={cn(copiedDiag && "border-roll-success/45 bg-roll-success/20 text-roll-success")}
            >
              <Steady busy={copiedDiag} label={<><Check aria-hidden="true" className="size-3" /> Copied</>}>
                <Copy aria-hidden="true" className="size-3" /> Copy JSON
              </Steady>
            </Button>
            <Button variant="outline" size="xs" type="button" onClick={exportDiagnosticsFile}>
              <Steady busy={exportedDiag} label={<><Check aria-hidden="true" className="size-3" /> Saved</>}>
                <Download aria-hidden="true" className="size-3" /> Export
              </Steady>
            </Button>
            {diagEntries.length > 0 && (
              <Button variant="ghost" size="xs" type="button" onClick={clearDiagnostics}>
                Clear
              </Button>
            )}
          </div>
        </div>

        <Presence show={inspectOpen} motion="drop" asChild>
          {inspectOpen && (
            <div className="max-h-64 space-y-2 overflow-y-auto rounded-md border border-white/10 bg-black/70 p-3 font-mono text-3xs">
              {diagEntries.length === 0 ? (
                <p className="font-sans text-xs text-white/50">No technical diagnostics recorded in this buffer yet.</p>
              ) : (
                [...diagEntries].reverse().map((entry) => (
                  <div key={entry.id} className="space-y-0.5 border-b border-white/10 pb-2 last:border-0 last:pb-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-white/45">{new Date(entry.ts).toLocaleTimeString()}</span>
                      <span
                        className={cn(
                          "rounded px-1.5 py-0.5 text-[10px] uppercase",
                          entry.severity === "fatal"
                            ? "bg-red-500/25 text-red-200"
                            : entry.severity === "error"
                              ? "bg-amber-500/20 text-amber-200"
                              : "bg-white/10 text-white/75"
                        )}
                      >
                        {entry.category}
                      </span>
                      <span className="text-accent-200">{entry.code}</span>
                      {entry.encounterId && <span className="text-white/50">@{entry.encounterId}</span>}
                    </div>
                    <p className="text-white/85">{entry.message}</p>
                    {entry.assetPath && <p className="text-white/50">asset: {entry.assetPath}</p>}
                  </div>
                ))
              )}
            </div>
          )}
        </Presence>
      </div>
    </div>
  )
}
