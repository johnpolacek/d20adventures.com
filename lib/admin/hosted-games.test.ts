import assert from "node:assert/strict"
import { test } from "node:test"
import type { Id } from "@/convex/_generated/dataModel"
import {
  type AdminAdventureRow,
  type AdminHostJobRollup,
  applyGamesFilters,
  buildAdventureFacets,
  enrichAdminGames,
  filterOutAdminGames,
  isPlayedGame,
} from "./hosted-games"

const NOW = 1_750_000_000_000

function makeRow(id: string, overrides: Partial<AdminAdventureRow> = {}): AdminAdventureRow {
  return {
    _id: id as Id<"adventures">,
    _creationTime: NOW - 60_000,
    planId: "covert-cargo",
    settingId: "realm-of-myr",
    ownerId: "user_player",
    playerIds: ["user_player"],
    players: [{ userId: "user_player", characterId: "hero_1" }],
    status: "active",
    startedAt: NOW - 60_000,
    title: "Covert Cargo",
    createdAt: NOW - 60_000,
    updatedAt: NOW - 60_000,
    rounds: 1,
    hasPlayerReply: false,
    lastPlayedAt: NOW - 60_000,
    ...overrides,
  }
}

function withHost(userId = "user_player", seenAt = NOW - 30_000): AdminAdventureRow["host"] {
  return {
    userId,
    deviceId: "dev_1" as Id<"devices">,
    seenAt,
  }
}

test("filterOutAdminGames hides games owned or hosted by admins", () => {
  const hidden = new Set(["user_admin"])
  const rows = [
    makeRow("a1", { ownerId: "user_admin" }),
    makeRow("a2", { ownerId: "user_guest", host: withHost("user_admin") }),
    makeRow("a3", { ownerId: "user_player", host: withHost("user_player") }),
  ]
  const visible = filterOutAdminGames(rows, hidden)
  assert.deepEqual(
    visible.map((r) => r._id),
    ["a3"]
  )
})

test("isPlayedGame distinguishes lobbies and unopened round-1 tables from real play", () => {
  assert.equal(isPlayedGame(makeRow("lobby", { rounds: 0, status: "waitingForPlayers", host: withHost() }), false), false)
  assert.equal(isPlayedGame(makeRow("idle_r1", { rounds: 1, hasPlayerReply: false, host: withHost() }), false), false)
  assert.equal(isPlayedGame(makeRow("live_r1", { rounds: 1, hasPlayerReply: false, host: withHost() }), true), true)
  assert.equal(isPlayedGame(makeRow("replied_r1", { rounds: 1, hasPlayerReply: true, host: withHost() }), false), true)
  assert.equal(isPlayedGame(makeRow("multi_round", { rounds: 4, hasPlayerReply: false, host: withHost() }), false), true)
  assert.equal(isPlayedGame(makeRow("done", { rounds: 1, hasPlayerReply: false, status: "completed", host: withHost() }), false), true)
  assert.equal(isPlayedGame(makeRow("legacy_r1", { rounds: 1, hasPlayerReply: undefined, host: withHost() }), false), true)
})

test("applyGamesFilters defaults to played hosted games, pins online hosts, and sorts by last activity", () => {
  const rows = [
    // New browser demo created 10s ago — must not crowd out hosted games
    makeRow("demo_new", {
      planId: "the-midnight-summons",
      title: "The Midnight Summons",
      createdAt: NOW - 10_000,
      lastPlayedAt: NOW - 10_000,
      rounds: 3,
      hasPlayerReply: true,
    }),
    // Older hosted campaign played 2m ago (offline)
    makeRow("cargo_active", {
      planId: "covert-cargo",
      createdAt: NOW - 86_400_000 * 5,
      lastPlayedAt: NOW - 120_000,
      rounds: 9,
      hasPlayerReply: true,
      host: withHost("user_a", NOW - 3_600_000),
    }),
    // Hosted Kordavos game currently online even though last turn was 20m ago
    makeRow("kordavos_online", {
      planId: "welcome-to-kordavos",
      title: "Welcome to Kordavos",
      createdAt: NOW - 86_400_000 * 2,
      lastPlayedAt: NOW - 1_200_000,
      rounds: 5,
      hasPlayerReply: true,
      host: withHost("user_b", NOW - 15_000),
    }),
    // Hosted lobby with 0 rounds — excluded from hosted-played, included in hosted-all
    makeRow("cargo_lobby", {
      planId: "covert-cargo",
      status: "waitingForPlayers",
      rounds: 0,
      hasPlayerReply: false,
      createdAt: NOW - 5_000,
      lastPlayedAt: NOW - 5_000,
      host: withHost("user_c", NOW - 3_600_000),
    }),
  ]

  const presenceMap = new Map<string, number>([["kordavos_online", NOW - 15_000]])
  const jobsMap = new Map<string, AdminHostJobRollup>([
    [
      "cargo_active",
      {
        adventureId: "cargo_active",
        total: 12,
        failed: 2,
        running: 0,
        queued: 0,
        lastJobAt: NOW - 120_000,
        lastFailedAt: NOW - 300_000,
        lastFailedKind: "reply",
        lastError: "CLI timed out",
      },
    ],
  ])

  const enriched = enrichAdminGames(rows, { presenceMap, jobsMap, now: NOW })

  const hostedPlayed = applyGamesFilters(enriched, { view: "hosted-played" })
  assert.deepEqual(
    hostedPlayed.map((g) => g.adventure._id),
    ["kordavos_online", "cargo_active"]
  )

  const hostedAll = applyGamesFilters(enriched, { view: "hosted-all" })
  assert.deepEqual(
    hostedAll.map((g) => g.adventure._id),
    ["kordavos_online", "cargo_lobby", "cargo_active"]
  )

  const onlyCargo = applyGamesFilters(enriched, { view: "hosted-played", plan: "covert-cargo" })
  assert.deepEqual(
    onlyCargo.map((g) => g.adventure._id),
    ["cargo_active"]
  )

  const onlyErrors = applyGamesFilters(enriched, { view: "hosted-played", status: "errors" })
  assert.deepEqual(
    onlyErrors.map((g) => g.adventure._id),
    ["cargo_active"]
  )

  const demo = applyGamesFilters(enriched, { view: "demo" })
  assert.deepEqual(
    demo.map((g) => g.adventure._id),
    ["demo_new"]
  )
})

test("buildAdventureFacets aggregates dynamic future adventures cleanly", () => {
  const rows = [
    makeRow("g1", { planId: "welcome-to-kordavos", rounds: 6, hasPlayerReply: true, status: "completed", host: withHost() }),
    makeRow("g2", { planId: "welcome-to-kordavos", rounds: 3, hasPlayerReply: true, host: withHost() }),
    makeRow("g3", { planId: "future-citadel-of-ash", rounds: 4, hasPlayerReply: true, host: withHost() }),
  ]
  const enriched = enrichAdminGames(rows, { presenceMap: new Map(), jobsMap: new Map(), now: NOW })
  const facets = buildAdventureFacets(enriched)

  assert.equal(facets.length, 2)
  assert.equal(facets[0].planId, "welcome-to-kordavos")
  assert.equal(facets[0].title, "Welcome to Kordavos")
  assert.equal(facets[0].played, 2)
  assert.equal(facets[0].completed, 1)
  assert.equal(facets[1].planId, "future-citadel-of-ash")
  assert.equal(facets[1].title, "Future Citadel of Ash")
})
