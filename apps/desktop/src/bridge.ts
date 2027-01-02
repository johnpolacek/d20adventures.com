import type { Ask } from "@d20/gm-core/ask"
import type { HeroConcept } from "@d20/gm-core/character/hero-draft"
import type { WayOffer } from "@d20/gm-core/services/way-offer"
import type { JournalData } from "@d20/gm-core/story/journal-book"
import { audioDiag } from "@d20/ui/sound/diag"
import type { NarratorEngine } from "@d20/ui/sound/narrator"
import { oneAtATime } from "@d20/ui/sound/speech-queue"
import { invoke } from "@tauri-apps/api/core"
import type { AccountCommand, AccountResponse } from "../runtime/account"
import type { FeedbackCommand, FeedbackResponse } from "../runtime/feedback"
import type { AdventureInfo, CatalogInfo, GameCommand } from "../runtime/game"
import type { Hero, HeroCommand, HeroDraft } from "../runtime/heroes"
import type { HostEvent } from "../runtime/host"
import type { HostCommand, HostResponse } from "../runtime/host-commands"
import type { PlaytestCommand, PlaytestResponse } from "../runtime/playtest"
import type { PlaytestingCommand, PlaytestingResponse } from "../runtime/playtesting"
import type { CheckpointSummary, Save, SaveSummary } from "../runtime/store"
import type { UpdateCheckResult } from "../runtime/update"

export type GameTelemetryCall = {
  commandKind: "start" | "reply" | "roll" | "continue" | "suggest" | "ask" | "react" | "banter" | "other"
  provider: string
  model?: string
  effort?: string
  latencyMs: number
  ok: boolean
  retries: number
  schemaRetries: number
  timedOut: boolean
  errorCode?: string
}

export type GameResponse = {
  state: Save | null
  // The save's journal, worked out by the runtime from the adventure's content (runtime/journal.ts).
  journal?: JournalData | null
  // The ways on each player's hero may click on this turn, by hero id (runtime/game.ts offersIn).
  offers?: Record<string, WayOffer>
  providers?: string[]
  adventures?: AdventureInfo[]
  catalog?: CatalogInfo[]
  heroes?: Hero[]
  saves?: SaveSummary[]
  checkpoints?: CheckpointSummary[]
  options?: { races: string[]; archetypes: string[] }
  draft?: HeroDraft
  concept?: HeroConcept
  // Painted hero art as data URLs, by hero id.
  art?: Record<string, { front: string; back: string; portrait: string }>
  telemetry?: { gmCalls: GameTelemetryCall[] }
  error?: string
}
export const send = (command: GameCommand | HeroCommand) => invoke<GameResponse>("game_command", { command })
export const ask: Ask = async (turnId, characterId, request) => {
  const result = await invoke<{ answer?: string }>("suggest_command", { command: { kind: "ask", turnId, characterId, request } })
  if (!result.answer) throw new Error("The GM couldn’t answer.")
  return result.answer
}
// Replies offered on a hero's turn. Rust runs it outside the game lock, so it never holds up an action.
export async function suggest(turnId: string, characterId: string) {
  const result = await invoke<{ suggestions?: { label: string; text: string }[]; error?: string }>("suggest_command", { command: { kind: "suggest", turnId, characterId } })
  if (result.error) throw new Error(result.error)
  return result.suggestions ?? []
}
// Creator playtester commands: run isolated persona playthroughs, propose encounter diffs, and re-test patched scenes.
export const playtest = (command: PlaytestCommand) => invoke<PlaytestResponse>("playtest_command", { command })
// The model a CLI runs as the GM, and its effort. Rust runs it outside the game lock too.
export type GmModel = { name?: string; effort?: string; source?: string; options?: { value: string; name: string; resolved?: string }[] }
export const gmModel = (provider: string) => invoke<{ model?: GmModel }>("model_command", { provider })
// Rust adds the Keychain token, so the webview never sends or sees it.
type AccountRequest = AccountCommand extends infer C ? (C extends { token?: string } ? Omit<C, "token"> : never) : never
export const account = (command: AccountRequest) => invoke<AccountResponse & { error?: string }>("account_command", { command })
// Feedback goes to the website through the account command, so Rust adds the token here too.
export const feedback = (command: Omit<FeedbackCommand, "token">) => invoke<FeedbackResponse | null>("account_command", { command })
export const openSite = (path: string) => invoke<void>("open_site", { path })
export type { UpdateCheckResult }
// Lightweight GitHub Releases update check. Runs in Node outside the game lock.
export const checkUpdate = () => invoke<UpdateCheckResult>("check_update")
// Opt-in playtesting & diagnostics queue, preferences, upload and self-service deletion. Runs outside the game lock.
export const playtesting = (command: PlaytestingCommand) => invoke<PlaytestingResponse>("playtesting_command", { command })
// Whether play needs a linked account, whether a token is stored, and which site this build talks to.
// Answered by Rust without a network call.
export type AccountInfo = {
  required: boolean
  linked: boolean
  site: string
  local: boolean
  canSwitchSite: boolean
  localSite: string
}
export const accountInfo = () => invoke<AccountInfo>("account_info")
// Dev builds only: switches between d20adventures.com and localhost without restarting the app.
export const setSiteUrl = (url: string) => invoke<AccountInfo>("set_site_url", { url })
// Optional local fal API key for host-run custom 3D figure generation. Stored 0600 on disk; never returned to the webview.
export const falKeyInfo = () => invoke<{ configured: boolean }>("fal_key_info")
export const setFalKey = (key: string) => invoke<{ configured: boolean }>("set_fal_key", { key })
export const clearFalKey = () => invoke<{ configured: boolean }>("clear_fal_key")
// Optional OpenAI-compatible HTTP endpoint (API key stored 0600 on disk; never returned to the webview).
export type OpenAiConfigInfo = { configured: boolean; baseUrl: string | null; model: string | null; hasApiKey: boolean }
export const openaiConfigInfo = () => invoke<OpenAiConfigInfo>("openai_config_info")
export const setOpenAiConfig = (baseUrl: string, apiKey?: string, model?: string) =>
  invoke<OpenAiConfigInfo>("set_openai_config", { baseUrl, apiKey: apiKey?.trim() || null, model: model?.trim() || null })
export const clearOpenAiConfig = () => invoke<OpenAiConfigInfo>("clear_openai_config")
export type HttpProviderTestResult = {
  ok: boolean
  code?: string
  provider?: string
  baseUrl?: string
  model?: string
  models?: string[]
  modelCount?: number
  warning?: string
  error?: string
}
export const testHttpProvider = (input: { provider: "lmstudio" | "ollama" | "openai"; baseUrl?: string; apiKey?: string; model?: string }) =>
  invoke<HttpProviderTestResult>("test_provider_command", {
    provider: input.provider,
    baseUrl: input.baseUrl?.trim() || null,
    apiKey: input.apiKey?.trim() || null,
    model: input.model?.trim() || null,
  })
// Hosting a website game. Rust adds the token, and runs the host worker that does the GM's jobs.
type HostRequest = HostCommand extends infer C ? (C extends { token?: string } ? Omit<C, "token" | "falKeyConfigured"> : never) : never
export const host = (command: HostRequest) => invoke<HostResponse>("host_command", { command })
export const hostStart = (adventureId: string, provider: string, model?: string) => invoke<void>("host_start", { adventureId, provider, model })
export const hostStop = () => invoke<void>("host_stop")
export type HostWorkerState = { adventureId: string | null; event: HostEvent | { type: "starting" | "stopped" } | null }
export const hostRunning = () => invoke<HostWorkerState>("host_running")
// The window filling the screen. Rust owns it, since the webview may not resize its own window.
export const toggleFullscreen = () => invoke<boolean>("toggle_fullscreen")
export const isFullscreen = () => invoke<boolean>("is_fullscreen")
// The narrator's voice, made in Node beside the game (runtime/narrator-main.ts): several times faster than in the
// webview. Audio comes back as 16-bit PCM. Pronunciations are cached and forwarded on speak so an idle-unloaded
// narrator keeps the adventure's names after Rust restarts it.
type NarratorReply = { ready?: boolean; audio?: string; rate?: number; error?: string; cold?: boolean; ms?: number }
// Rust answers one sentence at a time, in order, so those no longer wanted are dropped here, before they reach it.
const narratorTurn = oneAtATime()
let narratorNames: Parameters<NonNullable<NarratorEngine["names"]>>[0] | null = null
export const narratorEngine: NarratorEngine = {
  load: async () => {
    const started = Date.now()
    let r: NarratorReply
    try {
      r = await invoke<NarratorReply>("narrator_command", { command: { kind: "load" } })
    } catch (err) {
      audioDiag("narrator.ipc-error", { kind: "load", ipcMs: Date.now() - started, error: err instanceof Error ? err.message : String(err) })
      throw err
    }
    const ipcMs = Date.now() - started
    if (!r.ready) {
      audioDiag("narrator.ipc-error", { kind: "load", ipcMs, error: r.error ?? "not-ready" })
      throw new Error(r.error ?? "The narrator did not load.")
    }
    audioDiag("narrator.ipc-load", { ipcMs, cold: r.cold, workerMs: r.ms })
  },
  say: (text, voice, signal) => narratorTurn(async () => {
    const started = Date.now()
    const command = narratorNames ? { kind: "speak", text, voice, names: narratorNames } : { kind: "speak", text, voice }
    let r: NarratorReply
    try {
      r = await invoke<NarratorReply>("narrator_command", { command })
    } catch (err) {
      audioDiag("narrator.ipc-error", { kind: "speak", voice, chars: text.length, ipcMs: Date.now() - started, error: err instanceof Error ? err.message : String(err) })
      throw err
    }
    const ipcMs = Date.now() - started
    if (!r.audio || !r.rate) {
      audioDiag("narrator.ipc-error", { kind: "speak", voice, chars: text.length, ipcMs, error: r.error ?? "empty-audio" })
      throw new Error(r.error ?? "The narrator said nothing.")
    }
    if (r.cold || ipcMs > 2000) {
      audioDiag("narrator.ipc-slow", { voice, chars: text.length, ipcMs, workerMs: r.ms, cold: r.cold })
    }
    const bytes = Uint8Array.from(atob(r.audio), (c) => c.charCodeAt(0))
    const pcm = new Int16Array(bytes.buffer)
    const audio = new Float32Array(pcm.length)
    for (let i = 0; i < pcm.length; i++) audio[i] = pcm[i] / 0x8000
    return { audio, rate: r.rate }
  }, signal),
  names: async (names) => {
    narratorNames = names
    await invoke("narrator_command", { command: { kind: "names", names } })
  },
}
