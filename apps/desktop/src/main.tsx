import { Toaster } from "@d20/ui/toast"
import "@fontsource-variable/literata/opsz.css"
import "@fontsource-variable/literata/opsz-italic.css"
import "@fontsource/rethink-sans/400.css"
import "@fontsource/rethink-sans/500.css"
import "@fontsource/rethink-sans/600.css"
import "@fontsource/rethink-sans/700.css"
import "@fontsource/syne-mono/400.css"
import { setNarratorEngine } from "@d20/ui/sound/narrator"
import { invoke, isTauri } from "@tauri-apps/api/core"
import { createRoot } from "react-dom/client"
import { narratorEngine } from "./bridge"
import { DesktopErrorBoundary } from "./error-boundary"
import { DesktopGame } from "./play"
import { loadStages } from "./stage-data"
import { serveAppFiles } from "./files"
import { installAudioDiag } from "./audio-diag"
import { installDevLog } from "./dev-log"
import { installStageDiagnosticCapture, recordDiagnostic } from "./diagnostics"
import "./style.css"
installStageDiagnosticCapture()
addEventListener("error", (e) => {
  const err = e.error instanceof Error ? e.error : null
  recordDiagnostic({
    source: "window.error",
    message: err ? `${err.name}: ${err.message}` : e.message || "Uncaught window error",
    stack: err?.stack,
  })
})
addEventListener("unhandledrejection", (e) => {
  const err = e.reason instanceof Error ? e.reason : null
  recordDiagnostic({
    source: "unhandledrejection",
    message: err ? `${err.name}: ${err.message}` : String(e.reason ?? "Unhandled promise rejection"),
    stack: err?.stack,
  })
})
// The app's narrator runs in Node. A browser tab in development keeps the browser's.
if (isTauri()) setNarratorEngine(narratorEngine)
if (import.meta.env.DEV) {
  installDevLog()
  installAudioDiag()
}
if (import.meta.env.DEV && import.meta.env.VITE_D20_TRACE) void import("./dev-trace").then((m) => m.installDevTrace())
// The scenes come from the app's adventure packages, so they are loaded before anything shows.
// The stage's files come from the app's own file server (files.ts).
const start = () =>
  Promise.all([loadStages(), serveAppFiles()]).then(() =>
    createRoot(document.getElementById("root")!).render(
      <DesktopErrorBoundary>
        <DesktopGame />
        <Toaster />
      </DesktopErrorBoundary>
    )
  )
// In a browser tab during development there is no Tauri, so the bridge goes to the dev server instead.
if (import.meta.env.DEV && !isTauri()) void import("./preview").then((m) => m.installPreview()).then(start)
else start()

// Development only: Cmd+R (Ctrl+R) reloads the window, so a save edited on disk shows without restarting the app.
if (import.meta.env.DEV)
  addEventListener("keydown", (e) => {
    if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== "r") return
    e.preventDefault()
    location.reload()
  })

// Release checks (D20_RENDER_REPORT): whether the stage came up, any errors, and its frame rate and draw counts
// sampled each second for the first 50 s. The app writes the report only when that variable is set.
if (isTauri()) {
  const errors: string[] = []
  const seenCrashes = new Set<string>()
  const reportCrash = (source: string, message: string, stack?: string) => {
    const key = `${source}:${message}`
    if (seenCrashes.size >= 25 || seenCrashes.has(key)) return
    seenCrashes.add(key)
    void invoke("log_crash", { source, message, stack: stack ?? null }).catch(() => {})
  }
  addEventListener("error", (e) => {
    errors.push(e.message)
    const err = e.error instanceof Error ? e.error : null
    reportCrash("window.error", err ? `${err.name}: ${err.message}` : e.message, err?.stack)
  })
  addEventListener("unhandledrejection", (e) => {
    const err = e.reason instanceof Error ? e.reason : null
    const message = err ? `${err.name}: ${err.message}` : String(e.reason)
    errors.push(message)
    reportCrash("unhandledrejection", message, err?.stack)
  })
  // Errors the app catches and logs, such as a stage that failed to build.
  const logged = console.error.bind(console)
  console.error = (...parts: unknown[]) => {
    errors.push(parts.map((p) => (p instanceof Error ? `${p.name}: ${p.message}` : String(p))).join(" "))
    logged(...parts)
  }
  const stage = () => (window as unknown as { __stage?: { stats: () => Record<string, unknown> } }).__stage
  const samples: Record<string, unknown>[] = []
  const sampler = setInterval(() => {
    const s = stage()?.stats()
    if (s) samples.push({ t: Math.round(performance.now() / 1000), visible: document.visibilityState, fps: s.fps, calls: s.calls, triangles: s.triangles, tier: s.tier, dpr: s.dpr, shot: s.shot })
  }, 1000)
  const report = (final: boolean) =>
    void invoke("render_report", {
      report: {
        ready: Boolean(stage()),
        final,
        errors,
        visibility: document.visibilityState,
        resources: performance.getEntriesByType("resource").map((e) => ({ name: e.name, duration: e.duration })),
        samples,
      },
    })
  setTimeout(() => report(false), 20000)
  setTimeout(() => {
    clearInterval(sampler)
    report(true)
  }, 50000)
}
