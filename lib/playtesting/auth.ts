import { createHash, createHmac } from "node:crypto"
import type { PlaytestEvent } from "@d20/gm-core/telemetry"

export const INSTALL_SECRET_HEADER = "x-d20-install-secret"

export function hashInstallationSecret(secret: string): string {
  return createHash("sha256").update(secret).digest("hex")
}

export function extractInstallSecret(request: Request): string | null {
  const raw = request.headers.get(INSTALL_SECRET_HEADER)?.trim()
  if (!raw || raw.length < 16 || raw.length > 256) return null
  return raw
}

export function extractClientIp(request: Request): string {
  const vercelIp = request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim()
  if (vercelIp) return vercelIp
  const realIp = request.headers.get("x-real-ip")?.trim()
  if (realIp) return realIp
  const cfIp = request.headers.get("cf-connecting-ip")?.trim()
  if (cfIp) return cfIp
  const xffParts = request.headers
    .get("x-forwarded-for")
    ?.split(",")
    .map((p) => p.trim())
    .filter(Boolean)
  if (xffParts && xffParts.length > 0) return xffParts[xffParts.length - 1]!
  return "unknown"
}

/**
 * Computes an ephemeral hourly HMAC bucket from the caller IP so rate limiting works without storing raw IPs.
 */
export function hourlyIpBucket(request: Request, kind: "events" | "transcript" | "delete"): string {
  const ip = extractClientIp(request)
  const hour = Math.floor(Date.now() / 3_600_000)
  const key = process.env.STORE_SERVER_SECRET || "d20-dev-rate-limit-salt"
  const digest = createHmac("sha256", key).update(`${hour}:${ip}`).digest("hex").slice(0, 16)
  return `ip:${kind}:${hour}:${digest}`
}

export function hourlyInstallBucket(installationId: string, kind: "events" | "transcript" | "delete"): string {
  const hour = Math.floor(Date.now() / 3_600_000)
  return `inst:${kind}:${hour}:${installationId}`
}

export function dailyGlobalBucket(kind: "events" | "transcript" | "delete"): string {
  const day = new Date().toISOString().slice(0, 10)
  return `global:${kind}:${day}`
}

/**
 * Production ingestion stays off by default until PLAYTESTING_INGEST_ENABLED=1 is explicitly configured.
 * Development and test environments allow ingestion unless PLAYTESTING_INGEST_ENABLED=0.
 */
export function isPlaytestingIngestEnabled(): boolean {
  const raw = process.env.PLAYTESTING_INGEST_ENABLED?.trim()
  if (raw === "1" || raw === "true") return true
  if (raw === "0" || raw === "false") return false
  return process.env.NODE_ENV !== "production"
}

export function summarizePlaytestEvent(event: PlaytestEvent): string {
  switch (event.type) {
    case "session_started":
      return `${event.data.launchKind === "resume" ? "Resumed" : "Started"} ${event.data.adventureId} (${event.data.provider}${event.data.model ? ` / ${event.data.model}` : ""})`
    case "session_settings_changed": {
      const parts: string[] = []
      if (event.data.provider) parts.push(`GM ${event.data.provider}${event.data.model ? `/${event.data.model}` : ""}`)
      if (event.data.graphicsTier) parts.push(`graphics ${event.data.graphicsTier}`)
      if (event.data.playbackSpeed) parts.push(`speed ${event.data.playbackSpeed}`)
      if (event.data.stageMotion !== undefined) parts.push(`motion ${event.data.stageMotion ? "on" : "off"}`)
      return parts.length ? `Updated settings: ${parts.join(", ")}` : "Session progress heartbeat"
    }
    case "session_ended":
      return `Session ${event.data.outcome}${event.data.reason ? ` (${event.data.reason.replace(/_/g, " ")})` : ""}`
    case "encounter_entered":
      return `Entered ${event.data.encounterTitle || event.data.encounterId}${event.data.isCombat ? " (combat)" : ""}`
    case "encounter_exited":
      return `Left ${event.data.encounterId} (${Math.round(event.data.durationMs / 1000)}s)`
    case "action_submitted":
      return `${event.data.actionKind}${event.data.inputSource ? ` [${event.data.inputSource}]` : ""}`
    case "check_resolved":
      return `${event.data.checkKind} check ${event.data.success ? "passed" : "failed"}${event.data.critical ? " (crit)" : ""}`
    case "combat_started":
      return `Combat started in ${event.data.encounterId}`
    case "combat_ended":
      return `Combat ended in ${event.data.encounterId}${event.data.rounds ? ` (${event.data.rounds} rounds)` : ""}`
    case "gm_call":
      return `GM ${event.data.commandKind} · ${event.data.ok ? `${event.data.latencyMs}ms` : event.data.timedOut ? "timeout" : event.data.errorCode || "failed"}${event.data.retries > 0 ? ` (${event.data.retries} retry)` : ""}`
    case "scene_loaded":
      return `${event.data.encounterId} loaded in ${(event.data.waitMs / 1000).toFixed(1)}s`
    case "scene_played":
      return `${event.data.encounterId} ran at ${Math.round(event.data.fps)} fps${event.data.freezes ? `, ${event.data.freezes} freezes, longest ${event.data.longestFreezeMs}ms` : ""}`
    case "technical_error":
      return `[${event.data.category}] ${event.data.code}: ${event.data.message.slice(0, 120)}`
    case "feedback_linked":
      return `Linked ${event.data.kind} feedback${event.data.rating ? ` (${event.data.rating}/5)` : ""}`
    case "app_launched":
      return `App launched (${event.data.detectedProviders.length ? event.data.detectedProviders.join(", ") : "no CLI detected"})${event.data.linkedAccount ? " · linked" : ""}`
  }
}

export function eventEncounterId(event: PlaytestEvent): string | undefined {
  if ("encounterId" in event.data && typeof event.data.encounterId === "string") return event.data.encounterId
  return undefined
}

export function eventTurnOrder(event: PlaytestEvent): number | undefined {
  if ("turnOrder" in event.data && typeof event.data.turnOrder === "number") return event.data.turnOrder
  return undefined
}
