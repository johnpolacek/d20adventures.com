// Pure, ES2021-safe, Convex-safe viewer privacy filter for multiplayer and hosted games.
// Zero @d20/srd or zod imports so Convex (`convex/watch.ts`), Next server routes, and the desktop/site UI
// share one source of truth for per-player private scenes and the observing-host DM view.

import { hostWatches, type SeatedAdventure, sheetId } from "./seating"

export type StoryByLike = {
  step: string
  character?: string
  for?: string
  focus?: string
}

export type StoryBeatLike = {
  kind: string
  by: StoryByLike
  text?: string
  actor?: string
  target?: string
  speaker?: string
  to?: string
  alsoTo?: readonly string[]
  character?: string
  name?: string
  check?: string
  natural?: number
  modifier?: number
  total?: number
  dc?: number
  success?: boolean
  attack?: { target?: string; critical?: true }
  private?: boolean
  sensed?: string
}

export type KnownFactLike = {
  id: string
  text: string
  knownBy?: readonly string[]
}

export type RollRequiredLike = {
  rollType?: string
  check?: { skill?: string; ability?: string }
  hazard?: { kind?: string; id?: string; targetId?: string }
  target?: { id: string; kind?: string; label?: string }
  attack?: { target?: string }
  cast?: { targets?: readonly string[] }
  deathSave?: boolean
  private?: boolean
}

export type TurnCharacterLike = {
  id: string
  name?: string
  type: string
  userId?: string
  controlledBy?: string
  conditions?: readonly { id: string }[]
  rollRequired?: unknown
  isComplete?: boolean
  hasReplied?: boolean
}

export type TurnLike = {
  _id?: string
  id?: string
  story?: readonly StoryBeatLike[]
  narrative?: string
  characters?: readonly TurnCharacterLike[]
}

export type AdventureLike = SeatedAdventure & {
  ownerId?: string
  playerIds?: readonly string[]
  knowledge?: readonly KnownFactLike[]
  splitParty?: SplitPartyViewLike
}

export type HostedJobLike = {
  _id?: string
  turnId?: string
  kind: string
  userId?: string
  characterId?: string
  target?: { id: string; kind?: string; label?: string } | null
  status?: string
  text?: string
  error?: string
  suggestions?: readonly unknown[]
  progress?: string
  private?: boolean
}

export type ViewerScope = {
  /** True for an observing host (`hostWatches(adventure)` with no human hero seat of their own). */
  observer: boolean
  /** Character IDs (and sheet IDs) of human-controlled heroes seated under this viewer's userId. */
  mine: ReadonlySet<string>
  userId: string
}

/**
 * Who sees or hears a private beat besides the narrator: for a private `action`, its actor, optional target, and
 * `alsoTo`; for a private `line`, its speaker, optional listener, and `alsoTo`. For a private `roll` outcome beat
 * (e.g. a hero's Insight/Perception check noticing an NPC's tell), the rolling hero (`by.character`) is always included
 * so they never lose visibility of what their own roll revealed. Returns `undefined` for public beats.
 */
export function beatPrivateTo(beat: StoryBeatLike): string[] | undefined {
  if (!beat.private) return undefined
  const out: string[] = []
  const add = (id?: string) => {
    if (id && !out.includes(id)) out.push(id)
  }
  if (beat.kind === "action" && beat.actor) {
    add(beat.actor)
    add(beat.target)
  } else if (beat.kind === "line" && beat.speaker) {
    add(beat.speaker)
    add(beat.to)
  } else if (beat.kind === "feature" && beat.sensed && beat.character) {
    add(beat.character)
  } else {
    return undefined
  }
  for (const extra of beat.alsoTo ?? []) add(extra)
  if (beat.by?.step === "roll") add(beat.by.character)
  return out
}

function displayName(names: Record<string, string | undefined>, id: string): string {
  const known = names[id]
  if (known) return known
  return id
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ")
}

/**
 * Formats a subtle `"Private · X & Y"` badge label for a paragraph's beats when shown to an observing host.
 * Returns `undefined` if no beat in the paragraph is private.
 */
export function privateAudienceLabel(
  beats: readonly StoryBeatLike[],
  names: Record<string, string | undefined> = {}
): string | undefined {
  const seen: string[] = []
  for (const beat of beats) {
    const only = beatPrivateTo(beat)
    if (!only) continue
    for (const id of only) {
      if (!seen.includes(id)) seen.push(id)
    }
  }
  if (seen.length === 0) return undefined
  const labels = seen.map((id) => displayName(names, id))
  if (labels.length === 1) return `Private · ${labels[0]}`
  if (labels.length === 2) return `Private · ${labels[0]} & ${labels[1]}`
  return `Private · ${labels.slice(0, -1).join(", ")} & ${labels[labels.length - 1]}`
}

/** Whether `id` (a character id or S3 sheet key) matches one of the viewer's seated heroes. */
function ownsHero(mine: ReadonlySet<string>, id: string | undefined): boolean {
  if (!id) return false
  if (mine.has(id)) return true
  const short = sheetId(id)
  return Boolean(short && mine.has(short))
}

/**
 * Resolves a viewer's visibility scope for an adventure and optional current turn:
 * - Observing host (`hostWatches(adventure)` with no human hero seat of their own) -> `observer: true` (full DM view).
 * - Seated player (guest OR host playing a hero) -> `observer: false`, `mine` holds their seated human hero IDs.
 * - Solo non-hosted owner with no other human players -> sees their own heroes (or full view if unseated legacy).
 */
export function viewerScope(
  adventure: AdventureLike | null | undefined,
  turn: TurnLike | null | undefined,
  userId: string,
  options?: { observer?: boolean }
): ViewerScope {
  if (options?.observer) {
    return { observer: true, mine: new Set<string>(), userId }
  }
  const mine = new Set<string>()
  for (const c of turn?.characters ?? []) {
    if (c.type === "pc" && c.userId === userId && c.controlledBy !== "ai") {
      mine.add(c.id)
    }
  }
  for (const p of adventure?.players ?? []) {
    if (p.userId === userId && p.controlledBy !== "ai") {
      mine.add(p.characterId)
      const short = sheetId(p.characterId)
      if (short) mine.add(short)
    }
  }
  if (adventure?.host) {
    const observer = adventure.host.userId === userId && hostWatches(adventure) && mine.size === 0
    return { observer, mine, userId }
  }
  const hasOtherHumanPlayer =
    (adventure?.players ?? []).some((p) => Boolean(p.userId) && p.userId !== userId && p.controlledBy !== "ai") ||
    (turn?.characters ?? []).some((c) => c.type === "pc" && Boolean(c.userId) && c.userId !== userId && c.controlledBy !== "ai") ||
    (adventure?.playerIds ?? []).some((id) => id !== userId)
  const observer = Boolean(!hasOtherHumanPlayer && adventure?.ownerId === userId && mine.size === 0)
  return { observer, mine, userId }
}

const isProseBeat = (beat: StoryBeatLike): boolean =>
  beat.kind === "narration" || beat.kind === "action" || beat.kind === "line"

const isScopedStep = (step: string): boolean => step === "reply" || step === "roll" || step === "npc"

const stepKeyOf = (by: StoryByLike): string => `${by.step}|${by.character ?? ""}|${by.for ?? ""}`

const isCharacterHidden = (character: TurnCharacterLike | undefined): boolean =>
  Boolean(character?.conditions?.some((cond) => cond.id === "hidden"))

const COVERT_SKILLS = new Set(["stealth", "sleight-of-hand"])
const COVERT_HAZARDS = new Set(["pickpocket", "secret"])

function isCovertRoll(roll: RollRequiredLike): boolean {
  if (roll.private) return true
  if (roll.check?.skill && COVERT_SKILLS.has(roll.check.skill.toLowerCase())) return true
  if (roll.hazard?.kind && COVERT_HAZARDS.has(roll.hazard.kind.toLowerCase())) return true
  const rt = (roll.rollType ?? "").toLowerCase()
  return rt.includes("stealth") || rt.includes("sleight of hand") || rt.includes("pickpocket")
}

function rollTargetsMine(roll: RollRequiredLike, mine: ReadonlySet<string>): boolean {
  if (roll.attack?.target && ownsHero(mine, roll.attack.target)) return true
  if (roll.cast?.targets?.some((id) => ownsHero(mine, id))) return true
  return false
}

type StoryPrivacyIndex = {
  /** Scoped steps (`reply`, `roll`, `npc`) whose prose beats are all private and hidden from `mine`. */
  hiddenSteps: Set<string>
  /** Reply steps for another hero that have no public prose beats at all. */
  unpublicReplySteps: Set<string>
  /** Characters whose every prose beat in this turn is private and hidden from `mine` (e.g. solo-opening private scenes). */
  privateOnlyHeroes: Set<string>
  /** Characters with at least one hidden private beat in their `reply` step and no public beat in that step. */
  privateReplyHeroes: Set<string>
  /** `"hero|target"` pairs whose prose beats in this turn are all private and hidden from `mine`. */
  privatePairs: Set<string>
}

function buildStoryPrivacyIndex(story: readonly StoryBeatLike[], mine: ReadonlySet<string>): StoryPrivacyIndex {
  const stepStats = new Map<string, { hasPrivate: boolean; hasVisiblePrivate: boolean; hasPublic: boolean }>()
  const heroStats = new Map<string, { hasPrivateHidden: boolean; hasPublicOrVisible: boolean }>()
  const pairStats = new Map<string, { hasPrivateHidden: boolean; hasPublicOrVisible: boolean }>()

  const bumpHero = (id: string | undefined, privateHidden: boolean) => {
    if (!id) return
    const cur = heroStats.get(id) ?? { hasPrivateHidden: false, hasPublicOrVisible: false }
    if (privateHidden) cur.hasPrivateHidden = true
    else cur.hasPublicOrVisible = true
    heroStats.set(id, cur)
  }

  const bumpPair = (a: string | undefined, b: string | undefined, privateHidden: boolean) => {
    if (!a || !b || a === b) return
    const k1 = `${a}|${b}`
    const k2 = `${b}|${a}`
    for (const key of [k1, k2]) {
      const cur = pairStats.get(key) ?? { hasPrivateHidden: false, hasPublicOrVisible: false }
      if (privateHidden) cur.hasPrivateHidden = true
      else cur.hasPublicOrVisible = true
      pairStats.set(key, cur)
    }
  }

  for (const beat of story) {
    const key = isScopedStep(beat.by.step) ? stepKeyOf(beat.by) : null
    if (key && !stepStats.has(key)) {
      stepStats.set(key, { hasPrivate: false, hasVisiblePrivate: false, hasPublic: false })
    }
    if (!isProseBeat(beat)) continue
    const only = beatPrivateTo(beat)
    const isPrivate = Boolean(only || beat.private)
    const visibleToMine = isPrivate ? Boolean(only?.some((id) => ownsHero(mine, id))) : true
    const privateHidden = isPrivate && !visibleToMine

    if (key) {
      const st = stepStats.get(key)!
      if (isPrivate) {
        st.hasPrivate = true
        if (visibleToMine) st.hasVisiblePrivate = true
      } else {
        st.hasPublic = true
      }
    }

    if (beat.kind === "action") {
      bumpHero(beat.actor, privateHidden)
      bumpHero(beat.target, privateHidden)
      bumpPair(beat.actor, beat.target, privateHidden)
    } else if (beat.kind === "line") {
      bumpHero(beat.speaker, privateHidden)
      bumpHero(beat.to, privateHidden)
      bumpPair(beat.speaker, beat.to, privateHidden)
    }
  }

  const hiddenSteps = new Set<string>()
  const unpublicReplySteps = new Set<string>()
  const privateReplyHeroes = new Set<string>()

  for (const [key, st] of stepStats.entries()) {
    if (st.hasPrivate && !st.hasPublic && !st.hasVisiblePrivate) {
      hiddenSteps.add(key)
      if (key.startsWith("reply|")) {
        const heroId = key.split("|")[1]
        if (heroId) privateReplyHeroes.add(heroId)
      }
    }
    if (key.startsWith("reply|") && !st.hasPublic && !st.hasVisiblePrivate) {
      unpublicReplySteps.add(key)
    }
  }

  const privateOnlyHeroes = new Set<string>()
  for (const [id, st] of heroStats.entries()) {
    if (st.hasPrivateHidden && !st.hasPublicOrVisible) privateOnlyHeroes.add(id)
  }

  const privatePairs = new Set<string>()
  for (const [key, st] of pairStats.entries()) {
    if (st.hasPrivateHidden && !st.hasPublicOrVisible) privatePairs.add(key)
  }

  return { hiddenSteps, unpublicReplySteps, privateOnlyHeroes, privateReplyHeroes, privatePairs }
}

/**
 * Whether another player's pending `rollRequired` belongs exclusively to a private beat/action
 * and must be scrubbed for this seated viewer.
 */
export function isPrivatePendingRoll(
  character: TurnCharacterLike,
  rawStory: readonly StoryBeatLike[],
  viewer: ViewerScope,
  index?: StoryPrivacyIndex
): boolean {
  if (viewer.observer) return false
  if (ownsHero(viewer.mine, character.id)) return false
  if (!character.rollRequired || typeof character.rollRequired !== "object") return false
  const roll = character.rollRequired as RollRequiredLike
  if (roll.deathSave) return false
  if (isCovertRoll(roll)) return true
  const isVisibleAttackOnMine = Boolean((roll.attack || roll.cast) && rollTargetsMine(roll, viewer.mine))
  if (isCharacterHidden(character) && !isVisibleAttackOnMine) return true
  const idx = index ?? buildStoryPrivacyIndex(rawStory, viewer.mine)
  if (idx.privateReplyHeroes.has(character.id)) return true
  if (roll.target?.id && idx.privatePairs.has(`${character.id}|${roll.target.id}`)) return true
  if (idx.privateOnlyHeroes.has(character.id) && !isVisibleAttackOnMine) return true
  return false
}

/** Filters `turn.story` to the beats visible to `viewer`. Observing hosts see every beat unchanged. */
export function filterStoryForViewer<B extends StoryBeatLike>(
  story: readonly B[],
  viewer: ViewerScope,
  characters?: readonly TurnCharacterLike[]
): B[] {
  if (viewer.observer) return [...story]
  const idx = buildStoryPrivacyIndex(story, viewer.mine)
  const charById = new Map<string, TurnCharacterLike>()
  for (const c of characters ?? []) charById.set(c.id, c)

  const out: B[] = []
  for (const beat of story) {
    if (beat.kind === "reply") {
      if (ownsHero(viewer.mine, beat.character)) out.push(beat)
      continue
    }
    if (beat.kind === "action" || beat.kind === "line") {
      const only = beatPrivateTo(beat)
      if (only) {
        if (only.some((id) => ownsHero(viewer.mine, id))) out.push(beat)
        continue
      }
      if (beat.private) continue
      out.push(beat)
      continue
    }
    if (beat.kind === "narration") {
      if (beat.private) continue
      out.push(beat)
      continue
    }
    const key = isScopedStep(beat.by.step) ? stepKeyOf(beat.by) : null
    if (beat.kind === "roll" || beat.kind === "feature") {
      if (beat.private && !ownsHero(viewer.mine, beat.character)) continue
      if (key && idx.hiddenSteps.has(key)) continue
      out.push(beat)
      continue
    }
    if (beat.kind === "move") {
      if (ownsHero(viewer.mine, beat.character)) {
        out.push(beat)
        continue
      }
      if (key && idx.hiddenSteps.has(key)) continue
      if (key && idx.unpublicReplySteps.has(key)) {
        const mover = beat.character ? charById.get(beat.character) : undefined
        if (
          isCharacterHidden(mover) ||
          (mover && isPrivatePendingRoll(mover, story, viewer, idx)) ||
          (beat.character && idx.privateOnlyHeroes.has(beat.character))
        ) {
          continue
        }
      }
      out.push(beat)
      continue
    }
    out.push(beat)
  }
  return out
}

function rollSummaryText(beat: StoryBeatLike): string {
  const verdict = beat.attack
    ? beat.success
      ? beat.attack.critical
        ? "Critical Hit"
        : "Hit"
      : "Miss"
    : beat.success
      ? "Success"
      : "Failure"
  const mod =
    beat.modifier !== undefined
      ? ` ${beat.modifier < 0 ? "-" : "+"} ${Math.abs(beat.modifier)} = ${beat.total}`
      : ""
  return `${beat.name ?? ""} · ${beat.check ?? ""}: ${beat.natural ?? ""}${mod}, ${beat.attack ? "AC" : "DC"} ${beat.dc ?? ""}. ${verdict}.`
}

/** Rebuilds legacy `turn.narrative` prose from filtered beats so private lines never leak via legacy text fields. */
export function storyToNarrative(story: readonly StoryBeatLike[]): string {
  const paragraphs: StoryBeatLike[][] = []
  const sameBy = (a: StoryByLike, b: StoryByLike) => a.step === b.step && a.character === b.character
  const who = (beat: StoryBeatLike) => (beat.kind === "action" ? beat.actor : beat.kind === "line" ? beat.speaker : undefined)

  for (const beat of story) {
    if (beat.kind === "move" || beat.kind === "reply") continue
    const last = paragraphs[paragraphs.length - 1]
    const prev = last ? last[last.length - 1] : undefined
    const joins =
      beat.kind === "line" &&
      prev &&
      (prev.kind === "action" || prev.kind === "line") &&
      who(prev) === beat.speaker &&
      sameBy(prev.by, beat.by)
    if (joins) last.push(beat)
    else paragraphs.push([beat])
  }

  return paragraphs
    .map((group) => {
      let text = ""
      for (let i = 0; i < group.length; i++) {
        const beat = group[i]
        const piece = beat.kind === "line" ? `"${beat.text ?? ""}"` : beat.kind === "roll" ? rollSummaryText(beat) : (beat.text ?? "")
        if (beat.kind === "line" && i > 0 && group[i - 1].kind === "line") {
          text = `${text.slice(0, -1)} ${beat.text ?? ""}"`
        } else {
          text = text ? `${text} ${piece}` : piece
        }
      }
      return text
    })
    .filter(Boolean)
    .join("\n\n")
}

/**
 * Filters a turn for `viewer`:
 * - Scrubs private beats not visible to `mine` (and other players' raw `reply` beats & hidden-step rolls/moves).
 * - Scrubs private pending `rollRequired` on other players' characters.
 * - Rebuilds legacy `turn.narrative` (when present) from the filtered story so private lines never leak.
 */
export function filterTurnForViewer<T extends TurnLike>(turn: T | null, viewer: ViewerScope): T | null
export function filterTurnForViewer<T extends TurnLike>(turn: T | undefined, viewer: ViewerScope): T | undefined
export function filterTurnForViewer<T extends TurnLike>(turn: T | null | undefined, viewer: ViewerScope): T | null | undefined {
  if (!turn || viewer.observer) return turn
  const rawStory = turn.story ?? []
  const idx = buildStoryPrivacyIndex(rawStory, viewer.mine)
  const filteredStory = filterStoryForViewer(rawStory, viewer, turn.characters)

  let charactersChanged = false
  const filteredCharacters = turn.characters
    ? turn.characters.map((c) => {
        if (!isPrivatePendingRoll(c, rawStory, viewer, idx)) return c
        charactersChanged = true
        const copy = { ...c }
        delete copy.rollRequired
        return copy
      })
    : undefined

  const hasNarrative = typeof turn.narrative === "string"
  const nextNarrative = hasNarrative && rawStory.length > 0 ? storyToNarrative(filteredStory) : turn.narrative

  // What the judge has settled is the game's own working, and may say more than the heroes know.
  const { judged: _judged, ...shown } = turn as T & { judged?: unknown }
  return {
    ...(shown as T),
    ...(turn.story !== undefined ? { story: filteredStory } : {}),
    ...(filteredCharacters !== undefined ? { characters: charactersChanged ? filteredCharacters : turn.characters } : {}),
    ...(hasNarrative ? { narrative: nextNarrative } : {}),
  }
}

/** Filters `adventure.knowledge` to facts that are public (`knownBy` absent/empty) or known by at least one of `mine`. */
export function filterKnowledgeForViewer<F extends KnownFactLike>(
  knowledge: readonly F[] | undefined,
  viewer: ViewerScope
): F[] | undefined {
  if (!knowledge) return knowledge
  if (viewer.observer) return [...knowledge]
  return knowledge.filter(
    (fact) => !Array.isArray(fact.knownBy) || fact.knownBy.length === 0 || fact.knownBy.some((id) => ownsHero(viewer.mine, id))
  )
}

/** Filters a split-party record so non-observer players only receive their own active scenes, co-located heroes, and personal discovery logs. */
function filterSplitPartyRecord<S extends SplitPartyViewLike>(splitParty: S, viewer: ViewerScope): S {
  const { visibleScenes } = filterSplitPartyForViewer({ splitParty, viewer, fallbackEncounterId: "" })
  const visibleIds = new Set(visibleScenes.map((s) => s.encounterId))
  const activeScenes: Record<string, SplitSceneViewLike> = {}
  for (const scene of visibleScenes) activeScenes[scene.encounterId] = scene
  const heroEncounters: Record<string, string> = {}
  for (const [heroId, encId] of Object.entries(splitParty.heroEncounters)) {
    if (ownsHero(viewer.mine, heroId) || visibleIds.has(encId)) heroEncounters[heroId] = encId
  }
  const pickOwned = (map?: Readonly<Record<string, readonly string[]>>) => {
    if (!map) return undefined
    const out: Record<string, readonly string[]> = {}
    for (const [heroId, list] of Object.entries(map)) {
      if (ownsHero(viewer.mine, heroId)) out[heroId] = [...list]
    }
    return out
  }
  return {
    ...splitParty,
    heroEncounters,
    activeScenes,
    ...(splitParty.heroVisitedEncounters ? { heroVisitedEncounters: pickOwned(splitParty.heroVisitedEncounters) } : {}),
    ...(splitParty.heroDiscoveredFlags ? { heroDiscoveredFlags: pickOwned(splitParty.heroDiscoveredFlags) } : {}),
    ...(splitParty.heroSeenNpcs ? { heroSeenNpcs: pickOwned(splitParty.heroSeenNpcs) } : {}),
  }
}

/** Filters an adventure's private surfaces (`knowledge`, `splitParty`) for `viewer`. Observing hosts keep all facts. */
export function filterAdventureForViewer<A extends AdventureLike>(adventure: A, viewer: ViewerScope): A {
  if (viewer.observer || (!adventure.knowledge && !adventure.splitParty)) return adventure
  return {
    ...adventure,
    ...(adventure.knowledge ? { knowledge: filterKnowledgeForViewer(adventure.knowledge, viewer) } : {}),
    ...(adventure.splitParty ? { splitParty: filterSplitPartyRecord(adventure.splitParty, viewer) } : {}),
  }
}

function isHeroInPrivateState(
  characterId: string,
  targetId: string | undefined,
  turn: TurnLike | null | undefined,
  viewer: ViewerScope,
  idx: StoryPrivacyIndex
): boolean {
  const short = sheetId(characterId)
  const character = turn?.characters?.find((c) => c.id === characterId || (short && c.id === short))
  const heroId = character?.id ?? (short || characterId)
  if (isCharacterHidden(character)) return true
  if (character && isPrivatePendingRoll(character, turn?.story ?? [], viewer, idx)) return true
  if (idx.privateReplyHeroes.has(heroId)) return true
  if (idx.privateOnlyHeroes.has(heroId)) return true
  if (targetId && idx.privatePairs.has(`${heroId}|${targetId}`)) return true
  return false
}

/**
 * Filters recent/in-flight GM jobs for `viewer`:
 * - Observing hosts see every job unchanged.
 * - Seated players always see their own heroes' jobs and shared table/asset jobs (`continue`, `react`, `paint`, `figure`).
 * - Other players' `suggest`, `arrival`, and `heroIdea` jobs are hidden.
 * - Other players' `reply`/`roll`/`skip` jobs belonging to a private beat, hidden hero, private roll, or private
 *   conversation are hidden; any remaining public job of another player is scrubbed of `text`, `suggestions`, and `progress`.
 */
export function filterJobsForViewer<J extends HostedJobLike>(
  jobs: readonly J[],
  viewer: ViewerScope,
  turn?: TurnLike | null
): J[] {
  // Questions have their own authenticated return path, even for observers.
  jobs = jobs.filter(job => job.kind !== "ask")
  if (viewer.observer) return [...jobs]
  const idx = buildStoryPrivacyIndex(turn?.story ?? [], viewer.mine)
  const out: J[] = []
  for (const job of jobs) {
    if (job.characterId && ownsHero(viewer.mine, job.characterId)) {
      out.push(job)
      continue
    }
    if (job.kind === "continue" || job.kind === "react" || job.kind === "paint" || job.kind === "figure") {
      out.push(job)
      continue
    }
    if (job.kind === "suggest" || job.kind === "arrival" || job.kind === "heroIdea") {
      if (job.kind === "heroIdea" && job.userId && job.userId === viewer.userId) out.push(job)
      continue
    }
    if (job.private) continue
    if (job.characterId && isHeroInPrivateState(job.characterId, job.target?.id, turn, viewer, idx)) {
      continue
    }
    // Public gameplay job belonging to another player: keep status/target for lane-queueing UI, scrub raw text/progress.
    if (job.text !== undefined || job.suggestions !== undefined || job.progress !== undefined) {
      const copy = { ...job }
      delete copy.text
      delete copy.suggestions
      delete copy.progress
      out.push(copy)
    } else {
      out.push(job)
    }
  }
  return out
}

/** Applies the complete viewer privacy filter across an adventure, its turn, and optional GM jobs. */
export function filterTableForViewer<
  A extends AdventureLike,
  T extends TurnLike,
  J extends HostedJobLike = HostedJobLike,
>(
  table: { adventure: A; turn: T | null; jobs?: readonly J[] },
  userId: string,
  options?: { observer?: boolean }
): { viewer: ViewerScope; adventure: A; turn: T | null; jobs?: J[] } {
  const viewer = viewerScope(table.adventure, table.turn, userId, options)
  return {
    viewer,
    adventure: filterAdventureForViewer(table.adventure, viewer),
    turn: filterTurnForViewer(table.turn, viewer),
    ...(table.jobs !== undefined ? { jobs: filterJobsForViewer(table.jobs, viewer, table.turn) } : {}),
  }
}

export type SplitSceneViewLike = {
  encounterId: string
  heroIds: readonly string[]
  mode?: "exploration" | "combat"
  story?: readonly StoryBeatLike[]
  sceneFacts?: readonly { id: string; text: string }[]
  turnNumber: number
}

export type SplitPartyViewLike = {
  heroEncounters: Readonly<Record<string, string>>
  activeScenes: Readonly<Record<string, SplitSceneViewLike>>
  heroVisitedEncounters?: Readonly<Record<string, readonly string[]>>
  heroDiscoveredFlags?: Readonly<Record<string, readonly string[]>>
  heroSeenNpcs?: Readonly<Record<string, readonly string[]>>
}

/**
 * Filter split-party active scenes, beats, and knowledge for a specific viewer (Phase 4.2):
 * - An observing host (`observer: true`) sees every active scene and full DM state.
 * - A seated player sees ONLY the active encounter(s) occupied by their own hero(es), ONLY
 *   the beats inside those scene(s) (with private beats filtered for their hero), and ONLY
 *   knowledge known to their hero — zero cross-location beat, stage, or knowledge leaks.
 */
export function filterSplitPartyForViewer<K extends KnownFactLike>(args: {
  splitParty?: SplitPartyViewLike
  viewer: ViewerScope
  fallbackEncounterId: string
  knowledge?: readonly K[]
}): {
  activeEncounterId: string
  visibleScenes: SplitSceneViewLike[]
  knowledge: K[]
} {
  const { splitParty, viewer, fallbackEncounterId, knowledge } = args
  if (!splitParty) {
    return {
      activeEncounterId: fallbackEncounterId,
      visibleScenes: [],
      knowledge: knowledge ? (filterKnowledgeForViewer(knowledge, viewer) ?? []) : [],
    }
  }
  if (viewer.observer) {
    return {
      activeEncounterId: fallbackEncounterId,
      visibleScenes: Object.values(splitParty.activeScenes),
      knowledge: knowledge ? [...knowledge] : [],
    }
  }

  const myEncounterIds = new Set<string>()
  for (const [heroId, encId] of Object.entries(splitParty.heroEncounters)) {
    if (ownsHero(viewer.mine, heroId)) myEncounterIds.add(encId)
  }
  const activeEncounterId = [...myEncounterIds][0] ?? fallbackEncounterId
  const visibleScenes: SplitSceneViewLike[] = []
  for (const encId of myEncounterIds) {
    const scene = splitParty.activeScenes[encId]
    if (!scene) continue
    visibleScenes.push({
      ...scene,
      ...(scene.story ? { story: filterStoryForViewer(scene.story, viewer) } : {}),
    })
  }
  return {
    activeEncounterId,
    visibleScenes,
    knowledge: knowledge ? (filterKnowledgeForViewer(knowledge, viewer) ?? []) : [],
  }
}
