import { resolveReadingPayment } from "@d20/gm-core/story/road"
import { randomUUID } from "node:crypto"
import { DatabaseSync } from "node:sqlite"
import type { AdventureRecord, Store, TurnRecord, WikiTurnCommit } from "@d20/gm-core"
import type { HeroFigureRef } from "@d20/gm-core/host/figures"
import { type DifficultyMode, type HonourState, isSingleSaveLocked } from "@d20/gm-core/sheet/difficulty"
import { withoutCoatings } from "@d20/gm-core/sheet/poisons"
import { answerPendingReaction, canAnswerReaction } from "@d20/gm-core/sheet/reaction-state"
import type { Sheet } from "@d20/gm-core/sheet/sheet"
import { slotFlags, slotOf, transitionTurnSlot } from "@d20/gm-core/sheet/turn-slot"
import { gearChanged } from "@d20/gm-core/story/gear-commit"
import { mergeKnowledge } from "@d20/gm-core/story/knowledge"
import { roomChanges } from "@d20/gm-core/story/room-changes"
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
  // How the heroes came to where a dropped-in game began, for the GM. See drop-in.ts.
  road?: string
  // Active difficulty mode (default "balanced") and Honour Mode failure state.
  difficulty?: DifficultyMode
  honour?: HonourState
  // Optional summary metadata for manual checkpoints (live snapshots are stored in the SQLite `checkpoints` table).
  checkpoints?: CheckpointSummary[]
}

export type CheckpointKind = "manual" | "auto" | "backup"

export type CheckpointSummary = {
  id: string
  adventureId: string
  turnId: string
  turnOrder: number
  encounterId: string
  encounterTitle: string
  label: string
  kind: CheckpointKind
  createdAt: number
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

// Read-only helpers must not create tables, migrate archives, acquire a game lock or write a checkpoint.
export function readSave(path: string): Save | null {
  const db = new DatabaseSync(path, { readOnly: true })
  try {
    const row = db.prepare("SELECT json FROM save WHERE id=1").get() as { json: string } | undefined
    const save = row ? JSON.parse(row.json) as Save : null
    if (save && save.version !== 1) throw new Error("This save needs a newer version of D20 Adventures.")
    return save
  } finally {
    db.close()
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
      "PRAGMA busy_timeout=1000; CREATE TABLE IF NOT EXISTS save (id INTEGER PRIMARY KEY CHECK(id=1), json TEXT NOT NULL); CREATE TABLE IF NOT EXISTS active (id INTEGER PRIMARY KEY CHECK(id=1), pid INTEGER NOT NULL); CREATE TABLE IF NOT EXISTS archive (id INTEGER PRIMARY KEY, archived_at INTEGER NOT NULL, json TEXT NOT NULL); CREATE TABLE IF NOT EXISTS heroes (id TEXT PRIMARY KEY, updated_at INTEGER NOT NULL, json TEXT NOT NULL); CREATE TABLE IF NOT EXISTS kept (id TEXT PRIMARY KEY, json TEXT NOT NULL); CREATE TABLE IF NOT EXISTS checkpoints (id TEXT PRIMARY KEY, adventure_id TEXT NOT NULL, turn_id TEXT NOT NULL, turn_order INTEGER NOT NULL, encounter_id TEXT NOT NULL, encounter_title TEXT NOT NULL, label TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'manual', created_at INTEGER NOT NULL, json TEXT NOT NULL); CREATE INDEX IF NOT EXISTS idx_checkpoints_adventure ON checkpoints(adventure_id, created_at DESC)"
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
  setProvider(provider: string, model?: string) {
    if (!this.state) throw new Error("No adventure is saved.")
    this.state.provider = provider
    if (model) this.state.model = model
    else delete this.state.model
    this.save()
  }
  // Starting over: the current adventure moves to the archive in the same transaction that saves the new one.
  replace(next: Save) {
    this.db.exec("BEGIN IMMEDIATE")
    try {
      this.archiveCurrent()
      this.db.prepare("INSERT OR REPLACE INTO save VALUES(1, ?)").run(JSON.stringify(next))
      if (!this.isHonourLocked(next)) this.insertSnapshot(next, "auto", "Opening turn")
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
      const adventureId = this.state?.adventure._id
      this.db.prepare("DELETE FROM save WHERE id=1").run()
      if (adventureId) this.db.prepare("DELETE FROM checkpoints WHERE adventure_id=?").run(adventureId)
      this.state = null
      return
    }
    const row = this.db.prepare("SELECT summary FROM archive WHERE id=?").get(archiveId) as { summary?: string } | undefined
    if (this.db.prepare("DELETE FROM archive WHERE id=?").run(archiveId).changes === 0) throw new Error("That adventure is no longer saved.")
    if (row?.summary) {
      try {
        const parsed = JSON.parse(row.summary) as Partial<SaveSummary>
        if (parsed.adventureId) this.db.prepare("DELETE FROM checkpoints WHERE adventure_id=?").run(parsed.adventureId)
      } catch {}
    }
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
      this.db.exec(`DELETE FROM save; DELETE FROM archive; DELETE FROM active; DELETE FROM checkpoints;${heroes ? " DELETE FROM heroes; DELETE FROM kept;" : ""}`)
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
  private isHonourLocked(save: Save | null = this.state): boolean {
    if (!save) return false
    return isSingleSaveLocked(save.difficulty ?? save.adventure.difficulty, save.honour ?? save.adventure.honour)
  }
  private insertSnapshot(save: Save, kind: CheckpointKind, label?: string): CheckpointSummary {
    const turn = save.turns.find((t) => t._id === save.adventure.currentTurnId)
    if (!turn) throw new Error("The saved turn is missing.")
    const id = randomUUID()
    const createdAt = Date.now()
    const cleanLabel = label?.trim() || `${turn.title} · Turn ${turn.order}`
    // Store an immutable snapshot of the save (without nested checkpoint lists).
    const { checkpoints: _ignored, ...snapshot } = save
    this.db
      .prepare(
        "INSERT INTO checkpoints (id, adventure_id, turn_id, turn_order, encounter_id, encounter_title, label, kind, created_at, json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
      )
      .run(id, save.adventure._id, turn._id, turn.order, turn.encounterId, turn.title, cleanLabel, kind, createdAt, JSON.stringify(snapshot))
    return {
      id,
      adventureId: save.adventure._id,
      turnId: turn._id,
      turnOrder: turn.order,
      encounterId: turn.encounterId,
      encounterTitle: turn.title,
      label: cleanLabel,
      kind,
      createdAt,
    }
  }
  private parseSnapshot(raw: string): Save {
    let parsed: unknown
    try {
      parsed = JSON.parse(raw)
    } catch {
      throw new Error("This saved checkpoint is corrupted and cannot be loaded.")
    }
    if (!parsed || typeof parsed !== "object") throw new Error("This saved checkpoint is corrupted and cannot be loaded.")
    const candidate = parsed as Partial<Save>
    if (candidate.version !== 1) throw new Error("This checkpoint needs a newer version of D20 Adventures.")
    if (!candidate.adventure || typeof candidate.adventure._id !== "string" || typeof candidate.adventure.currentTurnId !== "string")
      throw new Error("This saved checkpoint is corrupted and cannot be loaded.")
    if (!Array.isArray(candidate.turns) || !candidate.turns.some((t) => t && t._id === candidate.adventure!.currentTurnId))
      throw new Error("This saved checkpoint is corrupted and cannot be loaded.")
    if (!candidate.rolls || typeof candidate.rolls !== "object") throw new Error("This saved checkpoint is corrupted and cannot be loaded.")
    return candidate as Save
  }
  private preserveDishonoured(restored: Save): Save {
    const current = this.state
    if (!current || current.adventure._id !== restored.adventure._id) return restored
    const currentHonour = current.honour ?? current.adventure.honour
    if (!currentHonour?.failed) return restored
    return {
      ...restored,
      honour: structuredClone(currentHonour),
      adventure: { ...restored.adventure, honour: structuredClone(currentHonour) },
    }
  }
  /** Capture an immutable manual checkpoint of the current save state. Refused in active Honour Mode. */
  saveCheckpoint(label?: string): CheckpointSummary {
    if (!this.state) throw new Error("Start an adventure first.")
    if (this.isHonourLocked()) throw new Error("Honour Mode uses a single save. Manual save slots are locked while Honour holds.")
    return this.insertSnapshot(this.state, "manual", label)
  }
  /** List saved checkpoints for the current (or specified) adventure, newest first. */
  listCheckpoints(options: { adventureId?: string; includeAuto?: boolean; includeBackups?: boolean } = {}): CheckpointSummary[] {
    const adventureId = options.adventureId ?? this.state?.adventure._id
    if (!adventureId) return []
    const kinds: CheckpointKind[] = ["manual"]
    if (options.includeBackups !== false) kinds.push("backup")
    if (options.includeAuto) kinds.push("auto")
    const placeholders = kinds.map(() => "?").join(", ")
    const rows = this.db
      .prepare(
        `SELECT id, adventure_id, turn_id, turn_order, encounter_id, encounter_title, label, kind, created_at FROM checkpoints WHERE adventure_id=? AND kind IN (${placeholders}) ORDER BY created_at DESC, rowid DESC`
      )
      .all(adventureId, ...kinds) as Array<{
      id: string
      adventure_id: string
      turn_id: string
      turn_order: number
      encounter_id: string
      encounter_title: string
      label: string
      kind: CheckpointKind
      created_at: number
    }>
    return rows.map((r) => ({
      id: r.id,
      adventureId: r.adventure_id,
      turnId: r.turn_id,
      turnOrder: r.turn_order,
      encounterId: r.encounter_id,
      encounterTitle: r.encounter_title,
      label: r.label,
      kind: r.kind,
      createdAt: r.created_at,
    }))
  }
  /** Restore the live save to a saved checkpoint, taking a safety backup of the current state first. Refused in active Honour Mode. */
  loadCheckpoint(id: string): { state: Save; backup?: CheckpointSummary } {
    if (!this.state) throw new Error("Start an adventure first.")
    if (this.isHonourLocked()) throw new Error("Honour Mode uses a single save. Reloading earlier checkpoints is locked while Honour holds.")
    const row = this.db.prepare("SELECT adventure_id, json FROM checkpoints WHERE id=?").get(id) as { adventure_id: string; json: string } | undefined
    if (!row || row.adventure_id !== this.state.adventure._id) throw new Error("That checkpoint is no longer saved.")
    const restored = this.preserveDishonoured(this.parseSnapshot(row.json))
    this.db.exec("BEGIN IMMEDIATE")
    let backup: CheckpointSummary | undefined
    try {
      const turn = this.state.turns.find((t) => t._id === this.state?.adventure.currentTurnId)
      backup = this.insertSnapshot(this.state, "backup", turn ? `Before reload (Turn ${turn.order})` : "Before reload")
      this.db.prepare("INSERT OR REPLACE INTO save VALUES(1, ?)").run(JSON.stringify(restored))
      this.db.exec("COMMIT")
    } catch (error) {
      this.db.exec("ROLLBACK")
      throw error
    }
    this.state = restored
    return { state: structuredClone(restored), backup }
  }
  /** Rewind the live save to an earlier turn in the current adventure, taking a safety backup first. Refused in active Honour Mode. */
  rewindToTurn(turnId: string): { state: Save; backup?: CheckpointSummary } {
    if (!this.state) throw new Error("Start an adventure first.")
    if (this.isHonourLocked()) throw new Error("Honour Mode uses a single save. Rewinding to an earlier turn is locked while Honour holds.")
    const current = this.state
    const idx = current.turns.findIndex((t) => t._id === turnId)
    if (idx < 0) throw new Error("That turn is not in this adventure.")
    // Prefer the exact full snapshot recorded when that turn opened, falling back to slicing turns for legacy saves.
    const snap = this.db
      .prepare("SELECT json FROM checkpoints WHERE adventure_id=? AND turn_id=? AND kind='auto' ORDER BY created_at DESC, rowid DESC LIMIT 1")
      .get(current.adventure._id, turnId) as { json: string } | undefined
    let restored: Save
    if (snap) {
      restored = this.preserveDishonoured(this.parseSnapshot(snap.json))
    } else {
      const sliced = structuredClone(current.turns.slice(0, idx + 1))
      const target = sliced[sliced.length - 1]
      const { endedAt: _ended, ...advRest } = structuredClone(current.adventure)
      restored = this.preserveDishonoured({
        ...structuredClone(current),
        turns: sliced,
        rolls: {},
        characterStates: rememberCharacters(sliced),
        adventure: {
          ...advRest,
          currentTurnId: target._id,
          currentEncounterId: target.encounterId,
          status: target.isFinalEncounter ? "completed" : "active",
        },
      })
    }
    this.db.exec("BEGIN IMMEDIATE")
    let backup: CheckpointSummary | undefined
    try {
      const curTurn = current.turns.find((t) => t._id === current.adventure.currentTurnId)
      backup = this.insertSnapshot(current, "backup", curTurn ? `Before rewind (Turn ${curTurn.order})` : "Before rewind")
      this.db.prepare("INSERT OR REPLACE INTO save VALUES(1, ?)").run(JSON.stringify(restored))
      this.db.exec("COMMIT")
    } catch (error) {
      this.db.exec("ROLLBACK")
      throw error
    }
    this.state = restored
    return { state: structuredClone(restored), backup }
  }
  /** Delete a saved checkpoint slot. */
  deleteCheckpoint(id: string) {
    const res = this.state
      ? this.db.prepare("DELETE FROM checkpoints WHERE id=? AND adventure_id=?").run(id, this.state.adventure._id)
      : this.db.prepare("DELETE FROM checkpoints WHERE id=?").run(id)
    if (res.changes === 0) throw new Error("That checkpoint is no longer saved.")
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
    const payment = resolveReadingPayment(turn.encounterId, c.id, args.story, turn.characters, this.state?.adventure.partyPack)
    if (payment?.source === "party-pack" && this.state?.adventure.partyPack) {
      this.state.adventure.partyPack = { ...this.state.adventure.partyPack, copper: payment.partyCopper }
    } else if (payment && (payment.source === "hero" || payment.source === "companion")) {
      const payer = turn.characters.find((entry) => entry.id === payment.payerId)
      if (payer?.sheet) payer.sheet = { ...payer.sheet, copper: payment.copper }
    }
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
  async answerReaction({ turnId, characterId, take }: Parameters<Store["answerReaction"]>[0]) {
    const turn = this.turn(turnId)
    const check = canAnswerReaction(turn.reaction, characterId)
    if (!check.ok) return check
    turn.reaction = answerPendingReaction(turn.reaction, characterId, take)
    this.save()
    return check
  }
  async commitGear({ adventureId, turnId, patchCharacters, appendStory, partyPack, merchants, crime, expected }: Parameters<Store["commitGear"]>[0]) {
    const turn = this.turn(turnId)
    const adventure = this.state!.adventure
    if (adventure._id !== adventureId) throw new Error("Adventure not found.")
    if (gearChanged(adventure, turn, expected)) return false
    const updatedAt = Date.now()
    Object.assign(turn, mergeTurnFields(turn, { patchCharacters, appendStory, updatedAt }))
    Object.assign(adventure, { ...(partyPack ? { partyPack } : {}), ...(merchants ? { merchants } : {}), ...(crime ? { crime } : {}), updatedAt })
    this.save()
    return true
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
      // Out of the watchhouse the party comes back to where they were taken, a way no encounter authors.
      legalTransitions:
        state.adventure.crime?.returnEncounterId === args.nextEncounterId
          ? [...this.transitions, { fromEncounterId: old.encounterId, toEncounterId: args.nextEncounterId, condition: "", sourceText: "crime-return", publishResolved: true }]
          : this.transitions,
    })
    if (!transition.allowed) throw new Error("Illegal encounter transition.")
    const patch = validateAdventurePatch(desktopPatchSchema.parse(args.adventurePatch ?? {}), transition)
    const { characters, characterStates } = nextCharacterState({
      current: old.characters,
      next: args.characters,
      remembered: rememberCharacters(state.characterStates ? [old] : state.turns, state.characterStates),
      updates: patch.characterUpdates,
      encounterChanged: old.encounterId !== args.nextEncounterId,
      alreadyStepped: true,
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
      previousClockSeconds: state.adventure.clock?.seconds ?? 0,
      ...(args.mode ? { mode: args.mode } : {}),
      ...(args.hotspots?.length ? { hotspots: args.hotspots } : {}),
      ...(args.focus ? { focus: args.focus } : {}),
      ...roomChanges(args.nextEncounterId, args.hazards ?? state.adventure.hazards, args.expectedCurrentEncounterId),
      ...(args.sceneFacts?.length ? { sceneFacts: args.sceneFacts } : {}),
      ...(args.drift ? { drift: args.drift } : {}),
      ...(args.judged ? { judged: args.judged } : {}),
      isFinalEncounter: args.isFinalEncounter,
      adventurePatch: patch,
      updatedAt: Date.now(),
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
    if (args.partyName && a.partyName === undefined) a.partyName = args.partyName
    if (args.partyPack) a.partyPack = structuredClone(args.partyPack)
    if (args.hazards) a.hazards = structuredClone(args.hazards)
    if (args.crime) a.crime = structuredClone(args.crime)
    if (args.clock) a.clock = structuredClone(args.clock)
    if (args.worldObjects) a.worldObjects = structuredClone(args.worldObjects)
    if (args.splitParty) a.splitParty = structuredClone(args.splitParty)
    this.db.exec("BEGIN IMMEDIATE")
    try {
      this.db.prepare("INSERT OR REPLACE INTO save VALUES(1, ?)").run(JSON.stringify(next))
      if (!this.isHonourLocked(next)) this.insertSnapshot(next, "auto", `${args.title} · Turn ${args.order}`)
      this.db.exec("COMMIT")
    } catch (error) {
      this.db.exec("ROLLBACK")
      throw error
    }
    this.state = next
    return { turnId, adventureId: args.adventureId }
  }
}
