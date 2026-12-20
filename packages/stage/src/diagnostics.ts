export type StageDiagnosticCategory =
  | "wasm_init"
  | "meshopt_decode"
  | "ktx2_decode"
  | "webgl_context_loss"
  | "asset_load"
  | "missing_asset"
  | "runtime_exception"

export type StageDiagnosticEvent = {
  category: StageDiagnosticCategory
  code: string
  severity: "warning" | "error" | "fatal"
  source: string
  message: string
  assetPath?: string
  recoverable?: boolean
  stack?: string
  context?: Record<string, string | number | boolean>
}

type StageDiagnosticListener = (event: StageDiagnosticEvent) => void

const listeners = new Set<StageDiagnosticListener>()

export function onStageDiagnostic(listener: StageDiagnosticListener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function emitStageDiagnostic(event: StageDiagnosticEvent): void {
  for (const listener of listeners) {
    try {
      listener(event)
    } catch {
      // Diagnostics listeners must never disrupt stage rendering.
    }
  }
}

export function errorDetails(error: unknown): { message: string; stack?: string } {
  if (error instanceof Error) {
    return {
      message: `${error.name}: ${error.message}`.trim(),
      stack: error.stack,
    }
  }
  return { message: String(error ?? "Unknown error") }
}
