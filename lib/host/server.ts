import { questionSchema, type Question } from "@d20/gm-core/ask"
import { askingHero } from "@d20/gm-core/services/ask-gm"
import type { TurnRecord as AskTurn } from "@d20/gm-core"
import { openingEncounter } from "@d20/gm-core/wiki-adventures/active-encounter"
import type { Store } from "@d20/gm-core"
import { assertGearControl } from "@d20/gm-core/access"
import { hostedContinuationSummary, planHostedContinuation } from "@d20/gm-core/host/continuation"
import { isVoteStance, MAX_VOTE_NUDGE_LENGTH, MAX_VOTE_SUGGESTION_LABEL_LENGTH, type VoteStance } from "@d20/gm-core/host/conversation-votes"
import { type FigurePolicy, type FigureSheetPreview, type HeroFigureRef, isFigurePolicy, isHeroSilhouette, isPortraitPolicy, isPortraitRepaints, type PortraitPolicy, resolveHeroFigureMap } from "@d20/gm-core/host/figures"
import { ART_KINDS, type ArtKind, hasAllArtKinds, isArtKind, missingArtKinds } from "@d20/gm-core/host/jobs"
import { buildMidGameJoinCharacter } from "@d20/gm-core/host/mid-game-join"
import { hostedStandingOrders } from "@d20/gm-core/host/orders"
import { hostOnline, hostSeenOnline } from "@d20/gm-core/host/table"
import { floorOf } from "@d20/gm-core/sheet/drift"
import { inCombat, type ModeCharacter, spotlightActor } from "@d20/gm-core/sheet/encounter-mode"
import { isDown, isDying } from "@d20/gm-core/utils/turn-actors"
import { applyOfferedRestSpells, spendOfferedHitDice } from "@d20/gm-core/sheet/rest"
import { type StepCommand, stepCommandSchema } from "@d20/gm-core/sheet/step"
import { rollDie } from "@d20/gm-core/utils/game-utils"
import {
  attuneItem,
  equipArmor,
  equipWeapon,
  type InventoryAction,
  inventoryActionSchema,
  toggleShield,
  transferBetweenHeroAndPack,
  unattuneItem,
  unequipWeapon,
} from "@d20/gm-core/sheet/inventory"
import { clonePartyPack, isPartyPackEmpty } from "@d20/gm-core/sheet/party-pack"
import { coatWeapon, resolveWeaponPoison } from "@d20/gm-core/sheet/poisons"
import { deriveSheet } from "@d20/gm-core/sheet/derive"
import { resolveCrimeResponse } from "@d20/gm-core/sheet/crime"
import { applyHaggleRoll, buyItem, haggleNatural, merchantRefusal, sellItem, type TradeAction, tradeActionSchema } from "@d20/gm-core/sheet/merchants"
import { type CrimeCommand, crimeCommandSchema } from "@d20/gm-core/story/crime-state"
import { canAnswerReaction, reactionGuardMessage } from "@d20/gm-core/sheet/reaction-state"
import type { StoryBeat } from "@d20/gm-core/story/beats"
import { carryWorldState, influenceRollMode, isWorldStateEmpty } from "@d20/gm-core/story/world-state"
import type { TurnCharacter } from "@d20/gm-core/types/adventure"
import { ConvexError } from "convex/values"
import { NextResponse } from "next/server"
import { ZodError } from "zod"
import { api } from "@/convex/_generated/api"
import type { Doc, Id } from "@/convex/_generated/dataModel"
import { assertPlayerCharacterControl } from "@/lib/adventure-access"
import { getHostProfileByUserId, hostPageUrl } from "@/lib/host/profile"
import { convex } from "@/lib/convex/server"
import { serverSecret } from "@/lib/convex/server-secret"
import { encounterFloor } from "@/lib/gm-server/content"
import { serverStore } from "@/lib/gm-server/store"
import { ensureGuestFigure, figurePolicyOf, portraitPolicyOf, portraitRepaintsOf } from "@/lib/host/figures"
import { siteOrigin } from "@/lib/host/origin"
import { hostWaits, hostWatches, openLeft, openSeats, type SeatController, seatingOf, sheetId, thrownMessage } from "@/lib/host/seats"
import { readJsonFromS3, readJsonFromS3Cached, updateJsonOnS3, uploadFileToS3 } from "@/lib/s3-utils"
import { toPCTemplate } from "@/lib/utils/character-mapping"
import { isLocalWikiAdventure, loadWikiAdventureRuntime } from "@/lib/wiki-adventures/local-runtime"
import { startWikiAdventure } from "@/lib/wiki-adventures/start"

// Server only. Hosted games keep their state on the website like any adventure, but their GM runs in the host's
// desktop app. These helpers answer that app, which proves itself with its device token.

const SETTING = "realm-of-myr"

export class HostError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message)
  }
}

// Host and access errors carry their status. Anything else is a server failure.
export const hostErrorResponse = (error: unknown) => {
  const status = typeof (error as { status?: unknown })?.status === "number" ? (error as { status: number }).status : 500
  return NextResponse.json({ error: error instanceof Error ? error.message : "Host request failed." }, { status })
}

export { siteOrigin }

export const inviteUrl = (origin: string, adventure: Pick<Doc<"adventures">, "_id" | "settingId" | "planId">) => `${origin}/settings/${adventure.settingId}/${adventure.planId}/${adventure._id}`

/** A character at a hosted table: a premade from the adventure, or a hero sheet from the host's app. */
export type HostCharacter = { premadeId: string } | { sheet: unknown }

/**
 * Hosts a game with the host's characters and AI heroes seated, a seat held for each invited hero, and open seats for
 * guests' own heroes. AI heroes are the host's, played by the host's app. Without a character of their own, guests choose among the invited heroes and the host plays one they leave, or with
 * watch the host has no hero and the guests play.
 */
export async function createHostedAdventure(args: {
  userId: string
  deviceId: Id<"devices">
  planId: string
  characters?: HostCharacter[]
  invites?: HostCharacter[]
  ais?: HostCharacter[]
  open?: number
  // Whether the open seats also take the held heroes. Then open counts every guest's seat, and held heroes are offered.
  flex?: boolean
  // Whether the host approves each guest's own hero. Otherwise an open seat takes the guest at once.
  approve?: boolean
  watch?: boolean
  // Where guests choose first, how many heroes each guest may take.
  each?: number
  // How many open seats one guest may fill with heroes of their own.
  bring?: number
  // Host-chosen cap on which 3D figure options seated players may use or request.
  figurePolicy?: FigurePolicy
  // Whether guests' heroes are painted by the host's image CLI or keep their stock figure's portrait.
  portraitPolicy?: PortraitPolicy
  // How many times a guest may have their hero painted again.
  portraitRepaints?: number
  // Arrivals the host's app already wrote for its roster heroes, by hero id.
  arrivals?: Record<string, unknown>
}) {
  if (!isLocalWikiAdventure(SETTING, args.planId)) throw new HostError(404, "This adventure cannot be hosted.")
  const { artifacts, contentRef } = await loadWikiAdventureRuntime(SETTING, args.planId)
  const manifest = artifacts.manifest
  const resolve = (character: HostCharacter) => {
    if (!character || typeof character !== "object") throw new HostError(400, "The character sheet is not valid.")
    const premade = "premadeId" in character
    const sheet = premade ? artifacts.characterSheets.premadeCharacters[character.premadeId]?.sheet : character.sheet
    if (premade && !sheet) throw new HostError(400, "That character is not in this adventure.")
    const pc = toPCTemplate(sheet)
    const id = premade ? character.premadeId : pc?.id
    if (!pc || !id || !/^[a-z0-9-]{1,80}$/.test(id)) throw new HostError(400, "The character sheet is not valid.")
    return { id, pc, premade }
  }
  const mine = (args.characters ?? []).map(resolve)
  const held = (args.invites ?? []).map(resolve)
  const ais = (args.ais ?? []).map(resolve)
  const watch = Boolean(args.watch) && !mine.length
  const flex = Boolean(args.flex) && Boolean(args.open)
  if (flex && !mine.length && !watch) throw new HostError(400, "Choose a hero for yourself, or watch.")
  if (!mine.length && !watch && held.length < 2) throw new HostError(400, "Choose a hero for yourself, or invite at least two.")
  const ids = [...mine.map((h) => h.id), ...held.map((h) => h.id), ...ais.map((h) => h.id)]
  if (new Set(ids).size !== ids.length) throw new HostError(400, "A hero can join the party only once.")
  const open = args.open ?? 0
  if (!Number.isInteger(open) || open < 0) throw new HostError(400, "The open seats are not valid.")
  if (watch && held.length + open < 1) throw new HostError(400, "Invite a hero to watch them play.")
  if (open && !manifest.availableCharacterOptions) throw new HostError(400, `${manifest.title} takes its own heroes only.`)
  if (manifest.maxPlayers && ids.length - (flex ? held.length : 0) + open > manifest.maxPlayers) throw new HostError(400, `${manifest.title} seats ${manifest.maxPlayers} at most.`)
  const keyOf = (id: string) => `characters/${args.userId}/${id}.json`
  // A held roster hero's sheet waits in the host's account for the guest who takes the seat.
  await Promise.all([...mine, ...ais, ...held.filter((h) => !h.premade)].map((h) => updateJsonOnS3(keyOf(h.id), h.pc)))
  const seats = held.map((h) => ({ id: h.id, name: h.pc.name, ...(h.premade ? {} : { key: keyOf(h.id) }) }))
  const adventureId = await convex.mutation(api.adventure.createAdventure, {
    planId: args.planId,
    settingId: SETTING,
    ownerId: args.userId,
    runType: "campaign",
    playerIds: [args.userId],
    players: [...mine.map((h) => ({ userId: args.userId, characterId: keyOf(h.id) })), ...ais.map((h) => ({ userId: args.userId, characterId: keyOf(h.id), controlledBy: "ai" as const }))],
    status: "waitingForPlayers",
    title: manifest.title,
    startedAt: Date.now(),
    contentRef,
    currentEncounterId: manifest.startEncounterId,
    adventureSummaryMarkdown: manifest.summary,
  })
  // Roster heroes keep the arrival the app wrote. The host's GM writes the rest before the game starts.
  const roster = [...mine, ...ais, ...held].filter((h) => !h.premade)
  const arrivals = Object.fromEntries(roster.flatMap((h) => (validArrival(args.arrivals?.[h.id]) ? [[h.id, validArrival(args.arrivals?.[h.id])!]] : [])))
  const figurePolicy = isFigurePolicy(args.figurePolicy) ? args.figurePolicy : undefined
  await convex.mutation(api.hosting.setHost, {
    secret: serverSecret(),
    adventureId,
    userId: args.userId,
    deviceId: args.deviceId,
    seats,
    open,
    flex,
    approve: args.approve,
    pick: !mine.length && !watch && !flex,
    arrivals,
    ...(args.each ? { each: args.each } : {}),
    ...(args.bring ? { bring: args.bring } : {}),
    ...(figurePolicy ? { figurePolicy } : {}),
    ...(isPortraitPolicy(args.portraitPolicy) ? { portraitPolicy: args.portraitPolicy } : {}),
    ...(isPortraitRepaints(args.portraitRepaints) ? { portraitRepaints: args.portraitRepaints } : {}),
  })
  if (manifest.heroHooks?.length) for (const h of roster.filter((h) => !arrivals[h.id])) await queueArrival(adventureId, keyOf(h.id), args.userId)
  // Auto-match (or reuse saved) 3D figures for any custom heroes seated by the host when 3D is allowed.
  for (const h of [...mine, ...ais].filter((c) => !c.premade)) {
    await ensureGuestFigure(adventureId, keyOf(h.id), figurePolicy ?? "stock").catch(() => {})
  }
  return adventureId
}

/**
 * Continues a completed hosted adventure into its `nextAdventureId`, carrying every compatible seated player
 * (host, guests, and AI seats), carried world state, shared party pack, hero gear/levels, host table settings,
 * and story recap. Idempotent if the finished adventure already linked a continuation.
 */
export async function continueHostedAdventure(args: {
  userId: string
  deviceId: Id<"devices">
  fromAdventure: Doc<"adventures">
}): Promise<Doc<"adventures">> {
  const { userId, deviceId, fromAdventure } = args
  if (!fromAdventure.host || fromAdventure.host.userId !== userId) {
    throw new HostError(403, "Only the host can continue this party.")
  }
  if (fromAdventure.status !== "completed") {
    throw new HostError(409, "Finish this adventure before continuing to the next chapter.")
  }
  if (fromAdventure.host.nextAdventureId) {
    const existing = await convex.query(api.adventure.getAdventureById, { adventureId: fromAdventure.host.nextAdventureId }).catch(() => null)
    if (existing) return existing
  }
  if (!isLocalWikiAdventure(fromAdventure.settingId, fromAdventure.planId)) {
    throw new HostError(400, "This adventure does not have a next chapter.")
  }
  const prevRuntime = await loadWikiAdventureRuntime(fromAdventure.settingId, fromAdventure.planId)
  const nextPlanId = prevRuntime.artifacts.manifest.nextAdventureId
  if (!nextPlanId || !isLocalWikiAdventure(fromAdventure.settingId, nextPlanId)) {
    throw new HostError(409, "This adventure has no next chapter yet.")
  }
  const nextRuntime = await loadWikiAdventureRuntime(fromAdventure.settingId, nextPlanId)
  const nextManifest = nextRuntime.artifacts.manifest
  const lastTurn = fromAdventure.currentTurnId
    ? await convex.query(api.adventure.getTurnById, { turnId: fromAdventure.currentTurnId }).catch(() => null)
    : null
  const prevCharacters = (lastTurn?.characters ?? []) as TurnCharacter[]
  const plan = planHostedContinuation({
    hostUserId: userId,
    prevPlayers: (fromAdventure.players ?? []).map((p) => ({
      userId: p.userId,
      characterId: p.characterId,
      ...(p.controlledBy === "ai" ? { controlledBy: "ai" as const } : {}),
    })),
    prevCharacters,
    nextManifest: {
      title: nextManifest.title,
      minPlayers: nextManifest.minPlayers,
      maxPlayers: nextManifest.maxPlayers,
      premadeCharacterIds: Object.keys(nextRuntime.artifacts.characterSheets.premadeCharacters),
      availableCharacterOptions: nextManifest.availableCharacterOptions,
    },
  })
  if (plan.players.length === 0) {
    throw new HostError(409, `No heroes from ${fromAdventure.title} could be seated for ${nextManifest.title}.`)
  }
  // Ensure any newly added premade AI seats have their sheets uploaded under the host's account.
  await Promise.all(
    plan.addedPremadeIds.map(async (premadeId) => {
      const pc = toPCTemplate(nextRuntime.artifacts.characterSheets.premadeCharacters[premadeId]?.sheet)
      if (!pc) throw new HostError(500, `${premadeId}'s sheet could not be read.`)
      await updateJsonOnS3(`characters/${userId}/${premadeId}.json`, pc)
    })
  )

  const carriedWorldState = carryWorldState(fromAdventure.worldState, prevRuntime.artifacts.manifest.worldFlags)
  const carriedPack = !isPartyPackEmpty(fromAdventure.partyPack) ? clonePartyPack(fromAdventure.partyPack) : undefined
  const summaryMarkdown = hostedContinuationSummary({
    prevTitle: fromAdventure.title,
    prevEndingTitle: lastTurn?.title,
    prevSummary: fromAdventure.adventureSummaryMarkdown,
    prevHeroes: prevCharacters.filter((c) => c.type === "pc").map((c) => c.name),
    nextSummary: nextManifest.summary,
  })

  const nextAdventureId = await convex.mutation(api.adventure.createAdventure, {
    planId: nextPlanId,
    settingId: fromAdventure.settingId,
    ownerId: userId,
    runType: "campaign",
    parentAdventureId: fromAdventure._id,
    ...(fromAdventure.currentTurnId ? { parentTurnId: fromAdventure.currentTurnId } : {}),
    playerIds: plan.playerIds,
    players: plan.players,
    status: "waitingForPlayers",
    title: nextManifest.title,
    startedAt: Date.now(),
    contentRef: nextRuntime.contentRef,
    currentEncounterId: openingEncounter(nextRuntime.artifacts, carriedWorldState).id,
    adventureSummaryMarkdown: summaryMarkdown,
    ...(!isWorldStateEmpty(carriedWorldState) ? { worldState: carriedWorldState } : {}),
    ...(carriedPack ? { partyPack: carriedPack } : {}),
  })

  const prevHost = fromAdventure.host
  await convex.mutation(api.hosting.setHost, {
    secret: serverSecret(),
    adventureId: nextAdventureId,
    userId,
    deviceId,
    ...(prevHost.figurePolicy ? { figurePolicy: prevHost.figurePolicy } : {}),
    ...(prevHost.portraitPolicy ? { portraitPolicy: prevHost.portraitPolicy } : {}),
    ...(prevHost.portraitRepaints !== undefined ? { portraitRepaints: prevHost.portraitRepaints } : {}),
    ...(prevHost.arrivals && Object.keys(prevHost.arrivals).length ? { arrivals: prevHost.arrivals } : {}),
    ...(prevHost.voice !== undefined ? { voice: prevHost.voice } : {}),
    ...(prevHost.art && Object.keys(prevHost.art).length ? { art: prevHost.art } : {}),
    ...(prevHost.figures && Object.keys(prevHost.figures).length ? { figures: prevHost.figures } : {}),
    ...(prevHost.figureSheets && Object.keys(prevHost.figureSheets).length ? { figureSheets: prevHost.figureSheets } : {}),
    previousAdventureId: fromAdventure._id,
  })

  const created = await convex.query(api.adventure.getAdventureById, { adventureId: nextAdventureId })
  if (!created) throw new HostError(500, "The continued hosted game was not saved.")

  await startWikiAdventure(created, {
    carriedCharacters: prevCharacters,
    carriedHeroIds: plan.carriedHeroIds,
    summaryMarkdown,
  })

  await convex.mutation(api.hosting.linkNextAdventure, {
    secret: serverSecret(),
    adventureId: fromAdventure._id,
    hostUserId: userId,
    nextAdventureId,
    nextPlanTitle: nextManifest.title,
  })

  const started = await convex.query(api.adventure.getAdventureById, { adventureId: nextAdventureId })
  return started ?? created
}

const arrivalText = (value: unknown, max: number) => (typeof value === "string" && value.trim() ? value.trim().slice(0, max) : undefined)
// An arrival as the host's app sends it, or nothing when it is not one.
function validArrival(value: unknown) {
  const a = (value ?? {}) as Record<string, unknown>
  const arrival = { reason: arrivalText(a.reason, 400), intro: arrivalText(a.intro, 600), tell: arrivalText(a.tell, 200) }
  return arrival.reason && arrival.intro && arrival.tell ? (arrival as { reason: string; intro: string; tell: string }) : undefined
}

/**
 * Asks the host's GM for the arrival of a created hero, by their sheet's key, with the hook their player chose. Only
 * in an adventure with hero hooks, and only before the game starts.
 */
export async function queueArrival(adventureId: Id<"adventures">, characterId: string, userId: string, hook?: string) {
  await convex.mutation(api.hosting.queueArrival, { secret: serverSecret(), adventureId, userId, characterId, ...(hook?.trim() ? { hook: hook.trim().slice(0, 300) } : {}) })
}

/** Whether an adventure has hero hooks, so its created heroes get arrivals. */
export async function takesArrivals(adventure: Pick<Doc<"adventures">, "settingId" | "planId">) {
  return isLocalWikiAdventure(adventure.settingId, adventure.planId) && Boolean((await loadWikiAdventureRuntime(adventure.settingId, adventure.planId)).artifacts.manifest.heroHooks?.length)
}

// Where a guest's painted hero lives: paths on the site, by their sheet's key, kept for the next game they bring them to.
const artPath = (characterId: string, kind: ArtKind) => `/hero-art/${characterId.split("/")[1]}/${sheetId(characterId)}/${kind}.png`
const artPaths = (characterId: string) => Object.fromEntries(ART_KINDS.map((k) => [k, artPath(characterId, k)])) as Record<ArtKind, string>

/**
 * Asks the host's image CLI to paint a guest's hero as they take a seat. A hero stands as their stock figure until it
 * is done. A hero with art of their own is left alone, and one painted in an earlier game keeps that art. A host who
 * chose stock portraits has no hero newly painted.
 */
export async function queuePaint(adventureId: Id<"adventures">, characterId: string, userId: string) {
  const sheet = toPCTemplate(await readJsonFromS3(characterId).catch(() => null))
  if (!sheet?.id) return
  const painted = sheet.image === artPath(characterId, "portrait")
  if (sheet.image && !painted && !sheet.image.startsWith("/stage/") && !isHeroSilhouette(sheet.image)) return
  const adventure = painted ? null : await convex.query(api.adventure.getAdventureById, { adventureId }).catch(() => null)
  if (adventure && portraitPolicyOf(adventure) === "stock") return
  await convex.mutation(api.hosting.queuePaint, { secret: serverSecret(), adventureId, userId, characterId, heroId: sheet.id, ...(painted ? { art: artPaths(characterId) } : {}) })
}

/**
 * Paints a seated guest's hero at their asking, when the host chose painted portraits. A hero still waiting on their
 * first portrait is painted free. One already painted counts against the host's repaint limit, and is left alone
 * where only a first portrait was asked for.
 */
export async function repaintHero(adventure: Doc<"adventures">, characterId: string, userId: string, firstOnly = false) {
  if (portraitPolicyOf(adventure) !== "paint") throw new HostError(403, "The host chose stock portraits for this game.")
  const seat = adventure.players?.find((p) => p.userId === userId && p.controlledBy !== "ai" && p.characterId === characterId)
  if (!seat || !characterId.startsWith("characters/")) throw new HostError(404, "That hero is not seated at this table.")
  const sheet = toPCTemplate(await readJsonFromS3(characterId).catch(() => null))
  if (!sheet?.id) throw new HostError(404, "That hero's sheet could not be read.")
  const revision = sheet.image === artPath(characterId, "portrait")
  if (revision && firstOnly) return
  const asked = await convex.mutation(api.hosting.repaint, { secret: serverSecret(), adventureId: adventure._id, userId, characterId, heroId: sheet.id, revision })
  if (asked === "spent") throw new HostError(403, "This hero has no repaints left at this table.")
}

async function runningPaint(adventureId: string, jobId: string) {
  const job = await convex.query(api.hosting.getJob, { secret: serverSecret(), jobId: jobId as Id<"gmJobs"> }).catch(() => null)
  if (!job || job.adventureId !== adventureId || job.kind !== "paint" || job.status !== "running" || !job.characterId?.startsWith("characters/"))
    throw new HostError(404, "That paint job is not running.")
  return { ...job, characterId: job.characterId }
}

/** Saves one picture the host's app painted for a running paint job. A request carries one, to stay under the body limit. */
export async function savePaintedArt(adventureId: string, jobId: string, kind: unknown, data: unknown) {
  const { characterId } = await runningPaint(adventureId, jobId)
  if (!isArtKind(kind)) throw new HostError(400, "That is not a kind of art.")
  // Base64 of a PNG starts with this, and the website's body limit is about 4.5 MB.
  if (typeof data !== "string" || !data.startsWith("iVBORw0KGgo") || data.length > 4_400_000) throw new HostError(400, "That picture is not a PNG of a usable size.")
  await uploadFileToS3(new Blob([Buffer.from(data, "base64")], { type: "image/png" }), artPath(characterId, kind).slice(1), "image/png")
  await convex.mutation(api.hosting.recordPaintArt, {
    secret: serverSecret(),
    adventureId: adventureId as Id<"adventures">,
    jobId: jobId as Id<"gmJobs">,
    kind,
  })
}

/** Puts a finished paint job's portrait on the hero's sheet, and answers with the art for the table. */
export async function paintedArt(adventureId: string, jobId: string) {
  const job = await runningPaint(adventureId, jobId)
  if (!hasAllArtKinds(job.uploadedKinds)) {
    throw new HostError(409, `Paint job is missing uploaded art: ${missingArtKinds(job.uploadedKinds).join(", ")}.`)
  }
  const sheet = (await readJsonFromS3(job.characterId)) as { id?: string }
  if (!sheet?.id) throw new HostError(404, "That hero's sheet could not be read.")
  const paths = artPaths(job.characterId)
  await updateJsonOnS3(job.characterId, { ...sheet, image: paths.portrait })
  return { heroId: sheet.id, paths }
}

/** An arrival, paint, or figure job as the host's app runs it: the hero's sheet goes with it, and the adventure is the host's. */
export async function arrivalJob<T extends { kind: string; characterId?: string }>(job: T) {
  if ((job.kind !== "arrival" && job.kind !== "paint" && job.kind !== "figure") || !job.characterId?.startsWith("characters/")) return job
  return { ...job, sheet: toPCTemplate(await readJsonFromS3(job.characterId).catch(() => null)) }
}

/** An arrival the host's app reports for a finished arrival job. */
export const reportedArrival = validArrival

/**
 * Where guests choose first, seats every held hero nobody chose as the game starts: the host's, or AI heroes where ais
 * names them. Without ais the host plays the first and AI the rest. A host who watches needs a guest at the table first.
 */
export async function seatHost(adventure: Doc<"adventures">, ais?: string[]) {
  const host = adventure.host
  if (hostWatches(adventure) && !adventure.players?.some((p) => p.controlledBy !== "ai")) throw new HostError(409, "Nobody has joined yet.")
  if (!host || !hostWaits(adventure)) return adventure
  const left = openSeats(adventure)
  if (!left.length) throw new HostError(409, "No hero is left for the host.")
  const ai = (id: string) => (ais ? ais.includes(id) : id !== left[0].id)
  if (left.every((s) => ai(s.id)) && !adventure.players?.some((p) => p.controlledBy !== "ai")) throw new HostError(409, "Nobody plays a hero yet.")
  const premades = left.some((s) => !s.key) ? (await loadWikiAdventureRuntime(adventure.settingId, adventure.planId)).artifacts.characterSheets.premadeCharacters : {}
  for (const seat of left) {
    const characterId = seat.key ?? `characters/${host.userId}/${seat.id}.json`
    if (!seat.key) {
      const pc = toPCTemplate(premades[seat.id]?.sheet)
      if (!pc) throw new HostError(500, `${seat.name}'s sheet could not be read.`)
      await updateJsonOnS3(characterId, pc)
    }
    await convex.mutation(api.hosting.seatHost, { secret: serverSecret(), adventureId: adventure._id, userId: host.userId, characterId, ...(ai(seat.id) ? { ai: true } : {}) })
  }
  return (await convex.query(api.adventure.getAdventureById, { adventureId: adventure._id })) ?? adventure
}

// Whether the host's app is open: shared with the guest's page, which judges it live (packages/gm-core/src/host/table.ts).
export { hostOnline, hostSeenOnline }

/** Checks the isolated `hostPresence` table (falling back to legacy `adventure.host.seenAt`). */
export async function isHostOnline(adventure: { _id: Id<"adventures">; host?: { seenAt?: number } }): Promise<boolean> {
  if (!adventure.host) return false
  const seenAt = await convex
    .query(api.hosting.getHostPresence, { secret: serverSecret(), adventureId: adventure._id })
    .catch(() => adventure.host?.seenAt ?? null)
  return hostSeenOnline(seenAt ?? adventure.host.seenAt)
}

/** An adventure as a poll returns it, without when the host last asked for work, which moves every minute. */
export function withoutSeenAt<A extends { host?: { seenAt?: number } }>(adventure: A): A {
  if (!adventure.host || adventure.host.seenAt === undefined) return adventure
  const { seenAt: _seen, ...host } = adventure.host
  return { ...adventure, host } as A
}

export async function hostedAdventure(adventureId: string, userId: string) {
  const adventure = await convex.query(api.adventure.getAdventureById, { adventureId: adventureId as Id<"adventures"> }).catch(() => null)
  if (!adventure) throw new HostError(404, "Adventure not found.")
  if (adventure.host?.userId !== userId) throw new HostError(403, "You are not hosting this adventure.")
  return adventure
}

async function hostedTurn(turnId: string, userId: string) {
  const turn = await convex.query(api.adventure.getTurnById, { turnId: turnId as Id<"turns"> }).catch(() => null)
  if (!turn) throw new HostError(404, "Turn not found.")
  await hostedAdventure(turn.adventureId, userId)
  return turn
}

// The GM core's store operations the host's app may run, each limited to games it hosts. Creating adventures and
// legacy turns stay with the website.
const STORE_OPS = ["getTurn", "getAdventure", "getTurns", "getTurnByOrder", "submitReply", "updateTurn", "mergeTurn", "patchAdventure", "commitWikiTurnAdvance", "keepHero"] as const
export type HostStoreOp = (typeof STORE_OPS)[number]
export const isHostStoreOp = (op: unknown): op is HostStoreOp => STORE_OPS.includes(op as HostStoreOp)

export async function runHostStoreOp(op: HostStoreOp, args: Record<string, unknown>, userId: string) {
  // The check has read these already.
  if (op === "getTurn") return hostedTurn(String(args.turnId), userId)
  if (op === "getAdventure") return hostedAdventure(String(args.adventureId), userId)
  if ("turnId" in args) await hostedTurn(String(args.turnId), userId)
  else if ("adventureId" in args) await hostedAdventure(String(args.adventureId), userId)
  else throw new HostError(400, "Store operations need a turn or adventure.")
  if (op === "commitWikiTurnAdvance" && "expectedCurrentTurnId" in args) await hostedTurn(String(args.expectedCurrentTurnId), userId)
  const run = serverStore[op] as (a: unknown) => ReturnType<Store[HostStoreOp]>
  return run(args)
}

/** A hosted game as the host's home screen lists it. */
/** `turn` is the adventure's current turn when the caller has read it already. */
export async function hostedSummary(adventure: Doc<"adventures">, origin: string, turn?: { order?: number; title?: string; encounterId?: string } | null) {
  if (turn === undefined) turn = adventure.currentTurnId ? await convex.query(api.adventure.getTurnById, { turnId: adventure.currentTurnId }).catch(() => null) : null
  const sheets = await Promise.all(
    (adventure.players ?? []).map(async (p) => {
      const sheet = p.characterId.startsWith("characters/")
        ? ((await readJsonFromS3Cached(p.characterId).catch(() => null)) as { id?: string; name?: string; race?: string; archetype?: string; gender?: string } | null)
        : null
      const name = sheet?.name ?? p.characterId.split("/").pop()?.replace(".json", "") ?? ""
      return { name, sheet }
    })
  )
  const names = sheets.map((s) => s.name)
  const seating = seatingOf(adventure.host)
  const hostProfile = adventure.host?.userId
    ? await getHostProfileByUserId(adventure.host.userId).catch(() => null)
    : null
  return {
    adventureId: adventure._id,
    planId: adventure.planId,
    title: adventure.title,
    status: adventure.status ?? "waitingForPlayers",
    round: turn?.order ?? 0,
    turnTitle: turn?.title ?? "",
    encounterId: turn?.encounterId ?? adventure.currentEncounterId,
    party: names.filter(Boolean),
    hostHandle: hostProfile?.handle,
    hostUrl: hostProfile?.handle ? hostPageUrl(origin, hostProfile.handle) : undefined,
    // The host's own seated heroes (human-controlled and AI) with their 3D figure state.
    hostSeats: hostSeatsOf(adventure, sheets),
    // Host-chosen cap on which 3D figure options seated players may use or request.
    figurePolicy: figurePolicyOf(adventure),
    // Whether guests' heroes are painted or keep their stock figure's portrait.
    portraitPolicy: portraitPolicyOf(adventure),
    // How many times a guest may have their hero painted again.
    portraitRepaints: portraitRepaintsOf(adventure),
    // The guests at the table, whose hero sheets the host may open, each once with every hero they play.
    guests: guestsOf(adventure, sheets),
    players: adventure.playerIds.length,
    invite: inviteUrl(origin, adventure),
    // How many seats the host set aside for guests, held heroes and open ones together, then the held seats nobody
    // has taken, each with the link that joins as that hero.
    held: (seating?.mode === "flex" ? 0 : (seating?.seats.length ?? 0)) + (seating?.open ?? 0),
    // Seats still open to a guest's own hero, their link, and the guests waiting on the host's answer.
    open: openLeft(adventure),
    approval: Boolean(seating?.approve),
    // In an open invite, one link offers the held heroes and the guest's own together.
    openInvite: seating?.mode === "flex" ? inviteUrl(origin, adventure) : `${inviteUrl(origin, adventure)}?as=any`,
    flex: seating?.mode === "flex",
    requests: (seating?.requests ?? [])
      .filter((r) => {
        if (r.status !== "pending") return false
        if (r.kind === "claim") {
          return Boolean(adventure.players?.some((p) => p.characterId === r.characterId && p.controlledBy === "ai"))
        }
        return !adventure.players?.some((p) => p.characterId === r.characterId)
      })
      .map((r) => ({ userId: r.userId, characterId: r.characterId, player: r.player, name: r.name, race: r.race, archetype: r.archetype, kind: r.kind ?? ("open" as const) })),
    // How many open seats one guest may fill.
    bring: seating?.bring ?? 1,
    seats: hostWaits(adventure) || seating?.mode === "flex" ? [] : openSeats(adventure).map((s) => ({ id: s.id, name: s.name, invite: `${inviteUrl(origin, adventure)}?as=${s.id}` })),
    // Where guests choose first and the host plays a hero they leave: the heroes nobody has chosen yet.
    left: hostWaits(adventure) ? openSeats(adventure).map((s) => s.name) : [],
    // The same heroes by id, which the host seats as their own or as AI heroes at Start.
    unchosen: hostWaits(adventure) ? openSeats(adventure).map((s) => ({ id: s.id, name: s.name })) : [],
    // The host has no hero and watches the guests play.
    watching: hostWatches(adventure),
    updatedAt: adventure.updatedAt,
  }
}
export type HostedSummary = Awaited<ReturnType<typeof hostedSummary>>

export type GuestSeat = {
  heroId: string
  characterId: string
  name: string
  race?: string
  archetype?: string
  gender?: string
  ai?: boolean
  previousUserId?: string
  figure?: HeroFigureRef
  sheetPreview?: FigureSheetPreview
}

function hostSeatsOf(
  adventure: Doc<"adventures">,
  sheets: { name: string; sheet: { id?: string; name?: string; race?: string; archetype?: string; gender?: string } | null }[]
): (GuestSeat & { userId: string })[] {
  const hostUserId = adventure.host?.userId
  if (!hostUserId) return []
  const hostFigures = resolveHeroFigureMap(adventure.host?.figures as Record<string, HeroFigureRef> | undefined)
  const hostSheets = (adventure.host?.figureSheets ?? {}) as Record<string, FigureSheetPreview>
  const out: (GuestSeat & { userId: string })[] = []
  for (const [i, p] of (adventure.players ?? []).entries()) {
    const entry = sheets[i]
    if (!entry?.name || p.userId !== hostUserId) continue
    const heroId = entry.sheet?.id ?? sheetId(p.characterId)
    out.push({
      userId: p.userId,
      heroId,
      characterId: p.characterId,
      name: entry.name,
      ...(entry.sheet?.race ? { race: entry.sheet.race } : {}),
      ...(entry.sheet?.archetype ? { archetype: entry.sheet.archetype } : {}),
      ...(entry.sheet?.gender ? { gender: entry.sheet.gender } : {}),
      ...(p.controlledBy === "ai" ? { ai: true } : {}),
      ...(p.previousUserId ? { previousUserId: p.previousUserId } : {}),
      ...(hostFigures[heroId] ? { figure: hostFigures[heroId] } : {}),
      ...(hostSheets[heroId] ? { sheetPreview: hostSheets[heroId] } : {}),
    })
  }
  return out
}

function guestsOf(
  adventure: Doc<"adventures">,
  sheets: { name: string; sheet: { id?: string; name?: string; race?: string; archetype?: string; gender?: string } | null }[]
) {
  const hostFigures = resolveHeroFigureMap(adventure.host?.figures as Record<string, HeroFigureRef> | undefined)
  const hostSheets = (adventure.host?.figureSheets ?? {}) as Record<string, FigureSheetPreview>
  const guests = new Map<string, { userId: string; name: string; heroes: number; seats: GuestSeat[] }>()
  for (const [i, p] of (adventure.players ?? []).entries()) {
    const entry = sheets[i]
    if (!entry?.name || p.userId === adventure.host?.userId) continue
    const heroId = entry.sheet?.id ?? sheetId(p.characterId)
    const seat: GuestSeat = {
      heroId,
      characterId: p.characterId,
      name: entry.name,
      ...(entry.sheet?.race ? { race: entry.sheet.race } : {}),
      ...(entry.sheet?.archetype ? { archetype: entry.sheet.archetype } : {}),
      ...(entry.sheet?.gender ? { gender: entry.sheet.gender } : {}),
      ...(hostFigures[heroId] ? { figure: hostFigures[heroId] } : {}),
      ...(hostSheets[heroId] ? { sheetPreview: hostSheets[heroId] } : {}),
    }
    const guest = guests.get(p.userId)
    guests.set(
      p.userId,
      guest ? { ...guest, name: `${guest.name} & ${entry.name}`, heroes: guest.heroes + 1, seats: [...guest.seats, seat] } : { userId: p.userId, name: entry.name, heroes: 1, seats: [seat] }
    )
  }
  return [...guests.values()]
}

/**
 * A guest's hero as the host reads it: the one characterId names, else the hero they ask to bring, or the one they are
 * seated with.
 */
export async function guestHero(adventure: Doc<"adventures">, userId: string, characterId?: string) {
  const theirs = [...(adventure.host?.requests ?? []).filter((r) => r.userId === userId), ...(adventure.players ?? []).filter((p) => p.userId === userId && p.controlledBy !== "ai")].map(
    (x) => x.characterId
  )
  const key = (characterId && theirs.find((k) => k === characterId)) || theirs[0]
  const pc = key?.startsWith("characters/") ? toPCTemplate(await readJsonFromS3(key).catch(() => null)) : null
  if (!pc) throw new HostError(404, "That hero's sheet could not be read.")
  const { name, race, archetype, gender, appearance, personality, background, motivation, attributes, skills, specialAbilities, spells, equipment } = pc
  return { name, race, archetype, gender, appearance, personality, background, motivation, attributes, skills, specialAbilities, spells, equipment }
}
export type GuestHero = Awaited<ReturnType<typeof guestHero>>

export type HostedReplyTarget = { id: string; kind: "npc" | "prop" | "exit" | "place"; label: string }

export type HostedAction =
  | { turnId: string; kind: "reply"; characterId: string; text: string; target?: HostedReplyTarget }
  // `second` is the other d20 of a roll with Advantage or Disadvantage, and `rerolled` the d20 set aside when the player
  // spent their hero's Heroic Inspiration on the throw.
  | { turnId: string; kind: "roll"; characterId: string; result: number; second?: number; rerolled?: number }
  | { turnId: string; kind: "skip"; characterId: string }
  // A step the player pointed at on the stage. The host's app makes it, with no GM call.
  | { turnId: string; kind: "step"; characterId: string; command: StepCommand }
  | { turnId: string; kind: "continue" }
  // A player's answer to a reaction offered to their hero in the middle of an NPC's turn.
  | { turnId: string; kind: "react"; characterId: string; take: boolean }
  // A private question leaves the hero’s action draft and turn alone.
  | { turnId: string; kind: "ask"; characterId: string; request: Question }
  // Replies the host's GM offers for the player's hero. It changes nothing in the game.
  | { turnId: string; kind: "suggest"; characterId: string }
  | { turnId: string; kind: "nameParty"; name: string }
  // Deterministic inventory mutation (equip/swap/attune/transfer), executed immediately with zero LLM calls.
  | { turnId: string; kind: "inventory"; characterId: string; action: InventoryAction }
  // Deterministic merchant trade (buy/sell/haggle), executed immediately with zero LLM calls.
  | { turnId: string; kind: "trade"; characterId: string; action: TradeAction }
  // Deterministic fine / watchhouse bail payment, executed immediately with zero LLM calls.
  | { turnId: string; kind: "crime"; action: CrimeCommand }
  // A player's standing orders for their own hero's reactions, kept at once with zero LLM calls.
  | { turnId: string; kind: "orders"; characterId: string; orders: unknown }
  // Hit Point Dice a player spends for their own hero as a Short Rest ends, rolled at once with zero LLM calls.
  | { turnId: string; kind: "hitDice"; characterId: string; count?: number }
  // Prepared spells a player swaps for their own hero after a Short or Long Rest, applied at once with zero LLM calls.
  | { turnId: string; kind: "prepareSpells"; characterId: string; spells: string[]; classId?: string }
  // A seated listener's vote/nudge on another player's non-private conversation (zero LLM calls).
  | { turnId: string; kind: "vote"; speakerId: string; stance?: VoteStance; nudge?: string; suggestionIndex?: number; suggestionLabel?: string }
  | { turnId: string; kind: "clearVote"; speakerId: string }

/** Queues a player's action for the host's GM, or applies deterministic gear/trade commands atomically in Convex. */
export async function queueAction(adventure: Doc<"adventures">, userId: string, action: HostedAction) {
  if (!adventure.host) throw new HostError(400, "This game is not hosted.")
  if (action.kind === "nameParty") {
    return convex.mutation(api.adventure.nameParty, { adventureId: adventure._id, userId, name: action.name })
  }
  if (action.kind === "inventory") {
    return applyHostedInventory(adventure, userId, action)
  }
  if (action.kind === "trade") {
    return applyHostedTrade(adventure, userId, action)
  }
  if (action.kind === "crime") {
    return applyHostedCrime(adventure, userId, action)
  }
  if (action.kind === "orders") {
    return applyHostedOrders(adventure, userId, action)
  }
  if (action.kind === "hitDice") {
    return applyHostedHitDice(adventure, userId, action)
  }
  if (action.kind === "prepareSpells") {
    return applyHostedPrepareSpells(adventure, userId, action)
  }
  if (action.kind === "vote") {
    const speakerId = typeof action.speakerId === "string" ? action.speakerId.trim() : ""
    if (!speakerId) throw new HostError(400, "Choose a hero's conversation to vote on.")
    const stance = action.stance !== undefined ? (isVoteStance(action.stance) ? action.stance : undefined) : undefined
    if (action.stance !== undefined && !stance) throw new HostError(400, "Choose a valid conversation stance.")
    const nudge = typeof action.nudge === "string" ? action.nudge.replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim() : undefined
    if (nudge && nudge.length > MAX_VOTE_NUDGE_LENGTH) throw new HostError(400, `Keep nudges to ${MAX_VOTE_NUDGE_LENGTH} characters or fewer.`)
    const suggestionIndex = action.suggestionIndex
    if (suggestionIndex !== undefined && (!Number.isInteger(suggestionIndex) || suggestionIndex < 0 || suggestionIndex > 9)) {
      throw new HostError(400, "Choose a valid suggested action chip.")
    }
    const suggestionLabel =
      typeof action.suggestionLabel === "string"
        ? action.suggestionLabel.replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim().slice(0, MAX_VOTE_SUGGESTION_LABEL_LENGTH) || undefined
        : undefined
    return convex
      .mutation(api.hosting.castConversationVote, {
        secret: serverSecret(),
        adventureId: adventure._id,
        turnId: action.turnId as Id<"turns">,
        userId,
        speakerId,
        ...(stance ? { stance } : {}),
        ...(nudge ? { nudge } : {}),
        ...(suggestionIndex !== undefined ? { suggestionIndex } : {}),
        ...(suggestionLabel ? { suggestionLabel } : {}),
      })
      .catch((e) => {
        throw new HostError(400, thrownMessage(e, "That vote could not be saved."))
      })
  }
  if (action.kind === "clearVote") {
    const speakerId = typeof action.speakerId === "string" ? action.speakerId.trim() : ""
    if (!speakerId) throw new HostError(400, "Choose a hero's conversation.")
    return convex
      .mutation(api.hosting.clearConversationVote, {
        secret: serverSecret(),
        adventureId: adventure._id,
        turnId: action.turnId as Id<"turns">,
        userId,
        speakerId,
      })
      .catch((e) => {
        throw new HostError(400, thrownMessage(e, "That vote could not be cleared."))
      })
  }
  const turn = await convex.query(api.adventure.getTurnById, { turnId: action.turnId as Id<"turns"> }).catch(() => null)
  if (!turn || turn.adventureId !== adventure._id) throw new HostError(404, "Turn not found.")
  const base = { secret: serverSecret(), adventureId: adventure._id, turnId: turn._id, userId }
  if (action.kind === "continue") return convex.mutation(api.hosting.queueJob, { ...base, kind: "continue" })
  assertPlayerCharacterControl(userId, turn, action.characterId)
  if (action.kind === "ask") {
    const request = questionSchema.safeParse(action.request)
    if (!request.success) throw new HostError(400, "Ask a question of up to 600 characters.")
    askingHero(adventure, turn as AskTurn, action.characterId, userId)
    return convex.mutation(api.hosting.queueJob, { ...base, kind: "ask", characterId: action.characterId, text: JSON.stringify(request.data) })
  }
  if (action.kind === "suggest") return convex.mutation(api.hosting.queueJob, { ...base, kind: "suggest", characterId: action.characterId })
  if (action.kind === "skip") return convex.mutation(api.hosting.queueJob, { ...base, kind: "skip", characterId: action.characterId })
  if (action.kind === "step") {
    const command = stepCommandSchema.safeParse(action.command)
    if (!command.success) throw new HostError(400, "Choose a spot to move to.")
    return convex.mutation(api.hosting.queueJob, { ...base, kind: "step", characterId: action.characterId, text: JSON.stringify(command.data) })
  }
  if (action.kind === "react") {
    if (typeof action.take !== "boolean") throw new HostError(400, "An answer is to take the reaction or not.")
    const check = canAnswerReaction(turn.reaction as Parameters<typeof canAnswerReaction>[0], action.characterId)
    if (!check.ok) throw new HostError(409, reactionGuardMessage(check.reason))
    return convex.mutation(api.hosting.queueJob, { ...base, kind: "react", characterId: action.characterId, take: action.take })
  }
  if (action.kind === "reply") {
    const text = typeof action.text === "string" ? action.text.trim() : ""
    if (!text || text.length > 4000) throw new HostError(400, "Write an action of up to 4000 characters.")
    const rawTarget = action.target
    const target =
      rawTarget &&
      typeof rawTarget.id === "string" &&
      rawTarget.id.trim() &&
      typeof rawTarget.label === "string" &&
      rawTarget.label.trim() &&
      (rawTarget.kind === "npc" || rawTarget.kind === "prop" || rawTarget.kind === "exit" || rawTarget.kind === "place")
        ? { id: rawTarget.id.trim().slice(0, 100), kind: rawTarget.kind, label: rawTarget.label.trim().slice(0, 100) }
        : undefined
    return convex.mutation(api.hosting.queueJob, { ...base, kind: "reply", characterId: action.characterId, text, ...(target ? { target } : {}) })
  }
  const d20 = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= 20
  if (!d20(action.result) || (action.second !== undefined && !d20(action.second)) || (action.rerolled !== undefined && !d20(action.rerolled))) throw new HostError(400, "A roll is a whole number from 1 to 20.")
  return convex.mutation(api.hosting.queueJob, {
    ...base,
    kind: "roll",
    characterId: action.characterId,
    result: action.result,
    ...(action.second === undefined ? {} : { second: action.second }),
    ...(action.rerolled === undefined ? {} : { rerolled: action.rerolled }),
  })
}

// Commits a gear change with what it was worked out from, so a pack, merchant or hero changed by another table member
// in between refuses it rather than being overwritten.
async function commitGear(args: Parameters<typeof convex.mutation<typeof api.adventure.commitGearAndPack>>[1]) {
  try {
    await convex.mutation(api.adventure.commitGearAndPack, args)
  } catch (error) {
    const staleConvexError =
      error instanceof ConvexError && typeof error.data === "object" && error.data !== null && (error.data as { code?: unknown }).code === "stale_gear_commit"
    if (staleConvexError || (error instanceof Error && error.message.includes("Stale gear commit"))) {
      throw new HostError(409, "Something changed while you were busy. Try again.")
    }
    throw error
  }
}

/**
 * Keeps a player's standing orders for their own hero on a hosted table, directly against Convex. The host's GM reads
 * them from the turn when a reaction offer goes unanswered. Zero LLM calls.
 */
export async function applyHostedOrders(
  adventure: Doc<"adventures">,
  userId: string,
  input: { turnId: string; characterId: string; orders: unknown }
): Promise<{ ok: true; standingOrders: ReturnType<typeof hostedStandingOrders>["standingOrders"] }> {
  const turn = await convex.query(api.adventure.getTurnById, { turnId: input.turnId as Id<"turns"> }).catch(() => null)
  if (!turn || turn.adventureId !== adventure._id) throw new HostError(404, "Turn not found.")
  let kept: ReturnType<typeof hostedStandingOrders>
  try {
    kept = hostedStandingOrders(userId, turn as unknown as Parameters<typeof hostedStandingOrders>[1], input.characterId, input.orders)
  } catch (error) {
    if (error instanceof ZodError) throw new HostError(400, "Invalid standing orders.")
    throw error
  }
  // Refused when the hero changed since it was read, so a beat the host's GM commits meanwhile is never overwritten.
  await commitGear({
    adventureId: adventure._id,
    turnId: turn._id,
    patchCharacters: [{ id: kept.was.id, character: kept.next }],
    expected: { characters: [{ id: kept.was.id, character: kept.was }] },
  })
  return { ok: true, standingOrders: kept.standingOrders }
}

/**
 * Spends the Hit Point Dice a Short Rest offered a player's own hero on a hosted table, directly against Convex, and
 * tells it in the turn's story. Zero LLM calls.
 */
export async function applyHostedHitDice(
  adventure: Doc<"adventures">,
  userId: string,
  input: { turnId: string; characterId: string; count?: number }
): Promise<{ ok: true; spent: number; regained: number; left: number }> {
  const turn = await convex.query(api.adventure.getTurnById, { turnId: input.turnId as Id<"turns"> }).catch(() => null)
  if (!turn || turn.adventureId !== adventure._id) throw new HostError(404, "Turn not found.")
  if (input.count !== undefined && (!Number.isInteger(input.count) || input.count < 0 || input.count > 20)) throw new HostError(400, "Choose a whole number of Hit Point Dice.")
  const was = assertPlayerCharacterControl(userId, turn, input.characterId)
  const spent = spendOfferedHitDice({ mode: turn.mode, story: turn.story, characters: turn.characters as unknown as TurnCharacter[] }, input.characterId, input.count, rollDie)
  if ("problem" in spent) throw new HostError(409, spent.problem)
  if (spent.beat) {
    // Refused when the hero changed since it was read, so a beat the host's GM commits meanwhile is never overwritten.
    await commitGear({
      adventureId: adventure._id,
      turnId: turn._id,
      patchCharacters: [{ id: was.id, character: spent.character }],
      appendStory: [spent.beat],
      expected: { characters: [{ id: was.id, character: was }] },
    })
  }
  return { ok: true, spent: spent.spent, regained: spent.regained, left: spent.left }
}

/**
 * Updates a player's prepared spells after a Long Rest (or Wizard Memorize Spell after a Short Rest) on a hosted table,
 * directly against Convex and `serverStore.keepHero`. Zero LLM calls.
 */
export async function applyHostedPrepareSpells(
  adventure: Doc<"adventures">,
  userId: string,
  input: { turnId: string; characterId: string; spells: string[]; classId?: string }
): Promise<{ ok: true; added: string[]; removed: string[] }> {
  const turn = await convex.query(api.adventure.getTurnById, { turnId: input.turnId as Id<"turns"> }).catch(() => null)
  if (!turn || turn.adventureId !== adventure._id) throw new HostError(404, "Turn not found.")
  if (!Array.isArray(input.spells) || input.spells.length > 40 || input.spells.some((id) => typeof id !== "string" || !id.trim())) {
    throw new HostError(400, "Invalid prepared spell selection.")
  }
  const was = assertPlayerCharacterControl(userId, turn, input.characterId)
  const applied = applyOfferedRestSpells(
    { mode: turn.mode, story: turn.story, characters: turn.characters as unknown as TurnCharacter[] },
    input.characterId,
    input.spells,
    input.classId
  )
  if ("problem" in applied) throw new HostError(409, applied.problem)
  if (applied.beat) {
    await commitGear({
      adventureId: adventure._id,
      turnId: turn._id,
      patchCharacters: [{ id: was.id, character: applied.character }],
      appendStory: [applied.beat],
      expected: { characters: [{ id: was.id, character: was }] },
    })
    if (applied.character.sheet) {
      await serverStore.keepHero({ adventureId: adventure._id, characterId: was.id, sheet: applied.character.sheet })
    }
  }
  return { ok: true, added: applied.added, removed: applied.removed }
}

/**
 * Executes a deterministic inventory mutation on a hosted table directly against Convex (`commitGearAndPack`)
 * and persists the updated hero sheet(s) via `serverStore.keepHero`. Zero LLM calls.
 */
export async function applyHostedInventory(
  adventure: Doc<"adventures">,
  userId: string,
  input: { turnId: string; characterId: string; action: InventoryAction }
): Promise<{ ok: true; summary: string; warnings?: string[] }> {
  const turn = await convex.query(api.adventure.getTurnById, { turnId: input.turnId as Id<"turns"> }).catch(() => null)
  if (!turn || turn.adventureId !== adventure._id) throw new HostError(404, "Turn not found.")
  const parsed = inventoryActionSchema.safeParse(input.action)
  if (!parsed.success) throw new HostError(400, "Invalid inventory action.")
  const actor = assertGearControl(
    userId,
    { ownerId: adventure.ownerId },
    turn as unknown as Parameters<typeof assertGearControl>[2],
    input.characterId
  ) as TurnCharacter
  if (!actor.sheet) throw new HostError(400, "This hero has no rules sheet.")
  if (actor.dead || actor.fled) throw new HostError(400, "This hero cannot manage gear right now.")

  const fighting = inCombat(turn as unknown as Parameters<typeof inCombat>[0])
  const characters = turn.characters as unknown as TurnCharacter[]
  const updatedHeroes: Array<{ id: string; sheet: NonNullable<TurnCharacter["sheet"]> }> = []
  let nextPartyPack = adventure.partyPack
  let packChanged = false
  let summary = ""
  let warnings: string[] | undefined
  let nextCharacters = characters
  const invAction = parsed.data

  if (invAction.kind === "transfer") {
    let other: TurnCharacter | undefined
    if (invAction.op.direction === "toHero") {
      const targetId = invAction.op.targetHeroId
      if (!targetId || targetId === input.characterId) {
        throw new HostError(400, "Choose another hero to transfer to.")
      }
      other = characters.find((c) => c.type === "pc" && c.id === targetId && !c.dead && !c.fled)
      if (!other?.sheet) throw new HostError(400, "Target hero is not available in this scene.")
    }
    const res = transferBetweenHeroAndPack(actor.sheet, adventure.partyPack, invAction.op, other?.sheet)
    if (!res.ok) throw new HostError(400, res.reason)
    summary = `${actor.name} ${res.summary.charAt(0).toLowerCase()}${res.summary.slice(1)}`
    nextCharacters = characters.map((c) => {
      if (c.id === actor.id) return { ...c, sheet: res.from }
      if (other && res.to && c.id === other.id) return { ...c, sheet: res.to }
      return c
    })
    updatedHeroes.push({ id: actor.id, sheet: res.from })
    if (other && res.to) updatedHeroes.push({ id: other.id, sheet: res.to })
    if (invAction.op.direction !== "toHero") {
      nextPartyPack = res.partyPack
      packChanged = true
    }
  } else {
    const actionAvailable = !fighting || (!actor.isComplete && !actor.actionUsed)
    const bonusActionAvailable = !fighting || (!actor.isComplete && !actor.bonusActionUsed)
    const res =
      invAction.kind === "equipArmor"
        ? equipArmor(actor.sheet, invAction.equipmentId, { inCombat: fighting })
        : invAction.kind === "toggleShield"
          ? toggleShield(actor.sheet, invAction.equip, { inCombat: fighting, actionAvailable })
          : invAction.kind === "equipWeapon"
            ? equipWeapon(actor.sheet, invAction.equipmentId)
            : invAction.kind === "unequipWeapon"
              ? unequipWeapon(actor.sheet, invAction.equipmentId)
              : invAction.kind === "attune"
                ? attuneItem(actor.sheet, invAction.itemIndex, { inCombat: fighting })
                : invAction.kind === "unattune"
                  ? unattuneItem(actor.sheet, invAction.itemIndex)
                  : coatWeapon(actor.sheet, invAction.weaponId, invAction.poisonId, {
                      inCombat: fighting,
                      currentOrder: turn.order,
                      actionAvailable,
                      bonusActionAvailable,
                    })
    if (!res.ok) throw new HostError(400, res.reason)
    const spentAction = fighting && (invAction.kind === "toggleShield" || (invAction.kind === "coatWeapon" && resolveWeaponPoison(invAction.poisonId)?.activation === "action"))
    const spentBonus = fighting && invAction.kind === "coatWeapon" && resolveWeaponPoison(invAction.poisonId)?.activation === "bonus-action"
    summary = `${actor.name} ${res.summary.charAt(0).toLowerCase()}${res.summary.slice(1)}`
    warnings = "warnings" in res ? res.warnings : undefined
    nextCharacters = characters.map((c) =>
      c.id === actor.id
        ? { ...c, sheet: res.sheet, ...(spentAction ? { actionUsed: true } : {}), ...(spentBonus ? { bonusActionUsed: true } : {}) }
        : c
    )
    updatedHeroes.push({ id: actor.id, sheet: res.sheet })
  }

  await commitGear({
    adventureId: adventure._id,
    turnId: turn._id,
    patchCharacters: updatedHeroes.map(({ id }) => ({
      id,
      character: nextCharacters.find((c) => c.id === id)!,
    })),
    ...(packChanged && nextPartyPack ? { partyPack: nextPartyPack } : {}),
    expected: {
      ...(packChanged ? { partyPack: adventure.partyPack ?? null } : {}),
      characters: updatedHeroes.map(({ id }) => ({ id, character: characters.find((c) => c.id === id) ?? null })),
    },
  })
  for (const hero of updatedHeroes) {
    await serverStore.keepHero({ adventureId: adventure._id, characterId: hero.id, sheet: hero.sheet })
  }
  return { ok: true, summary, ...(warnings?.length ? { warnings } : {}) }
}

/**
 * Executes a deterministic merchant buy/sell/haggle action on a hosted table directly against Convex
 * (`commitGearAndPack`) and persists the updated hero sheet via `serverStore.keepHero`. Zero LLM calls.
 */
export async function applyHostedTrade(
  adventure: Doc<"adventures">,
  userId: string,
  input: { turnId: string; characterId: string; action: TradeAction }
): Promise<{ ok: true; summary: string; discountPct?: number; rollTotal?: number }> {
  const turn = await convex.query(api.adventure.getTurnById, { turnId: input.turnId as Id<"turns"> }).catch(() => null)
  if (!turn || turn.adventureId !== adventure._id) throw new HostError(404, "Turn not found.")
  const parsed = tradeActionSchema.safeParse(input.action)
  if (!parsed.success) throw new HostError(400, "Invalid trade action.")
  const actor = assertGearControl(
    userId,
    { ownerId: adventure.ownerId },
    turn as unknown as Parameters<typeof assertGearControl>[2],
    input.characterId
  ) as TurnCharacter
  if (!actor.sheet) throw new HostError(400, "This hero has no rules sheet.")
  if (actor.dead || actor.fled) throw new HostError(400, "This hero cannot trade right now.")

  const fighting = inCombat(turn as unknown as Parameters<typeof inCombat>[0])
  if (fighting) throw new HostError(400, "You cannot trade with a merchant while in combat.")

  const { artifacts } = await loadWikiAdventureRuntime(adventure.settingId, adventure.planId)
  const encounter = artifacts.encounters[turn.encounterId]
  const trade = parsed.data
  const merchant = encounter?.merchants?.find((m) => m.id === trade.merchantId)
  if (!merchant) throw new HostError(404, "That merchant is not here.")
  const refused = merchantRefusal(merchant, { characters: turn.characters as unknown as TurnCharacter[], worldState: adventure.worldState })
  if (refused) throw new HostError(400, refused)

  const currentMerchants = adventure.merchants ?? {}
  const currentState = currentMerchants[merchant.id]

  if (trade.kind === "haggle") {
    const persuasionBonus = deriveSheet(actor.sheet).skills.persuasion.bonus
    const kept = haggleNatural(influenceRollMode(adventure.worldState?.attitudes?.[merchant.npcId]), trade.d20, trade.second)
    if ("reason" in kept) throw new HostError(400, kept.reason)
    const rollTotal = kept.natural + persuasionBonus
    const res = applyHaggleRoll(merchant, currentState, rollTotal, { inCombat: fighting })
    if (!res.ok) throw new HostError(400, res.reason)
    const summary = `${actor.name} ${res.summary}`
    const beat: StoryBeat = {
      kind: "feature",
      by: { step: "reply", character: actor.id },
      character: actor.id,
      name: "Haggle",
      text: summary,
    }
    await commitGear({
      adventureId: adventure._id,
      turnId: turn._id,
      patchCharacters: [],
      appendStory: [beat],
      merchants: { ...currentMerchants, [merchant.id]: res.state },
      expected: { merchants: adventure.merchants ?? null },
    })
    return { ok: true, summary, discountPct: res.discountPct, rollTotal }
  }

  const res =
    trade.kind === "buy"
      ? buyItem(merchant, currentState, actor.sheet, adventure.partyPack, trade.stockKey, trade.payFrom, { inCombat: fighting })
      : sellItem(merchant, currentState, actor.sheet, adventure.partyPack, { source: trade.source, index: trade.index }, { inCombat: fighting })
  if (!res.ok) throw new HostError(400, res.reason)

  const summary = `${actor.name} ${res.summary}`
  const updatedActor: TurnCharacter = { ...actor, sheet: res.hero }
  const beat: StoryBeat = {
    kind: "feature",
    by: { step: "reply", character: actor.id },
    character: actor.id,
    name: merchant.name,
    text: summary,
  }
  await commitGear({
    adventureId: adventure._id,
    turnId: turn._id,
    patchCharacters: [{ id: actor.id, character: updatedActor }],
    appendStory: [beat],
    partyPack: res.partyPack,
    merchants: { ...currentMerchants, [merchant.id]: res.state },
    expected: { partyPack: adventure.partyPack ?? null, merchants: adventure.merchants ?? null, characters: [{ id: actor.id, character: actor }] },
  })
  await serverStore.keepHero({ adventureId: adventure._id, characterId: actor.id, sheet: res.hero })
  return { ok: true, summary }
}

async function applyHostedCrime(adventure: Doc<"adventures">, userId: string, input: { turnId: string; action: CrimeCommand }) {
  const parsed = crimeCommandSchema.safeParse(input.action)
  if (!parsed.success) throw new HostError(400, "Invalid crime action.")
  const turn = await convex.query(api.adventure.getTurnById, { turnId: input.turnId as Id<"turns"> }).catch(() => null)
  if (!turn || turn.adventureId !== adventure._id) throw new HostError(404, "Turn not found.")
  const actor = assertGearControl(
    userId,
    adventure as Parameters<typeof assertGearControl>[1],
    turn as unknown as Parameters<typeof assertGearControl>[2],
    parsed.data.characterId
  ) as TurnCharacter
  if (!actor.sheet) throw new HostError(400, "This hero has no rules sheet.")
  const res = resolveCrimeResponse({
    incidentId: parsed.data.kind === "payFine" ? parsed.data.incidentId : undefined,
    action: parsed.data.kind === "payFine" ? "pay-fine" : "post-bail",
    sheet: actor.sheet,
    partyPack: adventure.partyPack,
    payFrom: parsed.data.payFrom,
    crime: adventure.crime,
  })
  if (!res.ok) throw new HostError(400, res.reason)
  const updatedActor: TurnCharacter = { ...actor, sheet: res.sheet }
  const beat: StoryBeat = {
    kind: "feature",
    by: { step: "reply", character: actor.id },
    character: actor.id,
    name: parsed.data.kind === "payFine" ? "Fine Paid" : "Bail Posted",
    text: `${actor.name}: ${res.fact}`,
  }
  await serverStore.mergeTurn({
    turnId: turn._id,
    patchCharacters: [{ id: actor.id, character: updatedActor }],
    appendStory: [beat],
    updatedAt: Date.now(),
  })
  await serverStore.patchAdventure({
    adventureId: adventure._id,
    patch: {
      crime: res.crime,
      ...(res.partyPack ? { partyPack: res.partyPack } : {}),
      updatedAt: Date.now(),
    },
  })
  await serverStore.keepHero({ adventureId: adventure._id, characterId: actor.id, sheet: res.sheet })
  return { ok: true, summary: res.fact, ...(res.transitionTo ? { transitionTo: res.transitionTo } : {}) }
}

async function resolveTurnCharacterId(characterId: string): Promise<string> {
  if (characterId.startsWith("characters/")) {
    const sheet = (await readJsonFromS3Cached(characterId).catch(() => null)) as { id?: string } | null
    if (sheet?.id) return sheet.id
  }
  return sheetId(characterId)
}

async function maybeQueueAiContinue(adventureId: Id<"adventures">, hostUserId: string) {
  const fresh = await convex.query(api.adventure.getAdventureById, { adventureId }).catch(() => null)
  if (!fresh?.currentTurnId || fresh.status === "completed") return
  const turn = await convex.query(api.adventure.getTurnById, { turnId: fresh.currentTurnId }).catch(() => null)
  if (!turn) return
  const chars = turn.characters as unknown as TurnCharacter[]
  const hasLivingHuman = chars.some((c) => c.type === "pc" && c.controlledBy !== "ai" && (!isDown(c) || isDying(c)))
  if (!hasLivingHuman) return
  const actor = spotlightActor(
    { mode: turn.mode, characters: chars as unknown as ModeCharacter[], reaction: turn.reaction, story: turn.story },
    fresh.spotlight,
    { scoped: true }
  )
  if (actor?.type === "pc" && actor.controlledBy !== "ai") return
  await convex
    .mutation(api.hosting.queueJob, {
      secret: serverSecret(),
      adventureId,
      turnId: turn._id,
      kind: "continue",
      userId: hostUserId,
    })
    .catch(() => {})
}

/**
 * Transfers a hero seat between Host, Guest user, and AI companion on a hosted game.
 * Immediately wakes the AI turn loop when a seat switches to AI and it is now up.
 */
export async function reassignHostedSeat(
  adventure: Doc<"adventures">,
  hostUserId: string,
  args: { characterId: string; target: SeatController }
) {
  if (!adventure.host || adventure.host.userId !== hostUserId) throw new HostError(403, "You are not hosting this adventure.")
  const match = (adventure.players ?? []).find(
    (p) => p.characterId === args.characterId || sheetId(p.characterId) === sheetId(args.characterId)
  )
  if (!match) throw new HostError(404, "That hero is not at this table.")
  const turnCharacterId = await resolveTurnCharacterId(match.characterId)
  const outcome = await convex
    .mutation(api.hosting.reassignSeat, {
      secret: serverSecret(),
      adventureId: adventure._id,
      hostUserId,
      characterId: match.characterId,
      turnCharacterId,
      target: args.target,
    })
    .catch((e) => {
      throw new HostError(409, thrownMessage(e, "That seat could not be reassigned."))
    })
  if (outcome.controlledBy === "ai") {
    await maybeQueueAiContinue(adventure._id, hostUserId)
  }
  return outcome
}

/** Hands a seat (e.g. a disconnected guest's hero) to the AI companion immediately. */
export async function passHostedSeatToAi(adventure: Doc<"adventures">, hostUserId: string, characterId: string) {
  return reassignHostedSeat(adventure, hostUserId, { characterId, target: { kind: "ai" } })
}

/**
 * Voluntarily vacates a guest's seat(s) and passes hero control to the AI so combat/exploration never stalls.
 * Immediately queues an AI continue when the turn now awaits the AI.
 */
export async function leaveHostedSeat(adventure: Doc<"adventures">, userId: string, characterId?: string) {
  if (!adventure.host) throw new HostError(400, "This game is not hosted.")
  const owned = (adventure.players ?? []).filter(
    (p) =>
      p.userId === userId &&
      p.controlledBy !== "ai" &&
      (!characterId || p.characterId === characterId || sheetId(p.characterId) === sheetId(characterId))
  )
  if (!owned.length) throw new HostError(403, "You do not control that seat at this table.")
  const turnCharacterIds = Object.fromEntries(
    await Promise.all(owned.map(async (p) => [p.characterId, await resolveTurnCharacterId(p.characterId)] as const))
  )
  const outcome = await convex
    .mutation(api.hosting.leaveSeat, {
      secret: serverSecret(),
      adventureId: adventure._id,
      userId,
      ...(characterId ? { characterId } : {}),
      turnCharacterIds,
    })
    .catch((e) => {
      throw new HostError(409, thrownMessage(e, "Could not hand this seat to AI."))
    })
  await maybeQueueAiContinue(adventure._id, adventure.host.userId)
  return outcome
}

/**
 * Prepares a ready hero for insertion into an already-active hosted game's current turn:
 * placed safely beside the party at the current encounter's entry point, joining initiative
 * at the end of the round during active combat or immediately in exploration.
 */
export async function prepareMidGameTurnCharacter(
  adventure: Pick<Doc<"adventures">, "_id" | "settingId" | "planId" | "currentTurnId">,
  userId: string,
  hero: NonNullable<ReturnType<typeof toPCTemplate>>
): Promise<TurnCharacter | undefined> {
  if (!adventure.currentTurnId) return undefined
  const turn = await convex.query(api.adventure.getTurnById, { turnId: adventure.currentTurnId }).catch(() => null)
  if (!turn) return undefined
  const [floor, runtime] = await Promise.all([
    floorOf({ floor: encounterFloor }, turn).catch(() => undefined),
    loadWikiAdventureRuntime(adventure.settingId, adventure.planId).catch(() => null),
  ])
  const encounterLevel = runtime?.artifacts.manifest.level ?? 1
  return buildMidGameJoinCharacter({
    sheet: hero,
    userId,
    encounterLevel,
    turn: { mode: turn.mode, characters: turn.characters as unknown as TurnCharacter[] },
    floor: floor ?? undefined,
  })
}

/**
 * Host answers a pending open-seat or mid-game AI-seat claim request (lobby or active game).
 * When approving an open-seat hero on an active game, places the hero safely into the active turn.
 */
export async function answerHostedSeatRequest(
  adventure: Doc<"adventures">,
  hostUserId: string,
  args: { userId: string; characterId?: string; approve: boolean; note?: string }
) {
  if (!adventure.host || adventure.host.userId !== hostUserId) {
    throw new HostError(403, "You are not hosting this adventure.")
  }
  const pending = (adventure.host.requests ?? []).find(
    (r) => r.userId === args.userId && r.status === "pending" && (!args.characterId || sheetId(r.characterId) === sheetId(args.characterId))
  )
  let turnCharacter: TurnCharacter | undefined
  let turnCharacterId: string | undefined
  if (args.approve && pending && adventure.currentTurnId) {
    if (pending.kind === "claim") {
      turnCharacterId = await resolveTurnCharacterId(pending.characterId)
    } else {
      const hero = toPCTemplate(await readJsonFromS3(pending.characterId).catch(() => null))
      if (!hero) throw new HostError(404, "That hero's sheet could not be read.")
      turnCharacter = await prepareMidGameTurnCharacter(adventure, args.userId, hero)
    }
  }
  const seated = await convex
    .mutation(api.hosting.answerSeat, {
      secret: serverSecret(),
      adventureId: adventure._id,
      hostUserId,
      userId: args.userId,
      characterId: args.characterId,
      approve: args.approve,
      note: args.note,
      ...(turnCharacter ? { turnCharacter } : {}),
      ...(turnCharacterId ? { turnCharacterId } : {}),
    })
    .catch((e) => {
      throw new HostError(409, thrownMessage(e, "The request could not be answered."))
    })
  if (seated && !seated.claimed) {
    if (!adventure.currentTurnId && (await takesArrivals(adventure))) {
      await queueArrival(adventure._id, seated.characterId, args.userId, seated.hook).catch((e) => console.warn("No arrival job:", e))
    }
    await queuePaint(adventure._id, seated.characterId, args.userId).catch((e) => console.warn("No paint job:", e))
    await ensureGuestFigure(adventure._id, seated.characterId).catch((e) => console.warn("No 3D figure:", e))
  }
  return seated
}

/**
 * Arriving guest claims an AI-held existing party seat mid-game (or reclaims their own vacated seat).
 */
export async function claimHostedAiSeat(
  adventure: Doc<"adventures">,
  args: { userId: string; player: string; characterId: string }
) {
  if (!adventure.host) throw new HostError(400, "This game is not hosted.")
  const match = (adventure.players ?? []).find(
    (p) => p.controlledBy === "ai" && (p.characterId === args.characterId || sheetId(p.characterId) === sheetId(args.characterId))
  )
  if (!match) throw new HostError(404, "That seat is not open to claim.")
  const sheet = match.characterId.startsWith("characters/")
    ? toPCTemplate(await readJsonFromS3Cached(match.characterId).catch(() => null))
    : null
  const turnCharacterId = sheet?.id ?? sheetId(match.characterId)
  const name = sheet?.name ?? sheetId(match.characterId)
  return convex
    .mutation(api.hosting.claimAiSeat, {
      secret: serverSecret(),
      adventureId: adventure._id,
      userId: args.userId,
      player: args.player,
      characterId: match.characterId,
      name,
      ...(sheet?.race ? { race: sheet.race } : {}),
      ...(sheet?.archetype ? { archetype: sheet.archetype } : {}),
      turnCharacterId,
    })
    .catch((e) => {
      throw new HostError(409, thrownMessage(e, "That seat could not be claimed."))
    })
}
