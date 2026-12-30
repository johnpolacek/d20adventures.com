import assert from "node:assert/strict"
import { test } from "node:test"
import {
  buildMidGameJoinCharacter,
  insertMidGameCharacter,
  safeMidGameEntryPosition,
} from "@d20/gm-core/host/mid-game-join"
import {
  answerSeatRequest,
  applySeatControlToTurnCharacters,
  broughtBy,
  claimableAiSeats,
  claimAiSeatRequest,
  guestSeat,
  guestSeats,
  hostSeated,
  hostWaits,
  hostWatches,
  joinHeldSeat,
  leaveSeatToAi,
  openLeft,
  openSeats,
  reassignSeatOnAdventure,
  removeGuestFromTable,
  requestOpenSeat,
  seatHostAtStart,
  seatingOf,
  sheetId,
  type SeatedAdventure,
} from "@d20/gm-core/host/seating"
import { canActInTurn, spotlightActor } from "@d20/gm-core/sheet/encounter-mode"
import type { EncounterFloor } from "@d20/gm-core/sheet/placement"
import type { TurnCharacter } from "@d20/gm-core/types/adventure"
import type { PCTemplate } from "@d20/gm-core/types/character"

const seats = [
  { id: "branka", name: "Branka" },
  { id: "milos", name: "Milos" },
  { id: "thalbern", name: "Thalbern" },
]

test("seatingOf normalizes fixed, flex, and pick_first modes on read", () => {
  assert.equal(seatingOf(null), null)
  assert.equal(seatingOf({ userId: "host", seats, open: 2 })?.mode, "fixed")
  assert.equal(seatingOf({ userId: "host", seats, open: 2, flex: true })?.mode, "flex")
  assert.equal(seatingOf({ userId: "host", seats, pick: true, each: 1 })?.mode, "pick_first")
})

test("fixed mode counts held and open seats independently", () => {
  const adv: SeatedAdventure = {
    host: { userId: "host", seats: seats.slice(0, 2), open: 2, bring: 1 },
    players: [
      { userId: "host", characterId: "characters/host/host-hero.json" },
      { userId: "g1", characterId: "characters/g1/branka.json" },
      { userId: "g2", characterId: "characters/g2/custom-a.json" },
    ],
  }
  assert.equal(sheetId("characters/g1/branka.json"), "branka")
  assert.equal(hostSeated(adv), true)
  assert.equal(hostWaits(adv), false)
  assert.equal(hostWatches(adv), false)
  // g1 sits in a held seat, so only g2 consumes an open seat.
  assert.equal(openLeft(adv), 1)
  assert.deepEqual(
    openSeats(adv).map((s) => s.id),
    ["milos"]
  )
  assert.equal(broughtBy(adv, "g1").seated.length, 0)
  assert.equal(broughtBy(adv, "g2").seated.length, 1)
  assert.deepEqual(joinHeldSeat(adv, { userId: "g3", characterId: "characters/g3/milos.json" }), { ok: true, guarded: true })
  assert.deepEqual(joinHeldSeat(adv, { userId: "g3", characterId: "characters/g3/branka.json" }), {
    ok: false,
    error: "Character is already taken",
  })
  assert.deepEqual(joinHeldSeat(adv, { userId: "g3", characterId: "characters/g3/other.json" }), {
    ok: false,
    error: "This game's seats are held for other heroes",
  })
})

test("flex mode pools held and open seats under openLeft and bring", () => {
  const adv: SeatedAdventure = {
    host: { userId: "host", seats, open: 2, flex: true, bring: 2, approve: true, requests: [
      { userId: "g1", player: "G1", characterId: "characters/g1/custom.json", name: "Custom", status: "pending", at: 10 },
    ] },
    players: [
      { userId: "host", characterId: "characters/host/host-hero.json" },
      { userId: "g1", characterId: "characters/g1/branka.json" },
    ],
  }
  // g1 took a held hero; in flex mode that consumes 1 open seat AND 1 of g1's bring allowance.
  assert.equal(openLeft(adv), 1)
  assert.equal(broughtBy(adv, "g1").seated.length, 1)
  assert.equal(broughtBy(adv, "g1").pending.length, 1)
  // g1 already has 1 seated + 1 pending = 2 (limit), so taking another held seat fails.
  assert.deepEqual(joinHeldSeat(adv, { userId: "g1", characterId: "characters/g1/milos.json" }), {
    ok: false,
    error: "You have 2 heroes, as many as this table allows",
  })
  const view = guestSeat(adv, "g1")
  assert.equal(view.flex, true)
  assert.equal(view.bring, 0)
  assert.equal(view.more, 0)
  assert.deepEqual(view.pending, ["Custom"])

  // Once open seats are full, openSeats returns [] in flex mode.
  const full: SeatedAdventure = {
    ...adv,
    players: [...(adv.players ?? []), { userId: "g2", characterId: "characters/g2/milos.json" }],
  }
  assert.equal(openLeft(full), 0)
  assert.deepEqual(openSeats(full), [])
  assert.deepEqual(joinHeldSeat(full, { userId: "g3", characterId: "characters/g3/thalbern.json" }), {
    ok: false,
    error: "Every seat at this table is taken",
  })
})

test("pick_first mode keeps the last held hero for the waiting host and enforces each", () => {
  const adv: SeatedAdventure = {
    host: { userId: "host", seats, pick: true, each: 1 },
    players: [
      { userId: "host", characterId: "characters/host/ai.json", controlledBy: "ai" },
      { userId: "g1", characterId: "characters/g1/branka.json" },
    ],
  }
  assert.equal(hostSeated(adv), false)
  assert.equal(hostWaits(adv), true)
  assert.equal(hostWatches(adv), false)
  assert.deepEqual(
    guestSeats(adv).map((s) => s.id),
    ["milos", "thalbern"]
  )
  // g1 already took 1 held hero, hitting each = 1.
  assert.deepEqual(joinHeldSeat(adv, { userId: "g1", characterId: "characters/g1/milos.json" }), {
    ok: false,
    error: "Each guest plays 1 hero at this table",
  })
  assert.equal(guestSeat(adv, "g1").keep, 1)
  assert.equal(guestSeat(adv, "g1").more, 0)
  assert.equal(guestSeat(adv, "g2").more, 1)

  // Once a second guest takes milos, only 1 held hero remains — reserved for host.
  const oneLeft: SeatedAdventure = {
    ...adv,
    players: [...(adv.players ?? []), { userId: "g2", characterId: "characters/g2/milos.json" }],
  }
  assert.deepEqual(guestSeats(oneLeft), [])
  assert.deepEqual(joinHeldSeat(oneLeft, { userId: "g3", characterId: "characters/g3/thalbern.json" }), {
    ok: false,
    error: "Every seat at this table is taken",
  })

  // Host takes the remaining seat at start: host leads the party.
  const seated = seatHostAtStart(oneLeft, { userId: "host", characterId: "characters/host/thalbern.json" })
  assert.equal(seated.ok, true)
  assert.equal(seated.changed, true)
  if (seated.ok && seated.changed) {
    assert.equal(seated.players[0].characterId, "characters/host/thalbern.json")
  }
  // Calling again for same hero is an idempotent no-op.
  const afterStart: SeatedAdventure = { ...oneLeft, players: seated.ok && seated.changed ? seated.players : oneLeft.players }
  assert.equal(hostWaits(afterStart), false)
  assert.deepEqual(seatHostAtStart(afterStart, { userId: "host", characterId: "characters/host/thalbern.json" }), {
    ok: true,
    changed: false,
  })
})

test("requestOpenSeat, answerSeatRequest, and removeGuestFromTable enforce approval, replacement, and removal", () => {
  const base: SeatedAdventure = {
    host: { userId: "host", open: 2, bring: 1, approve: false },
    players: [{ userId: "host", characterId: "characters/host/h.json" }],
  }
  // Immediate seat when approve is false.
  const direct = requestOpenSeat(base, { userId: "g1", player: "Alice", characterId: "characters/g1/a.json", name: "Aria" }, 100)
  assert.equal(direct.ok, true)
  assert.equal(direct.ok && direct.seated, true)

  // Host removes g1.
  const withG1: SeatedAdventure = {
    ...base,
    players: [...(base.players ?? []), { userId: "g1", characterId: "characters/g1/a.json" }],
  }
  const removed = removeGuestFromTable(withG1, { hostUserId: "host", userId: "g1", name: "Aria", note: "Wrong level" }, 200)
  assert.equal(removed.ok, true)
  assert.deepEqual(removed.ok && removed.removed, ["g1"])

  // Removed guest cannot take a held seat and their next open-seat request requires approval even when approve=false.
  const afterRemove: SeatedAdventure = {
    host: { ...base.host!, seats, removed: removed.ok ? removed.removed : [], requests: removed.ok ? removed.requests : [] },
    players: base.players,
  }
  assert.deepEqual(joinHeldSeat(afterRemove, { userId: "g1", characterId: "characters/g1/branka.json" }), {
    ok: false,
    error: "The host removed you from this table",
  })
  const pendingReq = requestOpenSeat(afterRemove, { userId: "g1", player: "Alice", characterId: "characters/g1/b.json", name: "Bram", hook: "Debt" }, 300)
  assert.equal(pendingReq.ok, true)
  assert.equal(pendingReq.ok && pendingReq.seated, false)

  // Another request past limit=1 replaces their latest pending request.
  const withPending: SeatedAdventure = {
    ...afterRemove,
    host: { ...afterRemove.host!, requests: pendingReq.ok ? pendingReq.requests : [] },
  }
  const replaced = requestOpenSeat(withPending, { userId: "g1", player: "Alice", characterId: "characters/g1/c.json", name: "Cora", hook: "Oath" }, 400)
  assert.equal(replaced.ok, true)
  if (replaced.ok) {
    assert.deepEqual(
      replaced.requests.map((r) => r.name),
      ["Cora"]
    )
  }

  // Host approves Cora.
  const withReplaced: SeatedAdventure = {
    ...withPending,
    host: { ...withPending.host!, requests: replaced.ok ? replaced.requests : [] },
  }
  const approved = answerSeatRequest(withReplaced, { hostUserId: "host", userId: "g1", approve: true })
  assert.equal(approved.ok, true)
  assert.equal(approved.ok && approved.outcome, "approved")
  if (approved.ok && approved.outcome === "approved") {
    assert.deepEqual(approved.seated, { characterId: "characters/g1/c.json", hook: "Oath" })
    // Let back in, they are no longer a guest the host removed, so held seats and their own old one are theirs to take.
    assert.deepEqual(approved.removed, [])
  }

  // Rejecting records the trimmed note.
  const rejected = answerSeatRequest(withReplaced, { hostUserId: "host", userId: "g1", approve: false, note: "  Too stealthy  " })
  assert.equal(rejected.ok, true)
  if (rejected.ok && rejected.outcome === "rejected") {
    assert.equal(rejected.requests[0].status, "rejected")
    assert.equal(rejected.requests[0].note, "Too stealthy")
  }
})

test("reassignSeatOnAdventure transfers control between Host, Guest, and AI while tracking previousUserId and playerIds", () => {
  const adv: SeatedAdventure = {
    host: { userId: "host", seats, open: 1, removed: ["g2"] },
    players: [
      { userId: "host", characterId: "characters/host/thalbern.json" },
      { userId: "g1", characterId: "characters/g1/branka.json" },
    ],
  }

  // Unauthorized caller refused.
  const denied = reassignSeatOnAdventure(adv, { hostUserId: "g1", characterId: "characters/g1/branka.json", target: { kind: "ai" } })
  assert.deepEqual(denied, { ok: false, error: "You are not hosting this adventure" })

  // Guest -> AI: host owns AI seat, previousUserId preserves g1, g1 drops out of active playerIds.
  const toAi = reassignSeatOnAdventure(adv, { hostUserId: "host", characterId: "characters/g1/branka.json", target: { kind: "ai" } })
  assert.equal(toAi.ok, true)
  if (!toAi.ok) return
  assert.equal(toAi.changed, true)
  assert.deepEqual(toAi.next, { userId: "host", controlledBy: "ai" })
  assert.deepEqual(toAi.playerIds, ["host"])
  assert.equal(toAi.players[1].previousUserId, "g1")
  assert.equal(toAi.players[1].characterId, "characters/g1/branka.json")

  // AI -> previously removed Guest g2: restores g2 access and removes g2 from removed list.
  const toG2 = reassignSeatOnAdventure(
    { ...adv, players: toAi.players },
    { hostUserId: "host", characterId: "branka", target: { kind: "guest", userId: "g2" } }
  )
  assert.equal(toG2.ok, true)
  if (!toG2.ok) return
  assert.deepEqual(toG2.next, { userId: "g2", controlledBy: undefined })
  assert.deepEqual(toG2.playerIds, ["host", "g2"])
  assert.deepEqual(toG2.removed, [])
  assert.equal(toG2.players[1].previousUserId, undefined)

  // Guest -> Host: host takes control, g2 drops from playerIds.
  const toHost = reassignSeatOnAdventure(
    { ...adv, players: toG2.players },
    { hostUserId: "host", characterId: "characters/g1/branka.json", target: { kind: "host" } }
  )
  assert.equal(toHost.ok, true)
  if (!toHost.ok) return
  assert.deepEqual(toHost.next, { userId: "host", controlledBy: undefined })
  assert.deepEqual(toHost.playerIds, ["host"])
  assert.equal(toHost.players[1].previousUserId, "g2", "the hero can be handed back to the guest who played it")

  // A guest's own hero keeps their open seat filled, whoever minds it, so one seat never takes a second guest.
  const own: SeatedAdventure = {
    host: { userId: "host", seats, open: 1 },
    players: [
      { userId: "host", characterId: "characters/host/thalbern.json" },
      { userId: "g1", characterId: "characters/g1/aria.json" },
    ],
  }
  assert.equal(openLeft(own), 0)
  const minded = reassignSeatOnAdventure(own, { hostUserId: "host", characterId: "aria", target: { kind: "ai" } })
  assert.ok(minded.ok)
  assert.equal(openLeft({ ...own, players: minded.players }), 0)
  const taken = reassignSeatOnAdventure({ ...own, players: minded.players }, { hostUserId: "host", characterId: "aria", target: { kind: "host" } })
  assert.ok(taken.ok)
  assert.equal(openLeft({ ...own, players: taken.players }), 0)
})

test("leaveSeatToAi vacates guest seat(s) to AI and preserves previousUserId, while applySeatControlToTurnCharacters keeps hero state intact", () => {
  const adv: SeatedAdventure = {
    host: { userId: "host", seats },
    players: [
      { userId: "host", characterId: "characters/host/thalbern.json" },
      { userId: "g1", characterId: "characters/g1/branka.json" },
      { userId: "g1", characterId: "characters/g1/milos.json" },
    ],
  }

  // Host cannot call leaveSeatToAi.
  assert.equal(leaveSeatToAi(adv, { userId: "host" }).ok, false)

  // Leaving one of two seats keeps g1 in playerIds for the remaining seat.
  const leaveOne = leaveSeatToAi(adv, { userId: "g1", characterId: "characters/g1/branka.json" })
  assert.equal(leaveOne.ok, true)
  if (!leaveOne.ok) return
  assert.deepEqual(leaveOne.vacated, [{ characterId: "characters/g1/branka.json", heroId: "branka" }])
  assert.deepEqual(leaveOne.playerIds, ["host", "g1"])
  assert.equal(leaveOne.players[1].controlledBy, "ai")
  assert.equal(leaveOne.players[1].previousUserId, "g1")

  // Leaving remaining seat removes g1 from playerIds.
  const leaveRest = leaveSeatToAi({ ...adv, players: leaveOne.players }, { userId: "g1" })
  assert.equal(leaveRest.ok, true)
  if (!leaveRest.ok) return
  assert.deepEqual(leaveRest.playerIds, ["host"])

  // Applying control changes to turn characters preserves HP, position, initiative, and slot state.
  const turnChars: Array<{
    id: string
    type: string
    userId?: string
    controlledBy?: "ai"
    hitPoints: number
    position?: { x: number; y: number }
    initiative: number
    hasReplied: boolean
    isComplete: boolean
    sheet?: { level: number }
  }> = [
    {
      id: "hero-custom-1",
      type: "pc",
      userId: "g1",
      hitPoints: 14,
      position: { x: 10, y: 15 },
      initiative: 17,
      hasReplied: true,
      isComplete: false,
      sheet: { level: 2 },
    },
    {
      id: "bandit",
      type: "npc",
      hitPoints: 11,
      initiative: 12,
      hasReplied: false,
      isComplete: false,
    },
  ]
  const applied = applySeatControlToTurnCharacters(turnChars, [
    {
      characterId: "characters/g1/branka.json",
      heroId: "branka",
      turnCharacterId: "hero-custom-1",
      userId: "host",
      controlledBy: "ai",
    },
  ])
  assert.deepEqual(applied.matchedIds, ["hero-custom-1"])
  assert.equal(applied.characters[0].userId, "host")
  assert.equal(applied.characters[0].controlledBy, "ai")
  assert.equal(applied.characters[0].hitPoints, 14)
  assert.deepEqual(applied.characters[0].position, { x: 10, y: 15 })
  assert.equal(applied.characters[0].initiative, 17)
  assert.equal(applied.characters[0].hasReplied, true)
  assert.deepEqual(applied.characters[0].sheet, { level: 2 })

  // Returning to human clears controlledBy without touching state.
  const returned = applySeatControlToTurnCharacters(applied.characters, [
    {
      characterId: "characters/g1/branka.json",
      heroId: "branka",
      turnCharacterId: "hero-custom-1",
      userId: "g1",
      controlledBy: undefined,
    },
  ])
  assert.equal(returned.characters[0].userId, "g1")
  assert.equal("controlledBy" in returned.characters[0], false)
  assert.equal(returned.characters[0].hitPoints, 14)
})

test("claimAiSeatRequest handles immediate claim, approval mode, returning player reclaim, and host answer", () => {
  const openTable: SeatedAdventure = {
    host: { userId: "host", open: 2, approve: false },
    players: [
      { userId: "host", characterId: "characters/host/thalbern.json" },
      { userId: "host", characterId: "characters/g1/branka.json", controlledBy: "ai", previousUserId: "g1" },
    ],
  }

  // Departed guest's AI-held seat still occupies one of the 2 open seats, so openLeft is 1 (not 2).
  assert.equal(openLeft(openTable), 1)
  assert.deepEqual(claimableAiSeats(openTable, "g1"), [{ characterId: "characters/g1/branka.json", heroId: "branka", reclaim: true }])
  assert.deepEqual(claimableAiSeats(openTable, "g2"), [{ characterId: "characters/g1/branka.json", heroId: "branka", reclaim: false }])

  // With approve: false, a new guest g2 claims the AI seat immediately.
  const direct = claimAiSeatRequest(
    openTable,
    { userId: "g2", player: "Bob", characterId: "characters/g1/branka.json", name: "Branka" },
    100
  )
  assert.equal(direct.ok, true)
  assert.equal(direct.ok && direct.seated, true)
  if (direct.ok && direct.seated) {
    assert.deepEqual(direct.playerIds, ["host", "g2"])
    assert.equal(direct.players[1].userId, "g2")
    assert.equal(direct.players[1].controlledBy, undefined)
  }

  // With approve: true:
  const approvedTable: SeatedAdventure = {
    host: { userId: "host", open: 2, approve: true },
    players: openTable.players,
  }
  // 1) Returning departed guest g1 reclaims their own seat immediately without waiting for approval.
  const reclaim = claimAiSeatRequest(
    approvedTable,
    { userId: "g1", player: "Alice", characterId: "characters/g1/branka.json", name: "Branka" },
    200
  )
  assert.equal(reclaim.ok, true)
  assert.equal(reclaim.ok && reclaim.seated, true)

  // 2) New guest g2 waits for host approval (pending claim request).
  const pending = claimAiSeatRequest(
    approvedTable,
    { userId: "g2", player: "Bob", characterId: "characters/g1/branka.json", name: "Branka", race: "Dwarf", archetype: "Fighter" },
    300
  )
  assert.equal(pending.ok, true)
  assert.equal(pending.ok && pending.seated, false)
  if (!pending.ok || pending.seated) return
  assert.equal(pending.requests[0].kind, "claim")
  assert.equal(pending.requests[0].status, "pending")

  const withClaimReq: SeatedAdventure = {
    ...approvedTable,
    host: { ...approvedTable.host!, requests: pending.requests },
  }

  // Host rejects with a note.
  const rejected = answerSeatRequest(withClaimReq, { hostUserId: "host", userId: "g2", approve: false, note: "Saving for Alice" })
  assert.equal(rejected.ok, true)
  if (rejected.ok && rejected.outcome === "rejected") {
    assert.equal(rejected.requests[0].status, "rejected")
    assert.equal(rejected.requests[0].note, "Saving for Alice")
  }

  // Host approves g2's claim request -> transfers AI seat to g2.
  const approved = answerSeatRequest(withClaimReq, { hostUserId: "host", userId: "g2", approve: true })
  assert.equal(approved.ok, true)
  assert.equal(approved.ok && approved.outcome, "claimed")
  if (approved.ok && approved.outcome === "claimed") {
    assert.deepEqual(approved.playerIds, ["host", "g2"])
    assert.equal(approved.players[1].userId, "g2")
    assert.equal(approved.players[1].controlledBy, undefined)
  }
})

test("buildMidGameJoinCharacter places newcomers safely beside the party, joins combat at end of round, and enters exploration immediately", () => {
  const floor: EncounterFloor = {
    solids: [{ kind: "circle", x: 10, y: 0, radius: 3 }],
    doors: [],
    places: [],
    cast: [],
    party: [
      { id: "thalbern", at: { x: 0, y: 0 } },
      { id: "branka", at: { x: 5, y: 0 } },
    ],
    spare: [{ x: 0, y: 5 }],
  }
  const newcomerSheet = {
    id: "lyra",
    name: "Lyra",
    race: "Elf",
    archetype: "Wizard",
    appearance: "Silver cloak",
    background: "Sage",
    personality: "Curious",
    motivation: "Knowledge",
    image: "/stage/lyra.png",
    attributes: { strength: 8, dexterity: 14, constitution: 12, intelligence: 16, wisdom: 12, charisma: 10 },
    skills: ["Arcana"],
    specialAbilities: [],
    spells: [],
    equipment: [],
    sheet: {
      class: "wizard",
      level: 1,
      species: "elf",
      background: "sage",
      abilityScores: { str: 8, dex: 14, con: 12, int: 16, wis: 12, cha: 10 },
      classSkills: ["arcana", "history"],
      cantrips: ["fire-bolt", "mage-hand", "light"],
      spellbook: ["shield", "magic-missile", "detect-magic", "mage-armor", "sleep", "identify"],
      spells: ["shield", "magic-missile", "detect-magic", "mage-armor"],
    },
  } as unknown as PCTemplate

  const existingCombat: TurnCharacter[] = [
    { id: "thalbern", name: "Thalbern", type: "pc", userId: "host", initiative: 18, hasReplied: false, isComplete: false, position: { x: 0, y: 0 } } as TurnCharacter,
    { id: "goblin", name: "Goblin", type: "npc", initiative: 12, hasReplied: false, isComplete: false, position: { x: 20, y: 0 } } as TurnCharacter,
    { id: "branka", name: "Branka", type: "pc", userId: "g1", initiative: 6, hasReplied: false, isComplete: false, position: { x: 5, y: 0 } } as TurnCharacter,
  ]

  // Mid-combat join: takes free spare spot (0, 5), gets initiative min(6) - 1 = 5 (end of current round).
  const combatJoin = buildMidGameJoinCharacter({
    sheet: newcomerSheet,
    userId: "g2",
    encounterLevel: 1,
    turn: { mode: "combat", characters: existingCombat },
    floor,
    rollD20Fn: () => 19,
  })
  assert.equal(combatJoin.initiative, 5)
  assert.deepEqual(combatJoin.position, { x: 0, y: 5 })
  assert.equal(combatJoin.isComplete, false)
  assert.equal(combatJoin.hasReplied, false)
  assert.ok((combatJoin.hitPoints ?? 0) > 0)

  const combatRoster = insertMidGameCharacter(existingCombat, combatJoin, true)
  assert.deepEqual(
    combatRoster.map((c) => c.id),
    ["thalbern", "goblin", "branka", "lyra"]
  )
  // Current combatant Thalbern is NOT preempted.
  assert.equal(spotlightActor({ mode: "combat", characters: combatRoster })?.id, "thalbern")

  // Mid-exploration join: rolls normal initiative, immediately eligible to act in Open Spotlight.
  const existingExploration: TurnCharacter[] = [
    { id: "thalbern", name: "Thalbern", type: "pc", userId: "host", initiative: 10, hasReplied: false, isComplete: false, position: { x: 0, y: 0 } } as TurnCharacter,
  ]
  const explorationJoin = buildMidGameJoinCharacter({
    sheet: newcomerSheet,
    userId: "g2",
    encounterLevel: 1,
    turn: { mode: "exploration", characters: existingExploration },
    floor,
    rollD20Fn: () => 14,
  })
  assert.deepEqual(explorationJoin.position, { x: 5, y: 0 })
  assert.equal(explorationJoin.isComplete, false)
  const explorationRoster = insertMidGameCharacter(existingExploration, explorationJoin, false)
  assert.equal(Boolean(canActInTurn({ mode: "exploration", characters: explorationRoster as never[] }, "lyra", "open")), true)

  // When all floor spots are occupied, safeMidGameEntryPosition finds collision-free standing room beside the party.
  const crowded = [
    { type: "pc" as const, position: { x: 0, y: 0 } },
    { type: "pc" as const, position: { x: 5, y: 0 } },
    { type: "pc" as const, position: { x: 0, y: 5 } },
  ]
  const fallbackPos = safeMidGameEntryPosition(crowded, floor)
  assert.ok(fallbackPos)
  for (const occ of crowded) {
    assert.ok(Math.hypot(fallbackPos.x - occ.position.x, fallbackPos.y - occ.position.y) >= 3)
  }
})
