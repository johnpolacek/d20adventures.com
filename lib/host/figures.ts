import {
  DEFAULT_FIGURE_POLICY,
  DEFAULT_PORTRAIT_POLICY,
  DEFAULT_PORTRAIT_REPAINTS,
  FIGURE_SHEET_FILES,
  FIGURE_SHEET_MAX_BYTES,
  type FigureJobRequest,
  type FigurePolicy,
  type FigureSheetFile,
  type FigureSheetPreview,
  HERO_FIGURE_FILE_RULES,
  HERO_FIGURE_FILES,
  type HeroFigureFile,
  type HeroFigureKind,
  type HeroFigureRef,
  heroFigureFolder,
  isFigureJobMaker,
  isFigureJobMode,
  isFigurePolicy,
  isFigureSheetFile,
  isPortraitPolicy,
  isPortraitRepaints,
  isHeroFigureFile,
  isHeroFigureKind,
  isSafeFigureHash,
  type LobbyFiguresState,
  type PortraitPolicy,
  matchStock3DFigure,
  parseHeroFigureRef,
  resolveHeroFigureMap,
  resolveStock3DId,
  STOCK_3D_BY_ID,
  stockFigureRef,
} from "@d20/gm-core/host/figures"
import { api } from "@/convex/_generated/api"
import type { Doc, Id } from "@/convex/_generated/dataModel"
import { convex } from "@/lib/convex/server"
import { serverSecret } from "@/lib/convex/server-secret"
import { sheetId } from "@/lib/host/seats"
import { publicFileExists, publicUploadLink, readJsonFromS3, readPublicJson, updateJsonOnS3 } from "@/lib/s3-utils"
import { toPCTemplate } from "@/lib/utils/character-mapping"
import { HostError } from "./server"

// Server only. Manages 3D hero figures on hosted tables:
// - Auto-assigning (or reusing a saved) 3D figure when a guest takes a seat
// - Assigning a shelf/stock 3D figure or clearing back to a 2D standee
// - Signing direct-to-S3 PUT links for host-built/local 3D figures and committing them once uploaded

const UPLOAD_LINK_SECONDS = 10 * 60

/** Effective 3D figure policy for a hosted adventure (defaults to stock 3D when unset). */
export function figurePolicyOf(adventure: Pick<Doc<"adventures">, "host">): FigurePolicy {
  return isFigurePolicy(adventure.host?.figurePolicy) ? adventure.host.figurePolicy : DEFAULT_FIGURE_POLICY
}

/** Updates what 3D figure options seated players may use or request on a hosted table. */
export async function setAdventureFigurePolicy(adventure: Doc<"adventures">, policy: unknown): Promise<FigurePolicy> {
  if (!isFigurePolicy(policy)) throw new HostError(400, "Choose a valid 3D figure policy.")
  await convex.mutation(api.hosting.setFigurePolicy, {
    secret: serverSecret(),
    adventureId: adventure._id,
    figurePolicy: policy,
  })
  return policy
}

/** Whether guests' heroes are painted or keep their stock figure's portrait (painted when unset). */
export function portraitPolicyOf(adventure: Pick<Doc<"adventures">, "host">): PortraitPolicy {
  return isPortraitPolicy(adventure.host?.portraitPolicy) ? adventure.host.portraitPolicy : DEFAULT_PORTRAIT_POLICY
}

/** Updates whether guests' heroes on a hosted table are painted. */
export async function setAdventurePortraitPolicy(adventure: Doc<"adventures">, policy: unknown): Promise<PortraitPolicy> {
  if (!isPortraitPolicy(policy)) throw new HostError(400, "Choose a valid portrait setting.")
  await convex.mutation(api.hosting.setPortraitPolicy, {
    secret: serverSecret(),
    adventureId: adventure._id,
    portraitPolicy: policy,
  })
  return policy
}

/** How many times a guest may have their hero painted again on a hosted table. */
export function portraitRepaintsOf(adventure: Pick<Doc<"adventures">, "host">): number {
  return isPortraitRepaints(adventure.host?.portraitRepaints) ? adventure.host.portraitRepaints : DEFAULT_PORTRAIT_REPAINTS
}

/** Updates how many times a guest may have their hero painted again on a hosted table. */
export async function setAdventurePortraitRepaints(adventure: Doc<"adventures">, repaints: unknown): Promise<number> {
  if (!isPortraitRepaints(repaints)) throw new HostError(400, "Choose how many repaints guests may have.")
  await convex.mutation(api.hosting.setPortraitRepaints, { secret: serverSecret(), adventureId: adventure._id, portraitRepaints: repaints })
  return repaints
}

/** Loads the hosted table's 3D policy, assigned figures, sheet previews, and recent figure jobs for the web lobby. */
export async function lobbyFiguresState(adventure: Doc<"adventures">): Promise<LobbyFiguresState | undefined> {
  if (!adventure.host) return undefined
  const recent = await convex.query(api.hosting.recentJobs, { secret: serverSecret(), adventureId: adventure._id }).catch(() => [])
  return {
    policy: figurePolicyOf(adventure),
    portrait: portraitPolicyOf(adventure),
    figures: resolveHeroFigureMap(adventure.host.figures as Record<string, HeroFigureRef> | undefined),
    sheets: (adventure.host.figureSheets ?? {}) as Record<string, FigureSheetPreview>,
    jobs: recent
      .filter((j) => j.kind === "figure")
      .map((j) => ({
        id: j._id,
        ...(j.characterId ? { characterId: j.characterId } : {}),
        status: j.status,
        ...(j.figureRequest?.mode ? { mode: j.figureRequest.mode } : {}),
        ...(j.figureRequest?.maker ? { maker: j.figureRequest.maker } : {}),
        ...(j.progress ? { progress: j.progress } : {}),
        ...(j.error ? { error: j.error } : {}),
      })),
    paints: recent
      .filter((j) => j.kind === "paint")
      .map((j) => ({ id: j._id, ...(j.characterId ? { characterId: j.characterId } : {}), status: j.status, ...(j.error ? { error: j.error } : {}) })),
    repaints: { limit: portraitRepaintsOf(adventure), used: adventure.host.repainted ?? {} },
  }
}

function resolveTableCharacter(
  adventure: Doc<"adventures">,
  userId: string,
  characterId?: string,
  opts?: { includeAi?: boolean }
): { characterId: string; heroId: string; ownerId: string } {
  const players = (adventure.players ?? []).filter(
    (p) => p.userId === userId && (opts?.includeAi || p.controlledBy !== "ai") && p.characterId.startsWith("characters/")
  )
  const match = characterId ? players.find((p) => p.characterId === characterId || sheetId(p.characterId) === characterId) : players[0]
  if (!match) throw new HostError(404, "That hero is not seated at this table.")
  const parts = match.characterId.split("/")
  const ownerId = parts[1]
  const heroId = sheetId(match.characterId)
  if (!ownerId || !heroId) throw new HostError(400, "That hero's sheet key is not valid.")
  return { characterId: match.characterId, heroId, ownerId }
}

async function persistFigureOnSheet(characterKey: string, figure: HeroFigureRef | null) {
  const raw = (await readJsonFromS3(characterKey).catch(() => null)) as Record<string, unknown> | null
  if (!raw || typeof raw !== "object") return
  if (figure === null) {
    if (!("figure3d" in raw)) return
    const { figure3d: _drop, ...rest } = raw
    await updateJsonOnS3(characterKey, rest)
    return
  }
  await updateJsonOnS3(characterKey, { ...raw, figure3d: figure })
}

/**
 * Ensures a newly seated hero has a 3D figure on the table when the host's policy allows 3D: reuses any `figure3d`
 * saved on their character sheet from an earlier hosted game, otherwise picks the closest stock 3D figure.
 */
export async function ensureGuestFigure(
  adventureId: Id<"adventures">,
  characterId: string,
  policy?: FigurePolicy
): Promise<HeroFigureRef | null> {
  if (!characterId.startsWith("characters/")) return null
  const resolvedPolicy =
    policy ??
    figurePolicyOf((await convex.query(api.adventure.getAdventureById, { adventureId }).catch(() => null)) ?? { host: undefined })
  if (resolvedPolicy === "none") return null
  const raw = (await readJsonFromS3(characterId).catch(() => null)) as Record<string, unknown> | null
  const sheet = toPCTemplate(raw)
  if (!sheet?.id) return null
  const saved = parseHeroFigureRef(raw?.figure3d)
  const figure = saved ?? stockFigureRef(matchStock3DFigure({ race: sheet.race, gender: sheet.gender, archetype: sheet.archetype }))
  await convex.mutation(api.hosting.setHeroFigure, {
    secret: serverSecret(),
    adventureId,
    heroId: sheet.id,
    figure,
    onlyIfUnset: true,
  })
  return figure
}

/** Assigns a published stock 3D figure to a seated hero and saves it onto their character sheet. */
export async function assignStockFigure(
  adventure: Doc<"adventures">,
  userId: string,
  characterId: string | undefined,
  figureId: unknown,
  opts?: { includeAi?: boolean }
): Promise<HeroFigureRef> {
  const resolvedId = typeof figureId === "string" ? resolveStock3DId(figureId) : undefined
  if (!resolvedId || !(resolvedId in STOCK_3D_BY_ID)) throw new HostError(400, "Choose a known 3D figure.")
  const target = resolveTableCharacter(adventure, userId, characterId, opts)
  const figure = stockFigureRef(STOCK_3D_BY_ID[resolvedId])
  await convex.mutation(api.hosting.setHeroFigure, {
    secret: serverSecret(),
    adventureId: adventure._id,
    heroId: target.heroId,
    figure,
  })
  await persistFigureOnSheet(target.characterId, figure).catch(() => {})
  return figure
}

/** Removes a hero's 3D figure for this table so they fall back to their 2D painted or stock standee. */
export async function clearGuestFigure(
  adventure: Doc<"adventures">,
  userId: string,
  characterId: string | undefined,
  opts?: { includeAi?: boolean }
): Promise<void> {
  const target = resolveTableCharacter(adventure, userId, characterId, opts)
  await convex.mutation(api.hosting.setHeroFigure, {
    secret: serverSecret(),
    adventureId: adventure._id,
    heroId: target.heroId,
    figure: null,
  })
}

/** Issues presigned S3 PUT links for a host-supplied or host-built 3D figure (`lod0.glb`, `lod1.glb`, `figure.json`, optional `thumb.webp`). */
export async function heroFigureUploadLinks(
  adventure: Doc<"adventures">,
  userId: string,
  characterId: string | undefined,
  hash: unknown,
  files: unknown
): Promise<{ folder: string; links: Partial<Record<HeroFigureFile, string>> }> {
  if (!isSafeFigureHash(hash)) throw new HostError(400, "The figure hash is not valid.")
  if (!files || typeof files !== "object" || Array.isArray(files)) throw new HostError(400, "List each file and its byte size.")
  const target = resolveTableCharacter(adventure, userId, characterId, { includeAi: true })
  const folder = heroFigureFolder(target.ownerId, target.heroId, hash)
  const sizes = files as Record<string, unknown>
  for (const name of HERO_FIGURE_FILES) {
    if (HERO_FIGURE_FILE_RULES[name].required && !(name in sizes)) {
      throw new HostError(400, `Missing required figure file: ${name}.`)
    }
  }
  const links: Partial<Record<HeroFigureFile, string>> = {}
  for (const [name, rawBytes] of Object.entries(sizes)) {
    if (!isHeroFigureFile(name)) throw new HostError(400, `Unsupported figure file: ${name}.`)
    const rule = HERO_FIGURE_FILE_RULES[name]
    if (typeof rawBytes !== "number" || !Number.isInteger(rawBytes) || rawBytes < 2 || rawBytes > rule.maxBytes) {
      throw new HostError(400, `${name} is not a usable size.`)
    }
    const key = `${folder.slice(1)}/${name}`
    links[name] = await publicUploadLink(key, rule.contentType, rawBytes, UPLOAD_LINK_SECONDS)
  }
  return { folder, links }
}

/** Confirms required files were uploaded to S3, validates `figure.json`, and binds the 3D figure to the hero. */
export async function commitUploadedHeroFigure(
  adventure: Doc<"adventures">,
  userId: string,
  characterId: string | undefined,
  opts: { hash: unknown; kind?: unknown; label?: unknown; baseId?: unknown; generator?: unknown; height?: unknown }
): Promise<HeroFigureRef> {
  if (!isSafeFigureHash(opts.hash)) throw new HostError(400, "The figure hash is not valid.")
  const kind: HeroFigureKind = isHeroFigureKind(opts.kind) ? opts.kind : "custom"
  const target = resolveTableCharacter(adventure, userId, characterId, { includeAi: true })
  const folder = heroFigureFolder(target.ownerId, target.heroId, opts.hash)
  const prefix = folder.slice(1)
  const required = HERO_FIGURE_FILES.filter((f) => HERO_FIGURE_FILE_RULES[f].required)
  const exists = await Promise.all(required.map(async (f) => ({ f, ok: await publicFileExists(`${prefix}/${f}`) })))
  const missing = exists.filter((e) => !e.ok).map((e) => e.f)
  if (missing.length) throw new HostError(409, `Figure upload is missing: ${missing.join(", ")}.`)
  const meta = (await readPublicJson(`${prefix}/figure.json`).catch(() => null)) as {
    name?: string
    height?: number
    source?: { generator?: string }
  } | null
  if (!meta || typeof meta !== "object") throw new HostError(400, "figure.json could not be parsed.")
  const figure = parseHeroFigureRef({
    kind,
    folder,
    hash: opts.hash,
    label: typeof opts.label === "string" && opts.label.trim() ? opts.label : meta.name,
    baseId: opts.baseId,
    generator: typeof opts.generator === "string" && opts.generator.trim() ? opts.generator : meta.source?.generator,
    height: typeof opts.height === "number" ? opts.height : meta.height,
  })
  if (!figure) throw new HostError(400, "The figure metadata is not valid.")
  await convex.mutation(api.hosting.setHeroFigure, {
    secret: serverSecret(),
    adventureId: adventure._id,
    heroId: target.heroId,
    figure,
  })
  await persistFigureOnSheet(target.characterId, figure).catch(() => {})
  return figure
}

/** Queues a background 3D figure build job (`variant`, `sheet` preview, or `sculpt`) on the host worker. */
export async function queueFigureBuild(
  adventure: Doc<"adventures">,
  userId: string,
  characterId: string | undefined,
  raw: { mode?: unknown; baseId?: unknown; maker?: unknown; recolor?: unknown; sheetHash?: unknown },
  opts?: { includeAi?: boolean; maxSculpts?: number }
): Promise<string> {
  if (!isFigureJobMode(raw.mode)) throw new HostError(400, "Choose variant, sheet, or sculpt mode.")
  const target = resolveTableCharacter(adventure, userId, characterId, { includeAi: opts?.includeAi })
  const resolvedBase = typeof raw.baseId === "string" ? resolveStock3DId(raw.baseId) : undefined
  const baseId = resolvedBase && resolvedBase in STOCK_3D_BY_ID ? resolvedBase : undefined
  if (raw.baseId !== undefined && !baseId) throw new HostError(400, "Choose a known base 3D figure.")
  const maker = raw.maker === undefined ? undefined : isFigureJobMaker(raw.maker) ? raw.maker : null
  if (maker === null) throw new HostError(400, "Choose lowpoly or hi3d.")
  const recolor = typeof raw.recolor === "string" && raw.recolor.trim() ? raw.recolor.trim().slice(0, 300) : undefined
  const sheetHash = raw.sheetHash === undefined ? undefined : isSafeFigureHash(raw.sheetHash) ? raw.sheetHash : null
  if (sheetHash === null) throw new HostError(400, "That sheet hash is not valid.")
  const figureRequest: FigureJobRequest = {
    mode: raw.mode,
    ...(baseId ? { baseId } : {}),
    ...(maker ? { maker } : {}),
    ...(recolor ? { recolor } : {}),
    ...(sheetHash ? { sheetHash } : {}),
  }
  return await convex.mutation(api.hosting.queueFigure, {
    secret: serverSecret(),
    adventureId: adventure._id,
    userId: target.ownerId,
    characterId: target.characterId,
    figureRequest,
    ...(opts?.maxSculpts ? { maxSculpts: opts.maxSculpts } : {}),
  })
}

/** Issues presigned S3 PUT links for an A-pose sheet preview (`sheet.png`, `front.png`, `back.png`). */
export async function heroFigureSheetLinks(
  adventure: Doc<"adventures">,
  userId: string,
  characterId: string | undefined,
  hash: unknown,
  files: unknown
): Promise<{ folder: string; links: Record<FigureSheetFile, string> }> {
  if (!isSafeFigureHash(hash)) throw new HostError(400, "The sheet hash is not valid.")
  if (!files || typeof files !== "object" || Array.isArray(files)) throw new HostError(400, "List each sheet file and its byte size.")
  const target = resolveTableCharacter(adventure, userId, characterId, { includeAi: true })
  const folder = heroFigureFolder(target.ownerId, target.heroId, `sheet-${hash}`)
  const sizes = files as Record<string, unknown>
  const links = {} as Record<FigureSheetFile, string>
  for (const name of FIGURE_SHEET_FILES) {
    const rawBytes = sizes[name]
    if (typeof rawBytes !== "number" || !Number.isInteger(rawBytes) || rawBytes < 8 || rawBytes > FIGURE_SHEET_MAX_BYTES) {
      throw new HostError(400, `${name} is not a usable PNG size.`)
    }
    links[name] = await publicUploadLink(`${folder.slice(1)}/${name}`, "image/png", rawBytes, UPLOAD_LINK_SECONDS)
  }
  for (const name of Object.keys(sizes)) {
    if (!isFigureSheetFile(name)) throw new HostError(400, `Unsupported sheet file: ${name}.`)
  }
  return { folder, links }
}

/** Confirms an A-pose sheet preview was uploaded and saves it on the hosted table for host review. */
export async function commitHeroFigureSheet(
  adventure: Doc<"adventures">,
  userId: string,
  characterId: string | undefined,
  hash: unknown
): Promise<FigureSheetPreview> {
  if (!isSafeFigureHash(hash)) throw new HostError(400, "The sheet hash is not valid.")
  const target = resolveTableCharacter(adventure, userId, characterId, { includeAi: true })
  const folder = heroFigureFolder(target.ownerId, target.heroId, `sheet-${hash}`)
  const prefix = folder.slice(1)
  const checks = await Promise.all(FIGURE_SHEET_FILES.map(async (f) => ({ f, ok: await publicFileExists(`${prefix}/${f}`) })))
  const missing = checks.filter((c) => !c.ok).map((c) => c.f)
  if (missing.length) throw new HostError(409, `Sheet upload is missing: ${missing.join(", ")}.`)
  const preview: FigureSheetPreview = {
    sheet: `${folder}/sheet.png`,
    front: `${folder}/front.png`,
    back: `${folder}/back.png`,
    hash,
  }
  await convex.mutation(api.hosting.setHeroFigureSheet, {
    secret: serverSecret(),
    adventureId: adventure._id,
    heroId: target.heroId,
    preview,
  })
  return preview
}
