import assert from "node:assert/strict"
import { readdirSync, readFileSync, writeFileSync } from "node:fs"
import { resolve } from "node:path"
import { createGmCore, type GmPorts, type Store } from "@d20/gm-core"
import { assertPlayerCharacterControl } from "@d20/gm-core/access"
import { autoChoices } from "@d20/gm-core/sheet/milestone"
import { buildNextTurnFromProgression } from "@d20/gm-core/services/advance-turn-builder-service"
import { createAdvanceTurnFinalizationService } from "@d20/gm-core/services/advance-turn-finalization-service"
import { handleSkipPassNpcTurn } from "@d20/gm-core/services/npc-turn-branch-service"
import { npcEarlierTurns, waitsUnaddressed } from "@d20/gm-core/services/npc-turn-service"
import { createRollRequirementService } from "@d20/gm-core/services/roll-requirement-service"
import type { StoryBeat } from "@d20/gm-core/story/beats"
import type { TurnCharacter } from "@d20/gm-core/types/adventure"
import { cleanStory } from "@d20/gm-core/story/clean"
import { ledgerNote } from "@d20/gm-core/story/knowledge"
import { castLimitsNote, npcLimits, npcLimitsNote } from "@d20/gm-core/story/limits"
import { storyRules } from "@d20/gm-core/story/prompt"
import { waitsOnAnswer } from "@d20/gm-core/story/turn"
import { buildAdventurePlanViewFromArtifacts } from "@d20/gm-core/wiki-adventures/plan-view"
import { gmNotesWithRules, premiseNote } from "@d20/gm-core/wiki-adventures/player-safety"
import { assembleGameplayContextPacket, buildWikiEncounterProgressionPrompt, firstHitRound, paceNote, roundNote, scenePace, sceneRound } from "@d20/gm-core/wiki-adventures/runtime-context"
import { build } from "esbuild"
import { isExportDeclaration, isIdentifier, isImportDeclaration, isStringLiteral, type Node } from "typescript/unstable/ast"
import { API } from "typescript/unstable/sync"
import { z } from "zod"
import { addAiCompanion, commitGearAndPack, commitWikiTurnAdvance, createAdventureWithFirstTurn, deleteAdventureCascade, joinAdventure, patchAdventure, submitReply } from "../convex/adventure"
import { claimJob, queueJob, removeGuest, repaint } from "../convex/hosting"
import { claimTurnAudioGeneration, failTurnAudio, finalizeTurnAudio } from "../convex/turnAudio"
import { answerReaction, createTurn as createTurnMinimal, mergeTurn, patchAdventure as patchAdventureMinimal } from "../convex/turns"
import { compileAdventureSourceTree } from "../lib/wiki-adventures/compiler"
import { getLocalWikiAdventureDefinition, loadLocalWikiAdventureRuntime, readLocalWikiAdventureSourceFiles } from "../lib/wiki-adventures/local-runtime"

// Recorded from the production services at 7ff0b2d, and again for story beats on 2026-10-14. No model calls.
const fixture = JSON.parse(readFileSync("scripts/gm-core-fixtures/turn.json", "utf8"))
const characterFixture = JSON.parse(readFileSync("scripts/gm-core-fixtures/character.json", "utf8"))
// GM_FIXTURE_UPDATE=1 records the prompts, schemas and state the code produces now over the recorded model answers,
// after a prompt or content change made on purpose. Read the fixtures' diff before committing it.
const UPDATE = process.env.GM_FIXTURE_UPDATE === "1"
const save = (path: string, value: unknown) => writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`)
const runtime = loadLocalWikiAdventureRuntime("realm-of-myr", "welcome-to-kordavos")
const clone = <T>(value: T): T => structuredClone(value)
const unavailable = () => {
  throw new Error("Unexpected host call")
}
const json = (value: unknown) => JSON.parse(JSON.stringify(value))

function memoryGame() {
  const adventure = { ...clone(fixture.finalState[0]), currentTurnId: "turn-1", currentEncounterId: fixture.initialState.encounterId }
  const records = new Map<string, any>([
    [adventure._id, adventure],
    ["turn-1", clone(fixture.initialState)],
  ])
  const writes: string[] = []
  const narrations: string[] = []
  const db = {
    get: async (id: string) => clone(records.get(id) ?? null),
    patch: async (id: string, patch: any) => Object.assign(records.get(id), clone(patch)),
    delete: async (id: string) => {
      records.delete(id)
    },
    insert: async (table: string, value: any) => {
      assert.equal(table, "turns")
      const id = `turn-${value.order}`
      assert.ok(!records.has(id), "duplicate turn")
      records.set(id, { _id: id, ...clone(value) })
      return id
    },
    query: (table: string) => {
      if (table === "conversationVotes") {
        const voteQuery = {
          withIndex: () => voteQuery,
          collect: async () => [] as Array<{ _id: string }>,
          first: async () => null,
        }
        return voteQuery
      }
      assert.equal(table, "turns")
      let adventureId: string, order: number
      const query = {
        withIndex(name: string, predicate: any) {
          assert.equal(name, "by_adventure_order")
          const range = {
            eq: (key: string, value: string | number) => {
              if (key === "order") order = value as number
              else adventureId = value as string
              return range
            },
          }
          predicate(range)
          return query
        },
        first: async () => clone([...records.values()].find((row) => row.adventureId === adventureId && row.order === order) ?? null),
      }
      return query
    },
  }
  // Exercise the actual Convex handlers. Only the database transport is replaced.
  // Every handler answers only the Next server, which passes the shared secret (convex/serverSecret.ts).
  process.env.STORE_SERVER_SECRET ??= "gm-core-check"
  const handler =
    (mutation: unknown) =>
    (ctx: unknown, args: object): Promise<any> =>
      (mutation as { _handler(ctx: unknown, args: unknown): Promise<any> })._handler(ctx, { ...args, secret: process.env.STORE_SERVER_SECRET })
  const store: Store = {
    getAdventure: ({ adventureId }) => db.get(adventureId),
    getTurn: ({ turnId }) => db.get(turnId),
    getTurns: async ({ adventureId }) => clone([...records.values()].filter((row) => row.adventureId === adventureId)),
    getTurnByOrder: async ({ adventureId, order }) => clone([...records.values()].find((row) => row.adventureId === adventureId && row.order === order) ?? null),
    submitReply: async (args) => {
      writes.push("adventure:submitReply")
      return handler(submitReply)({ db }, args)
    },
    updateTurn: async ({ turnId, patch }) => {
      writes.push("turns:updateTurn")
      return db.patch(turnId, patch)
    },
    mergeTurn: async (args) => {
      writes.push("turns:mergeTurn")
      return handler(mergeTurn)({ db }, args)
    },
    answerReaction: async (args) => {
      writes.push("turns:answerReaction")
      return handler(answerReaction)({ db }, args)
    },
    commitGear: async (args) => {
      writes.push("adventure:commitGearAndPack")
      return handler(commitGearAndPack)({ db }, args)
    },
    commitWikiTurnAdvance: async (args) => {
      writes.push("adventure:commitWikiTurnAdvance")
      return handler(commitWikiTurnAdvance)({ db }, args)
    },
    keepHero: async () => null,
    createTurn: unavailable,
    patchAdventure: unavailable,
    createAdventureWithFirstTurn: unavailable,
  }
  const ports: GmPorts = {
    store,
    identity: async () => "fixture-player",
    sleep: async () => {},
    narration: {
      afterTurn: (id) => {
        narrations.push(id)
      },
    },
    content: {
      isWikiAdventure: () => true,
      loadWikiRuntime: async () => runtime,
      loadPlan: async () => buildAdventurePlanViewFromArtifacts(runtime.artifacts),
      loadLegacyPlan: unavailable,
      spatialContext: async () => undefined,
    },
    llm: { generateObject: unavailable, generateText: unavailable },
  }
  return { records, writes, narrations, ports }
}

async function replayTurn() {
  const game = memoryGame()
  let index = 0
  const inference = async (args: { prompt: string; schema?: z.ZodTypeAny }) => {
    const expected = fixture.calls[index++]
    assert.ok(expected, "unexpected extra model call")
    if (UPDATE) Object.assign(expected, { prompt: args.prompt, schema: args.schema ? z.toJSONSchema(args.schema) : undefined })
    assert.equal(args.prompt, expected.prompt, `prompt ${index} changed`)
    assert.deepEqual(args.schema ? z.toJSONSchema(args.schema) : undefined, expected.schema, `schema ${index} changed`)
    return args.schema ? { object: args.schema.parse(JSON.parse(expected.response)) } : { text: expected.response }
  }
  game.ports.llm = { generateObject: inference as GmPorts["llm"]["generateObject"], generateText: inference as GmPorts["llm"]["generateText"] }
  const core = createGmCore(game.ports)
  const initial = fixture.initialState
  const player = { ...initial.characters[0], controlledBy: "human" }
  const beats = await core.writeReply({ character: player, playerInput: fixture.playerInput, turn: initial })
  const reply = await core.processTurnReply({ turnId: "turn-1", characterId: player.id, originalPlayerInput: fixture.playerInput, story: beats })
  assert.ok(reply.rollRequired)
  await core.resolvePlayerRollResult({ turnId: "turn-1", characterId: player.id, result: 20 })
  assert.ok(game.records.get("turn-1").characters.every((actor: any) => actor.isComplete))
  await core.advanceTurn({ turnId: "turn-1", settingId: "realm-of-myr", adventurePlanId: "welcome-to-kordavos" })
  assert.equal(index, 7)
  if (UPDATE) fixture.writes = game.writes
  assert.deepEqual(game.writes, fixture.writes)
  assert.deepEqual(game.narrations, ["turn-1", "turn-1", "turn-2"])
  // The old spike stored a subset of commit fields. Compare every recorded field,
  // plus the durable patch now written by the real commit handler.
  for (const expected of fixture.finalState) {
    const actual = game.records.get(expected._id)
    for (const key of Object.keys(expected)) {
      if (key === "updatedAt") continue
      if (UPDATE) expected[key] = json(actual[key])
      assert.deepEqual(json(actual[key]), expected[key], `${expected._id}.${key}`)
    }
  }
  if (UPDATE) save("scripts/gm-core-fixtures/turn.json", fixture)
  assert.ok(game.records.get("turn-2").adventurePatch)
  assert.equal((await core.advanceTurn({ turnId: "turn-1", settingId: "realm-of-myr", adventurePlanId: "welcome-to-kordavos" })).status, "already_advanced")
  assert.equal(index, 7, "duplicate advance must not call the model")
  await assert.rejects(
    game.ports.store.commitWikiTurnAdvance({
      adventureId: "fixture-adventure",
      expectedCurrentTurnId: "turn-1",
      expectedCurrentEncounterId: initial.encounterId,
      nextEncounterId: "the-harvest-festival",
      title: "",
      story: [],
      characters: [],
      order: 3,
    }),
    /Stale turn advance/
  )
  // The Convex commit merges each round's facts into the adventure's: one told again gains its new knowers.
  for (const [order, knownBy] of [
    [3, ["thalbern", "garlan-ironfist"]],
    [4, ["milos-radan"]],
  ] as const) {
    const adventure = game.records.get("fixture-adventure")
    await game.ports.store.commitWikiTurnAdvance({
      adventureId: "fixture-adventure",
      expectedCurrentTurnId: adventure.currentTurnId,
      expectedCurrentEncounterId: adventure.currentEncounterId,
      nextEncounterId: adventure.currentEncounterId,
      title: "",
      story: [],
      characters: [],
      order,
      knowledge: [{ id: "r2-private-1", text: "River goods came through at first light.", knownBy: [...knownBy] }],
    })
  }
  assert.deepEqual(game.records.get("fixture-adventure").knowledge, [{ id: "r2-private-1", text: "River goods came through at first light.", knownBy: ["thalbern", "garlan-ironfist", "milos-radan"] }])
}

async function characterPrompts() {
  const game = memoryGame()
  let current: any
  game.ports.llm.generateObject = async (args) => {
    if (UPDATE) Object.assign(current, { prompt: args.prompt, schema: z.toJSONSchema(args.schema) })
    assert.equal(args.prompt, current.prompt, current.name)
    assert.deepEqual(z.toJSONSchema(args.schema), current.schema, current.name)
    return { object: {} as z.infer<typeof args.schema> }
  }
  const core = createGmCore(game.ports)
  for (current of characterFixture.cases) {
    const operation = core[current.name as keyof typeof core] as (args: any) => Promise<{ success: boolean }>
    assert.equal((await operation(current.input)).success, true)
  }
  assert.deepEqual(await core.generateCharacterAction({ prompt: " ", characterType: "pc" }), { success: false, error: "Prompt is required" })
  if (UPDATE) save("scripts/gm-core-fixtures/character.json", characterFixture)
}

async function accessAndInstanceIsolation() {
  const a = memoryGame(),
    b = memoryGame()
  a.ports.identity = async () => "outsider"
  const coreA = createGmCore(a.ports)
  const coreB = createGmCore(b.ports)
  await assert.rejects(
    coreA.processTurnReply({ turnId: "turn-1", characterId: "mira", story: [{ kind: "action", by: { step: "reply", character: "mira" }, actor: "mira", text: "Hello" }] }),
    /Forbidden/
  )
  await assert.rejects(coreB.assertAdventureAccess(null, "fixture-adventure"), /Unauthorized/)
  const turn = b.records.get("turn-1")
  assert.throws(() => assertPlayerCharacterControl("fixture-player", turn, "garlan-ironfist"), /Only player/)
  turn.characters[0].controlledBy = "ai"
  assert.throws(() => assertPlayerCharacterControl("fixture-player", turn, "mira"), /AI companion/)
  b.records.get("fixture-adventure").runType = "practice"
  b.records.get("fixture-adventure").playerIds.push("outsider")
  await assert.rejects(coreB.assertAdventureAccess("outsider", "fixture-adventure"), /Forbidden/)
  assert.deepEqual(a.writes, [])
  assert.deepEqual(b.writes, [])

  // An automatic companion consumes its own model and store, without a human roll.
  const c = memoryGame()
  c.records.get("turn-1").characters[0].controlledBy = "ai"
  const statefulModel = {
    calls: 0,
    async generateText(): Promise<{ text: string }> {
      throw new Error("The AI companion writes beats")
    },
    async generateObject(args: { schema: z.ZodTypeAny }) {
      this.calls++
      // The companion's move as beats, then the roll check.
      if (this.calls === 1) return { object: args.schema.parse({ beats: [{ kind: "action", who: "mira", text: "Mira waits by the gate." }] }) }
      return { object: { check: "none" } as any }
    },
  }
  c.ports.llm = statefulModel
  c.ports.content.isWikiAdventure = function () {
    assert.equal(this, c.ports.content, "content method lost its receiver")
    return true
  }
  c.ports.content.loadWikiRuntime = async function () {
    assert.equal(this, c.ports.content, "content loader lost its receiver")
    return runtime
  }
  await createGmCore(c.ports).processAiPcTurn({ turnId: "turn-1", characterId: "mira", adventure: c.records.get("fixture-adventure") })
  assert.equal(statefulModel.calls, 2)
  assert.equal(c.records.get("turn-1").characters[0].isComplete, true)
  assert.equal(b.records.get("turn-1").characters[0].isComplete, false)

  c.ports.content.loadPlan = async function () {
    assert.equal(this, c.ports.content, "plan loader lost its receiver")
    return buildAdventurePlanViewFromArtifacts(runtime.artifacts)
  }
  c.ports.store.createAdventureWithFirstTurn = async (args) => {
    assert.equal(args.ownerId, "fixture-player", "ownership must come from authenticated identity")
    assert.equal(args.turn.title, "The Front of the Line")
    return { adventureId: "new-adventure", turnId: "new-turn" }
  }
  await createGmCore(c.ports).createAdventureWithFirstTurn({
    planId: "welcome-to-kordavos",
    settingId: "realm-of-myr",
    ownerId: "forged-owner",
    playerIds: ["fixture-player"],
    title: "New game",
    startedAt: 0,
    playerInput: "",
    turn: { encounterId: fixture.initialState.encounterId, story: [], characters: [], order: 1 },
  })

  const d = memoryGame()
  d.ports.llm.generateObject = async () => ({ object: { nextEncounterId: "invented-encounter", beats: [{ kind: "narration", text: "No." }] } as any })
  await assert.rejects(createGmCore(d.ports).advanceTurn({ turnId: "turn-1", settingId: "realm-of-myr", adventurePlanId: "welcome-to-kordavos" }), /transition rejected/i)
  assert.deepEqual(d.writes, [])

  const drift = memoryGame()
  await drift.ports.store.commitWikiTurnAdvance({
    adventureId: "fixture-adventure",
    expectedCurrentTurnId: "turn-1",
    expectedCurrentEncounterId: fixture.initialState.encounterId,
    expectedContentHash: "new-content-hash",
    currentContentVersion: "new-version",
    currentVersionId: "new-version-id",
    nextEncounterId: "the-harvest-festival",
    title: "Festival",
    story: [{ kind: "narration", by: { step: "round" }, text: "The party enters the city." }],
    characters: [],
    order: 2,
    isFinalEncounter: true,
  })
  const completed = drift.records.get("fixture-adventure")
  assert.equal(completed.contentRef.contentHash, "new-content-hash")
  assert.equal(completed.contentRef.contentVersion, "new-version")
  assert.equal(completed.status, "completed")
  assert.equal(typeof completed.endedAt, "number")
}

async function packageBoundary() {
  const sourceRoot = resolve("packages/gm-core/src")
  const api = new API()
  try {
    const snapshot = api.updateSnapshot({ openProject: resolve("packages/gm-core/tsconfig.json") })
    const program = snapshot.getProjects()[0]?.program
    assert.ok(program, "gm-core-check: failed to open packages/gm-core/tsconfig.json")
    const visit = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const path = resolve(dir, entry.name)
        if (entry.isDirectory()) {
          visit(path)
          continue
        }
        if (!path.endsWith(".ts")) continue
        const file = program.getSourceFile(path)
        assert.ok(file, `${path}: not in packages/gm-core/tsconfig.json`)
        function check(node: Node) {
          if ((isImportDeclaration(node) || isExportDeclaration(node)) && node.moduleSpecifier && isStringLiteral(node.moduleSpecifier)) {
            const specifier = node.moduleSpecifier.text
            // The SRD rules data is allowed: it is plain data with no host code, and the rules engine reads it (plans/srd-rules.md).
            const rulesData = specifier === "@d20/srd" || specifier.startsWith("@d20/srd/")
            assert.ok(specifier === "zod" || rulesData || (specifier.startsWith(".") && resolve(dir, specifier).startsWith(`${sourceRoot}/`)), `${path}: forbidden dependency ${specifier}`)
          }
          if (isIdentifier(node)) assert.ok(!["process", "Buffer", "require", "__dirname"].includes(node.text), `${path}: forbidden host global ${node.text}`)
          node.forEachChild(check)
        }
        check(file)
      }
    }
    visit(sourceRoot)
  } finally {
    api.close()
  }
  const bundle = await build({ entryPoints: ["packages/gm-core/src/index.ts"], bundle: true, platform: "browser", format: "esm", write: false, logLevel: "silent" })
  assert.ok(bundle.outputFiles[0].text.includes("createGmCore"))
}

// An adventure's standing rules join every encounter's GM notes, and notes establish scene boundaries.
function adventureRules() {
  assert.match(gmNotesWithRules(undefined, "Notes.") ?? "", /^Notes\.\n\nThese GM notes establish the scene's truth and boundaries\./)
  assert.equal(gmNotesWithRules({}, undefined), undefined)
  assert.equal(gmNotesWithRules({ premise: "  " }, ""), "")
  assert.equal(premiseNote(undefined), "")
  const notes = gmNotesWithRules({ playerDeath: false, premise: "The heroes have never met.\n" }, "Notes.") ?? ""
  assert.match(notes, /^Notes\.\n\nThese GM notes establish[^\n]*\n\nPlayer characters cannot die[^\n]*\n\nADVENTURE PREMISE[^\n]*\nThe heroes have never met\.$/)
  assert.match(gmNotesWithRules({ premise: "The heroes have never met." }, undefined) ?? "", /^ADVENTURE PREMISE/)
}

// An NPC who dies on its own turn is dead in the state. One who acts only when spoken to waits until a hero does. An
// NPC reads its own turns from the scene's earlier rounds. Private chatter does not push recorded facts off the ledger.
function npcTurnRules() {
  const npc = { id: "karim", name: "Karim the Jewel Merchant", type: "npc", behavior: "Shrewd.", waits: true } as any
  const turn = { id: "t", encounterId: "e", title: "", adventureId: "a", story: [], characters: [npc] } as any
  const died = handleSkipPassNpcTurn({ turn, npc, actionResult: { actionSummary: "", beats: [], actionType: "die" }, scene: { cast: [npc], places: [] } as any })
  assert.deepEqual([died.updatedCharacters[0].healthPercent, died.updatedCharacters[0].dead], [0, true])
  const reply = (text: string, to?: string) => ({ kind: "line", by: { step: "reply", character: "milos" }, speaker: "milos", text, ...(to ? { to } : {}) }) as any
  assert.ok(waitsUnaddressed(npc, [reply("Lovely day.")]))
  assert.ok(!waitsUnaddressed(npc, [reply("How much?", "karim")]))
  // Only the beats' ids address them. A name in the words is not read: Rose stays waiting when a hero rises.
  assert.ok(waitsUnaddressed({ ...npc, id: "rose", name: "Rose" }, [reply("Rose to my feet, I did.")]))
  assert.ok(!waitsUnaddressed({ ...npc, waits: undefined }, []))
  const own = { kind: "action", by: { step: "npc", character: "karim" }, actor: "karim", text: "Karim lifts a sapphire." }
  const rows = [
    { order: 1, encounterId: "x", story: [own], characters: [npc] },
    { order: 2, encounterId: "e", story: [reply("Hi."), own], characters: [npc] },
  ]
  assert.equal(npcEarlierTurns(rows, { order: 3, encounterId: "e" }, "karim"), "Karim lifts a sapphire.")
  // Explicit `silent` and `limits` in encounter frontmatter reach NPC turns, round ends, and code-level story cleaning.
  const cast = [
    { id: "loric", name: "Loric Windrider", type: "npc", limits: ["Never sends the party away from the docks."] },
    { id: "silverhand", name: "Silverhand", type: "npc", silent: true as const, behavior: "Watches from behind his man." },
    { id: "rep", name: "Silverhand Representative", type: "npc", behavior: "Bids calmly." },
  ] as any[]
  assert.deepEqual(npcLimits(cast[0]), ["Never sends the party away from the docks."])
  assert.match(npcLimitsNote(cast[0]), /HARD LIMITS FOR LORIC WINDRIDER\./)
  assert.match(npcLimits(cast[1])[0], /Never speaks aloud/)
  assert.deepEqual(npcLimits(cast[2]), [])
  assert.match(castLimitsNote(cast), /\n- Loric Windrider: Never sends the party away from the docks\./)
  assert.match(castLimitsNote(cast), /\n- Silverhand: Never speaks aloud/)
  assert.doesNotMatch(castLimitsNote(cast), /Bids calmly/)
  assert.equal(castLimitsNote([{ ...cast[1], dead: true }]), "")
  // Silent NPCs drop spoken line beats and quoted speech in actions; dead/down NPCs demote lines to unattributed narration.
  const scene = {
    cast: [
      { id: "silverhand", name: "Silverhand", type: "npc", gender: "male", silent: true },
      { id: "thaddeus", name: "Thaddeus", type: "npc", down: true },
    ],
  }
  assert.match(storyRules(scene), /silverhand: Silverhand \(he, silent, no lines\)/)
  assert.deepEqual(cleanStory([{ kind: "line", who: "silverhand", text: "Leave now." }], scene, { step: "round" }), [])
  assert.deepEqual(
    cleanStory([{ kind: "action", who: "silverhand", text: 'Silverhand narrows his eyes. "Back off."' }], scene, { step: "npc", character: "silverhand" }),
    [{ kind: "action", by: { step: "npc", character: "silverhand" }, actor: "silverhand", text: "Silverhand narrows his eyes." }]
  )
  assert.deepEqual(cleanStory([{ kind: "line", who: "thaddeus", text: "Guards!" }], scene, { step: "round" }), [
    { kind: "narration", by: { step: "round" }, text: '"Guards!"' },
  ])
  // Compiler preserves encounter-level `silent` and `limits` on npcRefs.
  assert.equal(runtime.artifacts.encounters["a-relic-of-old-valkara"].npcRefs.find((ref) => ref.id === "silverhand")?.silent, true)
  assert.deepEqual(runtime.artifacts.encounters["arrival-at-the-docks"].npcRefs.find((ref) => ref.id === "loric-windrider")?.limits, [
    "Never sends the party away from the docks or toward the Lower Districts.",
    "Never volunteers the river delivery details after a failed Persuasion or Intimidation check — a failed check keeps him tight-lipped until another hero succeeds, pays coin, or invokes Elara.",
  ])
  const facts = [{ id: "clue", text: "The key is below.", knownBy: ["milos"] }, ...Array.from({ length: 30 }, (_, i) => ({ id: `r${i}-private-1`, text: `Chatter ${i}.`, knownBy: ["milos"] }))]
  const ledger = ledgerNote(facts, { milos: "Milos" })
  assert.match(ledger, /The key is below\./)
  assert.match(ledger, /Chatter 29\./)
  assert.doesNotMatch(ledger, /Chatter 0\./)
}

// An NPC's roll requirement is told not to roll against an outcome the notes fix. A hero's is not.
async function npcFixedOutcome() {
  const prompts: string[] = []
  let answer: unknown = { check: "none" }
  const generateObject = async (args: { prompt: string }) => {
    prompts.push(args.prompt)
    return { object: answer }
  }
  const { getRollRequirementForAction, readAction } = createRollRequirementService({ llm: { generateObject } } as any)
  assert.equal(await getRollRequirementForAction("Mara lifts the scroll case.", { name: "Mara", type: "npc" } as any), null)
  await getRollRequirementForAction("Mira lifts a purse.", { name: "Mira", type: "pc" } as any)
  assert.match(prompts[0], /This character is an NPC\. [^\n]*choose no roll for the NPC[^\n]*adjudicate it normally by 5e rules/)
  assert.doesNotMatch(prompts[1], /This character is an NPC/)
  // The model picks from the menu, the engine fills in the numbers. Thalbern: Dex 17 (+3), proficient in Stealth (+2).
  answer = { check: "stealth", difficulty: "medium" }
  const thalbern = JSON.parse(readFileSync("content/settings/realm-of-myr/adventures/the-midnight-summons/characters/thalbern.json", "utf8"))
  const { rollType, difficulty, modifier, mode } = (await getRollRequirementForAction("Thalbern slips past the guard.", thalbern)) ?? {}
  assert.deepEqual({ rollType, difficulty, modifier, mode }, { rollType: "Stealth", difficulty: 15, modifier: 5, mode: "normal" })
  // A roll's harm comes off the ladder as dice: heavy is 2d6. One on someone not here, or with no size and no printed dice, is dropped.
  const poison = { on: "failure", target: "thalbern", kind: "damage", type: "poison" }
  answer = {
    check: "constitution-save",
    difficulty: "medium",
    harm: [
      { ...poison, size: "heavy" },
      { ...poison, target: "owlbear", size: "heavy" },
      { ...poison, dice: "a lot" },
    ],
  }
  const save = await getRollRequirementForAction("Thalbern drinks from the well.", thalbern, { present: [thalbern] })
  assert.deepEqual(save && "stakes" in save ? save.stakes : undefined, [{ ...poison, dice: "2d6" }])
  // An attack that names no target lands on the only one here, and one named by name is taken for its id. With two
  // to choose from it lands on the one the Bonus Action is aimed at, or the only one the words name. With none of
  // those, nothing is rolled. The site's model once left an Owlbear's target out.
  const owlbear = { id: "owlbear", name: "Owlbear", type: "npc", statBlock: "owlbear", hitPoints: 59 }
  const wolf = { id: "wolf", name: "Wolf", type: "npc", statBlock: "wolf", hitPoints: 11 }
  const hero = { ...thalbern, type: "pc", hitPoints: 11 }
  answer = { check: "attack" }
  const rend = await getRollRequirementForAction("The owlbear charges at Thalbern.", owlbear as any, { present: [owlbear, hero] })
  assert.deepEqual(rend && "attack" in rend ? [rend.attack, rend.difficulty, rend.modifier] : undefined, [{ weapon: "rend", target: "thalbern" }, 15, 7])
  answer = { check: "attack", weapon: "Longbow", target: "Owlbear" }
  const shot = await getRollRequirementForAction("Thalbern shoots the owlbear.", hero, { present: [owlbear, wolf, hero] })
  assert.deepEqual(shot && "attack" in shot ? shot.attack : undefined, { weapon: "longbow", target: "owlbear" })
  answer = { check: "attack", weapon: "longbow" }
  await assert.rejects(getRollRequirementForAction("Thalbern shoots.", hero, { present: [owlbear, wolf, hero] }), /who is not here to attack/)
  const worded = await getRollRequirementForAction("Thalbern shoots the wolf.", hero, { present: [owlbear, wolf, hero] })
  assert.deepEqual(worded && "attack" in worded ? worded.attack : undefined, { weapon: "longbow", target: "wolf" })
  await assert.rejects(getRollRequirementForAction("Thalbern shoots the wolf, then the owlbear.", hero, { present: [owlbear, wolf, hero] }), /who is not here to attack/)
  answer = { check: "attack", weapon: "longbow", bonus: "hunters-mark", bonusTarget: "owlbear" }
  const marked = await getRollRequirementForAction("Thalbern marks his quarry and shoots.", hero, { present: [owlbear, wolf, hero] })
  assert.deepEqual(marked && "attack" in marked ? marked.attack : undefined, { weapon: "longbow", target: "owlbear" })
  // A rest is read off the menu for a hero, and is no NPC's to take.
  answer = { check: "short-rest" }
  assert.deepEqual(await readAction("Thalbern sits an hour and binds his cuts.", hero, { present: [hero] }), { roll: null, rest: "short" })
  answer = { check: "long-rest" }
  assert.deepEqual(await readAction("Thalbern sleeps until dawn.", hero, { present: [hero] }), { roll: null, rest: "long" })
  assert.deepEqual(await readAction("The owlbear sleeps.", owlbear as any, { present: [owlbear, hero] }), { roll: null })
  // Space. On a floor the roller moves before they act and the game measures. Thalbern, Speed 30, stands at the
  // origin. The Owlbear is Large, so it is 2.5 feet nearer than its centre, and closing to reach of it stops 7.5 feet
  // from its centre.
  const floor = { solids: [], doors: [], places: [{ id: "gangway", label: "the gangway", at: { x: 0, y: 50 } }], cast: [], party: [], spare: [] }
  const stand = (x: number, y = 0) => ({ position: { x, y } })
  const at = (bearX: number, extra: object[] = []) => ({ floor, present: [{ ...owlbear, ...stand(bearX) }, { ...hero, ...stand(0) }, ...extra] as any })
  const ranger = { ...hero, ...stand(0) }
  // A melee attack on one 45 feet off closes 30 feet and is still 12.5 short: the attack is not made, and the story is told so.
  answer = { check: "attack", weapon: "shortsword", target: "owlbear" }
  assert.deepEqual(await readAction("Thalbern charges the owlbear.", ranger, at(45)), {
    roll: null,
    move: { at: { x: 30, y: 0 }, feet: 30, path: [{ x: 30, y: 0 }] },
    ruling: { name: "Out Of Reach", text: "Thalbern moves 30 feet and is 13 feet from Owlbear, out of reach with Shortsword. The attack is not made." },
  })
  // From 30 feet he walks 22.5 and strikes. The model named no move: the attack closed by itself.
  const charge = await readAction("Thalbern charges the owlbear.", ranger, at(30))
  assert.deepEqual(
    [charge.move, charge.roll && "attack" in charge.roll ? charge.roll.attack : undefined, charge.ruling],
    [{ at: { x: 22.5, y: 0 }, feet: 23, path: [{ x: 22.5, y: 0 }] }, { weapon: "shortsword", target: "owlbear" }, undefined]
  )
  // A Longbow is 150/600: at 200 feet it is long range, with Disadvantage, and no one moves. With a Wolf beside him
  // a shot at 60 feet has Disadvantage too. At 700 feet it is out of range.
  answer = { check: "attack", weapon: "longbow", target: "owlbear" }
  const far = await readAction("Thalbern shoots the owlbear.", ranger, at(200))
  assert.deepEqual([far.move, far.roll?.mode, far.roll?.reasons], [undefined, "disadvantage", ["Long Range"]])
  const pressed = await readAction("Thalbern shoots the owlbear.", ranger, at(60, [{ ...wolf, ...stand(0, 5) }]))
  assert.deepEqual([pressed.roll?.mode, pressed.roll?.reasons], ["disadvantage", ["Enemy Within 5 Feet"]])
  assert.equal((await readAction("Thalbern shoots the owlbear.", ranger, at(700))).ruling?.name, "Out Of Range")
  // A Dagger thrown at one 15 feet off is thrown from where he stands, and a move named is made first.
  answer = { check: "attack", weapon: "dagger", target: "owlbear" }
  assert.equal((await readAction("Thalbern throws his dagger.", ranger, at(15))).move, undefined)
  answer = { check: "attack", weapon: "dagger", target: "owlbear", moveTo: "owlbear" }
  assert.deepEqual((await readAction("Thalbern runs in and stabs.", ranger, at(15))).move, { at: { x: 7.5, y: 0 }, feet: 8, path: [{ x: 7.5, y: 0 }] })
  // A move with no roll: to a place as far as his Speed goes, all the way with Dash, and a step back from the Owlbear.
  answer = { check: "none", moveTo: "gangway" }
  assert.deepEqual(await readAction("Thalbern heads for the gangway.", ranger, at(45)), { roll: null, move: { at: { x: 0, y: 30 }, feet: 30, path: [{ x: 0, y: 30 }] } })
  answer = { check: "dash", moveTo: "gangway" }
  assert.deepEqual(await readAction("Thalbern sprints for the gangway.", ranger, at(45)), { roll: null, action: { action: "dash" }, move: { at: { x: 0, y: 50 }, feet: 50, path: [{ x: 0, y: 50 }], dash: true } })
  answer = { check: "none", moveAway: "owlbear", moveFeet: 10 }
  assert.deepEqual((await readAction("Thalbern backs off.", ranger, at(8))).move, { at: { x: -10, y: 0 }, feet: 10, path: [{ x: -10, y: 0 }] })
  // Hide goes into cover before its Stealth roll, with Invisible at stake. An 8-foot pillar 2 feet across at (10, 0)
  // and the Owlbear at 45: he walks to its far side from the Owlbear, (10 - 1 - 2.5, 0). Out of a fight it is Hide too.
  // The read is told a Hide may name its place.
  answer = { check: "hide" }
  const pillar = { ...floor, solids: [{ kind: "circle" as const, x: 10, y: 0, radius: 1, top: 8 }] }
  const hid = await readAction("Hide", ranger, { ...at(45), floor: pillar })
  assert.deepEqual(
    [hid.move, hid.roll?.rollType, hid.roll && "stakes" in hid.roll ? hid.roll.stakes : undefined],
    [{ at: { x: 6.5, y: 0 }, feet: 7, path: [{ x: 6.5, y: 0 }] }, "Hide (Stealth)", [{ on: "success", target: "thalbern", kind: "condition", condition: "invisible", span: "lasting" }]]
  )
  assert.match(prompts.at(-1) ?? "", /"hide": they get out of sight to strike or slip away unseen, in a fight or out of one/)
  assert.match(prompts.at(-1) ?? "", /A "hide" goes into cover: when the action names a place they hide at, "moveTo" is that place/)
  // A place named that the move reaches is where he hides, cover or not: the gangway, 50 feet off, is past his 30, so
  // he goes behind the pillar.
  answer = { check: "hide", moveTo: "gangway" }
  assert.deepEqual((await readAction("Thalbern hides by the gangway.", ranger, { ...at(45), floor: pillar })).move?.at, { x: 6.5, y: 0 })
  // Cover. A 4-foot crate, 4 feet across, 20 feet along the line and nearer the Owlbear, hides 4 of its 10 feet:
  // none. A 6-foot one hides 6 of 10: half cover, and Armor Class 13 is 15. A wall to the ceiling, 20 feet across, is
  // total cover: no shot. Cover the game master names beside what the floor holds is taken when it is the greater.
  const behind = (top: number | undefined, extra?: object) => {
    const across = top === undefined ? 10 : 2
    const walled = { ...floor, solids: [{ kind: "rect" as const, x: 20, y: 0, halfWidth: 2, halfDepth: across, turn: 0, ...(top === undefined ? {} : { top }) }] }
    answer = { check: "attack", weapon: "longbow", target: "owlbear", ...extra }
    return readAction("Thalbern shoots the owlbear.", ranger, { ...at(30), floor: walled })
  }
  const shotAt = async (top: number | undefined, extra?: object) => {
    const read = await behind(top, extra)
    return [read.roll?.difficulty, read.roll && "attack" in read.roll ? read.roll.attack.cover : undefined, read.ruling?.name]
  }
  assert.deepEqual(await shotAt(4), [13, undefined, undefined])
  assert.deepEqual(await shotAt(6), [15, "half", undefined])
  assert.deepEqual(await shotAt(4, { cover: "three-quarters" }), [18, "three-quarters", undefined])
  assert.deepEqual(await shotAt(undefined), [undefined, undefined, "Total Cover"])
  // A spell on a floor. Ray of Frost reaches 60 feet: at 70 it is not cast, and the story is told so. Behind the
  // 6-foot crate the Owlbear has half cover from it too: Armor Class 13 is 15.
  const caster = { ...JSON.parse(readFileSync("content/settings/realm-of-myr/adventures/covert-cargo/characters/1749159962941.json", "utf8")), type: "pc", hitPoints: 6, position: { x: 0, y: 0 } }
  const aimed = (bearX: number, solids: object[] = []) => ({ floor: { ...floor, solids } as any, present: [{ ...owlbear, ...stand(bearX) }, caster] as any })
  answer = { check: "cast", spell: "ray-of-frost", targets: ["owlbear"] }
  assert.deepEqual(await readAction("Lyra casts Ray of Frost.", caster, aimed(70)), {
    roll: null,
    ruling: { name: "Out Of Range", text: "Lyra Silvanus is 68 feet from Owlbear, out of Ray of Frost's range of 60 feet. The spell is not cast." },
  })
  const frost = await readAction("Lyra casts Ray of Frost.", caster, aimed(30, [{ kind: "rect", x: 20, y: 0, halfWidth: 2, halfDepth: 2, turn: 0, top: 6 }]))
  assert.deepEqual([frost.roll?.difficulty, frost.roll && "cast" in frost.roll ? frost.roll.cast.cover : undefined], [15, { owlbear: "half" }])
  // With no floor nothing is moved or measured, and the game master is not asked where anyone goes.
  answer = { check: "attack", weapon: "shortsword", target: "owlbear" }
  const unplaced = await readAction("Thalbern charges the owlbear.", ranger, { present: [{ ...owlbear, ...stand(45) }, ranger] as any })
  assert.deepEqual([unplaced.move, unplaced.ruling, !!unplaced.roll], [undefined, undefined, true])

  // Casting. Lyra, a Wizard with Intelligence 16: a spell attack is hers to throw, +5 against the Owlbear's Armor Class
  // 13. A spell its target saves against asks for no throw and comes back to be resolved at once, against her DC 13.
  const lyra = { ...JSON.parse(readFileSync("content/settings/realm-of-myr/adventures/covert-cargo/characters/1749159962941.json", "utf8")), type: "pc", hitPoints: 6 }
  const scene = { present: [owlbear, lyra] }
  answer = { check: "cast", spell: "ray-of-frost", targets: ["owlbear"] }
  assert.deepEqual(await readAction("Lyra casts Ray of Frost.", lyra, scene), {
    roll: {
      cast: { spell: "ray-of-frost", targets: ["owlbear"] },
      rollType: "Ray of Frost",
      difficulty: 13,
      modifier: 5,
      modifierParts: [
        { from: "Proficiency", value: 2 },
        { from: "Intelligence", value: 3 },
      ],
      mode: "normal",
    },
  })
  // A spell and a target given by name are taken for their ids.
  answer = { check: "cast", spell: "Charm Person", targets: ["Owlbear"] }
  assert.deepEqual(await readAction("Lyra charms the owlbear.", lyra, scene), {
    roll: null,
    cast: { cast: { spell: "charm-person", targets: ["owlbear"], level: 1 }, rollType: "Charm Person", difficulty: 13, modifier: 0, mode: "normal" },
  })
  // A level 2 slot named that a level 1 Wizard does not have falls to the lowest slot that can pay.
  answer = { check: "cast", spell: "charm-person", targets: ["owlbear"], slot: 2 }
  assert.equal((await readAction("Lyra charms the owlbear with a level 2 slot.", lyra, scene)).cast?.cast.level, 1)
  // With both slots spent she cannot cast it, and a cantrip still goes. A spell that is not hers is not cast.
  // Her pearl is set aside here, so Identify's need of one is seen below.
  const spent = { ...lyra, spellSlots: [2], sheet: { ...lyra.sheet, pack: [] } }
  assert.deepEqual(await readAction("Lyra charms the owlbear.", spent, { present: [owlbear, spent] }), { roll: null })
  answer = { check: "cast", spell: "ray-of-frost" }
  assert.deepEqual((await readAction("Lyra casts Ray of Frost.", spent, { present: [owlbear, spent] })).roll?.rollType, "Ray of Frost")
  answer = { check: "none", spellNamed: "Fireball" }
  // The story is told that she does not know it, so it does not tell a spell cast with nothing coming of it.
  // Her turn is handed back, since nothing was cast.
  assert.deepEqual(await readAction("Lyra casts Fireball.", lyra, scene), { roll: null, ruling: { name: "Not Their Spell", text: "Lyra Silvanus does not know Fireball. The spell is not cast.", revise: true } })
  // Identify is in her book and not prepared: only as a Ritual, which spends nothing. A utility spell names no one.
  answer = { check: "cast", spell: "identify" }
  assert.deepEqual(await readAction("Lyra identifies the ring.", lyra, scene), { roll: null })
  // Identify needs a pearl worth 100+ GP: without one it is not cast, and with one in her pack it is.
  answer = { check: "cast", spell: "identify", ritual: true }
  assert.deepEqual((await readAction("Lyra identifies the ring.", spent, { present: [spent] })).ruling?.name, "Material Component")
  const pearled = { ...spent, sheet: { ...spent.sheet, pack: [{ id: "pearl", kind: "custom", name: "Pearl", valueCp: 10000 }] } }
  answer = { check: "cast", spell: "identify", ritual: true, components: [0] }
  assert.deepEqual((await readAction("Lyra identifies the ring.", pearled, { present: [pearled] })).cast?.cast, { spell: "identify", targets: [], ritual: true })
  // A spell that takes a Bonus Action goes beside the turn's action or a cantrip (SRD 5.2.1: one spell with a slot per
  // turn): Milos calls Healing Word beside a swing or Sacred Flame, and drops it beside a leveled Guiding Bolt.
  const milos = { ...JSON.parse(readFileSync("content/settings/realm-of-myr/adventures/welcome-to-kordavos/characters/milos-radan.json", "utf8")), type: "pc", hitPoints: 9 }
  const fight = { present: [owlbear, hero, milos] }
  answer = { check: "attack", weapon: "quarterstaff", target: "owlbear", bonus: "healing-word", bonusTarget: "thalbern" }
  assert.deepEqual((await readAction("Milos heals Thalbern and swings.", milos, fight)).bonus, { feature: "healing-word", target: "thalbern" })
  answer = { check: "cast", spell: "sacred-flame", targets: ["owlbear"], bonus: "healing-word", bonusTarget: "thalbern" }
  assert.deepEqual((await readAction("Milos heals Thalbern and calls down flame.", milos, fight)).bonus, { feature: "healing-word", target: "thalbern" })
  answer = { check: "cast", spell: "guiding-bolt", targets: ["owlbear"], bonus: "healing-word", bonusTarget: "thalbern" }
  assert.equal((await readAction("Milos heals Thalbern and hurls a guiding bolt.", milos, fight)).bonus, undefined)
  // An NPC casts the spells of its stat block. A Druid's Thunderwave is saved against her DC 13, and takes no throw.
  const druid = { id: "wollandora", name: "Wollandora", type: "npc", statBlock: "druid", hitPoints: 44 }
  answer = { check: "cast", spell: "thunderwave", targets: ["thalbern"] }
  assert.deepEqual(await readAction("Wollandora claps her hands.", druid as any, { present: [druid, hero] }), {
    roll: null,
    cast: { cast: { spell: "thunderwave", targets: ["thalbern"] }, rollType: "Thunderwave", difficulty: 13, modifier: 0, mode: "normal" },
  })
  // A spell her stat block does not list is not cast.
  answer = { check: "cast", spell: "fireball", targets: ["thalbern"] }
  assert.deepEqual(await readAction("Wollandora hurls fire.", druid as any, { present: [druid, hero] }), { roll: null })
  // Her Magic Missile takes three darts, so three creatures at most: a fourth named is left out.
  answer = { check: "cast", spell: "magic-missile", targets: ["owlbear", "wolf", "thalbern", "nobody"] }
  assert.deepEqual((await readAction("Lyra casts Magic Missile.", lyra, { present: [owlbear, wolf, hero, lyra] })).cast?.cast.targets, ["owlbear", "wolf", "thalbern"])
}

// A scene's round budget counts the rounds in a row in one encounter. The round-end GM is told where the scene stands,
// and from the budget's last round is nudged toward a way out. `roundBudget` in an encounter's frontmatter sets it.
function roundBudget() {
  const rows = (ids: string[]) => ids.map((encounterId, index) => ({ encounterId, story: [], order: index + 1 }))
  assert.equal(sceneRound(rows(["a"]), "a", 1), 1)
  assert.equal(sceneRound(rows(["a", "a", "a"]), "a", 3), 3)
  assert.equal(sceneRound(rows(["a", "a", "b", "a"]), "a", 4), 1)
  assert.equal(sceneRound(rows(["b", "a", "a", "a"]), "a", 3), 2)
  assert.equal(paceNote(2, 4), "Scene Pace: round 2 of 4 budgeted for this scene.")
  assert.match(paceNote(4, 4), /round 4, the last of 4 budgeted.*nearest listed way out.*stays theirs/)
  assert.match(paceNote(5, 4), /round 5, 1 past the 4 budgeted.*nearest listed way out/)
  assert.match(paceNote(6, 4), /round 6, 2 past the 4 budgeted.*never invent.*stays theirs/)
  assert.equal(paceNote(5, 12, 3), "Scene Pace: hero turn 5 of 12 budgeted for this scene, 4 rounds for 3 heroes.")
  assert.match(paceNote(14, 12, 3), /hero turn 14, 2 past the 12 budgeted.*nearest listed way out/)
  assert.match(paceNote(18, 12, 3), /hero turn 18, 6 past.*never invent/)
  {
    const pc = (id: string) => ({ id, type: "pc" }) as TurnCharacter
    const said = (id: string) => ({ kind: "line", by: { step: "reply", character: id }, text: "" }) as unknown as StoryBeat
    const party = [pc("a"), pc("b"), pc("c")]
    const row = (story: StoryBeat[], order: number, encounterId = "a") => ({ encounterId, order, story, characters: party })
    const current = { encounterId: "a", story: [said("a"), said("a"), said("c")], characters: party }
    // Two heroes earlier this scene, two now. A turn in another scene before it does not count.
    assert.match(scenePace([row([said("a"), said("b"), said("c")], 1, "b"), row([said("b"), said("c")], 2), row(current.story, 3)], current, 3, 4), /hero turn 4 of 12/)
    assert.match(scenePace([], { ...current, characters: [pc("a")] }, 1, 4), /round 1 of 4/)
    // Solo human PC with AI companions counts rounds 1:1 (not multiplied by AI companion count).
    const soloWithAi = [pc("a"), { id: "b", type: "pc", controlledBy: "ai" } as TurnCharacter, { id: "c", type: "pc", controlledBy: "ai" } as TurnCharacter]
    assert.match(scenePace([], { ...current, characters: soloWithAi }, 1, 1), /round 1, the last of 1 budgeted/)
  }
  {
    // The first attack to hit in the scene, by its roll beats: a miss does not count, nor a hit in the scene before.
    const swing = (success: boolean) => ({ kind: "roll", by: { step: "npc", character: "x" }, character: "x", name: "X", check: "Mace", success, attack: { target: "y" } }) as unknown as StoryBeat
    const row = (story: StoryBeat[], order: number, encounterId = "a") => ({ encounterId, order, story })
    assert.equal(firstHitRound([row([swing(true)], 1, "b"), row([swing(false)], 2)], { encounterId: "a", story: [] }, 3), undefined)
    assert.equal(firstHitRound([row([swing(true)], 1, "b"), row([swing(false)], 2)], { encounterId: "a", story: [swing(true)] }, 3), 2)
    assert.equal(firstHitRound([row([], 1), row([swing(true)], 2)], { encounterId: "a", story: [swing(true)] }, 3), 2)
    assert.doesNotMatch(roundNote(2), /First Blow/)
    assert.match(roundNote(2, 2), /First Blow: the first attack to hit anyone in this scene landed this round\./)
    assert.match(roundNote(3, 2), /landed in round 2\./)
  }

  const definition = getLocalWikiAdventureDefinition("realm-of-myr", "welcome-to-kordavos")
  assert.ok(definition)
  // Authored budgets come and go, so the two non-clock scenes checked set theirs here: library 2, inn none.
  const files = readLocalWikiAdventureSourceFiles(definition).map((file) => {
    const content = file.content.replace(/^roundBudget: \d+\n/m, "")
    if (file.path.endsWith("/the-old-grand-library.md")) return { ...file, content: content.replace('type: "encounter"\n', 'type: "encounter"\nroundBudget: 2\n') }
    return file.path.endsWith("/the-dragonbone-inn.md") ? { ...file, content } : file
  })
  const artifacts = compileAdventureSourceTree(files, { mode: "publish", contentVersion: definition.contentVersion, allowedAssetHosts: definition.assetHosts })
  assert.equal(artifacts.encounters["the-old-grand-library"].roundBudget, 2)
  assert.equal(artifacts.encounters["the-dragonbone-inn"].roundBudget, undefined)
  const prompt = (encounterId: string, ids: string[]) => {
    const currentTurn = { ...clone(fixture.initialState), id: "turn", encounterId }
    const allTurns = ids.map((id, index) => ({ encounterId: id, story: [], order: index + 1, characters: currentTurn.characters }))
    const session = { adventureInstanceId: "fixture-adventure", currentTurnOrder: ids.length, currentTurn, allTurns }
    return buildWikiEncounterProgressionPrompt(assembleGameplayContextPacket({ artifacts, contentRef: runtime.contentRef, session }))
  }
  assert.match(prompt("the-old-grand-library", ["the-old-grand-library", "the-old-grand-library"]), /\n\nScene Round: this is round 2 in this scene\. [^\n]+\nScene Pace: round 2, the last of 2 budgeted for this scene\. [^\n]+\n\nYour Task:/)
  assert.match(prompt("the-dragonbone-inn", ["the-dragonbone-inn"]), /Scene Pace: round 1 of 4 budgeted/)
  // Linked Mansion rooms share one 8-round Aelindor's Song clock across room transitions.
  assert.match(prompt("the-wine-cellar", ["through-the-halls", "the-wine-cellar"]), /Shared Clock \[Aelindor's Song \(mansion-song\)\]: round 2 of 8/)
  // The round count comes with or without a pace, since the notes time things by rounds (runtime-context `roundNote`).
  assert.match(prompt("the-new-dawn", ["final-confrontation", "the-new-dawn"]), /Scene Round: this is round 1 in this scene\./)
  // An ending has nowhere to go, so it has no pace.
  assert.doesNotMatch(prompt("the-new-dawn", ["final-confrontation", "the-new-dawn"]), /Scene Pace/)
}

// An encounter's loot is carried as authored, and the compiler refuses loot that names no real item, a variant or
// base the item does not take, or a transition the encounter does not have, each with an error finding.
// A question answered in its own encounter costs a turn: the compiler flags the transition, in every adventure as
// authored and in one written that way. A scene left on an NPC's question goes straight to the answer.
function questionsStayInTheScene() {
  for (const adventureId of ["the-midnight-summons", "welcome-to-kordavos", "covert-cargo", "the-road-to-kordavos"]) {
    const definition = getLocalWikiAdventureDefinition("realm-of-myr", adventureId, { includeInternal: true })
    assert.ok(definition)
    const artifacts = compileAdventureSourceTree(readLocalWikiAdventureSourceFiles(definition), { mode: "publish", contentVersion: definition.contentVersion, allowedAssetHosts: definition.assetHosts })
    assert.deepEqual(artifacts.validationReport.findings.filter((finding) => finding.code === "transition.asksForInformation"), [], adventureId)
  }
  const definition = getLocalWikiAdventureDefinition("realm-of-myr", "the-midnight-summons")
  assert.ok(definition)
  const files = readLocalWikiAdventureSourceFiles(definition).map((file) =>
    file.path.endsWith("/meeting-at-the-stones.md")
      ? { ...file, content: file.content.replace("## Transitions\n", "## Transitions\n\n- To [[encounter:the-owlbear-prowls]] when Thalbern asks for more information\n") }
      : file
  )
  const artifacts = compileAdventureSourceTree(files, { mode: "publish", contentVersion: definition.contentVersion, allowedAssetHosts: definition.assetHosts })
  assert.deepEqual(
    artifacts.validationReport.findings.filter((finding) => finding.code === "transition.asksForInformation").map((finding) => [finding.severity, finding.sourceId]),
    [["warning", "meeting-at-the-stones"]]
  )
  const line = (text: string): StoryBeat => ({ kind: "line", by: { step: "npc", character: "wollandora" }, speaker: "wollandora", text })
  assert.equal(waitsOnAnswer([line("Will you go?")]), true)
  assert.equal(waitsOnAnswer([line("Stay close to me.")]), false)
  assert.equal(waitsOnAnswer([line("Will you go?"), { kind: "narration", by: { step: "npc" }, text: "The river slides past." }]), false)
}

function lootFindings() {
  const definition = getLocalWikiAdventureDefinition("realm-of-myr", "welcome-to-kordavos")
  assert.ok(definition)
  const loot = `loot:
  - id: "weapon-1-2-or-3"
    variant: "+1"
    base: "longsword"
    on: "leave"
    to: "through-the-halls"
  - id: "potions-of-healing"
    variant: "Potion of Healing"
    count: 2
    on: "enter"
  - id: "sword-of-plenty"
    on: "enter"
  - id: "weapon-1-2-or-3"
    variant: "+4"
    base: "longsword"
    on: "enter"
  - id: "weapon-1-2-or-3"
    variant: "+1"
    base: "plate-armor"
    on: "enter"
  - id: "weapon-1-2-or-3"
    variant: "+1"
    base: "longsword"
    on: "leave"
    to: "the-new-dawn"
  - id: "potions-of-healing"
    variant: "Potion of Healing"
    on: "later"
`
  const files = readLocalWikiAdventureSourceFiles(definition).map((file) =>
    file.path.endsWith("/the-wine-cellar.md") ? { ...file, content: file.content.replace('type: "encounter"\n', `type: "encounter"\n${loot}`) } : file
  )
  const artifacts = compileAdventureSourceTree(files, { mode: "publish", contentVersion: definition.contentVersion, allowedAssetHosts: definition.assetHosts })
  assert.deepEqual(
    artifacts.validationReport.findings.filter((finding) => finding.code === "loot.invalid").map((finding) => [finding.severity, finding.sourceId, finding.message]),
    [
      ["error", "the-wine-cellar", 'Loot "sword-of-plenty": "sword-of-plenty" is not a magic item.'],
      ["error", "the-wine-cellar", 'Loot "weapon-1-2-or-3": Weapon, +1, +2, or +3 comes as +1, +2, +3, and the sheet names "+4".'],
      ["error", "the-wine-cellar", 'Loot "weapon-1-2-or-3": Plate Armor is not an item Weapon, +1, +2, or +3 can be.'],
      ["error", "the-wine-cellar", 'Loot "weapon-1-2-or-3": the encounter has no transition to "the-new-dawn".'],
      ["error", "the-wine-cellar", 'Loot "potions-of-healing": on Invalid option: expected one of "enter"|"leave".'],
    ]
  )
  assert.equal(artifacts.validationReport.status, "blocked")
  assert.deepEqual(artifacts.encounters["the-wine-cellar"].loot?.slice(0, 2), [
    { id: "weapon-1-2-or-3", variant: "+1", base: "longsword", on: "leave", to: "through-the-halls" },
    { id: "potions-of-healing", variant: "Potion of Healing", count: 2, on: "enter" },
  ])
}

// A milestone raises the party above the adventure's level, somewhere it comes to. Welcome to Kordavos is played at 2.
function levelFindings() {
  const definition = getLocalWikiAdventureDefinition("realm-of-myr", "welcome-to-kordavos")
  assert.ok(definition)
  const marked: Record<string, number> = { "the-gates-of-kordavos.md": 3, "the-front-of-the-line.md": 2, "the-ambush.md": 4 }
  const files = readLocalWikiAdventureSourceFiles(definition).map((file) => {
    const level = Object.entries(marked).find(([name]) => file.path.endsWith(`/${name}`))?.[1]
    return level ? { ...file, content: file.content.replace('type: "encounter"\n', `type: "encounter"\nlevel: ${level}\n`) } : file
  })
  const artifacts = compileAdventureSourceTree(files, { mode: "publish", contentVersion: definition.contentVersion, allowedAssetHosts: definition.assetHosts })
  assert.deepEqual(
    artifacts.validationReport.findings.filter((finding) => finding.code === "level.invalid").map((finding) => [finding.sourceId, finding.message]),
    [
      ["the-front-of-the-line", "Level 2: the adventure is played at level 2, so level 2 raises no one."],
      ["the-gates-of-kordavos", "Level 3: the adventure opens here and never enters it, so the adventure's own level is the one to raise."],
    ]
  )
  assert.equal(artifacts.encounters["the-ambush"].level, 4)
}

// A roll belongs to its round. The next round, in the same scene or the next, starts with none on any hero.
function rollsEndWithTheRound() {
  const turn = { ...clone(fixture.initialState), id: "turn", encounterId: "the-wine-cellar" }
  turn.characters = turn.characters.map((c: Record<string, unknown>) => ({ ...c, rollResult: 14 }))
  const plan = { sections: [], npcs: {} } as never
  const next = (nextEncounterId: string) => buildNextTurnFromProgression({ turn, plan, allTurns: [], adventureId: "a", currentEncounterTitle: "t", llmResult: { nextEncounterId, story: [] } })
  const same = next("the-wine-cellar")
  assert.equal(same.status, "turn_built")
  if (same.status === "turn_built") assert.ok(same.turn.characters.every((c) => c.rollResult === undefined))
}

// Extra Attack: a level 5 Fighter's first attack leaves the second for the player to throw, at the same target, and
// her turn ends only with it.
async function extraAttack() {
  const game = memoryGame()
  game.ports.llm = { generateObject: (async () => ({ object: { beats: [] } })) as never, generateText: unavailable }
  game.ports.npcTurnsPerCall = 0
  const branka = JSON.parse(readFileSync("content/settings/realm-of-myr/adventures/welcome-to-kordavos/characters/branka-stoneveil.json", "utf8")).sheet
  const sheet = {
    ...branka,
    level: 5,
    subclass: "champion",
    abilityScores: { ...branka.abilityScores, str: 18 },
    advancements: [{ level: 4, feat: "ability-score-improvement", abilities: { str: 2 } }],
  }
  const swing = { attack: { weapon: "warhammer", target: "owlbear" }, rollType: "Warhammer", difficulty: 13, modifier: 7, mode: "normal", after: { attacks: 1 } }
  const turn = game.records.get("turn-1")
  turn.characters = [
    { id: "branka", name: "Branka", type: "pc", userId: "fixture-player", sheet, initiative: 20, isComplete: false, hasReplied: true, rollRequired: swing },
    { id: "owlbear", name: "Owlbear", type: "npc", statBlock: "owlbear", hitPoints: 59, initiative: 5, isComplete: false, hasReplied: false },
  ]
  const core = createGmCore(game.ports)
  await core.resolvePlayerRollResult({ turnId: "turn-1", characterId: "branka", result: 15 })
  const after = game.records.get("turn-1").characters[0]
  assert.deepEqual([after.isComplete, after.rollResult, after.rollRequired?.attack], [false, undefined, { weapon: "warhammer", target: "owlbear" }])
  await core.resolvePlayerRollResult({ turnId: "turn-1", characterId: "branka", result: 15 })
  const done = game.records.get("turn-1").characters[0]
  assert.deepEqual([done.isComplete, done.rollRequired], [true, undefined])
  assert.equal(game.records.get("turn-1").story.filter((beat: { kind: string; attack?: unknown }) => beat.kind === "roll" && beat.attack).length, 2)
}

// A round left on an NPC's question tells nothing after it, so its end asks the GM only the way on and what was learned,
// and the facts are kept. One that takes a way out after all is asked again in full, to tell it.
async function quietRoundEnd() {
  for (const way of ["the-front-of-the-line", "the-harvest-festival"]) {
    const game = memoryGame()
    const turn = game.records.get("turn-1")
    turn.story = [...turn.story, { kind: "line", by: { step: "npc", character: "garlan-ironfist" }, speaker: "garlan-ironfist", text: "Name and business?" }]
    turn.characters = turn.characters.map((character: any) => ({ ...character, hasReplied: true, isComplete: true }))
    const asked: { prompt: string; beats: boolean }[] = []
    game.ports.llm.generateObject = (async (args: { prompt: string; schema: z.ZodTypeAny }) => {
      const beats = "beats" in (z.toJSONSchema(args.schema) as { properties: object }).properties
      asked.push({ prompt: args.prompt, beats })
      return {
        object: args.schema.parse(
          beats
            ? { nextEncounterId: way, beats: [{ kind: "narration", text: "Garlan waves them on." }], knowledge: [] }
            : {
                nextEncounterId: way,
                knowledge: [{ id: "garlan-asks-names", text: "Garlan keeps the gate book.", knownBy: ["mira"] }],
                summary: "Garlan asked for names.",
                // Only a hero's own look is told after the question. Garlan has no more to say.
                found: [
                  { who: "mira", text: "Mira sees no wagon entered on the open page." },
                  { who: "garlan-ironfist", text: "Garlan taps the page." },
                ],
              }
        ),
      }
    }) as GmPorts["llm"]["generateObject"]
    await createGmCore(game.ports).advanceTurn({ turnId: "turn-1", settingId: "realm-of-myr", adventurePlanId: "welcome-to-kordavos" })
    assert.deepEqual(
      asked.map((call) => call.beats),
      way === "the-front-of-the-line" ? [false] : [false, true]
    )
    assert.match(asked[0].prompt, /write no beats/)
    const next = game.records.get("turn-2")
    if (way === "the-front-of-the-line") {
      assert.deepEqual(
        next.story.filter((beat: StoryBeat) => beat.by.step === "round").map((beat: StoryBeat) => [beat.kind, beat.kind === "action" && beat.actor, beat.kind === "action" && beat.private]),
        [["action", "mira", true]]
      )
      assert.ok(game.records.get("fixture-adventure").knowledge.some((fact: { id: string }) => fact.id === "garlan-asks-names"))
      assert.equal(next.adventurePatch.summaryDelta, "Garlan asked for names.")
    } else assert.equal(next.encounterId, "the-harvest-festival")
  }
}

// A way out marked `gmCall` is the GM's to take on their own judgment. They are told so, and the game follows what they
// decide, to stay as much as to go, even on an NPC's question. In a fight or with a crime there unanswered it is not offered so.
async function gmDecidesWhenToLeave() {
  const here = "the-front-of-the-line"
  const there = "the-harvest-festival"
  const cases = [
    { name: "goes", decides: there, told: true },
    { name: "stays", decides: here, told: true },
    { name: "fight", decides: here, mode: "combat", told: false },
    { name: "crime", decides: here, crime: true, told: false },
    { name: "not marked", decides: here, unmarked: true, told: false },
  ]
  for (const each of cases) {
    const game = memoryGame()
    const marked = clone(runtime)
    const ways = [...marked.artifacts.graph.encounterTransitions, ...marked.artifacts.encounters[here].transitions]
    for (const way of ways) if (!each.unmarked && way.fromEncounterId === here && way.toEncounterId === there) way.gmCall = true
    game.ports.content.loadWikiRuntime = async () => marked
    const turn = game.records.get("turn-1")
    turn.mode = each.mode ?? "exploration"
    turn.story = [...turn.story, { kind: "line", by: { step: "npc", character: "garlan-ironfist" }, speaker: "garlan-ironfist", text: "Name and business?" }]
    turn.characters = turn.characters.map((character: any) => ({ ...character, hasReplied: true, isComplete: true }))
    if (each.crime)
      game.records.get("fixture-adventure").crime = {
        incidents: [{ id: "theft", kind: "theft", severity: "petty", status: "reported", encounterId: here, perpetratorId: "mira", witnessIds: [], fineCp: 100 }],
      }
    const prompts: string[] = []
    game.ports.llm.generateObject = (async (args: { prompt: string; schema: z.ZodTypeAny }) => {
      prompts.push(args.prompt)
      const beats = "beats" in (z.toJSONSchema(args.schema) as { properties: object }).properties
      return { object: args.schema.parse({ nextEncounterId: each.decides, knowledge: [], ...(beats ? { beats: [] } : { summary: "Garlan asked." }) }) }
    }) as GmPorts["llm"]["generateObject"]
    await createGmCore(game.ports).advanceTurn({ turnId: "turn-1", settingId: "realm-of-myr", adventurePlanId: "welcome-to-kordavos" })
    assert.equal(game.records.get("turn-2").encounterId, each.decides, each.name)
    for (const prompt of prompts) assert.equal(/Your Call: 'the-harvest-festival'/.test(prompt), each.told, `${each.name}: told`)
  }
}

// In an encounter with a judge block the game picks the way out from the judge's answers, and the GM is told of it and
// tells it. A GM that names another way is not followed, and what it told of that is not shown. The judge's answers and
// the flags they set are the game's to keep, and stay with the scene.
async function judgedRoundEnd() {
  const here = "the-front-of-the-line"
  const there = "the-harvest-festival"
  const cell = "kordavos-watchhouse-cell"
  const cases = [
    { name: "taken", written: "yes", gmGoes: there, lands: there },
    { name: "not yet", written: "not yet", gmGoes: here, lands: here },
    { name: "the GM would go", written: "not yet", gmGoes: there, lands: here },
    { name: "the GM would stay", written: "yes", gmGoes: here, lands: there },
    { name: "left on a question", written: "not yet", gmGoes: here, lands: here, question: true },
    { name: "taken on a question", written: "yes", gmGoes: there, lands: there, question: true },
  ]
  // Each case's story is its own, since the judge is not asked again about a turn's story it has read.
  for (const each of cases) {
    const game = memoryGame()
    const judged = clone(runtime)
    const encounter = judged.artifacts.encounters[here]
    judged.artifacts.manifest.worldFlags = { ...judged.artifacts.manifest.worldFlags, "gate.grim": { type: "boolean" }, "gate.mood": { type: "string" } }
    encounter.settableFlags = ["gate.grim", "gate.mood"]
    encounter.judge = {
      questions: [
        { id: "written", ask: "Has Garlan written every hero in the gate book and waved them through?", from: "x" },
        { id: "warned", ask: "Has Garlan warned them?", from: "x" },
      ],
      ways: [
        { to: there, when: { judged: "written" } },
        { to: cell, when: { attacked: "garlan-ironfist" } },
      ],
      sets: [{ when: { judged: "warned" }, setFlags: { "gate.grim": true } }],
    }
    game.ports.content.loadWikiRuntime = async () => judged
    const turn = game.records.get("turn-1")
    if (each.question) turn.story = [...turn.story, { kind: "line", by: { step: "npc", character: "garlan-ironfist" }, speaker: "garlan-ironfist", text: `For the book (${each.name}), name and business?` }]
    else turn.story = [...turn.story, { kind: "action", by: { step: "npc", character: "garlan-ironfist" }, actor: "garlan-ironfist", text: `Garlan shuts the gate book (${each.name}).` }]
    turn.characters = turn.characters.map((character: any) => ({ ...character, hasReplied: true, isComplete: true }))
    const prompts: string[] = []
    game.ports.llm.generateObject = (async (args: { prompt: string; schema: z.ZodTypeAny }) => {
      prompts.push(args.prompt)
      const asks = (z.toJSONSchema(args.schema) as { properties: object }).properties
      if ("written" in asks) return { object: args.schema.parse({ written: { beat: each.written === "yes" ? 1 : 0, answer: each.written }, warned: { beat: 1, answer: "yes" } }) }
      const adventurePatch = { summaryDelta: "Garlan wrote.", flagChanges: { "gate.grim": false, "gate.mood": "sour" } }
      return { object: args.schema.parse({ nextEncounterId: each.gmGoes, knowledge: [], adventurePatch, ...("beats" in asks ? { beats: [{ kind: "narration", text: "The line shuffles." }] } : { summary: "Garlan asked." }) }) }
    }) as GmPorts["llm"]["generateObject"]
    await createGmCore(game.ports).advanceTurn({ turnId: "turn-1", settingId: "realm-of-myr", adventurePlanId: "welcome-to-kordavos" })
    const next = game.records.get("turn-2")
    assert.equal(next.encounterId, each.lands, each.name)
    // The GM is asked beside the judge, on the guess that the scene goes on, and again when it does not.
    const leaves = each.lands === there
    assert.equal(prompts.length, leaves ? 3 : 2, `${each.name}: the judge, and the GM beside it`)
    assert.match(prompts[1], /This scene goes on in 'the-front-of-the-line' for another round\./, `${each.name}: the guess`)
    const asked = prompts.at(-1)!
    assert.match(prompts[0], /^You are the judge of a tabletop scene\./)
    // The GM is told where it goes, and is offered no choice of it.
    assert.match(asked, leaves ? /This scene is over, and the story goes on to 'the-harvest-festival'\./ : /This scene goes on in 'the-front-of-the-line' for another round\./, each.name)
    assert.doesNotMatch(asked, /Available Transition Options|Allowed nextEncounterId|"improvised"|"gate\.grim"/, each.name)
    assert.match(asked, /"gate\.mood"/, each.name)
    assert.equal(/write no beats/.test(asked), !!each.question && each.lands === here, `${each.name}: quiet`)
    const told = next.story.some((beat: StoryBeat) => beat.kind === "narration" && beat.text === "The line shuffles.")
    assert.equal(told, each.gmGoes === each.lands && !(each.question && each.lands === here), `${each.name}: told`)
    const world = game.records.get("fixture-adventure").worldState
    assert.equal(world.flags["gate.grim"], true, `${each.name}: the scene's own flag`)
    assert.equal(world.flags["gate.mood"], "sour", `${each.name}: the GM's flag`)
    assert.deepEqual(next.judged, each.lands === here ? { warned: "yes" } : undefined, `${each.name}: kept`)
  }
}

// The round's end reads who stands once it is over: a foe the GM marks yielded, or one a lasting spell's burn kills as
// the round turns, is no longer a foe standing, so the heroes gather what they threw. A last hero the burn kills ends
// the story.
async function roundEndStanding() {
  const branka = JSON.parse(readFileSync("content/settings/realm-of-myr/adventures/welcome-to-kordavos/characters/branka-stoneveil.json", "utf8")).sheet
  const burn = { spell: "acid-arrow", by: "branka", turns: 1, amount: 2 }
  const cases = [
    { name: "yielded", foe: { hitPoints: 11 }, hero: {}, yields: ["bandit"], gathers: true, final: false },
    { name: "burned", foe: { hitPoints: 1, spellEffects: [burn] }, hero: {}, yields: [], gathers: true, final: false },
    { name: "standing", foe: { hitPoints: 11 }, hero: {}, yields: [], gathers: false, final: false },
    { name: "last hero", foe: { hitPoints: 11 }, hero: { hitPoints: 0, deathSaves: { successes: 0, failures: 2 }, spellEffects: [burn] }, yields: [], gathers: false, final: true },
  ]
  for (const each of cases) {
    const game = memoryGame()
    const turn = game.records.get("turn-1")
    turn.story = [{ kind: "narration", by: { step: "intro" }, text: "The bandit stands in the road." }]
    turn.characters = [
      {
        id: "branka",
        name: "Branka",
        type: "pc",
        userId: "fixture-player",
        sheet: { ...branka, stock: { carried: {}, loose: [{ id: "dagger" }] } },
        initiative: 20,
        isComplete: true,
        hasReplied: true,
        ...each.hero,
      },
      { id: "bandit", name: "Bandit", type: "npc", statBlock: "bandit", initiative: 5, isComplete: true, hasReplied: true, ...each.foe },
    ]
    game.ports.llm.generateObject = (async (args: { schema: z.ZodTypeAny }) => ({
      object: args.schema.parse({ nextEncounterId: "the-front-of-the-line", beats: [{ kind: "narration", text: "Dust settles." }], knowledge: [], yields: each.yields }),
    })) as GmPorts["llm"]["generateObject"]
    await createGmCore(game.ports).advanceTurn({ turnId: "turn-1", settingId: "realm-of-myr", adventurePlanId: "welcome-to-kordavos" })
    const next = game.records.get("turn-2")
    assert.equal(
      next.story.some((beat: StoryBeat) => beat.kind === "feature" && beat.name === "Gathered"),
      each.gathers,
      `${each.name}: gathers`
    )
    assert.equal(!!next.isFinalEncounter, each.final, `${each.name}: final`)
  }
}

// An AI companion played in the NPCs' loop reads its move against the world as it stands: a variant the world state
// turns on is in the notes it is read by. One that strikes in exploration starts the fight, as a player's strike does.
async function companionTurn() {
  const branka = JSON.parse(readFileSync("content/settings/realm-of-myr/adventures/welcome-to-kordavos/characters/branka-stoneveil.json", "utf8")).sheet
  const setup = (reading: object, { human = true } = {}) => {
    const game = memoryGame()
    const prompts: string[] = []
    const varied = clone(runtime)
    varied.artifacts.encounters["the-front-of-the-line"].variants = [{ when: { flag: "gate-shut" }, gmNotes: "The gate is shut tonight." }]
    game.ports.content.loadWikiRuntime = async () => varied
    game.records.get("fixture-adventure").worldState = { flags: { "gate-shut": true }, factions: {}, attitudes: {}, deadNpcs: {} }
    const turn = game.records.get("turn-1")
    turn.mode = "exploration"
    const mira = turn.characters.find((c: { id: string }) => c.id === "mira")
    turn.characters = [
      // The human hero who leads the party. Without one, the AI heroes play on their own.
      ...(human ? [{ ...mira, isComplete: true, hasReplied: true }] : []),
      { id: "branka", name: "Branka", type: "pc", userId: "fixture-player", controlledBy: "ai", sheet: branka, hitPoints: 12, initiative: 20, isComplete: false, hasReplied: false },
      { id: "bandit", name: "Bandit", type: "npc", statBlock: "bandit", hitPoints: 11, initiative: 5, isComplete: true, hasReplied: true },
    ]
    game.ports.llm.generateObject = (async (args: { prompt: string; schema: z.ZodTypeAny }) => {
      prompts.push(args.prompt)
      const shape = (z.toJSONSchema(args.schema) as { properties?: Record<string, unknown> }).properties ?? {}
      if ("check" in shape) return { object: args.schema.parse(reading) }
      return { object: args.schema.parse({ beats: [{ kind: "action", who: "branka", text: "Branka swings at the bandit." }] }) }
    }) as GmPorts["llm"]["generateObject"]
    return { game, prompts }
  }
  // In exploration, an unaddressed AI companion stays quietly in the back seat (zero LLM calls).
  const unaddressed = setup({ check: "none" })
  await createGmCore(unaddressed.game.ports).processNpcTurnsAfterCurrent("turn-1")
  assert.equal(unaddressed.prompts.length, 0, "an unaddressed AI companion stays quiet in exploration")
  assert.equal(unaddressed.game.records.get("turn-1").characters.find((c: { id: string }) => c.id === "branka")?.isComplete, true)

  // In an all-AI party (Watch Mode), nobody else can act, so the AI hero does, and leads rather than taking a back seat.
  const watched = setup({ check: "none" }, { human: false })
  await createGmCore(watched.game.ports).processNpcTurnsAfterCurrent("turn-1")
  assert.ok(watched.prompts.length > 0, "an AI hero acts in an all-AI party")
  assert.ok(!watched.prompts.some((prompt) => prompt.includes("Take a back seat")), "an AI hero in an all-AI party leads")

  // When addressed in exploration, the AI companion responds with a back-seat prompt and reads its move against the world's variant.
  const quiet = setup({ check: "none" })
  quiet.game.records.get("turn-1").story.push({ kind: "line", by: { step: "npc", character: "bandit" }, speaker: "bandit", to: "branka", text: "What business have you at this gate, dwarf?" })
  await createGmCore(quiet.game.ports).processNpcTurnsAfterCurrent("turn-1")
  assert.ok(
    quiet.prompts.some((prompt) => prompt.includes("Take a back seat")),
    "an AI companion in exploration is prompted to take a back seat"
  )
  assert.ok(
    quiet.prompts.some((prompt) => prompt.includes("The gate is shut tonight.")),
    "the companion's move is read with the world's variant"
  )
  // An NPC who had passed this round answers a companion who speaks to them, though no human hero did, and only once.
  const asked = setup({ check: "none" })
  const keeper = asked.game.records.get("turn-1").characters.find((c: { id: string }) => c.id === "bandit")
  Object.assign(keeper, { side: "none", waits: true })
  asked.game.records.get("turn-1").story.push({ kind: "line", by: { step: "reply", character: "mira" }, speaker: "mira", to: "branka", text: "Ask him the price, Branka." })
  asked.game.ports.llm.generateObject = (async (args: { prompt: string; schema: z.ZodTypeAny }) => {
    asked.prompts.push(args.prompt)
    const shape = (z.toJSONSchema(args.schema) as { properties?: Record<string, unknown> }).properties ?? {}
    if ("check" in shape) return { object: args.schema.parse({ check: "none" }) }
    if ("actionType" in shape) return { object: args.schema.parse({ actionSummary: "The bandit names a price.", actionType: "other", beats: [{ kind: "line", who: "bandit", to: "branka", text: "Two coppers." }] }) }
    return { object: args.schema.parse({ beats: [{ kind: "line", who: "branka", to: "bandit", text: "What does it cost?" }] }) }
  }) as GmPorts["llm"]["generateObject"]
  await createGmCore(asked.game.ports).processNpcTurnsAfterCurrent("turn-1")
  const answers = () => asked.game.records.get("turn-1").story.filter((b: StoryBeat) => b.by.step === "npc" && b.by.character === "bandit")
  assert.equal(answers().length, 1, "an NPC answers the companion who spoke to them")
  await createGmCore(asked.game.ports).processNpcTurnsAfterCurrent("turn-1")
  assert.equal(answers().length, 1, "and does not answer them twice")
  const strike = setup({ check: "attack", weapon: "warhammer", target: "bandit" })
  await createGmCore(strike.game.ports).processAiPcTurn({ turnId: "turn-1", characterId: "branka", adventure: strike.game.records.get("fixture-adventure") })
  assert.equal(strike.game.records.get("turn-1").mode, "combat", "the companion's strike starts the fight")

  // A plan the rules refuse before it is tried does not cost a companion the turn: told why, they choose again, once.
  for (const second of [{ check: "none" }, { check: "attack", weapon: "warhammer", target: "bandit" }]) {
    const charmed = setup({ check: "none" })
    const round = charmed.game.records.get("turn-1")
    round.mode = "combat"
    Object.assign(round.characters.find((c: { id: string }) => c.id === "branka"), { conditions: [{ id: "charmed", source: "bandit" }] })
    const readings: object[] = [{ check: "attack", weapon: "warhammer", target: "bandit" }, second]
    const plans: string[] = []
    charmed.game.ports.llm.generateObject = (async (args: { prompt: string; schema: z.ZodTypeAny }) => {
      const shape = (z.toJSONSchema(args.schema) as { properties?: Record<string, unknown> }).properties ?? {}
      if ("check" in shape) return { object: args.schema.parse(readings.shift()) }
      plans.push(args.prompt)
      return { object: args.schema.parse({ beats: [{ kind: "action", who: "branka", text: plans.length === 1 ? "Branka swings at the bandit." : "Branka lowers her hammer." }] }) }
    }) as GmPorts["llm"]["generateObject"]
    await createGmCore(charmed.game.ports).processAiPcTurn({ turnId: "turn-1", characterId: "branka", adventure: charmed.game.records.get("fixture-adventure") })
    const after = charmed.game.records.get("turn-1")
    assert.equal(plans.length, 2, "a refused companion is asked once more, and no more than that")
    assert.ok(!plans[0].includes("has not done it") && plans[1].includes("Branka swings at the bandit.") && plans[1].includes("has Branka Charmed"), "they are told what was refused, and why")
    assert.ok(!JSON.stringify(after.story).includes("Branka swings at the bandit."), "the plan they gave up is not told")
    assert.equal(JSON.stringify(after.story).includes("Branka lowers her hammer."), second.check === "none", "what they do instead is told")
    assert.equal(after.characters.find((c: { id: string }) => c.id === "branka")?.isComplete, true)
  }

  // A companion's spell leaves its mark on the place as a player's does: the light they lit still burns after their turn.
  const caster = JSON.parse(readFileSync("content/settings/realm-of-myr/adventures/welcome-to-kordavos/characters/milos-radan.json", "utf8")).sheet
  const kept = (game: ReturnType<typeof memoryGame>) => {
    game.ports.store.patchAdventure = async ({ adventureId, patch }) => void Object.assign(game.records.get(adventureId), clone(patch))
    return game.records.get("fixture-adventure")
  }
  const lights = setup({ check: "cast", spell: "light" })
  const lit = kept(lights.game)
  Object.assign(lights.game.records.get("turn-1").characters.find((c: { id: string }) => c.id === "branka"), { sheet: caster })
  await createGmCore(lights.game.ports).processAiPcTurn({ turnId: "turn-1", characterId: "branka", adventure: clone(lit) })
  assert.equal(lit.worldObjects?.objects.length, 1, "a companion's light is kept")

  // In Honour Mode the party's end counts though a companion's own Death Saving Throw brings it.
  const last = setup({ check: "none" })
  const honour = kept(last.game)
  honour.difficulty = "honour"
  const fallen = last.game.records.get("turn-1")
  fallen.mode = "combat"
  for (const c of fallen.characters) {
    if (c.type === "pc") Object.assign(c, { hitPoints: 0, deathSaves: { successes: 0, failures: 2 } })
    if (c.id === "branka") Object.assign(c, { hasReplied: true, rollRequired: { rollType: "Death Saving Throw", difficulty: 10, deathSave: true } })
  }
  last.game.ports.llm.generateText = async () => ({ text: "Branka is still." })
  const dice = Math.random
  Math.random = () => 0.2
  await createGmCore(last.game.ports).processAiPcTurn({ turnId: "turn-1", characterId: "branka", adventure: clone(honour) })
  Math.random = dice
  assert.equal(honour.honour?.failed, true, "a party wiped on a companion's roll ends the Honour run")
}

// A reaction answered from two tabs, or as the round plays past it: the first answer stands, and a late one is refused.
async function reactionAnsweredOnce() {
  const answer = async (take: boolean, meanwhile: (turn: any) => void) => {
    const game = memoryGame()
    game.ports.npcTurnsPerCall = 1
    const turn = game.records.get("turn-1")
    turn.reaction = {
      status: "offered",
      offer: { id: "opportunity-attack", to: "mira", from: "garlan-ironfist", matters: true },
      text: "Garlan is leaving Mira's reach.",
      expiresAt: Date.now() + 60_000,
      npc: "garlan-ironfist",
      resume: { action: {}, reading: {}, dice: [], answers: [] },
    }
    const getTurn = game.ports.store.getTurn
    game.ports.store.getTurn = async (args) => {
      const read = await getTurn(args)
      meanwhile(game.records.get("turn-1"))
      return read
    }
    const refused = await createGmCore(game.ports)
      .answerReaction({ turnId: "turn-1", characterId: "mira", take })
      .then(() => "", (error: Error) => error.message)
    return { refused, reaction: game.records.get("turn-1").reaction }
  }
  const kept = await answer(true, () => undefined)
  assert.deepEqual([kept.refused, kept.reaction.status, kept.reaction.answer], ["", "answered", true])
  const second = await answer(false, (turn) => Object.assign(turn.reaction, { status: "answered", answer: true }))
  assert.match(second.refused, /already been answered/)
  assert.equal(second.reaction.answer, true, "the first answer stands")
  const late = await answer(true, (turn) => {
    delete turn.reaction
  })
  assert.match(late.refused, /No reaction is offered/)
  assert.equal(late.reaction, undefined, "an offer the round played past is not put back")
}

// Parallel exploration: another beat's NPC answer may offer a hero a reaction while the NPCs' loop is under way. The loop
// reads the reaction from the turn as it now stands, so the NPC waiting on it is not passed over and marked done.
async function reactionReadFresh() {
  const game = memoryGame()
  game.ports.locks = { commit: (_turnId, fn) => fn(), acquire: async () => () => {}, held: () => false }
  const turn = game.records.get("turn-1")
  turn.mode = "exploration"
  const mira = turn.characters.find((c: { id: string }) => c.id === "mira")
  turn.characters = [
    { ...mira, isComplete: true, hasReplied: true },
    { ...mira, id: "lyra", name: "Lyra", isComplete: true, hasReplied: true },
    { ...turn.characters.find((c: { id: string }) => c.id === "garlan-ironfist"), isComplete: false, hasReplied: false },
  ]
  const offered = {
    status: "offered",
    offer: { id: "opportunity-attack", to: "mira", from: "garlan-ironfist", matters: true },
    text: "Garlan is leaving Mira's reach.",
    expiresAt: Date.now() + 60_000,
    npc: "garlan-ironfist",
    resume: { action: {}, reading: {}, dice: [], answers: [] },
  }
  const getTurn = game.ports.store.getTurn
  let reads = 0
  game.ports.store.getTurn = async (args) => {
    const read = await getTurn(args)
    // Another lane offers the reaction just after the loop first reads the turn.
    if (++reads === 1) game.records.get("turn-1").reaction = clone(offered)
    return read
  }
  await createGmCore(game.ports).processNpcTurnsAfterCurrent("turn-1")
  const after = game.records.get("turn-1")
  const garlan = after.characters.find((c: { id: string }) => c.id === "garlan-ironfist")
  assert.equal(garlan.isComplete, false, "the NPC waiting on a reaction is not passed over")
  assert.equal(after.reaction?.npc, "garlan-ironfist")
}

// A spell that asks for no throw is resolved as the reply is read. Should its resolution fail, the hero's turn is not
// spent: they still owe the cast, and resolving it again finishes the turn.
async function castKeepsTurn() {
  const game = memoryGame()
  game.ports.npcTurnsPerCall = 0
  const lyra = JSON.parse(readFileSync("content/settings/realm-of-myr/adventures/covert-cargo/characters/1749159962941.json", "utf8"))
  const turn = game.records.get("turn-1")
  turn.characters = [
    { ...lyra, id: "lyra", type: "pc", userId: "fixture-player", hitPoints: 6, initiative: 15, isComplete: false, hasReplied: false },
    { id: "bandit", name: "Bandit", type: "npc", statBlock: "bandit", hitPoints: 11, initiative: 5, isComplete: false, hasReplied: false },
  ]
  game.ports.llm.generateObject = (async (args: { schema: z.ZodTypeAny }) => {
    const shape = (z.toJSONSchema(args.schema) as { properties?: Record<string, unknown> }).properties ?? {}
    if ("check" in shape) return { object: args.schema.parse({ check: "cast", spell: "charm-person", targets: ["bandit"] }) }
    return { object: args.schema.parse({ beats: [{ kind: "narration", text: "The bandit's eyes soften." }] }) }
  }) as GmPorts["llm"]["generateObject"]
  // The store fails once as the cast's outcome is written.
  let down = true
  const mergeTurn = game.ports.store.mergeTurn
  game.ports.store.mergeTurn = async (args) => {
    if (down && args.appendStory?.some((beat) => beat.by.step === "roll")) throw new Error("The store is down")
    return mergeTurn(args)
  }
  const core = createGmCore(game.ports)
  const story: StoryBeat[] = [{ kind: "action", by: { step: "reply", character: "lyra" }, actor: "lyra", text: "Lyra charms the bandit." }]
  await assert.rejects(core.processTurnReply({ turnId: "turn-1", characterId: "lyra", originalPlayerInput: "I charm the bandit.", story }), /store is down/)
  const failed = game.records.get("turn-1").characters.find((c: { id: string }) => c.id === "lyra")
  assert.equal(failed.isComplete, false, "a cast that failed to resolve leaves the turn unspent")
  assert.equal(failed.rollRequired?.cast?.spell, "charm-person")
  down = false
  await core.resolvePlayerRollResult({ turnId: "turn-1", characterId: "lyra", result: 10 })
  const done = game.records.get("turn-1").characters.find((c: { id: string }) => c.id === "lyra")
  assert.deepEqual([done.isComplete, done.rollRequired], [true, undefined])
  assert.equal(game.records.get("turn-1").story.filter((beat: StoryBeat) => beat.kind === "feature" && beat.name === "Charm Person").length, 1)
}

// An NPC who runs for good without naming where leaves the reach of the hero beside it, and draws their Opportunity
// Attack (SRD 5.2.1), as one that names where it runs does.
async function fleeDrawsAttack() {
  const game = memoryGame()
  const branka = JSON.parse(readFileSync("content/settings/realm-of-myr/adventures/welcome-to-kordavos/characters/branka-stoneveil.json", "utf8")).sheet
  const turn = game.records.get("turn-1")
  turn.mode = "combat"
  turn.characters = [
    { id: "branka", name: "Branka", type: "pc", userId: "fixture-player", controlledBy: "ai", sheet: branka, hitPoints: 12, initiative: 20, isComplete: true, hasReplied: true, position: { x: 0, y: 0 } },
    { id: "bandit", name: "Bandit", type: "npc", statBlock: "bandit", hitPoints: 11, initiative: 5, isComplete: false, hasReplied: false, position: { x: 5, y: 0 } },
  ]
  game.ports.content.floor = async () => ({ solids: [], doors: [], places: [], cast: [], party: [], spare: [] }) as never
  game.ports.llm.generateObject = (async (args: { schema: z.ZodTypeAny }) => {
    const shape = (z.toJSONSchema(args.schema) as { properties?: Record<string, unknown> }).properties ?? {}
    if ("actionType" in shape) return { object: args.schema.parse({ actionSummary: "The bandit runs.", actionType: "flee", beats: [{ kind: "action", who: "bandit", text: "The bandit bolts." }] }) }
    return { object: args.schema.parse({ beats: [{ kind: "narration", text: "Dust settles." }] }) }
  }) as GmPorts["llm"]["generateObject"]
  await createGmCore(game.ports).processNpcTurnsAfterCurrent("turn-1")
  const after = game.records.get("turn-1")
  const struck = after.story.some((beat: StoryBeat) => beat.kind === "feature" && beat.name === "Opportunity Attack" && beat.character === "branka")
  assert.ok(struck || after.reaction?.offer?.id === "opportunity-attack", "the fleeing bandit draws Branka's Opportunity Attack")
  const bandit = after.characters.find((c: { id: string }) => c.id === "bandit")
  if (struck) assert.ok(bandit.fled || bandit.hitPoints === 0, "the bandit is gone or down")
}

// A monster thinks for many seconds. What players do meanwhile stands beside what it did: coins moved to the Party
// Pack stay moved, a friend who joined stays, and a second run of the same monster's turn is not told twice.
async function slowMonsterKeepsTheTable() {
  const start = () => {
    const game = memoryGame()
    const branka = JSON.parse(readFileSync("content/settings/realm-of-myr/adventures/welcome-to-kordavos/characters/branka-stoneveil.json", "utf8")).sheet
    const turn = game.records.get("turn-1")
    turn.mode = "combat"
    turn.characters = [
      { id: "branka", name: "Branka", type: "pc", userId: "fixture-player", sheet: { ...branka, copper: 900 }, hitPoints: 12, initiative: 20, isComplete: true, hasReplied: true },
      { id: "bandit", name: "Bandit", type: "npc", statBlock: "bandit", hitPoints: 11, initiative: 5, isComplete: false, hasReplied: false },
    ]
    return game
  }
  const thinks = (game: ReturnType<typeof memoryGame>, meanwhile: () => Promise<void> | void) => {
    let first = true
    game.ports.llm.generateObject = (async (args: { schema: z.ZodTypeAny }) => {
      if (first) {
        first = false
        await meanwhile()
      }
      return {
        object: args.schema.parse({
          actionSummary: "The bandit yields.",
          actionType: "yield",
          beats: [{ kind: "action", who: "bandit", text: "The bandit hands Branka a brass key." }],
          effects: [{ targetId: "branka", equipmentToAdd: [{ name: "Brass Key" }] }],
        }),
      }
    }) as GmPorts["llm"]["generateObject"]
  }
  const handed = (game: ReturnType<typeof memoryGame>) => game.records.get("turn-1").story.filter((beat: { text?: string }) => beat.text?.includes("brass key")).length

  const game = start()
  const elsewhere = { kind: "narration", by: { step: "reply", character: "branka" }, text: "Branka stows her coins." }
  thinks(game, () => {
    const turn = game.records.get("turn-1")
    turn.characters.find((c: { id: string }) => c.id === "branka").sheet.copper = 0
    turn.characters.push({ id: "milos", name: "Milos", type: "pc", userId: "u2", hitPoints: 9, initiative: 1, isComplete: true, hasReplied: true })
    turn.story.push(clone(elsewhere))
  })
  await createGmCore(game.ports).processNpcTurnsAfterCurrent("turn-1")
  const after = game.records.get("turn-1")
  const branka = after.characters.find((c: { id: string }) => c.id === "branka")
  assert.equal(handed(game), 1)
  assert.ok(JSON.stringify(branka).includes("Brass Key"), "the monster's own change to the hero lands")
  assert.equal(branka.sheet.copper, 0, "coins moved while it thought stay moved")
  assert.ok(after.characters.some((c: { id: string }) => c.id === "milos"), "a hero who joined while it thought stays")
  assert.ok(after.story.some((beat: { text?: string }) => beat.text === elsewhere.text), "what was told while it thought stays")
  assert.ok(!game.writes.includes("turns:updateTurn"), "the turn is never written whole")

  // Continue pressed in two tabs: the second run finishes the bandit's turn while the first still thinks.
  const twice = start()
  thinks(twice, () => createGmCore(twice.ports).processNpcTurnsAfterCurrent("turn-1"))
  await createGmCore(twice.ports).processNpcTurnsAfterCurrent("turn-1")
  assert.equal(handed(twice), 1, "one turn is told once")

  // The round ended while it thought: the turn it belonged to is left as it was told.
  const gone = start()
  thinks(gone, () => {
    gone.records.get("fixture-adventure").currentTurnId = "turn-2"
  })
  await createGmCore(gone.ports).processNpcTurnsAfterCurrent("turn-1").catch(() => undefined)
  assert.equal(handed(gone), 0, "a turn the game has left is not written")
}

// A hero's standing orders, a level taken, and an AI companion's roll each merge only the characters they changed. A
// beat another hero commits meanwhile, as in parallel exploration, is kept.
async function heroWritesMerge() {
  const otherBeat = { kind: "narration", by: { step: "reply", character: "lyra" }, text: "Lyra slips past the gate." }
  const commitElsewhere = (game: ReturnType<typeof memoryGame>, otherId: string) => {
    const turn = game.records.get("turn-1")
    turn.story.push(clone(otherBeat))
    turn.characters.find((c: { id: string }) => c.id === otherId).hitPoints = 1
  }
  const kept = (game: ReturnType<typeof memoryGame>, otherId: string, label: string) => {
    const after = game.records.get("turn-1")
    assert.ok(
      after.story.some((b: { text?: string }) => b.text === otherBeat.text),
      `${label}: another hero's beat is kept`
    )
    assert.equal(after.characters.find((c: { id: string }) => c.id === otherId).hitPoints, 1, `${label}: another beat's change to a character is kept`)
    assert.ok(!game.writes.includes("turns:updateTurn"), `${label}: the turn is never written whole`)
  }
  // Another lane commits just after the call first reads the turn.
  const raceFirstRead = (game: ReturnType<typeof memoryGame>, otherId: string) => {
    const getTurn = game.ports.store.getTurn
    let reads = 0
    game.ports.store.getTurn = async (args) => {
      const read = await getTurn(args)
      if (++reads === 1) commitElsewhere(game, otherId)
      return read
    }
  }

  const orders = memoryGame()
  raceFirstRead(orders, "garlan-ironfist")
  await createGmCore(orders.ports).setStandingOrders({ turnId: "turn-1", characterId: "mira", orders: { "opportunity-attack": "never" } })
  assert.deepEqual(orders.records.get("turn-1").characters.find((c: { id: string }) => c.id === "mira").standingOrders, { "opportunity-attack": "never" })
  kept(orders, "garlan-ironfist", "standing orders")

  const level = memoryGame()
  const owed = level.records.get("turn-1").characters.find((c: { id: string }) => c.id === "mira")
  owed.levelDue = 2
  raceFirstRead(level, "garlan-ironfist")
  const taken = await createGmCore(level.ports).levelUpHero({ turnId: "turn-1", characterId: "mira", choices: autoChoices(owed.sheet) })
  assert.ok(!("problems" in taken && taken.problems), "the level is taken")
  assert.equal(level.records.get("turn-1").characters.find((c: { id: string }) => c.id === "mira").sheet.level, 2)
  kept(level, "garlan-ironfist", "a level taken")

  // The companion's attack roll is told while another hero's beat commits.
  const companion = memoryGame()
  const branka = JSON.parse(readFileSync("content/settings/realm-of-myr/adventures/welcome-to-kordavos/characters/branka-stoneveil.json", "utf8")).sheet
  const turn = companion.records.get("turn-1")
  turn.mode = "exploration"
  turn.characters = [
    { id: "branka", name: "Branka", type: "pc", userId: "fixture-player", controlledBy: "ai", sheet: branka, hitPoints: 12, initiative: 20, isComplete: false, hasReplied: false },
    { id: "bandit", name: "Bandit", type: "npc", statBlock: "bandit", hitPoints: 11, initiative: 5, isComplete: true, hasReplied: true },
    { id: "watcher", name: "Watcher", type: "npc", statBlock: "bandit", hitPoints: 11, initiative: 1, isComplete: true, hasReplied: true },
  ]
  let checked = false
  companion.ports.llm.generateObject = (async (args: { schema: z.ZodTypeAny }) => {
    const shape = (z.toJSONSchema(args.schema) as { properties?: Record<string, unknown> }).properties ?? {}
    if ("check" in shape) {
      checked = true
      return { object: args.schema.parse({ check: "attack", weapon: "warhammer", target: "bandit" }) }
    }
    if (checked) commitElsewhere(companion, "watcher")
    return { object: args.schema.parse({ beats: [{ kind: "action", who: "branka", text: "Branka swings at the bandit." }] }) }
  }) as GmPorts["llm"]["generateObject"]
  await createGmCore(companion.ports).processAiPcTurn({ turnId: "turn-1", characterId: "branka", adventure: companion.records.get("fixture-adventure") })
  assert.ok(checked, "the companion attacks")
  kept(companion, "watcher", "an AI companion's roll")
  assert.equal(companion.records.get("turn-1").characters.find((c: { id: string }) => c.id === "branka").isComplete, true, "the companion's turn is done")
}

// A Convex database of a few tables in memory, enough for the hosted queue's and the turn's guards.
function tableDb(rows: Record<string, { _table: string } & Record<string, unknown>>) {
  const records = new Map<string, any>(Object.entries(rows).map(([id, row]) => [id, { _id: id, ...clone(row) }]))
  let made = 0
  const db = {
    get: async (id: string) => clone(records.get(id) ?? null),
    patch: async (id: string, patch: object) => void Object.assign(records.get(id), clone(patch)),
    delete: async (id: string) => void records.delete(id),
    insert: async (table: string, value: object) => {
      const id = `${table}-${++made}`
      records.set(id, { _id: id, _table: table, ...clone(value) })
      return id
    },
    query: (table: string) => {
      const eqs: [string, unknown][] = []
      let desc = false
      const rowsOf = () => {
        const found = [...records.values()].filter((r) => r._table === table && eqs.every(([key, value]) => r[key] === value))
        return clone(desc ? found.reverse() : found)
      }
      const query = {
        withIndex(_name: string, predicate: (q: any) => unknown) {
          const builder = { eq: (key: string, value: unknown) => (eqs.push([key, value]), builder) }
          predicate(builder)
          return query
        },
        order(order: string) {
          desc = order === "desc"
          return query
        },
        collect: async () => rowsOf(),
        take: async (n: number) => rowsOf().slice(0, n),
        first: async () => rowsOf()[0] ?? null,
        unique: async () => rowsOf()[0] ?? null,
      }
      return query
    },
  }
  return { records, db }
}

// The hosted queue and the turn's writes refuse what can no longer be played: a job on an ended game, a second beat for
// one hero, a job left from a turn the game has moved on from, a write to a turn that is not the current one, and a
// gear commit worked out from a pack or merchant that has since changed.
async function hostedGuards() {
  process.env.STORE_SERVER_SECRET ??= "gm-core-check"
  const call = (fn: unknown, ctx: unknown, args: object): Promise<any> =>
    (fn as { _handler(ctx: unknown, args: unknown): Promise<any> })._handler(ctx, { ...args, secret: process.env.STORE_SERVER_SECRET })
  const hero = { id: "branka", type: "pc", userId: "u1", hasReplied: false, isComplete: false }
  const game = () =>
    tableDb({
      adv: { _table: "adventures", status: "active", currentTurnId: "t2", host: { userId: "host", deviceId: "d1", seenAt: Date.now() }, ownerId: "host", playerIds: ["u1"] },
      t1: { _table: "turns", adventureId: "adv", order: 1, story: [], characters: [hero], mode: "combat" },
      t2: { _table: "turns", adventureId: "adv", order: 2, story: [], characters: [hero], mode: "combat" },
    })
  const job = { adventureId: "adv", turnId: "t2", userId: "u1", characterId: "branka" }

  // queueJob: no job on an ended game.
  const ended = game()
  Object.assign(ended.records.get("adv"), { status: "completed", endedAt: 1 })
  await assert.rejects(() => call(queueJob, { db: ended.db }, { ...job, kind: "reply", text: "Hi" }), /ended|complete/)

  // queueJob: a pass behind a reply waiting for the same hero is refused. A roll is not a second beat.
  const doubled = game()
  await call(queueJob, { db: doubled.db }, { ...job, kind: "reply", text: "Hi" })
  await assert.rejects(() => call(queueJob, { db: doubled.db }, { ...job, kind: "skip" }), /on its way/)
  await call(queueJob, { db: doubled.db }, { ...job, kind: "roll", result: 12 })

  // claimJob: a job queued in the turn the game has left fails, and the current turn's job is claimed.
  const stale = game()
  stale.records.set("old", { _id: "old", _table: "gmJobs", ...job, turnId: "t1", kind: "reply", status: "queued", createdAt: 1 })
  stale.records.set("new", { _id: "new", _table: "gmJobs", ...job, kind: "reply", status: "queued", createdAt: 2 })
  const claimed = await call(claimJob, { db: stale.db }, { adventureId: "adv", userId: "host" })
  assert.equal(claimed?._id, "new")
  assert.equal(stale.records.get("old").status, "failed", "the stale job fails")
  const presenceRows = [...stale.records.values()].filter((r) => r._table === "hostPresence" && r.adventureId === "adv")
  assert.equal(presenceRows.length, 1, "claimJob records hostPresence row without dirtying adventures")

  // A hero is one hero, by their key or by their bare id, and a hosted game's seats are the host app's to change.
  const lobby = (extra: object = {}) => tableDb({ adv: { _table: "adventures", status: "waitingForPlayers", ownerId: "host", playerIds: ["host"], players: [{ userId: "host", characterId: "characters/host/branka.json" }], ...extra } })
  const open = lobby()
  await assert.rejects(() => call(joinAdventure, { db: open.db }, { adventureId: "adv", userId: "u1", characterId: "characters/u1/branka.json" }), /already taken/)
  await assert.rejects(() => call(addAiCompanion, { db: open.db }, { adventureId: "adv", requesterId: "host", characterId: "branka" }), /already taken/)
  await call(addAiCompanion, { db: open.db }, { adventureId: "adv", requesterId: "host", characterId: "characters/host/milos.json" })
  assert.equal(open.records.get("adv").players.length, 2)
  const table = lobby({ host: { userId: "host", deviceId: "d1", seenAt: Date.now(), open: 2 }, playerIds: ["host", "u1"], players: [{ userId: "u1", characterId: "characters/u1/aria.json" }] })
  await assert.rejects(() => call(addAiCompanion, { db: table.db }, { adventureId: "adv", requesterId: "host", characterId: "characters/host/milos.json" }), /host's app/)

  // repaint: a portrait still being painted is found behind any number of later jobs.
  const paint = { _table: "gmJobs", adventureId: "adv", userId: "u1", characterId: "characters/u1/aria.json", createdAt: 1 }
  table.records.set("paint", { _id: "paint", ...paint, kind: "paint", status: "running" })
  for (let i = 0; i < 60; i++) table.records.set(`done-${i}`, { _id: `done-${i}`, ...paint, kind: "ask", status: "done" })
  assert.equal(await call(repaint, { db: table.db }, { adventureId: "adv", userId: "u1", characterId: "characters/u1/aria.json", heroId: "aria" }), "active")

  // removeGuest: what was still to be made for the guest is dropped, and nobody else's is.
  table.records.set("theirs", { _id: "theirs", ...paint, kind: "arrival", status: "queued" })
  table.records.set("other", { _id: "other", ...paint, userId: "u2", kind: "arrival", status: "queued" })
  await call(removeGuest, { db: table.db }, { adventureId: "adv", hostUserId: "host", userId: "u1", name: "Aria" })
  assert.deepEqual([table.records.get("theirs").status, table.records.get("other").status], ["failed", "queued"])

  // The roll a game opens with is its hero's, though an NPC is listed first.
  const opened = tableDb({})
  const first = await call(createAdventureWithFirstTurn, { db: opened.db }, {
    planId: "p", settingId: "s", ownerId: "u1", playerIds: ["u1"], title: "T", startedAt: 1, playerInput: "",
    turn: { encounterId: "e", title: "T", story: [], order: 1, characters: [{ id: "guard", type: "npc" }, hero] },
    rollRequirement: { rollType: "Stealth", difficulty: 12 },
  })
  assert.deepEqual(opened.records.get(first.turnId).characters.map((c: { rollRequired?: object }) => !!c.rollRequired), [false, true])

  // Deleting a game leaves nothing of it behind, and nothing of another's gone.
  const gone = game()
  for (const [table, adventureId] of [["hostPresence", "adv"], ["turnWatches", "adv"], ["gmJobs", "adv"], ["hostPresence", "elsewhere"], ["turnWatches", "elsewhere"]]) await gone.db.insert(table, { adventureId })
  await call(deleteAdventureCascade, { db: gone.db }, { adventureId: "adv" })
  assert.deepEqual([...gone.records.values()].map((r) => r.adventureId), ["elsewhere", "elsewhere"])

  // mergeTurn and submitReply write only the current turn of a game still on.
  const writes = game()
  const beat = { kind: "narration", text: "Late." }
  await assert.rejects(() => call(mergeTurn, { db: writes.db }, { turnId: "t1", appendStory: [beat] }), /current turn/)
  await assert.rejects(() => call(submitReply, { db: writes.db }, { turnId: "t1", characterId: "branka", story: [beat] }), /current turn/)
  await call(mergeTurn, { db: writes.db }, { turnId: "t2", appendStory: [beat] })
  assert.equal(writes.records.get("t2").story.length, 1)
  // Once the game has ended, its last turn takes a hero's own changes, such as a level, and no more story.
  Object.assign(writes.records.get("adv"), { status: "completed", endedAt: 1 })
  await assert.rejects(() => call(mergeTurn, { db: writes.db }, { turnId: "t2", appendStory: [beat] }), /ended/)
  await assert.rejects(() => call(submitReply, { db: writes.db }, { turnId: "t2", characterId: "branka", story: [beat] }), /ended/)
  await call(mergeTurn, { db: writes.db }, { turnId: "t2", patchCharacters: [{ id: "branka", character: { ...hero, levelDue: 2 } }] })
  assert.equal(writes.records.get("t2").characters[0].levelDue, 2)

  // commitGearAndPack: with what the caller read, a commit worked out from a pack that has since changed is refused.
  const gear = game()
  const read = { coins: { gp: 5 }, items: [{ id: "rope" }] }
  gear.records.get("adv").partyPack = clone(read)
  const trade = { adventureId: "adv", turnId: "t2", patchCharacters: [] }
  await call(commitGearAndPack, { db: gear.db }, { ...trade, partyPack: { coins: { gp: 3 }, items: [{ id: "rope" }] }, expected: { partyPack: { items: [{ id: "rope" }], coins: { gp: 5 } } } })
  assert.equal(gear.records.get("adv").partyPack.coins.gp, 3)
  await assert.rejects(
    () => call(commitGearAndPack, { db: gear.db }, { ...trade, partyPack: { coins: { gp: 1 }, items: [] }, expected: { partyPack: read } }),
    /changed/
  )
  assert.equal(gear.records.get("adv").partyPack.coins.gp, 3, "the stale commit writes nothing")
  await assert.rejects(() => call(commitGearAndPack, { db: gear.db }, { ...trade, expected: { merchants: { smith: { sold: 1 } } } }), /changed/)
  await assert.rejects(
    () => call(commitGearAndPack, { db: gear.db }, { ...trade, patchCharacters: [{ id: "branka", character: hero }], expected: { characters: [{ id: "branka", character: { ...hero, hitPoints: 3 } }] } }),
    /changed/
  )
  // A fine is paid with the coins that pay it, and a second one worked out from the same read is refused.
  const fined = { incidents: [{ id: "one", status: "fined" }] }
  await call(commitGearAndPack, { db: gear.db }, { ...trade, crime: fined, expected: { crime: null } })
  assert.deepEqual(gear.records.get("adv").crime, fined)
  await assert.rejects(() => call(commitGearAndPack, { db: gear.db }, { ...trade, crime: { incidents: [] }, expected: { crime: null } }), /changed/)
  assert.deepEqual(gear.records.get("adv").crime, fined)
  // Without it, the commit lands as before.
  await call(commitGearAndPack, { db: gear.db }, { ...trade, partyPack: read })
  assert.equal(gear.records.get("adv").partyPack.coins.gp, 5)
}

async function phase0Guards() {
  process.env.STORE_SERVER_SECRET ??= "gm-core-check"
  const call = (fn: unknown, ctx: unknown, args: object): Promise<any> =>
    (fn as { _handler(ctx: unknown, args: unknown): Promise<any> })._handler(ctx, { ...args, secret: process.env.STORE_SERVER_SECRET })

  // 0.1: legacy completion sets status: "completed" alongside endedAt.
  const patches: any[] = []
  const game = memoryGame()
  game.ports.store.patchAdventure = async (args) => {
    patches.push(args)
  }
  await createAdvanceTurnFinalizationService(game.ports).markAdventureCompleteWithoutNextEncounter("adv-1")
  assert.equal(patches.length, 1)
  assert.equal(patches[0].patch.status, "completed")
  assert.equal(typeof patches[0].patch.endedAt, "number")

  // 0.2: joinAdventure rejects active/started games.
  const advs = new Map<string, any>([
    ["active", { _id: "active", status: "active", runType: "campaign", players: [], playerIds: [] }],
    ["started", { _id: "started", status: "waitingForPlayers", currentTurnId: "t1", runType: "campaign", players: [], playerIds: [] }],
  ])
  const joinDb = { get: async (id: string) => advs.get(id) ?? null }
  await assert.rejects(() => call(joinAdventure, { db: joinDb }, { adventureId: "active", userId: "u2", characterId: "c2" }), /already started/)
  await assert.rejects(() => call(joinAdventure, { db: joinDb }, { adventureId: "started", userId: "u2", characterId: "c2" }), /already started/)

  // 0.3: turnAudio attempt + status guards stop stale workers from overwriting ready rows.
  let audioRow: any = null
  const audioDb = {
    query: (table: string) => {
      assert.equal(table, "turnAudio")
      return {
        withIndex: () => ({ unique: async () => (audioRow ? clone(audioRow) : null) }),
      }
    },
    insert: async (_table: string, doc: any) => {
      audioRow = { _id: "audio-1", ...clone(doc) }
      return "audio-1"
    },
    patch: async (_id: string, patch: any) => {
      audioRow = { ...audioRow, ...clone(patch) }
    },
  }
  const first = await call(claimTurnAudioGeneration, { db: audioDb }, { turnId: "t1", adventureId: "a1", storyHash: "h1", requestedBy: "u1" })
  assert.equal(first.claimed, true)
  assert.equal(first.attempt, 1)
  // Simulate stale reclaim after >5 min.
  audioRow.updatedAt = Date.now() - 10 * 60 * 1000
  const second = await call(claimTurnAudioGeneration, { db: audioDb }, { turnId: "t1", adventureId: "a1", storyHash: "h1", requestedBy: "u2" })
  assert.equal(second.claimed, true)
  assert.equal(second.attempt, 2)
  // Worker 1 (stale attempt 1) cannot finalize or fail while worker 2 owns attempt 2.
  assert.equal(await call(failTurnAudio, { db: audioDb }, { turnId: "t1", storyHash: "h1", attempt: 1, error: "timed out" }), false)
  assert.equal(audioRow.status, "generating")
  // Worker 2 finalizes cleanly.
  assert.equal(
    await call(finalizeTurnAudio, { db: audioDb }, { turnId: "t1", storyHash: "h1", attempt: 2, segments: [], usage: { ttsInputTokens: 1, ttsOutputTokens: 1, chargedTokens: 1 } }),
    true
  )
  assert.equal(audioRow.status, "ready")
  // Neither stale attempt nor untagged fail can overwrite a ready row.
  assert.equal(await call(failTurnAudio, { db: audioDb }, { turnId: "t1", storyHash: "h1", attempt: 1, error: "late error" }), false)
  assert.equal(await call(failTurnAudio, { db: audioDb }, { turnId: "t1", storyHash: "h1", error: "late error" }), false)
  assert.equal(audioRow.status, "ready")

  // Phase 1A: Convex submitReply rejects overwriting an awaiting_roll or complete character slot.
  const slotTurn = {
    _id: "slot-turn",
    adventureId: "slot-adventure",
    story: [],
    characters: [
      { id: "c-done", hasReplied: true, isComplete: true },
      { id: "c-roll", hasReplied: true, isComplete: false, rollRequired: { check: { kind: "skill", skill: "persuasion" }, rollType: "Persuasion", difficulty: 12, modifier: 2, mode: "normal" } },
    ],
  }
  const slotDb = {
    get: async (id: string) => (id === "slot-turn" ? clone(slotTurn) : id === "slot-adventure" ? { _id: id, status: "active", currentTurnId: "slot-turn" } : null),
    patch: async () => {
      throw new Error("submitReply must not patch when slot is not pending")
    },
  }
  await assert.rejects(() => call(submitReply, { db: slotDb }, { turnId: "slot-turn", characterId: "c-done", story: [] }), /already acted/)
  await assert.rejects(() => call(submitReply, { db: slotDb }, { turnId: "slot-turn", characterId: "c-roll", story: [] }), /already acted/)

  // Phase 1C (adventure lifecycle): guarded status transitions & terminal completed guard.
  const lifecycleAdvs = new Map<string, any>([
    ["lobby", { _id: "lobby", status: "waitingForPlayers" }],
    ["live", { _id: "live", status: "active", currentTurnId: "t1", currentEncounterId: "e1" }],
    ["done", { _id: "done", status: "completed", endedAt: 1000, currentTurnId: "t1", currentEncounterId: "e1" }],
  ])
  const lifecycleDb = {
    get: async (id: string) => (lifecycleAdvs.has(id) ? clone(lifecycleAdvs.get(id)) : null),
    patch: async (id: string, patch: any) => {
      lifecycleAdvs.set(id, { ...lifecycleAdvs.get(id), ...clone(patch) })
    },
  }
  await assert.rejects(() => call(patchAdventure, { db: lifecycleDb }, { adventureId: "lobby", patch: { status: "completed" } }), /Invalid adventure status transition/)
  await assert.rejects(() => call(patchAdventureMinimal, { db: lifecycleDb }, { adventureId: "done", patch: { status: "active" } }), /Invalid adventure status transition/)
  await assert.rejects(
    () =>
      call(
        commitWikiTurnAdvance,
        { db: lifecycleDb },
        { adventureId: "done", expectedCurrentTurnId: "t1", expectedCurrentEncounterId: "e1", nextEncounterId: "e2", title: "Next", story: [], characters: [], order: 2 }
      ),
    /already ended/
  )
  await assert.rejects(
    () => call(createTurnMinimal, { db: lifecycleDb }, { adventureId: "done", encounterId: "e2", title: "Next", story: [], characters: [], order: 2 }),
    /already ended/
  )
  // A finished game's record is closed: a beat that lands late changes nothing. Only its narrators' voices still do.
  const done = clone(lifecycleAdvs.get("done"))
  for (const patch of [{ currentTurnId: "t9" }, { partyPack: { copper: 5, gear: [], items: [] } }, { worldState: { flags: {} } }, { endedAt: 5000 }]) {
    await assert.rejects(() => call(patchAdventure, { db: lifecycleDb }, { adventureId: "done", patch: { ...patch, updatedAt: 3000 } }), /already ended/)
  }
  assert.deepEqual(lifecycleAdvs.get("done"), done)
  await call(patchAdventure, { db: lifecycleDb }, { adventureId: "done", patch: { voiceAssignments: [{ characterId: "vesk", voice: "Kore" }], updatedAt: 3000 } })
  assert.equal(lifecycleAdvs.get("done").voiceAssignments.length, 1)
  // A game that ends says so both ways, whichever way it was told.
  for (const [id, patch] of Object.entries({ byStatus: { status: "completed" }, byTime: { endedAt: 4000 } })) {
    lifecycleAdvs.set(id, { _id: id, status: "active" })
    await call(patchAdventure, { db: lifecycleDb }, { adventureId: id, patch })
    assert.equal(lifecycleAdvs.get(id).status, "completed", id)
    assert.equal(typeof lifecycleAdvs.get(id).endedAt, "number", id)
  }
  assert.equal(lifecycleAdvs.get("byTime").endedAt, 4000)
  await call(patchAdventure, { db: lifecycleDb }, { adventureId: "lobby", patch: { status: "active" } })
  assert.equal(lifecycleAdvs.get("lobby").status, "active")
  await call(patchAdventureMinimal, { db: lifecycleDb }, { adventureId: "lobby", patch: { status: "completed", endedAt: 2000 } })
  assert.equal(lifecycleAdvs.get("lobby").status, "completed")
}

async function main() {
  const originalRandom = Math.random
  const originalConsole = { ...console }
  Math.random = () => 0.8
  console.log = console.warn = console.error = () => {}
  try {
    await packageBoundary()
    adventureRules()
    npcTurnRules()
    await npcFixedOutcome()
    roundBudget()
    lootFindings()
    levelFindings()
    questionsStayInTheScene()
    rollsEndWithTheRound()
    await replayTurn()
    await quietRoundEnd()
    await gmDecidesWhenToLeave()
    await judgedRoundEnd()
    await characterPrompts()
    await accessAndInstanceIsolation()
    await extraAttack()
    await roundEndStanding()
    await companionTurn()
    await reactionReadFresh()
    await reactionAnsweredOnce()
    await castKeepsTurn()
    await fleeDrawsAttack()
    await slowMonsterKeepsTheTable()
    await heroWritesMerge()
    await phase0Guards()
    await hostedGuards()
  } finally {
    Math.random = originalRandom
    Object.assign(console, originalConsole)
  }
  console.log(
    "GM core: browser bundle, dependency boundary, 7-call prompt/schema/write parity, 9 character prompts, NPC death, waiting, memory, rules, fixed outcomes and the check menu with its stakes, ledger ranking, round budget, loot and its refusals, questions kept in the scene, the quiet round end after a question, a judged round's end, rolls ending with the round, Extra Attack's second roll, who stands as the round ends, the AI companion's world and fight, a reaction read fresh in the NPCs' loop and answered once, a cast that keeps the turn until it resolves, a flight that draws Opportunity Attacks, hero writes merged beside another beat, access, AI companion, instance isolation, duplicate/stale/invalid transitions, hosted queue and turn write guards passed."
  )
}
main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
