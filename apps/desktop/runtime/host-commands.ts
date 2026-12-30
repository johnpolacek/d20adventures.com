import { questionSchema } from "@d20/gm-core/ask"
import type { AdventureRecord, TurnRecord } from "@d20/gm-core"
import { filterTurnForViewer, viewerScope } from "@d20/gm-core/host/private-view"
import type { SeatedAdventure } from "@d20/gm-core/host/seating"
import { type ConversationVote, MAX_VOTE_NUDGE_LENGTH, MAX_VOTE_SUGGESTION_LABEL_LENGTH, type PublicSuggestionChip, VOTE_STANCES } from "@d20/gm-core/host/conversation-votes"
import { FIGURE_POLICIES, PORTRAIT_POLICIES, type FigureJobRequest, HERO_FIGURE_FILE_RULES, type HeroFigureFile, type HostFigureCapabilities, resolveStock3DId, STOCK_3D_BY_ID } from "@d20/gm-core/host/figures"
import { partyNameSchema } from "@d20/gm-core/story/party-name"
import { inventoryActionSchema } from "@d20/gm-core/sheet/inventory"
import { stepCommandSchema } from "@d20/gm-core/sheet/step"
import { tradeActionSchema } from "@d20/gm-core/sheet/merchants"
import { standingOrdersSchema } from "@d20/gm-core/sheet/turn-effect"
import { crimeCommandSchema } from "@d20/gm-core/story/crime-state"
import { z } from "zod"
import type { GuestHero, HostedSummary } from "../../../lib/host/server"
import { probeFigureCapabilities } from "./capabilities"
import { syncFigureFiles } from "./files"
import type { Hero } from "./heroes"
import type { JournalData } from "@d20/gm-core/story/journal-book"
import type { Packs } from "./game"
import { remoteStore, selfRunning } from "./host"
import { gameJournal } from "./journal"
import { cacheHeroFigureLocally, listLocalFigures, type LocalFigureOption, readLocalFigureBundle } from "./local-figures"

// Hosting a game on the website. Rust adds the Keychain token to each command, as for account commands.
const token = z.string().optional()
const id = z.string().min(1).max(100)
export const hostCommandSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("hostList"), token }),
  // Claim or update the host's public d20adventures.com/@handle landing page.
  z.object({
    kind: z.literal("hostProfileSave"),
    handle: z.string().min(1).max(40),
    displayName: z.string().min(1).max(80),
    bio: z.string().max(320).optional(),
    schedule: z.string().max(80).optional(),
    heroPolicy: z.string().max(60).optional(),
    voicePolicy: z.string().max(60).optional(),
    token,
  }),
  // The host's characters, the heroes held for invited players, and AI heroes: premades of the adventure, or roster
  // heroes by id.
  // open is how many more seats take a guest's own hero. They are seated at once, unless approve is set: then the
  // host answers each one. Without a character, guests choose among the invited heroes and the host plays one they
  // leave, or with watch the host has no hero.
  z.object({
    kind: z.literal("hostCreate"),
    planId: id,
    characterIds: z.array(id).max(8).default([]),
    // In an open invite, every premade may be offered.
    invites: z.array(id).max(24).default([]),
    ais: z.array(id).max(8).default([]),
    open: z.number().int().min(0).max(8).default(0),
    // Whether the open seats also take the invited heroes, so guests choose one or bring their own.
    flex: z.boolean().default(false),
    approve: z.boolean().default(false),
    watch: z.boolean().default(false),
    // Where guests choose first, how many heroes each guest may take.
    each: z.number().int().min(1).max(8).optional(),
    // How many open seats one guest may fill with heroes of their own.
    bring: z.number().int().min(1).max(8).optional(),
    // Host-chosen cap on which 3D figure options seated players may use or request.
    figurePolicy: z.enum(FIGURE_POLICIES).optional(),
    // Whether guests' heroes are painted by this app's image CLI or keep their stock figure's portrait.
    portraitPolicy: z.enum(PORTRAIT_POLICIES).optional(),
    // How many times a guest may have their hero painted again, each on this app's image credits.
    portraitRepaints: z.number().int().min(0).max(3).optional(),
    token,
  }),
  // The host removes a seated guest before the game starts, with an optional note for them.
  z.object({ kind: z.literal("hostRemove"), adventureId: id, userId: id, note: z.string().trim().max(300).optional(), token }),
  // The host transfers a hero seat between Host, Guest user, and AI companion (lobby or mid-game).
  z.object({
    kind: z.literal("hostReassignSeat"),
    adventureId: id,
    characterId: z.string().min(1).max(200),
    target: z.discriminatedUnion("kind", [
      z.object({ kind: z.literal("host") }),
      z.object({ kind: z.literal("ai") }),
      z.object({ kind: z.literal("guest"), userId: id }),
    ]),
    token,
  }),
  // The host hands a hero seat (e.g. a disconnected guest's hero) directly to the AI companion.
  z.object({
    kind: z.literal("hostPassSeatToAi"),
    adventureId: id,
    characterId: z.string().min(1).max(200),
    token,
  }),
  // A guest's hero sheet, for one asking to join or one at the table. characterId names one of several.
  z.object({ kind: z.literal("hostSheet"), adventureId: id, userId: id, characterId: z.string().max(200).optional(), token }),
  // The host's answer to a guest asking for an open seat with a hero. A rejection may carry a note for the guest.
  z.object({
    kind: z.literal("hostAnswer"),
    adventureId: id,
    userId: id,
    characterId: z.string().max(200).optional(),
    approve: z.boolean(),
    note: z.string().trim().max(300).optional(),
    token,
  }),
  z.object({ kind: z.literal("hostState"), adventureId: id, token }),
  // The player's journal of a hosted game, worked out here from the app's own copy of the adventure (./journal.ts).
  z.object({ kind: z.literal("hostJournal"), adventureId: id, token }),
  // The host says something in the table chat.
  z.object({ kind: z.literal("hostChat"), adventureId: id, text: z.string().trim().min(1).max(1000), token }),
  // The narrator's voice the host chose, which guests hear, or null for none.
  z.object({ kind: z.literal("hostVoice"), adventureId: id, voice: z.string().max(40).nullable(), token }),
  // A sentence the host's narrator said, as a base64 WAV, by its key (@d20/ui/sound/narrator-hosted.ts).
  z.object({ kind: z.literal("hostVoiceClip"), adventureId: id, key: z.string().regex(/^[0-9a-f]{40}$/), data: z.string().max(4_400_000), token }),
  // Where guests chose first, the heroes nobody chose that go to AI. The rest are the host's.
  z.object({ kind: z.literal("hostStart"), adventureId: id, ais: z.array(id).max(8).optional(), token }),
  // Continues a finished hosted party into the next adventure in the campaign chain.
  z.object({ kind: z.literal("hostContinue"), adventureId: id, token }),
  // The host deletes the game, with its turns, chat, and GM jobs.
  z.object({ kind: z.literal("hostDelete"), adventureId: id, token }),
  // Lists host-local custom 3D figure folders available to upload and assign to guests.
  z.object({ kind: z.literal("hostLocalFigures"), token }),
  // Probes which 3D figure modes this host machine can run (stock, Blender variants, fal sculpts).
  z.object({ kind: z.literal("hostFigureCapabilities"), falKeyConfigured: z.boolean().optional(), token }),
  // Caches assigned hero 3D figure folders under `<data>/files/` for the host's own desktop window.
  z.object({ kind: z.literal("hostSyncFigures"), folders: z.array(z.string().max(300)).max(24), token }),
  // Updates what 3D figure options seated players may use or request on this hosted table.
  z.object({
    kind: z.literal("hostSetFigurePolicy"),
    adventureId: id,
    policy: z.enum(FIGURE_POLICIES),
    token,
  }),
  // Updates whether guests' heroes on this hosted table are painted or keep their stock figure's portrait.
  z.object({ kind: z.literal("hostSetPortraitPolicy"), adventureId: id, policy: z.enum(PORTRAIT_POLICIES), token }),
  // Updates how many times a guest may have their hero painted again on this hosted table.
  z.object({ kind: z.literal("hostSetPortraitRepaints"), adventureId: id, repaints: z.number().int().min(0).max(3), token }),
  // Queues a background 3D figure build job (`variant` in Blender, `sheet` A-pose preview, or `sculpt` via fal + Blender) on the host worker.
  z.object({
    kind: z.literal("hostQueueFigure"),
    adventureId: id,
    userId: id,
    characterId: z.string().max(200).optional(),
    mode: z.enum(["variant", "sheet", "sculpt"]),
    baseId: z.string().max(100).optional(),
    maker: z.enum(["lowpoly", "hi3d"]).optional(),
    recolor: z.string().trim().max(300).optional(),
    sheetHash: z.string().max(64).optional(),
    token,
  }),
  // Assigns a stock shelf 3D figure, uploads a host-local 3D figure, or clears back to a 2D standee for a guest hero.
  z.object({
    kind: z.literal("hostAssignFigure"),
    adventureId: id,
    userId: id,
    characterId: z.string().max(200).optional(),
    mode: z.enum(["stock", "local", "clear"]),
    figureId: z.string().max(100).optional(),
    localDir: z.string().max(500).optional(),
    token,
  }),
  z.object({
    kind: z.literal("hostAct"),
    adventureId: id,
    turnId: id,
    action: z.discriminatedUnion("kind", [
      z.object({
        kind: z.literal("reply"),
        characterId: id,
        text: z.string().trim().min(1).max(4000),
        target: z
          .object({
            id: z.string().min(1).max(100),
            kind: z.enum(["npc", "prop", "exit", "place"]),
            label: z.string().min(1).max(100),
          })
          .optional(),
      }),
      // `second` is the other d20 of a roll with Advantage or Disadvantage, and `rerolled` the d20 set aside when the
      // player spent their hero's Heroic Inspiration on the throw.
      z.object({
        kind: z.literal("roll"),
        characterId: id,
        result: z.number().int().min(1).max(20),
        second: z.number().int().min(1).max(20).optional(),
        rerolled: z.number().int().min(1).max(20).optional(),
      }),
      z.object({ kind: z.literal("skip"), characterId: id }),
      // A step the player pointed at on the stage, made by the engine with no GM call.
      z.object({ kind: z.literal("step"), characterId: id, command: stepCommandSchema }),
      z.object({ kind: z.literal("continue") }),
      // A player's answer to a reaction offered to their hero.
      z.object({ kind: z.literal("react"), characterId: id, take: z.boolean() }),
      z.object({ kind: z.literal("ask"), characterId: id, request: questionSchema }),
      // Replies the host's GM offers for the hero's turn. They come back on the job, by the id returned here.
      z.object({ kind: z.literal("suggest"), characterId: id }),
      z.object({ kind: z.literal("nameParty"), name: partyNameSchema }),
      // Deterministic inventory mutation (equip/swap/attune/transfer), zero LLM calls.
      z.object({ kind: z.literal("inventory"), characterId: id, action: inventoryActionSchema }),
      // Deterministic merchant trade (buy/sell/haggle), zero LLM calls.
      z.object({ kind: z.literal("trade"), characterId: id, action: tradeActionSchema }),
      // Deterministic watch fine / bail payment, zero LLM calls.
      z.object({ kind: z.literal("crime"), action: crimeCommandSchema }),
      // A player's standing orders for their own hero's reactions, kept on the website at once.
      z.object({ kind: z.literal("orders"), characterId: id, orders: standingOrdersSchema }),
      // Hit Point Dice a player spends for their own hero as a Short Rest ends, rolled on the website at once.
      z.object({ kind: z.literal("hitDice"), characterId: id, count: z.number().int().min(0).max(20).optional() }),
      // Prepared spells a player swaps after a Short or Long Rest, saved on the website at once.
      z.object({ kind: z.literal("prepareSpells"), characterId: id, spells: z.array(id).max(40), classId: id.optional() }),
      // A seated listener's vote/nudge on another player's non-private conversation, saved on the website at once.
      z.object({
        kind: z.literal("vote"),
        speakerId: id,
        stance: z.enum(VOTE_STANCES).optional(),
        nudge: z.string().trim().max(MAX_VOTE_NUDGE_LENGTH).optional(),
        suggestionIndex: z.number().int().min(0).max(9).optional(),
        suggestionLabel: z.string().trim().max(MAX_VOTE_SUGGESTION_LABEL_LENGTH).optional(),
      }),
      z.object({ kind: z.literal("clearVote"), speakerId: id }),
    ]),
    token,
  }),
])
export type HostCommand = z.infer<typeof hostCommandSchema>

export type HostedJob = {
  _id: string
  // None for an arrival job, which is written before the first turn.
  turnId?: string
  kind: "reply" | "roll" | "continue" | "suggest" | "skip" | "arrival" | "paint" | "figure" | "react" | "step"
  characterId?: string
  // What a reply was clicked on, so a player sees what their queued action waits on.
  target?: { id: string; kind: "npc" | "prop" | "exit" | "place"; label: string }
  status: "queued" | "running" | "done" | "failed"
  error?: string
  // A finished suggest job's replies.
  suggestions?: { label: string; text: string }[]
  // Live progress stage label and request metadata for a 3D figure build job.
  progress?: string
  figureRequest?: FigureJobRequest
  createdAt: number
}
// A hosted game as the website keeps it, and who is asking, so the play view knows which heroes are theirs. A
// website from before table chat sends no chat.
export type HostedState = {
  adventure: AdventureRecord & { status?: string; currentTurnId?: string; currentEncounterId?: string }
  turn: TurnRecord | null
  answers?: { _id: string; status: string; answer?: string }[]
  jobs: HostedJob[]
  votes?: ConversationVote[]
  publicSuggestions?: Record<string, PublicSuggestionChip[]>
  chat?: { from: string; text: string; at: number }[]
  summary: HostedSummary
  userId: string
}
export type HostResponse = {
  hosted?: HostedSummary[]
  created?: HostedSummary
  state?: HostedState
  sheet?: GuestHero
  localFigures?: LocalFigureOption[]
  capabilities?: HostFigureCapabilities
  jobId?: string
  // A hosted game's journal: null when this app does not have its adventure.
  journal?: JournalData | null
  history?: TurnRecord[]
  hostProfile?: { handle: string; displayName: string; hostUrl?: string }
  error?: string
}

export async function hostCommand(
  command: HostCommand,
  site: string,
  heroes: () => Hero[],
  fetchImpl: typeof fetch = fetch,
  opts?: { data?: string; packs?: () => Promise<Packs> }
): Promise<HostResponse> {
  if (command.kind === "hostLocalFigures") return { localFigures: listLocalFigures(opts?.data) }
  if (command.kind === "hostFigureCapabilities") {
    return { capabilities: probeFigureCapabilities({ falKeyConfigured: command.falKeyConfigured }) }
  }
  if (command.kind === "hostSyncFigures") {
    if (opts?.data && command.folders.length) await syncFigureFiles(opts.data, command.folders, fetchImpl).catch(() => {})
    return {}
  }
  if (!command.token) return { error: "Link this computer to your D20 Adventures account to host a game." }
  const call = async (path: string, body?: unknown) => {
    const res = await fetchImpl(`${site}${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${command.token}` },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    }).catch(() => null)
    if (!res) throw new Error("D20 Adventures cannot be reached.")
    const json = (await res.json().catch(() => ({}))) as { error?: string }
    if (!res.ok) throw new Error(json.error ?? "The website could not do that.")
    return json
  }
  try {
    switch (command.kind) {
      case "hostList":
        return { hosted: ((await call("/api/desktop/host")) as { hosted: HostedSummary[] }).hosted }
      case "hostProfileSave": {
        const saved = (await call("/api/desktop/host/profile", {
          handle: command.handle,
          displayName: command.displayName,
          bio: command.bio,
          schedule: command.schedule,
          heroPolicy: command.heroPolicy,
          voicePolicy: command.voicePolicy,
        })) as { profile?: { handle: string; displayName: string }; hostUrl?: string }
        return {
          hostProfile: saved.profile
            ? { handle: saved.profile.handle, displayName: saved.profile.displayName, hostUrl: saved.hostUrl }
            : undefined,
        }
      }
      case "hostCreate": {
        const roster = heroes()
        // Roster heroes travel as their sheet, without the stock figure and painting that only this app uses.
        const character = (characterId: string) => {
          const hero = roster.find((h) => h.id === characterId)
          return hero ? { sheet: (({ figure: _f, painted: _p, ...sheet }) => sheet)(hero) } : { premadeId: characterId }
        }
        const body = {
          planId: command.planId,
          characters: command.characterIds.map(character),
          // An older website takes the host's one character.
          character: command.characterIds[0] ? character(command.characterIds[0]) : undefined,
          invites: command.invites.map(character),
          ais: command.ais.map(character),
          open: command.open,
          flex: command.flex,
          approve: command.approve,
          watch: command.watch,
          each: command.each,
          bring: command.bring,
          ...(command.figurePolicy ? { figurePolicy: command.figurePolicy } : {}),
          ...(command.portraitPolicy ? { portraitPolicy: command.portraitPolicy } : {}),
          ...(command.portraitRepaints !== undefined ? { portraitRepaints: command.portraitRepaints } : {}),
          // Arrivals this app wrote for its roster heroes. The host's GM writes the rest before the game starts.
          arrivals: Object.fromEntries(
            roster.flatMap((h) => (h.arrivals?.[command.planId] && [...command.characterIds, ...command.invites, ...command.ais].includes(h.id) ? [[h.id, h.arrivals[command.planId]]] : []))
          ),
        }
        return { created: ((await call("/api/desktop/host", body)) as { hosted: HostedSummary }).hosted }
      }
      case "hostState":
        return { state: (await call(`/api/desktop/host/${command.adventureId}`)) as HostedState }
      case "hostJournal": {
        if (!opts?.packs) return { journal: null }
        const store = remoteStore(call)
        const [adventure, turns, packs] = await Promise.all([store.getAdventure({ adventureId: command.adventureId }), store.getTurns({ adventureId: command.adventureId }), opts.packs()])
        if (!adventure) return { journal: null }
        const journal = gameJournal({ adventure, turns }, packs)
        // The GM's store sees the whole table. Apply the same seat filter as the live web view before sending history to the window.
        const table = adventure as AdventureRecord & SeatedAdventure & { currentTurnId?: string }
        const current = turns.find((t) => t._id === table.currentTurnId)
        if (!table.host || !current) return { journal }
        const viewer = viewerScope(table, current, table.host.userId)
        const history = turns
          .filter((t) => t.order < current.order)
          .map((t) => filterTurnForViewer(t, viewer))
          .filter((t) => t !== null)
        return { journal, history }
      }
      case "hostSheet":
        return { sheet: ((await call(`/api/desktop/host/${command.adventureId}`, { action: "sheet", userId: command.userId, characterId: command.characterId })) as { sheet: GuestHero }).sheet }
      case "hostRemove":
        await call(`/api/desktop/host/${command.adventureId}`, { action: "remove", userId: command.userId, note: command.note })
        return { state: (await call(`/api/desktop/host/${command.adventureId}`)) as HostedState }
      case "hostReassignSeat": {
        await call(`/api/desktop/host/${command.adventureId}`, { action: "reassignSeat", characterId: command.characterId, target: command.target })
        const state = (await call(`/api/desktop/host/${command.adventureId}`)) as HostedState
        if (
          command.target.kind === "ai" &&
          state.turn &&
          selfRunning(state.turn.characters, { mode: state.turn.mode, spotlight: state.adventure.spotlight, scoped: true, reaction: state.turn.reaction, story: state.turn.story })
        ) {
          await call(`/api/desktop/host/${command.adventureId}/jobs`, { op: "queue", turnId: state.turn._id, kind: "continue" }).catch(() => {})
          return { state: (await call(`/api/desktop/host/${command.adventureId}`)) as HostedState }
        }
        return { state }
      }
      case "hostPassSeatToAi": {
        await call(`/api/desktop/host/${command.adventureId}`, { action: "passSeatToAi", characterId: command.characterId })
        const state = (await call(`/api/desktop/host/${command.adventureId}`)) as HostedState
        if (
          state.turn &&
          selfRunning(state.turn.characters, { mode: state.turn.mode, spotlight: state.adventure.spotlight, scoped: true, reaction: state.turn.reaction, story: state.turn.story })
        ) {
          await call(`/api/desktop/host/${command.adventureId}/jobs`, { op: "queue", turnId: state.turn._id, kind: "continue" }).catch(() => {})
          return { state: (await call(`/api/desktop/host/${command.adventureId}`)) as HostedState }
        }
        return { state }
      }
      case "hostAnswer":
        await call(`/api/desktop/host/${command.adventureId}`, { action: "answer", userId: command.userId, characterId: command.characterId, approve: command.approve, note: command.note })
        return { state: (await call(`/api/desktop/host/${command.adventureId}`)) as HostedState }
      case "hostDelete":
        await call(`/api/desktop/host/${command.adventureId}`, { action: "delete" })
        return { hosted: ((await call("/api/desktop/host")) as { hosted: HostedSummary[] }).hosted }
      case "hostSetFigurePolicy": {
        await call(`/api/desktop/host/${command.adventureId}/figures`, { op: "policy", policy: command.policy })
        return { state: (await call(`/api/desktop/host/${command.adventureId}`)) as HostedState }
      }
      case "hostSetPortraitPolicy": {
        await call(`/api/desktop/host/${command.adventureId}/figures`, { op: "portrait", policy: command.policy })
        return { state: (await call(`/api/desktop/host/${command.adventureId}`)) as HostedState }
      }
      case "hostSetPortraitRepaints": {
        await call(`/api/desktop/host/${command.adventureId}/figures`, { op: "repaints", repaints: command.repaints })
        return { state: (await call(`/api/desktop/host/${command.adventureId}`)) as HostedState }
      }
      case "hostQueueFigure": {
        const { jobId } = (await call(`/api/desktop/host/${command.adventureId}/figures`, {
          op: "queue",
          userId: command.userId,
          characterId: command.characterId,
          mode: command.mode,
          ...(command.baseId ? { baseId: command.baseId } : {}),
          ...(command.maker ? { maker: command.maker } : {}),
          ...(command.recolor ? { recolor: command.recolor } : {}),
          ...(command.sheetHash ? { sheetHash: command.sheetHash } : {}),
        })) as { jobId?: string }
        return { jobId, state: (await call(`/api/desktop/host/${command.adventureId}`)) as HostedState }
      }
      case "hostAssignFigure": {
        const path = `/api/desktop/host/${command.adventureId}/figures`
        if (command.mode === "clear") {
          await call(path, { op: "clear", userId: command.userId, characterId: command.characterId })
          return { state: (await call(`/api/desktop/host/${command.adventureId}`)) as HostedState }
        }
        if (command.mode === "stock") {
          const figureId = command.figureId ? resolveStock3DId(command.figureId) : undefined
          if (!figureId || !(figureId in STOCK_3D_BY_ID)) throw new Error("Choose a 3D figure.")
          await call(path, { op: "stock", userId: command.userId, characterId: command.characterId, figureId })
          if (opts?.data) await syncFigureFiles(opts.data, [STOCK_3D_BY_ID[figureId].folder], fetchImpl).catch(() => {})
          return { state: (await call(`/api/desktop/host/${command.adventureId}`)) as HostedState }
        }
        if (!command.localDir) throw new Error("Choose a local 3D figure folder.")
        const bundle = readLocalFigureBundle(command.localDir, opts?.data)
        const { folder, links } = (await call(path, {
          op: "links",
          userId: command.userId,
          characterId: command.characterId,
          hash: bundle.hash,
          files: bundle.sizes,
        })) as { folder: string; links: Partial<Record<HeroFigureFile, string>> }
        for (const [name, url] of Object.entries(links) as [HeroFigureFile, string][]) {
          const buf = bundle.files[name]
          if (!buf) continue
          const put = await fetchImpl(url, {
            method: "PUT",
            headers: { "Content-Type": HERO_FIGURE_FILE_RULES[name].contentType, "Content-Length": String(buf.length) },
            body: new Uint8Array(buf),
            signal: AbortSignal.timeout(120_000),
          })
          if (!put.ok) throw new Error(`Could not upload ${name} (${put.status}).`)
        }
        await call(path, {
          op: "commit",
          userId: command.userId,
          characterId: command.characterId,
          hash: bundle.hash,
          kind: "custom",
          label: bundle.label,
          generator: bundle.generator,
          height: bundle.height,
        })
        cacheHeroFigureLocally(opts?.data, folder, bundle.files)
        return { state: (await call(`/api/desktop/host/${command.adventureId}`)) as HostedState }
      }
      case "hostChat":
        await call(`/api/desktop/host/${command.adventureId}`, { action: "chat", text: command.text })
        return { state: (await call(`/api/desktop/host/${command.adventureId}`)) as HostedState }
      case "hostVoice":
        await call(`/api/desktop/host/${command.adventureId}/voice`, { voice: command.voice })
        return {}
      case "hostVoiceClip": {
        // The clip goes to the website's bucket by a link the website signs. When that fails, or the website is from
        // before such links, the website carries the clip itself.
        const path = `/api/desktop/host/${command.adventureId}/voice`
        const wav = Buffer.from(command.data, "base64")
        const { link } = (await call(path, { key: command.key, size: wav.length }).catch(() => ({}))) as { link?: string }
        const put = link ? await fetchImpl(link, { method: "PUT", headers: { "Content-Type": "audio/wav" }, body: wav, signal: AbortSignal.timeout(20_000) }).catch(() => null) : null
        if (!put?.ok) await call(path, { key: command.key, data: command.data })
        return {}
      }
      case "hostStart": {
        await call(`/api/desktop/host/${command.adventureId}`, { action: "start", ais: command.ais })
        const state = (await call(`/api/desktop/host/${command.adventureId}`)) as HostedState
        // An opening turn that belongs to an NPC or AI hero runs on its own.
        if (!state.turn || !selfRunning(state.turn.characters, { mode: state.turn.mode, spotlight: state.adventure.spotlight })) return { state }
        await call(`/api/desktop/host/${command.adventureId}/jobs`, { op: "queue", turnId: state.turn._id, kind: "continue" }).catch(() => {})
        return { state: (await call(`/api/desktop/host/${command.adventureId}`)) as HostedState }
      }
      case "hostContinue": {
        const { hosted: created } = (await call(`/api/desktop/host/${command.adventureId}`, { action: "continue" })) as { hosted: HostedSummary }
        const state = (await call(`/api/desktop/host/${created.adventureId}`)) as HostedState
        if (state.turn && selfRunning(state.turn.characters, { mode: state.turn.mode, spotlight: state.adventure.spotlight })) {
          await call(`/api/desktop/host/${created.adventureId}/jobs`, { op: "queue", turnId: state.turn._id, kind: "continue" }).catch(() => {})
        }
        return { created }
      }
      case "hostAct": {
        const { jobId } = (await call(`/api/desktop/host/${command.adventureId}/jobs`, { op: "queue", turnId: command.turnId, ...command.action })) as { jobId?: string }
        return { jobId, state: (await call(`/api/desktop/host/${command.adventureId}`)) as HostedState }
      }
    }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Hosting failed." }
  }
}
