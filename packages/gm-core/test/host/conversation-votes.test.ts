import assert from "node:assert/strict"
import { test } from "node:test"
import {
  activeConversationTarget,
  applyVote,
  clearVoteByVoter,
  clearVotesForSpeaker,
  type ConversationVote,
  filterVotesForViewer,
  hasActivePublicExchange,
  isHeroConversationPrivate,
  MAX_VOTE_NUDGE_LENGTH,
  publicSuggestionsForViewer,
  validateVote,
} from "../../src/host/conversation-votes"
import {
  type AdventureLike,
  type HostedJobLike,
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

const npc = (id: string, name: string, extra: Record<string, unknown> = {}): TurnCharacterLike =>
  ({
    id,
    name,
    type: "npc",
    isComplete: false,
    hasReplied: false,
    ...extra,
  }) as TurnCharacterLike

const publicConversationTurn = (): TurnLike => ({
  _id: "turn-1",
  characters: [
    pc("branka", "Branka Stoneveil", "guest-a"),
    pc("milos", "Milos Radan", "guest-b"),
    pc("companion", "Kestrel", "host-1", { controlledBy: "ai" }),
    npc("silas", "Silas"),
    npc("garlan", "Garlan Ironfist"),
  ],
  story: [
    { kind: "narration", by: { step: "intro" }, text: "The dockyard tavern hums." },
    { kind: "reply", by: { step: "reply", character: "branka" }, character: "branka", text: "I ask Silas about the iron seal." },
    { kind: "line", by: { step: "reply", character: "branka" }, speaker: "branka", to: "silas", text: "Who stamped these manifests?" },
    { kind: "line", by: { step: "npc", character: "silas", for: "branka" }, speaker: "silas", to: "branka", text: "Half the wardens use iron now." },
  ],
})

test("vote lifecycle: cast, update/change, withdraw, and clear when speaker replies", () => {
  const adventure = hostedAdventure()
  const turn = publicConversationTurn()

  // Guest B (Milos) casts a stance + nudge vote on Branka's public conversation
  const first = validateVote(adventure, turn, "guest-b", {
    speakerId: "branka",
    stance: "press",
    nudge: "  Ask about\nthe iron seal  ",
    suggestionIndex: 1,
    suggestionLabel: "Press Silas on the manifest",
  })
  assert.equal(first.ok, true)
  if (!first.ok) return
  assert.equal(first.vote.speakerId, "branka")
  assert.equal(first.vote.voterUserId, "guest-b")
  assert.equal(first.vote.voterHeroId, "milos")
  assert.equal(first.vote.stance, "press")
  assert.equal(first.vote.nudge, "Ask about the iron seal")
  assert.equal(first.vote.suggestionIndex, 1)
  assert.equal(first.vote.suggestionLabel, "Press Silas on the manifest")

  let votes: ConversationVote[] = applyVote([], { ...first.vote, updatedAt: 100 })
  assert.equal(votes.length, 1)

  // Guest B changes their vote on Branka -> replaces prior vote instead of duplicating
  const changed = validateVote(adventure, turn, "guest-b", {
    speakerId: "branka",
    stance: "caution",
    nudge: "Don't mention the key",
  })
  assert.equal(changed.ok, true)
  if (!changed.ok) return
  votes = applyVote(votes, { ...changed.vote, updatedAt: 200 })
  assert.equal(votes.length, 1)
  assert.equal(votes[0].stance, "caution")
  assert.equal(votes[0].nudge, "Don't mention the key")
  assert.equal(votes[0].suggestionIndex, undefined)

  // A second seated player (seated host) also votes on Branka
  const seatedHostAdventure = hostedAdventure({
    players: [
      { userId: "host-1", characterId: "characters/host-1/lyra.json" },
      { userId: "guest-a", characterId: "characters/guest-a/branka.json" },
      { userId: "guest-b", characterId: "characters/guest-b/milos.json" },
    ],
  })
  const turnWithHostHero: TurnLike = {
    ...turn,
    characters: [...turn.characters!, pc("lyra", "Lyra", "host-1")],
  }
  const hostVote = validateVote(seatedHostAdventure, turnWithHostHero, "host-1", {
    speakerId: "branka",
    stance: "back-up",
  })
  assert.equal(hostVote.ok, true)
  if (!hostVote.ok) return
  votes = applyVote(votes, { ...hostVote.vote, updatedAt: 250 })
  assert.equal(votes.length, 2)

  // Another vote targeting Milos stays untouched when Branka's votes clear
  const brankaOnMilos = validateVote(seatedHostAdventure, turnWithHostHero, "guest-a", {
    speakerId: "milos",
    stance: "step-in",
  })
  assert.equal(brankaOnMilos.ok, true)
  if (!brankaOnMilos.ok) return
  votes = applyVote(votes, { ...brankaOnMilos.vote, updatedAt: 260 })
  assert.equal(votes.length, 3)

  // Guest B withdraws their vote on Branka
  votes = clearVoteByVoter(votes, "branka", "guest-b")
  assert.equal(votes.length, 2)
  assert.equal(votes.some((v) => v.speakerId === "branka" && v.voterUserId === "guest-b"), false)

  // Branka submits her reply -> every remaining vote on Branka clears automatically, Milos's stays
  votes = clearVotesForSpeaker(votes, "branka")
  assert.equal(votes.length, 1)
  assert.equal(votes[0].speakerId, "milos")
})

test("rejects votes on private conversations and hidden solo openings", () => {
  const adventure = hostedAdventure()
  const privateTurn: TurnLike = {
    _id: "turn-2",
    characters: [
      pc("branka", "Branka Stoneveil", "guest-a"),
      pc("milos", "Milos Radan", "guest-b"),
      npc("silas", "Silas"),
    ],
    story: [
      { kind: "narration", by: { step: "intro" }, text: "Rain drums on the hull." },
      { kind: "action", by: { step: "reply", character: "branka" }, actor: "branka", target: "silas", private: true, text: "Branka ducks behind the barrels with Silas." },
      { kind: "line", by: { step: "npc", character: "silas", for: "branka" }, speaker: "silas", to: "branka", private: true, text: "Keep this between us." },
    ],
  }

  assert.equal(isHeroConversationPrivate(privateTurn, "branka"), true)
  assert.equal(hasActivePublicExchange(privateTurn, "branka"), false)
  assert.equal(activeConversationTarget(privateTurn, "branka"), null)

  const res = validateVote(adventure, privateTurn, "guest-b", {
    speakerId: "branka",
    stance: "press",
  })
  assert.equal(res.ok, false)
  if (!res.ok) assert.match(res.error, /private/i)

  // Covert Cargo style hidden hero with no public beat is also treated as private
  const hiddenTurn: TurnLike = {
    _id: "turn-3",
    characters: [
      pc("branka", "Branka Stoneveil", "guest-a", { conditions: [{ id: "hidden" }] }),
      pc("milos", "Milos Radan", "guest-b"),
    ],
    story: [{ kind: "narration", by: { step: "intro" }, text: "A quiet ship at anchor." }],
  }
  assert.equal(isHeroConversationPrivate(hiddenTurn, "branka"), true)
  const hiddenRes = validateVote(adventure, hiddenTurn, "guest-b", {
    speakerId: "branka",
    stance: "caution",
  })
  assert.equal(hiddenRes.ok, false)
  if (!hiddenRes.ok) assert.match(hiddenRes.error, /private/i)
})

test("rejects votes from observing hosts, non-seated users, self-votes, AI/NPC targets, and bad payloads", () => {
  const adventure = hostedAdventure() // host-1 is observing (`hostWatches`)
  const turn = publicConversationTurn()

  // Observing host watches without voting
  const observerRes = validateVote(adventure, turn, "host-1", { speakerId: "branka", stance: "back-up" })
  assert.equal(observerRes.ok, false)
  if (!observerRes.ok) assert.match(observerRes.error, /observing/i)

  // Non-seated / unjoined user cannot vote
  const strangerRes = validateVote(adventure, turn, "outsider-9", { speakerId: "branka", stance: "back-up" })
  assert.equal(strangerRes.ok, false)
  if (!strangerRes.ok) assert.match(strangerRes.error, /seated/i)

  // Cannot vote on your own hero's conversation
  const selfRes = validateVote(adventure, turn, "guest-a", { speakerId: "branka", stance: "back-up" })
  assert.equal(selfRes.ok, false)
  if (!selfRes.ok) assert.match(selfRes.error, /own hero/i)

  // Cannot vote on an AI companion or an NPC
  const aiRes = validateVote(adventure, turn, "guest-b", { speakerId: "companion", stance: "back-up" })
  assert.equal(aiRes.ok, false)
  const npcRes = validateVote(adventure, turn, "guest-b", { speakerId: "silas", stance: "back-up" })
  assert.equal(npcRes.ok, false)

  // Empty vote (no stance, no nudge, no chip) rejected
  const emptyRes = validateVote(adventure, turn, "guest-b", { speakerId: "branka", nudge: "   " })
  assert.equal(emptyRes.ok, false)

  // Invalid stance rejected
  const badStance = validateVote(adventure, turn, "guest-b", { speakerId: "branka", stance: "attack" })
  assert.equal(badStance.ok, false)

  // Over-length nudge (> 80 chars) rejected
  const longNudge = validateVote(adventure, turn, "guest-b", {
    speakerId: "branka",
    nudge: "x".repeat(MAX_VOTE_NUDGE_LENGTH + 1),
  })
  assert.equal(longNudge.ok, false)

  // Exact 80-char nudge accepted
  const maxNudge = validateVote(adventure, turn, "guest-b", {
    speakerId: "branka",
    nudge: "x".repeat(MAX_VOTE_NUDGE_LENGTH),
  })
  assert.equal(maxNudge.ok, true)

  // Invalid suggestionIndex rejected
  const badChip = validateVote(adventure, turn, "guest-b", { speakerId: "branka", suggestionIndex: -1 })
  assert.equal(badChip.ok, false)
  const badChipFloat = validateVote(adventure, turn, "guest-b", { speakerId: "branka", suggestionIndex: 1.5 })
  assert.equal(badChipFloat.ok, false)
})

test("activeConversationTarget and hasActivePublicExchange identify living NPC partner and ignore dead/fled/private", () => {
  const turn = publicConversationTurn()
  assert.deepEqual(activeConversationTarget(turn, "branka"), { id: "silas", kind: "npc", label: "Silas" })
  assert.equal(hasActivePublicExchange(turn, "branka"), true)
  // Milos hasn't acted yet in this turn
  assert.equal(activeConversationTarget(turn, "milos"), null)
  assert.equal(hasActivePublicExchange(turn, "milos"), false)

  // Fallback to a queued public job targeting an NPC
  const jobs: HostedJobLike[] = [
    {
      _id: "j-1",
      turnId: "turn-1",
      kind: "reply",
      status: "running",
      characterId: "milos",
      target: { kind: "npc", id: "garlan", label: "Garlan Ironfist" },
    },
  ]
  assert.deepEqual(activeConversationTarget(turn, "milos", jobs), { id: "garlan", kind: "npc", label: "Garlan Ironfist" })
  assert.equal(hasActivePublicExchange(turn, "milos", jobs), true)

  // Private job does NOT count as a public exchange
  const privateJobs: HostedJobLike[] = [
    {
      _id: "j-2",
      turnId: "turn-1",
      kind: "reply",
      status: "running",
      characterId: "milos",
      private: true,
      target: { kind: "npc", id: "garlan", label: "Garlan Ironfist" },
    },
  ]
  assert.equal(activeConversationTarget(turn, "milos", privateJobs), null)
  assert.equal(hasActivePublicExchange(turn, "milos", privateJobs), false)

  // Dead or fled NPC is ignored as Step In target
  const fledTurn: TurnLike = {
    ...turn,
    characters: turn.characters!.map((c) => (c.id === "silas" ? { ...c, fled: true } : c)),
  }
  assert.equal(activeConversationTarget(fledTurn, "branka"), null)
  assert.equal(hasActivePublicExchange(fledTurn, "branka"), true) // still had public prose beat
})

test("filterVotesForViewer hides votes if speaker enters a private scene while preserving observer and speaker access", () => {
  const adventure = hostedAdventure({
    playerIds: ["host-1", "guest-a", "guest-b", "guest-c"],
    players: [
      { userId: "guest-a", characterId: "branka" },
      { userId: "guest-b", characterId: "milos" },
      { userId: "guest-c", characterId: "orla" },
    ],
  })
  const turn: TurnLike = {
    _id: "turn-4",
    characters: [
      pc("branka", "Branka", "guest-a"),
      pc("milos", "Milos", "guest-b"),
      pc("orla", "Orla", "guest-c"),
      npc("silas", "Silas"),
    ],
    story: [
      { kind: "line", by: { step: "reply", character: "branka" }, speaker: "branka", to: "silas", private: true, text: "Secret deal." },
      { kind: "line", by: { step: "reply", character: "milos" }, speaker: "milos", to: "silas", text: "Public greeting." },
    ],
  }
  const votes: ConversationVote[] = [
    { speakerId: "branka", voterUserId: "guest-b", voterHeroId: "milos", stance: "caution", updatedAt: 10 },
    { speakerId: "milos", voterUserId: "guest-c", voterHeroId: "orla", stance: "back-up", updatedAt: 20 },
  ]

  // Guest C (Orla) does NOT see votes targeting Branka once Branka's conversation is private
  const orlaVotes = filterVotesForViewer(votes, viewerScope(adventure, turn, "guest-c"), turn)
  assert.equal(orlaVotes.length, 1)
  assert.equal(orlaVotes[0].speakerId, "milos")

  // Branka still sees votes on herself, and observing host sees all
  const brankaVotes = filterVotesForViewer(votes, viewerScope(adventure, turn, "guest-a"), turn)
  assert.equal(brankaVotes.length, 2)
  const hostVotes = filterVotesForViewer(votes, viewerScope(adventure, turn, "host-1"), turn)
  assert.equal(hostVotes.length, 2)
})

test("publicSuggestionsForViewer shares public speaker chips while strictly guarding private scenes and hidden private knowledge", () => {
  const turn = publicConversationTurn()
  const jobs: HostedJobLike[] = [
    {
      _id: "s-branka",
      turnId: "turn-1",
      kind: "suggest",
      status: "done",
      characterId: "characters/guest-a/branka.json",
      suggestions: [
        { label: "Press Silas", text: "I press Silas about the manifest." },
        { label: "Offer silver", text: "I slide a silver coin across the bar." },
      ],
    },
    {
      _id: "s-milos",
      turnId: "turn-1",
      kind: "suggest",
      status: "done",
      characterId: "milos",
      suggestions: [{ label: "Check the dock", text: "I check the dock crates." }],
    },
  ]

  // Public speaker with no hidden knowledge -> Guest B (Milos) sees Branka's chips for voting
  const advPublic = hostedAdventure({
    knowledge: [{ id: "k-shared", fact: "The harbor bell tolled.", knownBy: ["branka", "milos"] }],
  })
  const milosPublic = publicSuggestionsForViewer(advPublic, turn, jobs, viewerScope(advPublic, turn, "guest-b"))
  assert.equal(milosPublic.branka?.length, 2)
  assert.equal(milosPublic.milos?.length, 1)

  // Speaker holds private knowledge hidden from Milos -> Branka's suggestions are NOT leaked to Milos
  const advPrivateFact = hostedAdventure({
    knowledge: [{ id: "k-secret", fact: "Branka stole the cipher key.", knownBy: ["branka"] }],
  })
  const milosSecret = publicSuggestionsForViewer(advPrivateFact, turn, jobs, viewerScope(advPrivateFact, turn, "guest-b"))
  assert.equal(milosSecret.branka, undefined)
  assert.equal(milosSecret.milos?.length, 1)

  // Observing host and Branka herself still see Branka's suggestions
  const brankaOwn = publicSuggestionsForViewer(advPrivateFact, turn, jobs, viewerScope(advPrivateFact, turn, "guest-a"))
  assert.equal(brankaOwn.branka?.length, 2)
  const hostView = publicSuggestionsForViewer(advPrivateFact, turn, jobs, viewerScope(advPrivateFact, turn, "host-1"))
  assert.equal(hostView.branka?.length, 2)

  // Private conversation -> never exposed to Milos even with zero private knowledge
  const privTurn: TurnLike = {
    ...turn,
    story: [
      ...turn.story!,
      { kind: "line", by: { step: "npc", character: "silas", for: "branka" }, speaker: "silas", to: "branka", private: true, text: "Whispered truth." },
    ],
  }
  const milosPriv = publicSuggestionsForViewer(advPublic, privTurn, jobs, viewerScope(advPublic, privTurn, "guest-b"))
  assert.equal(milosPriv.branka, undefined)
})
