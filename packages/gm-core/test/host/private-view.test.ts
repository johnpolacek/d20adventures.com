import assert from "node:assert/strict"
import { test } from "node:test"
import {
  type AdventureLike,
  beatPrivateTo,
  filterJobsForViewer,
  filterKnowledgeForViewer,
  filterStoryForViewer,
  filterTableForViewer,
  filterTurnForViewer,
  type HostedJobLike,
  privateAudienceLabel,
  type StoryBeatLike,
  type TurnCharacterLike,
  type TurnLike,
  viewerScope,
} from "../../src/host/private-view"

const hostedAdventure = (overrides: Partial<AdventureLike> = {}): AdventureLike => ({
  ownerId: "host-1",
  playerIds: ["host-1", "guest-a", "guest-b"],
  host: { userId: "host-1", open: 2 },
  players: [
    { userId: "guest-a", characterId: "characters/guest-a/branka.json" },
    { userId: "guest-b", characterId: "characters/guest-b/milos.json" },
  ],
  ...overrides,
})

const pc = (id: string, name: string, userId: string, extra: Partial<TurnCharacterLike> = {}): TurnCharacterLike => ({
  id,
  name,
  type: "pc",
  userId,
  isComplete: false,
  hasReplied: false,
  ...extra,
})

const npc = (id: string, name: string): TurnCharacterLike => ({
  id,
  name,
  type: "npc",
  isComplete: false,
  hasReplied: false,
})

test("two concurrent private conversations in parallel exploration stay isolated per player and visible with labels to observing host", () => {
  const adventure = hostedAdventure()
  const turn: TurnLike = {
    _id: "turn-1",
    characters: [
      pc("branka", "Branka Stoneveil", "guest-a"),
      pc("milos", "Milos Radan", "guest-b"),
      npc("silas", "Silas"),
      npc("garlan", "Garlan Ironfist"),
    ],
    story: [
      { kind: "narration", by: { step: "intro" }, text: "Lanterns sway across the crowded market square." },
      // Concurrent private conversation 1: Branka <-> Silas
      { kind: "reply", by: { step: "reply", character: "branka" }, character: "branka", text: "I pull Silas aside and ask about the Blackthorn seal." },
      { kind: "action", by: { step: "reply", character: "branka" }, actor: "branka", target: "silas", private: true, text: "Branka steps into the alley with Silas." },
      { kind: "line", by: { step: "reply", character: "branka" }, speaker: "branka", to: "silas", private: true, text: "Did the Blackthorn family pay for the relic?" },
      { kind: "roll", by: { step: "roll", character: "branka" }, character: "branka", name: "Branka Stoneveil", check: "Persuasion", natural: 15, modifier: 2, total: 17, dc: 14, success: true },
      { kind: "line", by: { step: "roll", character: "branka" }, speaker: "silas", to: "branka", private: true, text: "Lower your voice. Yes, in black wax." },
      { kind: "line", by: { step: "npc", character: "silas", for: "branka" }, speaker: "silas", to: "branka", private: true, text: "Meet me at the stern at midnight." },
      // Concurrent private conversation 2: Milos <-> Garlan
      { kind: "reply", by: { step: "reply", character: "milos" }, character: "milos", text: "I whisper to Garlan about the counterfeit ledger." },
      { kind: "action", by: { step: "reply", character: "milos" }, actor: "milos", target: "garlan", private: true, text: "Milos leans over Garlan's forge." },
      { kind: "line", by: { step: "reply", character: "milos" }, speaker: "milos", to: "garlan", private: true, text: "Have you seen forged customs stamps on the dock?" },
      { kind: "line", by: { step: "npc", character: "garlan", for: "milos" }, speaker: "garlan", to: "milos", private: true, text: "Two crates came in before dawn with false ink." },
      // Public beat anyone sees
      { kind: "narration", by: { step: "round" }, text: "A watch bell rings from the harbor tower." },
    ],
  }

  // Guest A (Branka): sees public + Branka <-> Silas ONLY
  const viewA = filterTableForViewer({ adventure, turn }, "guest-a")
  assert.equal(viewA.viewer.observer, false)
  const storyA = viewA.turn!.story!
  assert.ok(storyA.some((b) => b.text?.includes("crowded market square")))
  assert.ok(storyA.some((b) => b.kind === "reply" && b.character === "branka"))
  assert.ok(storyA.some((b) => b.text?.includes("black wax")))
  assert.ok(storyA.some((b) => b.kind === "roll" && b.character === "branka"))
  assert.ok(storyA.some((b) => b.text?.includes("stern at midnight")))
  assert.ok(storyA.some((b) => b.text?.includes("watch bell rings")))
  assert.equal(storyA.some((b) => b.text?.includes("Garlan") || b.text?.includes("counterfeit") || b.text?.includes("false ink")), false)

  // Guest B (Milos): sees public + Milos <-> Garlan ONLY
  const viewB = filterTableForViewer({ adventure, turn }, "guest-b")
  assert.equal(viewB.viewer.observer, false)
  const storyB = viewB.turn!.story!
  assert.ok(storyB.some((b) => b.text?.includes("crowded market square")))
  assert.ok(storyB.some((b) => b.kind === "reply" && b.character === "milos"))
  assert.ok(storyB.some((b) => b.text?.includes("false ink")))
  assert.ok(storyB.some((b) => b.text?.includes("watch bell rings")))
  assert.equal(storyB.some((b) => b.text?.includes("Silas") || b.text?.includes("Blackthorn") || b.text?.includes("black wax")), false)
  assert.equal(storyB.some((b) => b.kind === "roll" && b.character === "branka"), false)

  // Observing host (`hostWatches`): sees ALL public + BOTH private conversations with private flags intact
  const viewHost = filterTableForViewer({ adventure, turn }, "host-1")
  assert.equal(viewHost.viewer.observer, true)
  assert.equal(viewHost.turn!.story!.length, turn.story!.length)

  const names = { branka: "Branka Stoneveil", milos: "Milos Radan", silas: "Silas", garlan: "Garlan Ironfist" }
  assert.equal(privateAudienceLabel([turn.story![2], turn.story![3]], names), "Private · Branka Stoneveil & Silas")
  assert.equal(privateAudienceLabel([turn.story![8], turn.story![9]], names), "Private · Milos Radan & Garlan Ironfist")
  assert.equal(privateAudienceLabel([turn.story![0]], names), undefined)
})

test("solo-opening private scenes (Covert Cargo style) show only to each hero's player and to the observing host", () => {
  const adventure = hostedAdventure({
    playerIds: ["host-1", "u-lyra", "u-poppen", "u-thalbern"],
    players: [
      { userId: "u-lyra", characterId: "lyra" },
      { userId: "u-poppen", characterId: "poppen" },
      { userId: "u-thalbern", characterId: "thalbern" },
    ],
  })
  const turn: TurnLike = {
    _id: "turn-cargo",
    characters: [
      pc("lyra", "Lyra", "u-lyra"),
      pc("poppen", "Poppen Quickfoot", "u-poppen", { conditions: [{ id: "hidden" }] }),
      pc("thalbern", "Thalbern", "u-thalbern", { conditions: [{ id: "hidden" }] }),
      npc("aelar", "Aelar Moonglimmer"),
      npc("silas", "Silas"),
    ],
    story: [
      { kind: "narration", by: { step: "intro" }, text: "A river boat bound for Kordavos lies moored at a hidden pier on the Mordava." },
      { kind: "action", by: { step: "intro" }, actor: "lyra", private: true, text: "Lyra stands before the crate. Her task: confirm the Valkaran artifact is genuine." },
      { kind: "action", by: { step: "intro" }, actor: "poppen", private: true, text: "Poppen Quickfoot hides in the brush above the bank. This could be the score that makes his name." },
      { kind: "action", by: { step: "intro" }, actor: "thalbern", private: true, text: "Below the stern, Thalbern kneels in a thicket. The druid Wollandora sent him after stolen relics." },
      { kind: "line", by: { step: "intro" }, speaker: "aelar", to: "silas", text: "You have the arrangement?" },
    ],
  }

  const lyraStory = filterTableForViewer({ adventure, turn }, "u-lyra").turn!.story!
  assert.equal(lyraStory.length, 3)
  assert.ok(lyraStory.some((b) => b.text?.includes("confirm the Valkaran artifact")))
  assert.equal(lyraStory.some((b) => b.text?.includes("Poppen") || b.text?.includes("Thalbern")), false)

  const poppenStory = filterTableForViewer({ adventure, turn }, "u-poppen").turn!.story!
  assert.equal(poppenStory.length, 3)
  assert.ok(poppenStory.some((b) => b.text?.includes("brush above the bank")))
  assert.equal(poppenStory.some((b) => b.text?.includes("Lyra") || b.text?.includes("Thalbern")), false)

  const thalbernStory = filterTableForViewer({ adventure, turn }, "u-thalbern").turn!.story!
  assert.equal(thalbernStory.length, 3)
  assert.ok(thalbernStory.some((b) => b.text?.includes("Wollandora")))
  assert.equal(thalbernStory.some((b) => b.text?.includes("Lyra") || b.text?.includes("Poppen")), false)

  // Observing host sees all 5 beats and gets single-character private badges
  const hostView = filterTableForViewer({ adventure, turn }, "host-1")
  assert.equal(hostView.viewer.observer, true)
  assert.equal(hostView.turn!.story!.length, 5)
  assert.equal(privateAudienceLabel([turn.story![3]], { thalbern: "Thalbern" }), "Private · Thalbern")
})

test("seated host vs. observing host (hostWatches) with AI companions", () => {
  const turn: TurnLike = {
    _id: "turn-2",
    characters: [
      pc("lyra", "Lyra", "host-1"),
      pc("poppen", "Poppen", "guest-1"),
      pc("branka", "Branka", "host-1", { controlledBy: "ai" }),
    ],
    story: [
      { kind: "narration", by: { step: "intro" }, text: "Rain drums on the tavern roof." },
      { kind: "action", by: { step: "intro" }, actor: "lyra", private: true, text: "Lyra notices a cipher on the ledger." },
      { kind: "action", by: { step: "intro" }, actor: "poppen", private: true, text: "Poppen slips a skeleton key into his sleeve." },
    ],
  }

  // Seated host playing Lyra: NOT an observer, cannot see Poppen's private beat!
  const seatedHostAdv = hostedAdventure({
    players: [
      { userId: "host-1", characterId: "characters/host-1/lyra.json" },
      { userId: "host-1", characterId: "characters/host-1/branka.json", controlledBy: "ai" },
      { userId: "guest-1", characterId: "characters/guest-1/poppen.json" },
    ],
  })
  const seatedHostView = filterTableForViewer({ adventure: seatedHostAdv, turn }, "host-1")
  assert.equal(seatedHostView.viewer.observer, false)
  assert.ok(seatedHostView.viewer.mine.has("lyra"))
  assert.equal(seatedHostView.viewer.mine.has("branka"), false)
  assert.equal(seatedHostView.turn!.story!.some((b) => b.text?.includes("cipher")), true)
  assert.equal(seatedHostView.turn!.story!.some((b) => b.text?.includes("skeleton key")), false)

  // Observing host with ONLY an AI companion (no human seat): IS an observer, sees everything!
  const watchingHostAdv = hostedAdventure({
    players: [
      { userId: "host-1", characterId: "characters/host-1/branka.json", controlledBy: "ai" },
      { userId: "guest-1", characterId: "characters/guest-1/poppen.json" },
      { userId: "guest-2", characterId: "characters/guest-2/lyra.json" },
    ],
  })
  const watchingTurn: TurnLike = {
    ...turn,
    characters: [
      pc("lyra", "Lyra", "guest-2"),
      pc("poppen", "Poppen", "guest-1"),
      pc("branka", "Branka", "host-1", { controlledBy: "ai" }),
    ],
  }
  const watchingHostView = filterTableForViewer({ adventure: watchingHostAdv, turn: watchingTurn }, "host-1")
  assert.equal(watchingHostView.viewer.observer, true)
  assert.equal(watchingHostView.viewer.mine.size, 0)
  assert.equal(watchingHostView.turn!.story!.length, 3)

  // Unseated/departed guest: NOT an observer, sees public beats only
  const departedView = filterTableForViewer({ adventure: watchingHostAdv, turn: watchingTurn }, "departed-guest")
  assert.equal(departedView.viewer.observer, false)
  assert.equal(departedView.turn!.story!.length, 1)
  assert.equal(departedView.turn!.story![0].text, "Rain drums on the tavern roof.")
})

test("secondary leak surfaces: narrative rebuild, adventure.knowledge filtering, private pending rolls, hidden moves, and in-flight jobs", () => {
  const adventure = hostedAdventure({
    players: [
      { userId: "guest-a", characterId: "characters/guest-a/thalbern.json" },
      { userId: "guest-b", characterId: "characters/guest-b/lyra.json" },
    ],
    knowledge: [
      { id: "public-festival", text: "The Harvest Festival begins at sundown." },
      { id: "public-empty", text: "The Mordava flows south.", knownBy: [] },
      { id: "thalbern-secret", text: "Thalbern spotted a second boat behind the reeds.", knownBy: ["thalbern"] },
      { id: "shared-clue", text: "The crate hums with Valkaran magic.", knownBy: ["lyra", "silas"] },
      { id: "npc-secret", text: "Silas plans to flee before dawn.", knownBy: ["silas", "reinhard"] },
    ],
  })

  const turn: TurnLike = {
    _id: "turn-9",
    narrative:
      "Mist hangs over the hidden pier.\n\nThalbern creeps deeper into the reeds unseen.\n\nLyra examines the wax seal on the crate.",
    characters: [
      pc("thalbern", "Thalbern", "guest-a", {
        conditions: [{ id: "hidden" }],
        rollRequired: {
          check: { skill: "stealth" },
          rollType: "Hide (Stealth)",
          difficulty: 15,
          modifier: 6,
          mode: "normal",
        },
      }),
      pc("lyra", "Lyra", "guest-b", {
        rollRequired: {
          attack: { weapon: "quarterstaff", target: "reinhard" },
          rollType: "Quarterstaff",
          difficulty: 14,
          modifier: 3,
          mode: "normal",
        },
      }),
      npc("reinhard", "Reinhard"),
      npc("silas", "Silas"),
    ],
    story: [
      { kind: "narration", by: { step: "intro" }, text: "Mist hangs over the hidden pier." },
      { kind: "reply", by: { step: "reply", character: "thalbern" }, character: "thalbern", text: "I sneak closer to the stern." },
      { kind: "action", by: { step: "reply", character: "thalbern" }, actor: "thalbern", private: true, text: "Thalbern creeps deeper into the reeds unseen." },
      { kind: "move", by: { step: "reply", character: "thalbern" }, character: "thalbern" },
      { kind: "action", by: { step: "reply", character: "lyra" }, actor: "lyra", text: "Lyra examines the wax seal on the crate." },
    ],
  }

  const jobs: HostedJobLike[] = [
    // Private in-flight action by hidden Thalbern (must NOT leak to Lyra!)
    { _id: "j-priv-reply", turnId: "turn-9", kind: "reply", characterId: "thalbern", status: "running", text: "I sneak toward the cabin", progress: "Thalbern is sneaking…" },
    { _id: "j-priv-roll", turnId: "turn-9", kind: "roll", characterId: "thalbern", status: "queued" },
    // Other player's suggest job (must NEVER leak!)
    { _id: "j-suggest-a", turnId: "turn-9", kind: "suggest", characterId: "thalbern", status: "done", suggestions: [{ label: "Shoot Silas", text: "Loose an arrow from the reeds." }] },
    // Public action by Lyra (kept for Thalbern's lane-queueing UI, but raw text/progress scrubbed)
    { _id: "j-pub-lyra", turnId: "turn-9", kind: "reply", characterId: "lyra", target: { id: "silas", kind: "npc", label: "Silas" }, status: "running", text: "I confront Silas openly", progress: "Lyra is speaking…" },
    // Shared table jobs
    { _id: "j-continue", turnId: "turn-9", kind: "continue", status: "done" },
    { _id: "j-paint", kind: "paint", characterId: "characters/guest-a/thalbern.json", status: "running", progress: "Painting portrait…" },
  ]

  // Lyra's view (guest-b)
  const lyraView = filterTableForViewer({ adventure, turn, jobs }, "guest-b")
  // 1. Narrative rebuilt without Thalbern's private line
  assert.ok(lyraView.turn!.narrative!.includes("Mist hangs over the hidden pier."))
  assert.ok(lyraView.turn!.narrative!.includes("Lyra examines the wax seal on the crate."))
  assert.equal(lyraView.turn!.narrative!.includes("reeds"), false)
  // 2. Hidden-step move beat scrubbed for Lyra
  assert.equal(lyraView.turn!.story!.some((b) => b.kind === "move" && b.character === "thalbern"), false)
  // 3. Thalbern's covert Stealth rollRequired scrubbed for Lyra, while keeping isComplete: false
  const thalbernForLyra = lyraView.turn!.characters!.find((c) => c.id === "thalbern")!
  assert.equal(thalbernForLyra.rollRequired, undefined)
  assert.equal(thalbernForLyra.isComplete, false)
  // Lyra keeps her own rollRequired
  assert.ok(lyraView.turn!.characters!.find((c) => c.id === "lyra")!.rollRequired)
  // 4. Knowledge filtered to public + Lyra's facts
  const lyraFactIds = lyraView.adventure.knowledge!.map((f) => f.id)
  assert.deepEqual(lyraFactIds, ["public-festival", "public-empty", "shared-clue"])
  // 5. Thalbern's private jobs and suggest job hidden from Lyra; Lyra's own job + continue + paint kept
  const lyraJobIds = lyraView.jobs!.map((j) => j._id)
  assert.deepEqual(lyraJobIds, ["j-pub-lyra", "j-continue", "j-paint"])
  assert.equal(lyraView.jobs![0].text, "I confront Silas openly")

  // Thalbern's view (guest-a)
  const thalbernView = filterTableForViewer({ adventure, turn, jobs }, "guest-a")
  assert.ok(thalbernView.turn!.narrative!.includes("Thalbern creeps deeper into the reeds unseen."))
  assert.ok(thalbernView.turn!.characters!.find((c) => c.id === "thalbern")!.rollRequired)
  // Lyra's PUBLIC combat attack roll stays visible to Thalbern
  assert.ok(thalbernView.turn!.characters!.find((c) => c.id === "lyra")!.rollRequired)
  // Thalbern's knowledge includes public + thalbern-secret, NOT shared-clue or npc-secret
  assert.deepEqual(
    thalbernView.adventure.knowledge!.map((f) => f.id),
    ["public-festival", "public-empty", "thalbern-secret"]
  )
  // Lyra's public job is kept for lane-queueing UI, but raw text/progress are scrubbed!
  const lyraJobForThalbern = thalbernView.jobs!.find((j) => j._id === "j-pub-lyra")!
  assert.equal(lyraJobForThalbern.target?.id, "silas")
  assert.equal(lyraJobForThalbern.text, undefined)
  assert.equal(lyraJobForThalbern.progress, undefined)

  // Observing host sees ALL knowledge, ALL jobs (including raw text/progress), ALL rolls, and full narrative
  const hostView = filterTableForViewer({ adventure, turn, jobs }, "host-1")
  assert.equal(hostView.adventure.knowledge!.length, 5)
  assert.equal(hostView.jobs!.length, jobs.length)
  assert.ok(hostView.turn!.characters!.find((c) => c.id === "thalbern")!.rollRequired)
  assert.equal(hostView.turn!.narrative, turn.narrative)
})

test("successful stealth roll stays hidden while blown stealth (public reveal) is shown to other players", () => {
  const adventure = hostedAdventure({
    players: [
      { userId: "guest-a", characterId: "thalbern" },
      { userId: "guest-b", characterId: "lyra" },
    ],
  })
  const stealthSucceeded: TurnLike = {
    _id: "t-ok",
    characters: [pc("thalbern", "Thalbern", "guest-a"), pc("lyra", "Lyra", "guest-b")],
    story: [
      { kind: "roll", by: { step: "roll", character: "thalbern" }, character: "thalbern", name: "Thalbern", check: "Stealth", natural: 18, modifier: 5, total: 23, dc: 14, success: true },
      { kind: "action", by: { step: "roll", character: "thalbern" }, actor: "thalbern", private: true, text: "Thalbern vanishes deeper into the reeds." },
      { kind: "move", by: { step: "roll", character: "thalbern" }, character: "thalbern" },
    ],
  }
  const lyraHidden = filterTurnForViewer(stealthSucceeded, viewerScope(adventure, stealthSucceeded, "guest-b"))!
  assert.equal(lyraHidden.story!.length, 0)

  const stealthFailed: TurnLike = {
    _id: "t-blown",
    characters: [pc("thalbern", "Thalbern", "guest-a"), pc("lyra", "Lyra", "guest-b")],
    story: [
      { kind: "roll", by: { step: "roll", character: "thalbern" }, character: "thalbern", name: "Thalbern", check: "Stealth", natural: 2, modifier: 5, total: 7, dc: 14, success: false },
      { kind: "action", by: { step: "roll", character: "thalbern" }, actor: "thalbern", text: "A dry twig snaps beneath Thalbern's boot, drawing every eye to the bank." },
      { kind: "move", by: { step: "roll", character: "thalbern" }, character: "thalbern" },
    ],
  }
  const lyraRevealed = filterTurnForViewer(stealthFailed, viewerScope(adventure, stealthFailed, "guest-b"))!
  assert.equal(lyraRevealed.story!.length, 3)
})

test("non-hosted site games: solo player owning all heroes sees all their private scenes; multi-player site game filters per player", () => {
  const story: StoryBeatLike[] = [
    { kind: "narration", by: { step: "intro" }, text: "The tavern doors close." },
    { kind: "action", by: { step: "intro" }, actor: "hero-a", private: true, text: "Hero A spots a hidden latch." },
    { kind: "action", by: { step: "intro" }, actor: "hero-b", private: true, text: "Hero B recognizes the bartender." },
  ]
  const soloAdv: AdventureLike = {
    ownerId: "solo-user",
    playerIds: ["solo-user"],
    players: [
      { userId: "solo-user", characterId: "hero-a" },
      { userId: "solo-user", characterId: "hero-b" },
    ],
  }
  const soloTurn: TurnLike = {
    characters: [pc("hero-a", "Hero A", "solo-user"), pc("hero-b", "Hero B", "solo-user")],
    story,
  }
  const soloView = filterTableForViewer({ adventure: soloAdv, turn: soloTurn }, "solo-user")
  assert.equal(soloView.turn!.story!.length, 3)

  const multiSiteAdv: AdventureLike = {
    ownerId: "user-a",
    playerIds: ["user-a", "user-b"],
    players: [
      { userId: "user-a", characterId: "hero-a" },
      { userId: "user-b", characterId: "hero-b" },
    ],
  }
  const multiSiteTurn: TurnLike = {
    characters: [pc("hero-a", "Hero A", "user-a"), pc("hero-b", "Hero B", "user-b")],
    story,
  }
  const viewUserA = filterTableForViewer({ adventure: multiSiteAdv, turn: multiSiteTurn }, "user-a")
  assert.equal(viewUserA.turn!.story!.length, 2)
  assert.ok(viewUserA.turn!.story!.some((b) => b.text?.includes("hidden latch")))
  assert.equal(viewUserA.turn!.story!.some((b) => b.text?.includes("bartender")), false)
})

test("beatPrivateTo and privateAudienceLabel format 1, 2, and 3+ participants cleanly", () => {
  assert.deepEqual(
    beatPrivateTo({ kind: "action", by: { step: "intro" }, actor: "lyra", private: true, text: "x" }),
    ["lyra"]
  )
  assert.deepEqual(
    beatPrivateTo({ kind: "line", by: { step: "reply" }, speaker: "branka", to: "silas", private: true, text: "x" }),
    ["branka", "silas"]
  )
  assert.equal(beatPrivateTo({ kind: "line", by: { step: "reply" }, speaker: "branka", to: "silas", text: "x" }), undefined)

  const names = { a: "Lyra", b: "Silas", c: "Thalbern" }
  assert.equal(
    privateAudienceLabel(
      [
        { kind: "action", by: { step: "reply" }, actor: "a", target: "b", private: true, text: "x" },
        { kind: "line", by: { step: "reply" }, speaker: "b", to: "c", private: true, text: "y" },
      ],
      names
    ),
    "Private · Lyra, Silas & Thalbern"
  )
  // Fallback capitalization when name is missing
  assert.equal(
    privateAudienceLabel([{ kind: "action", by: { step: "intro" }, actor: "garlan-ironfist", private: true, text: "x" }], {}),
    "Private · Garlan Ironfist"
  )
})

test("filterStoryForViewer, filterKnowledgeForViewer, and filterJobsForViewer preserve immutability and omit absent optional fields", () => {
  const viewer = viewerScope(hostedAdventure(), null, "guest-a")
  const rawTurn: TurnLike = {
    _id: "t-clean",
    characters: [pc("branka", "Branka", "guest-a")],
    story: [{ kind: "narration", by: { step: "intro" }, text: "Clear skies." }],
  }
  const filtered = filterTurnForViewer(rawTurn, viewer)!
  assert.equal("narrative" in filtered, false)
  assert.deepEqual(filterStoryForViewer(rawTurn.story!, viewer), rawTurn.story)
  assert.equal(filterKnowledgeForViewer(undefined, viewer), undefined)
  assert.deepEqual(filterJobsForViewer([], viewer, rawTurn), [])
})

test("explicit observer option gives an unseated admin full unfiltered visibility without claiming any hero", () => {
  const adventure = hostedAdventure({
    knowledge: [
      { id: "k-pub", text: "The bell tower struck midnight." },
      { id: "k-priv", text: "Silas hid the Blackthorn seal.", knownBy: ["branka"] },
    ],
  })
  const turn: TurnLike = {
    _id: "t-admin",
    characters: [pc("branka", "Branka", "guest-a"), npc("silas", "Silas")],
    story: [
      { kind: "reply", by: { step: "reply", character: "branka" }, character: "branka", text: "I ask Silas privately." },
      { kind: "line", by: { step: "reply", character: "branka" }, speaker: "silas", to: "branka", private: true, text: "Take the black wax key." },
    ],
  }
  const jobs: HostedJobLike[] = [{ _id: "j-1", kind: "reply", characterId: "branka", private: true, text: "secret" }]

  // Without observer option, a non-player user has observer: false and private beats/knowledge/jobs scrubbed.
  const outsider = filterTableForViewer({ adventure, turn, jobs }, "admin-user")
  assert.equal(outsider.viewer.observer, false)
  assert.equal(outsider.viewer.mine.size, 0)
  assert.equal(outsider.turn!.story!.length, 0)
  assert.equal(outsider.adventure.knowledge!.length, 1)
  assert.equal(outsider.jobs!.length, 0)

  // With `{ observer: true }`, an admin observer sees the entire turn, knowledge, and jobs with no controlled hero.
  const admin = filterTableForViewer({ adventure, turn, jobs }, "admin-user", { observer: true })
  assert.equal(admin.viewer.observer, true)
  assert.equal(admin.viewer.mine.size, 0)
  assert.equal(admin.turn!.story!.length, 2)
  assert.equal(admin.adventure.knowledge!.length, 2)
  assert.equal(admin.jobs!.length, 1)
})

test("private roll outcome beat on an NPC always remains visible to the hero who rolled it", () => {
  const insightBeat: StoryBeatLike = {
    kind: "action",
    by: { step: "roll", character: "cassia-verane" },
    actor: "loric-windrider",
    private: true,
    text: "Loric's eyes flick nervously down the pier to Warehouse 14.",
  }
  assert.deepEqual(beatPrivateTo(insightBeat), ["loric-windrider", "cassia-verane"])
})

test("what the judge has settled in a scene stays with the game, but for whoever watches it all", () => {
  const adventure = { ownerId: "host", playerIds: ["host", "guest"], players: [{ userId: "guest", characterId: "lyra" }] }
  const turn = { characters: [{ id: "lyra", type: "pc", userId: "guest" }], story: [], judged: { watcherNoticed: "yes" } }
  assert.ok(!("judged" in filterTurnForViewer(turn as never, viewerScope(adventure as never, turn as never, "guest"))!))
  assert.ok("judged" in filterTurnForViewer(turn as never, viewerScope(adventure as never, turn as never, "guest", { observer: true }))!)
})
