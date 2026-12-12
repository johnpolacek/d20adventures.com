import { randomUUID } from "node:crypto"
import { DatabaseSync } from "node:sqlite"
import type { AdventureRecord, Store, TurnRecord, WikiTurnCommit } from "@d20/gm-core"
import type { HeroFigureRef } from "@d20/gm-core/host/figures"
import type { DifficultyMode, HonourState } from "@d20/gm-core/sheet/difficulty"
import { withoutCoatings } from "@d20/gm-core/sheet/poisons"
import type { Sheet } from "@d20/gm-core/sheet/sheet"
import { slotFlags, slotOf, transitionTurnSlot } from "@d20/gm-core/sheet/turn-slot"
import { mergeKnowledge } from "@d20/gm-core/story/knowledge"
import { mergeWorldState } from "@d20/gm-core/story/world-state"
import { mergeTurnFields } from "@d20/gm-core/story/merge-turn"
import { withStory } from "@d20/gm-core/story/turn"
import { type AdventurePatch, validateAdventurePatch } from "@d20/gm-core/wiki-adventures/adventure-patch"
import { validateRuntimeTransition } from "@d20/gm-core/wiki-adventures/transition-validator"
import { type CharacterStates, desktopPatchSchema, nextCharacterState, rememberCharacters } from "./characters"
import type { Hero, KeptHero, Roster } from "./heroes"
import type { Chapter } from "./story"

export type SavedAdventure = AdventureRecord & {
  currentTurnId: string
  currentEncounterId: string
  status: "active" | "completed"
  endedAt?: number
  discoveries: unknown[]
  entityUpdates: unknown[]
  openThreads: Array<{ id: string }>
  resolvedThreadIds: string[]
  adventureSummaryMarkdown: string
}
export type Save = {
  version: 1
  provider: string
  // The model picked for the GM (Claude alias or Antigravity slug). Absent runs the CLI's default.
  model?: string
  adventure: SavedAdventure
  turns: Array<TurnRecord & { adventurePatch?: AdventurePatch }>
  // The d20s of each roll made: one, or two with Advantage or Disadvantage.
  rolls: Record<string, number[]>
  characterStates?: CharacterStates
  // Each created hero's stock figure, by character id, and the heroes who stand as their painted art instead.
  figures?: Record<string, string>
  // Assigned 3D figures for heroes (stock shelf, $0 Blender variant, or host-sculpted custom), by character id.
  heroFigures?: Record<string, HeroFigureRef>
  painted?: string[]
  // The adventures this playthrough finished before this one, oldest first. See story.ts.
  story?: Chapter[]
  // Active difficulty mode (default "balanced") and Honour Mode failure state.
  difficulty?: DifficultyMode
  honour?: HonourState
}

// A save as the home screen lists it. The current save has no archive id.
export type SaveSummary = {
  archiveId?: number
  adventureId: string
  planId: string
  title: string
  status: SavedAdventure["status"]
  round: number
  turnTitle: string
  // The current turn's encounter, whose painting the card shows. Archives saved before it have none.
  encounterId?: string
  party: string[]
  // The party as the card shows them: who to find a portrait for, and how hurt each is. With the figures and painted
  // art the save chose. Archives saved before these have names only.
  heroes?: { id: string; name: string; race?: string; gender?: string; healthPercent: number }[]
  figures?: Record<string, string>
  painted?: string[]
  playedAt?: number
  // Archived by the player: kept, but listed apart from the saves in play.
  hidden?: boolean
  difficulty?: DifficultyMode
  honour?: HonourState
}
export const summarize = (save: Save, archiveId?: number, playedAt?: number): SaveSummary => {
  const turn = save.turns.find((t) => t._id === save.adventure.currentTurnId)
  const difficulty = save.difficulty ?? save.adventure.difficulty
  const honour = save.honour ?? save.adventure.honour
  return {
    archiveId,
    adventureId: save.adventure._id,
    planId: save.adventure.planId,
    title: save.adventure.title,
    status: save.adventure.status,
    round: turn?.order ?? 1,
    turnTitle: turn?.title ?? "",
    encounterId: turn?.encounterId,
    party: (turn?.characters ?? []).filter((c) => c.type === "pc").map((c) => c.name),
    heroes: (turn?.characters ?? [])
      .filter((c) => c.type === "pc")
      .map((c) => ({ id: c.id, name: c.name, race: c.race, gender: c.gender, healthPercent: c.healthPercent })),
    figures: save.figures,
    painted: save.painted,
    playedAt,
    ...(difficulty ? { difficulty } : {}),
    ...(honour ? { honour } : {}),
  }
}

/** SQLite writes commit each milestone, including the natural die before inference. */
export class LocalStore implements Store, Roster {
  db: DatabaseSync
  state: Save | null
  private ownsLock = false
  constructor(
    path: string,
    private transitions: import("@d20/gm-core/wiki-adventures/types").RuntimeTransition[] = []
  ) {
    this.db = new DatabaseSync(path)
    this.db.exec(
      "PRAGMA busy_timeout=1000; CREATE TABLE IF NOT EXISTS save (id INTEGER PRIMARY KEY CHECK(id=1), json TEXT NOT NULL); CREATE TABLE IF NOT EXISTS active (id INTEGER PRIMARY KEY CHECK(id=1), pid INTEGER NOT NULL); CREATE TABLE IF NOT EXISTS archive (id INTEGER PRIMARY KEY, archived_at INTEGER NOT NULL, json TEXT NOT NULL); CREATE TABLE IF NOT EXISTS heroes (id TEXT PRIMARY KEY, updated_at INTEGER NOT NULL, json TEXT NOT NULL); CREATE TABLE IF NOT EXISTS kept (id TEXT PRIMARY KEY, json TEXT NOT NULL)"
    )
    // Archived saves keep a summary beside the full save, so listing them never parses whole adventures.
    const columns = this.db.prepare("PRAGMA table_info(archive)").all() as { name: string }[]
    if (!columns.some((c) => c.name === "summary")) this.db.exec("ALTER TABLE archive ADD COLUMN summary TEXT")
    if (!columns.some((c) => c.name === "hidden")) this.db.exec("ALTER TABLE archive ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0")
    // Summaries from before the card showed the scene and the party are written again from their saves.
    for (const r of this.db.prepare(`SELECT id, archived_at, json FROM archive WHERE summary IS NULL OR summary NOT LIKE '%"heroes":%'`).all() as { id: number; archived_at: number; json: string }[])
      this.db.prepare("UPDATE archive SET summary=? WHERE id=?").run(JSON.stringify(summarize(JSON.parse(r.json))), r.id)
    const row = this.db.prepare("SELECT json FROM save WHERE id=1").get() as { json: string } | undefined
    this.state = row ? JSON.parse(row.json) : null
    if (this.state && this.state.version !== 1) throw new Error("This save needs a newer version of D20 Adventures.")
  }
  acquire() {
    this.db.exec("BEGIN IMMEDIATE")
    try {
      const row = this.db.prepare("SELECT pid FROM active WHERE id=1").get() as { pid: number } | undefined
      if (row) {
        let alive = true
        try {
          process.kill(row.pid, 0)
        } catch {
          alive = false
        }
        if (alive) throw new Error("Another game action is still running.")
      }
      this.db.prepare("INSERT OR REPLACE INTO active VALUES(1, ?)").run(process.pid)
      this.db.exec("COMMIT")
      this.ownsLock = true
      const saved = this.db.prepare("SELECT json FROM save WHERE id=1").get() as { json: string } | undefined
      this.state = saved ? JSON.parse(saved.json) : null
    } catch (error) {
      this.db.exec("ROLLBACK")
      throw error
    }
  }
  reload() {
    const row = this.db.prepare("SELECT json FROM save WHERE id=1").get() as { json: string } | undefined
    this.state = row ? JSON.parse(row.json) : null
    return this.state
  }
  close() {
    if (this.ownsLock) this.db.prepare("DELETE FROM active WHERE pid=?").run(process.pid)
    this.db.close()
  }
  save() {
    this.db.prepare("INSERT OR REPLACE INTO save VALUES(1, ?)").run(JSON.stringify(this.state))
  }
  // Starting over: the current adventure moves to the archive in the same transaction that saves the new one.
  replace(next: Save) {
    this.db.exec("BEGIN IMMEDIATE")
    try {
      this.archiveCurrent()
      this.db.prepare("INSERT OR REPLACE INTO save VALUES(1, ?)").run(JSON.stringify(next))
      this.db.exec("COMMIT")
    } catch (error) {
      this.db.exec("ROLLBACK")
      throw error
    }
    this.state = next
  }
  // Resuming an archived adventure swaps it with the current one, in one transaction.
  // Removing a saved adventure deletes it. Without an id it is the current one, and no adventure is current after.
  remove(archiveId?: number) {
    if (archiveId === undefined) {
      this.db.prepare("DELETE FROM save WHERE id=1").run()
      this.state = null
      return
    }
    if (this.db.prepare("DELETE FROM archive WHERE id=?").run(archiveId).changes === 0) throw new Error("That adventure is no longer saved.")
  }
  // Archiving a saved adventure keeps it but lists it apart. Without an id it is the current one, which moves to the
  // archive first, and no adventure is current after. Unarchiving lists it with the others again.
  hide(archiveId?: number) {
    if (archiveId !== undefined) return this.setHidden(archiveId, true)
    if (!this.state) throw new Error("That adventure is no longer saved.")
    this.db.exec("BEGIN IMMEDIATE")
    try {
      this.archiveCurrent(true)
      this.db.prepare("DELETE FROM save WHERE id=1").run()
      this.db.exec("COMMIT")
    } catch (error) {
      this.db.exec("ROLLBACK")
      throw error
    }
    this.state = null
  }
  setHidden(archiveId: number, hidden: boolean) {
    if (this.db.prepare("UPDATE archive SET hidden=? WHERE id=?").run(hidden ? 1 : 0, archiveId).changes === 0) throw new Error("That adventure is no longer saved.")
  }
  // A fresh start: every saved adventure goes, the current one and the archive. With `heroes`, the roster too. Refused
  // while a game action is running, since its next write would bring a save back.
  wipe(heroes = false): { plays: number; heroes: number } {
    this.db.exec("BEGIN IMMEDIATE")
    try {
      const active = this.db.prepare("SELECT pid FROM active WHERE id=1").get() as { pid: number } | undefined
      if (active && active.pid !== process.pid) {
        let alive = true
        try {
          process.kill(active.pid, 0)
        } catch {
          alive = false
        }
        if (alive) throw new Error("Another game action is still running.")
      }
      const count = (table: string) => (this.db.prepare(`SELECT count(*) AS n FROM ${table}`).get() as { n: number }).n
      const gone = { plays: count("save") + count("archive"), heroes: heroes ? count("heroes") : 0 }
      this.db.exec(`DELETE FROM save; DELETE FROM archive; DELETE FROM active;${heroes ? " DELETE FROM heroes; DELETE FROM kept;" : ""}`)
      this.db.exec("COMMIT")
      this.state = null
      this.ownsLock = false
      return gone
    } catch (error) {
      this.db.exec("ROLLBACK")
      throw error
    }
  }
  resume(archiveId: number) {
    this.db.exec("BEGIN IMMEDIATE")
    let next: Save
    try {
      const row = this.db.prepare("SELECT json FROM archive WHERE id=?").get(archiveId) as { json: string } | undefined
      if (!row) throw new Error("That adventure is no longer saved.")
      next = JSON.parse(row.json)
      if (next.version !== 1) throw new Error("This save needs a newer version of D20 Adventures.")
      this.db.prepare("DELETE FROM archive WHERE id=?").run(archiveId)
      this.archiveCurrent()
      this.db.prepare("INSERT OR REPLACE INTO save VALUES(1, ?)").run(row.json)
      this.db.exec("COMMIT")
    } catch (error) {
      this.db.exec("ROLLBACK")
      throw error
    }
    this.state = next
  }
  private archiveCurrent(hidden = false) {
    if (!this.state) return
    const now = Date.now()
    this.db
      .prepare("INSERT INTO archive (archived_at, json, summary, hidden) VALUES (?, ?, ?, ?)")
      .run(now, JSON.stringify(this.state), JSON.stringify(summarize(this.state)), hidden ? 1 : 0)
  }
  // Every saved adventure, the current one first, then the archive from the most recently played.
  saves(): SaveSummary[] {
    const archived = (
      this.db.prepare("SELECT id, archived_at, summary, hidden FROM archive ORDER BY archived_at DESC, id DESC").all() as { id: number; archived_at: number; summary: string; hidden: number }[]
    ).map((r) => ({
      ...(JSON.parse(r.summary) as SaveSummary),
      archiveId: r.id,
      playedAt: r.archived_at,
      hidden: r.hidden === 1,
    }))
    return this.state ? [summarize(this.state), ...archived] : archived
  }
  // The hero roster, oldest first. Saves hold their own copies of the heroes they started with.
  heroes(): Hero[] {
    return (this.db.prepare("SELECT json FROM heroes ORDER BY rowid").all() as { json: string }[]).map((r) => JSON.parse(r.json))
  }
  putHero(hero: Hero) {
    this.db.prepare("INSERT INTO heroes VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET updated_at=excluded.updated_at, json=excluded.json").run(hero.id, Date.now(), JSON.stringify(hero))
  }
  deleteHero(id: string) {
    this.db.prepare("DELETE FROM heroes WHERE id=?").run(id)
  }
  // The levels an adventure's own heroes hold, by hero id: each one's rules sheet as their last level left it. A hero
  // of the roster keeps theirs on the roster.
  kept(): Record<string, KeptHero> {
    return Object.fromEntries((this.db.prepare("SELECT id, json FROM kept").all() as { id: string; json: string }[]).map((r) => [r.id, JSON.parse(r.json)]))
  }
  async keepHero({ characterId, sheet: held }: { adventureId: string; characterId: string; sheet: Sheet }) {
    // Kept for the adventures to come, when time has passed: poison on a blade has dried or been wiped.
    const sheet = withoutCoatings(held)
    const hero = this.heroes().find((h) => h.id === characterId)
    if (hero) this.putHero({ ...hero, sheet })
    else this.db.prepare("INSERT INTO kept VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET json=excluded.json").run(characterId, JSON.stringify({ sheet } satisfies KeptHero))
  }
  current() {
    if (!this.state) throw new Error("Start an adventure first.")
    const turn = this.state.turns.find((t) => t._id === this.state?.adventure.currentTurnId)
    if (!turn) throw new Error("The saved turn is missing.")
    return turn
  }
  turn(id: string) {
    const turn = this.current()
    if (turn._id !== id) throw new Error("This turn has already advanced.")
    return turn
  }
  async getTurn({ turnId }: { turnId: string }) {
    return structuredClone(this.state?.turns.find((t) => t._id === turnId) ?? null)
  }
  async getAdventure({ adventureId }: { adventureId: string }) {
    return structuredClone(this.state?.adventure._id === adventureId ? this.state.adventure : null)
  }
  async getTurns({ adventureId }: { adventureId: string }) {
    return structuredClone(this.state?.turns.filter((t) => t.adventureId === adventureId) ?? [])
  }
  async getTurnByOrder({ adventureId, order }: { adventureId: string; order: number }) {
    return structuredClone(this.state?.turns.find((t) => t.adventureId === adventureId && t.order === order) ?? null)
  }
  async submitReply(args: Parameters<Store["submitReply"]>[0]) {
    const turn = this.turn(args.turnId)
    const c = turn.characters.find((c) => c.id === args.characterId)
    if (!c || c.hasReplied) throw new Error("This character already acted or is unavailable.")
    const next = transitionTurnSlot(slotOf(c), { type: "reply", required: args.rollRequirement })
    Object.assign(turn, withStory(turn, args.story))
    delete c.rollRequired
    delete c.rollResult
    Object.assign(c, slotFlags(next))
    this.save()
  }
  async updateTurn({ turnId, patch }: Parameters<Store["updateTurn"]>[0]) {
    const turn = this.turn(turnId)
    const { reaction, focus, ...rest } = patch
    Object.assign(turn, rest)
    // The focus moment: set, or cleared with null.
    if (focus === null) delete turn.focus
    else if (focus !== undefined) turn.focus = focus
    // The reaction the round waits on: set, or cleared with null.
    if (reaction === null) delete turn.reaction
    else if (reaction !== undefined) turn.reaction = reaction
    this.save()
  }
  async mergeTurn({ turnId, ...merge }: Parameters<Store["mergeTurn"]>[0]) {
    const turn = this.turn(turnId)
    const fields = mergeTurnFields(turn, merge)
    for (const [key, value] of Object.entries(fields)) {
      if (value === undefined) delete (turn as Record<string, unknown>)[key]
      else (turn as Record<string, unknown>)[key] = value
    }
    this.save()
    return structuredClone(turn) as Awaited<ReturnType<Store["mergeTurn"]>>
  }
  async patchAdventure({ adventureId, patch }: Parameters<Store["patchAdventure"]>[0]) {
    if (!this.state || this.state.adventure._id !== adventureId) throw new Error("Adventure not found.")
    Object.assign(this.state.adventure, patch)
    if (patch.honour) this.state.honour = patch.honour
    this.save()
  }
  async createTurn(_args: Parameters<Store["createTurn"]>[0]): Promise<string> {
    throw new Error("Only authored wiki adventures are supported locally.")
  }
  async createAdventureWithFirstTurn(_args: Parameters<Store["createAdventureWithFirstTurn"]>[0]): Promise<{ adventureId: string; turnId: string }> {
    throw new Error("Use the local adventure setup.")
  }
  async commitWikiTurnAdvance(args: WikiTurnCommit) {
    const old = this.turn(args.expectedCurrentTurnId)
    const state = this.state!
    if (state.adventure._id !== args.adventureId || old.encounterId !== args.expectedCurrentEncounterId || args.order !== old.order + 1 || state.turns.some((t) => t.order === args.order))
      throw new Error("Stale or duplicate turn advance.")
    // The core validates the authored graph. Revalidate patch/transition agreement at storage.
    const transition = validateRuntimeTransition({
      expectedContentHash: "bundled",
      liveContentHash: "bundled",
      expectedCurrentEncounterId: old.encounterId,
      liveCurrentEncounterId: old.encounterId,
      proposedNextEncounterId: args.nextEncounterId,
      legalTransitions: this.transitions,
    })
    if (!transition.allowed) throw new Error("Illegal encounter transition.")
    const patch = validateAdventurePatch(desktopPatchSchema.parse(args.adventurePatch ?? {}), transition)
    const { characters, characterStates } = nextCharacterState({
      current: old.characters,
      next: args.characters,
      remembered: rememberCharacters(state.characterStates ? [old] : state.turns, state.characterStates),
      updates: patch.characterUpdates,
      encounterChanged: old.encounterId !== args.nextEncounterId,
    })
    const turnId = randomUUID()
    const next = structuredClone(state)
    next.characterStates = characterStates
    next.turns.push({
      _id: turnId,
      adventureId: args.adventureId,
      encounterId: args.nextEncounterId,
      title: args.title,
      story: args.story,
      characters,
      order: args.order,
      ...(args.mode ? { mode: args.mode } : {}),
      ...(args.hotspots?.length ? { hotspots: args.hotspots } : {}),
      ...(args.focus ? { focus: args.focus } : {}),
      ...(args.sceneFacts?.length ? { sceneFacts: args.sceneFacts } : {}),
      isFinalEncounter: args.isFinalEncounter,
      adventurePatch: patch,
    })
    const a = next.adventure
    a.currentTurnId = turnId
    a.currentEncounterId = args.nextEncounterId
    a.status = args.isFinalEncounter ? "completed" : "active"
    if (args.isFinalEncounter) a.endedAt = Date.now()
    a.discoveries.push(...(patch.discoveries ?? []))
    a.entityUpdates.push(...(patch.entityUpdates ?? []))
    a.resolvedThreadIds = [...new Set([...a.resolvedThreadIds, ...(patch.resolvedThreadIds ?? [])])]
    a.openThreads = [...new Map([...a.openThreads, ...(patch.openThreads ?? [])].map((t) => [t.id, t])).values()].filter((t) => !a.resolvedThreadIds.includes(t.id))
    a.adventureSummaryMarkdown = [a.adventureSummaryMarkdown, patch.summaryDelta].filter(Boolean).join("\n\n")
    if (args.knowledge?.length) a.knowledge = mergeKnowledge(a.knowledge, args.knowledge)
    if (args.worldState) a.worldState = mergeWorldState(a.worldState, args.worldState)
    if (args.partyPack) a.partyPack = structuredClone(args.partyPack)
    if (args.hazards) a.hazards = structuredClone(args.hazards)
    if (args.crime) a.crime = structuredClone(args.crime)
    this.db.prepare("INSERT OR REPLACE INTO save VALUES(1, ?)").run(JSON.stringify(next))
    this.state = next
    return { turnId, adventureId: args.adventureId }
  }
}
