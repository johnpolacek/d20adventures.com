import { askGM } from "@d20/gm-core/services/ask-gm"
import { carriedCompanionRelationships, mergeRelationships } from "@d20/gm-core/story/relationships"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { dirname, join } from "node:path"
import { createInterface } from "node:readline"
import { locate } from "./cli.mjs"
import { probeHttpProviders, testHttpEndpoint } from "./openai-compatible.mjs"
import { describeModel } from "./sessions.mjs"
import { accountCommand, accountCommandSchema } from "./account"
import { applyCharacterUpdates } from "./characters"
import { feedbackCommand } from "./feedback"
import { floorAt } from "./floor"
import { adventureList, type CatalogInfo, commandSchema, type GameCommand, game, offersIn, type Packs, suggest, suggestCommandSchema, transitionsOf } from "./game"
import { creationOptions, type HeroCommand, type HeroDraft, heroCommand, heroCommandSchema } from "./heroes"
import { filesFetch, filesPlan } from "./files"
import { hostCommand, hostCommandSchema } from "./host-commands"
import { localLlm } from "./llm"
import { gameJournal } from "./journal"
import { loadPacks } from "./packs"
import { playtestCommand, playtestCommandSchema } from "./playtest"
import { playtestingCommand, playtestingCommandSchema } from "./playtesting"
import { useCreator } from "./scenes-node"
import { spotLog } from "./spot-watch"
import { LocalStore, readSave } from "./store"
import { checkUpdate } from "./update"

// stdout is only the IPC reply. Existing core debugging must not expose game prompts.
console.log = console.warn = console.error = () => {}
const bundled: Packs = JSON.parse(readFileSync(join(__dirname, "packs.json"), "utf8"))
const catalog: CatalogInfo[] = (() => {
  try {
    return JSON.parse(readFileSync(join(__dirname, "catalog.json"), "utf8"))
  } catch {
    return []
  }
})()
const savePath = process.argv[2]
const scratch = mkdtempSync(join(dirname(savePath), "session-"))
// A creator's own adventures in the data folder play beside the bundled ones (creator.ts).
useCreator(dirname(savePath))
let store: LocalStore | undefined
let model: ReturnType<typeof localLlm> | undefined
let finished = false
function cleanup() {
  if (finished) return
  finished = true
  model?.close()
  store?.close()
  rmSync(scratch, { recursive: true, force: true })
}
process.on("SIGTERM", () => {
  cleanup()
  process.exit(0)
})
process.on("SIGINT", () => {
  cleanup()
  process.exit(0)
})
const parentWatch = setInterval(() => {
  if (process.ppid === 1) {
    cleanup()
    process.exit(0)
  }
}, 2000)
const deadline = setTimeout(() => {
  cleanup()
  process.exit(1)
}, 480_000)
const lines = createInterface({ input: process.stdin })
async function main() {
  for await (const line of lines) {
    try {
      const input = JSON.parse(line)
      // Account commands talk to the website only. They never open the save, so they can run beside a game action.
      if (typeof input?.kind === "string" && input.kind.startsWith("account")) {
        const site = (process.env.D20_SITE_URL ?? "https://d20adventures.com").replace(/\/$/, "")
        if (input.kind === "accountFeedback") {
          process.stdout.write(`${JSON.stringify(await feedbackCommand(input, site))}\n`)
          return
        }
        const response = await accountCommand(accountCommandSchema.parse(input), site, fetch, { data: dirname(savePath), bundled })
        process.stdout.write(`${JSON.stringify(response)}\n`)
        return
      }
      // An adventure's art and figures: what is still to download, and downloading a batch (files.ts). They never
      // open the save, so they run beside a game action.
      if (input?.kind === "filesPlan") {
        process.stdout.write(`${JSON.stringify(filesPlan(dirname(savePath), String(input.adventureId), input.encounterId ? String(input.encounterId) : undefined))}\n`)
        return
      }
      if (input?.kind === "filesFetch") {
        const paths = Array.isArray(input.paths) ? input.paths.map(String) : []
        process.stdout.write(`${JSON.stringify(await filesFetch(dirname(savePath), String(input.adventureId), paths))}\n`)
        return
      }
      // Host commands talk to the website too, reading only the hero roster.
      if (typeof input?.kind === "string" && input.kind.startsWith("host")) {
        const site = (process.env.D20_SITE_URL ?? "https://d20adventures.com").replace(/\/$/, "")
        const roster = new LocalStore(savePath)
        try {
          process.stdout.write(`${JSON.stringify(await hostCommand(hostCommandSchema.parse(input), site, () => roster.heroes(), fetch, { data: dirname(savePath), packs: () => loadPacks(bundled, dirname(savePath)) }))}\n`)
        } finally {
          roster.db.close()
        }
        return
      }
      // The model one CLI or local/HTTP provider runs as the GM, for the picker. It asks the provider alone: no save,
      // no prompt. Empty when missing, will not say, or takes too long.
      if (input?.kind === "model") {
        process.stdout.write(`${JSON.stringify({ model: await describeModel(String(input.provider), scratch, 10000, { dataDir: dirname(savePath) }).catch(() => ({})) })}\n`)
        return
      }
      // Connection test for local (LM Studio / Ollama) or custom OpenAI-compatible endpoints.
      // Runs outside the game lock and never writes to the save.
      if (input?.kind === "testProvider") {
        const result = await testHttpEndpoint({
          provider: typeof input.provider === "string" ? input.provider : "openai",
          baseUrl: typeof input.baseUrl === "string" ? input.baseUrl : undefined,
          apiKey: typeof input.apiKey === "string" ? input.apiKey : undefined,
          model: typeof input.model === "string" ? input.model : undefined,
          dataDir: dirname(savePath),
        })
        process.stdout.write(`${JSON.stringify(result)}\n`)
        return
      }
      // Lightweight GitHub Releases update check: runs outside the game lock and never writes to the save.
      if (input?.kind === "checkUpdate") {
        const currentVersion = typeof input.currentVersion === "string" && input.currentVersion.trim() ? input.currentVersion.trim() : undefined
        process.stdout.write(`${JSON.stringify(await checkUpdate({ currentVersion }))}\n`)
        return
      }
      // Opt-in playtesting & diagnostics queue, preferences, upload and self-service deletion. Runs outside the game lock.
      if (typeof input?.kind === "string" && input.kind.startsWith("playtesting")) {
        const site = (process.env.D20_SITE_URL ?? "https://d20adventures.com").replace(/\/$/, "")
        const parsed = playtestingCommandSchema.parse(input)
        process.stdout.write(`${JSON.stringify(await playtestingCommand(parsed, { dataDir: dirname(savePath), site }))}\n`)
        return
      }
      // Creator playtester commands run against isolated scratch saves under <dataDir>/playtests/ and local
      // creator/<id>/ packs, so they never lock or touch the player's active save.
      if (typeof input?.kind === "string" && input.kind.startsWith("playtest")) {
        const parsed = playtestCommandSchema.parse(input)
        const response = await playtestCommand(parsed, {
          data: dirname(savePath),
          bundled,
          makeLlm: ({ provider: p, model: m, role, onPatch }) => {
            const subScratch = mkdtempSync(join(scratch, `${role}-`))
            return localLlm(
              p ?? "claude",
              subScratch,
              onPatch ? (patch) => onPatch(patch) : undefined,
              true,
              m,
              true,
              { dataDir: dirname(savePath), effort: role === "player" ? "low" : undefined }
            )
          },
        })
        process.stdout.write(`${JSON.stringify(response)}\n`)
        return
      }
      // Both read a snapshot outside the action lock. Each question has its own short-lived GM session.
      if (input?.kind === "suggest" || input?.kind === "ask") {
        const save = readSave(savePath)
        const suggestProvider = save?.provider ?? "claude"
        const suggestCalls: Array<{
          commandKind: "suggest" | "ask"
          provider: string
          model?: string
          effort?: string
          latencyMs: number
          ok: boolean
          retries: number
          schemaRetries: number
          timedOut: boolean
          errorCode?: string
        }> = []
        let suggestSchemaRetries = 0
        const suggestStart = Date.now()
        model = localLlm(suggestProvider, scratch, undefined, true, save?.model, input.kind !== "ask", {
          dataDir: dirname(savePath),
          privateRequest: input.kind === "ask",
          onCall: (call) => {
            suggestCalls.push({
              commandKind: input.kind === "ask" ? "ask" : "suggest",
              provider: suggestProvider,
              model: call.model ?? save?.model,
              effort: call.effort,
              latencyMs: Math.round(call.ms),
              ok: true,
              retries: 0,
              schemaRetries: suggestSchemaRetries,
              timedOut: false,
            })
            suggestSchemaRetries = 0
          },
          onSchema: (firstTry) => {
            if (!firstTry) suggestSchemaRetries++
          },
        })
        if (input.kind === "ask") {
          const turn = save?.turns.find((t) => t._id === input.turnId)
          if (!save || !turn) throw new Error("This turn has ended.")
          const previous = async () => save.turns.find((t) => t.order === turn.order - 1) ?? null
          const packs = await loadPacks(bundled, dirname(savePath)).catch(() => bundled)
          const pack = packs[save.adventure.planId]
          const enc = pack?.artifacts.encounters[turn.encounterId]
          const manifest = pack?.artifacts.manifest
          const floor = await floorAt(turn).catch(() => undefined)
          // Keep provider diagnostics, which can contain the question, out of native logs.
          const answer = await askGM(model.llm, save.adventure, turn, input.characterId, input.request, undefined, previous, {
            floor,
            encounter: enc,
            hazards: save.adventure.hazards,
            worldObjects: save.adventure.worldObjects,
            worldState: save.adventure.worldState,
            lighting: enc?.lighting,
            relationships: mergeRelationships(manifest?.relationships, carriedCompanionRelationships(save.story, save.adventure.partyName)),
            chapters: save.story,
            knowledge: save.adventure.knowledge,
            worldFlags: manifest?.worldFlags,
          }).catch(() => {
            throw new Error("The GM couldn’t answer this question.")
          })
          process.stdout.write(`${JSON.stringify({ answer })}\n`)
          return
        }
        const packs = await loadPacks(bundled, dirname(savePath))
        try {
          const suggestions = await suggest(save, packs, model.llm, suggestCommandSchema.parse(input))
          process.stdout.write(`${JSON.stringify({ suggestions, telemetry: { gmCalls: suggestCalls } })}\n`)
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err)
          suggestCalls.push({
            commandKind: "suggest",
            provider: suggestProvider,
            model: save?.model,
            latencyMs: Math.max(0, Date.now() - suggestStart),
            ok: false,
            retries: 0,
            schemaRetries: suggestSchemaRetries,
            timedOut: /timeout/i.test(msg),
            errorCode: /timeout/i.test(msg) ? "GM_TIMEOUT" : /usage limit|429/i.test(msg) ? "GM_RATE_LIMIT" : "GM_PROVIDER_ERROR",
          })
          process.stdout.write(`${JSON.stringify({ error: msg, telemetry: { gmCalls: suggestCalls } })}\n`)
        }
        return
      }
      const command = ["heroConcept", "heroDraft", "saveHero", "deleteHero", "paintHero", "art"].includes(input?.kind) ? heroCommandSchema.parse(input) : commandSchema.parse(input)
      const packs = await loadPacks(bundled, dirname(savePath))
      store = new LocalStore(savePath, transitionsOf(packs))
      store.acquire()
      const picked =
        "provider" in command ? { provider: command.provider, model: "model" in command ? command.model : undefined } : { provider: store.state?.provider ?? "claude", model: store.state?.model }
      const gmCalls: Array<{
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
      }> = []
      const cmdKindRaw = "kind" in command ? command.kind : "other"
      const gmCommandKind = (["start", "reply", "roll", "continue", "react", "banter"].includes(cmdKindRaw) ? cmdKindRaw : "other") as
        | "start"
        | "reply"
        | "roll"
        | "continue"
        | "react"
        | "banter"
        | "other"
      let pendingSchemaRetries = 0
      const commandStartedAt = Date.now()
      model = localLlm(
        picked.provider,
        scratch,
        (patch) => {
          applyCharacterUpdates(store!.current().characters, patch.characterUpdates)
        },
        true,
        picked.model,
        true,
        {
          dataDir: dirname(savePath),
          onCall: (call) => {
            gmCalls.push({
              commandKind: gmCommandKind,
              provider: picked.provider,
              model: call.model ?? picked.model,
              effort: call.effort,
              latencyMs: Math.round(call.ms),
              ok: true,
              retries: 0,
              schemaRetries: pendingSchemaRetries,
              timedOut: false,
            })
            pendingSchemaRetries = 0
          },
          onSchema: (firstTry) => {
            if (!firstTry) pendingSchemaRetries++
          },
        }
      )
      let hero: { draft?: HeroDraft; concept?: unknown; art?: unknown } = {}
      try {
        if ("kind" in command && ["heroConcept", "heroDraft", "saveHero", "deleteHero", "paintHero", "art"].includes(command.kind))
          hero = await heroCommand(command as HeroCommand, store, packs, model.llm, { data: dirname(savePath), scratch })
        else await game(store, packs, model.llm, { dropIn: process.env.D20_DEV_BUILD === "1", meter: spotLog(join(dirname(savePath), "misplaced.log")) })(command as GameCommand)
      } catch (cmdError) {
        if (["start", "reply", "roll", "continue", "react", "banter"].includes(cmdKindRaw)) {
          const msg = cmdError instanceof Error ? cmdError.message : String(cmdError)
          gmCalls.push({
            commandKind: gmCommandKind,
            provider: picked.provider,
            model: picked.model,
            latencyMs: Math.max(0, Date.now() - commandStartedAt),
            ok: false,
            retries: /could not finish this request/i.test(msg) ? 1 : 0,
            schemaRetries: pendingSchemaRetries,
            timedOut: /timeout/i.test(msg),
            errorCode: /timeout/i.test(msg)
              ? "GM_TIMEOUT"
              : /usage limit|429/i.test(msg)
                ? "GM_RATE_LIMIT"
                : /invalid response twice/i.test(msg)
                  ? "GM_SCHEMA_EXHAUSTED"
                  : "GM_PROVIDER_ERROR",
          })
          process.stdout.write(
            `${JSON.stringify({ error: msg, state: store?.reload() ?? null, heroes: store?.heroes(), saves: store?.saves(), checkpoints: store?.listCheckpoints() ?? [], telemetry: { gmCalls } })}\n`
          )
          return
        }
        throw cmdError
      }
      const state = store.state
      const cliProviders = ["claude", "codex", "grok", "antigravity", "opencode"].filter((name) => {
        try {
          locate(name)
          return true
        } catch {
          return false
        }
      })
      const httpProviders = await probeHttpProviders({ dataDir: dirname(savePath) })
      const providers = [...cliProviders, ...httpProviders]
      process.stdout.write(
        `${JSON.stringify({ state, journal: gameJournal(state, packs), offers: offersIn(state, packs), providers, adventures: adventureList(packs), catalog, heroes: store.heroes(), saves: store.saves(), checkpoints: store.listCheckpoints(), options: creationOptions(packs), ...(gmCalls.length > 0 ? { telemetry: { gmCalls } } : {}), ...hero })}\n`
      )
    } catch (error) {
      process.stdout.write(
        `${JSON.stringify({ error: error instanceof Error ? error.message : "The game action failed.", state: store?.reload() ?? null, heroes: store?.heroes(), saves: store?.saves(), checkpoints: store?.listCheckpoints() ?? [] })}\n`
      )
    } finally {
      clearInterval(parentWatch)
      clearTimeout(deadline)
      cleanup()
      lines.close()
    }
    break
  }
}
void main()
