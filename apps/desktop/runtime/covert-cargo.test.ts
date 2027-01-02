import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import type { Llm } from "@d20/gm-core"
import { conditionWords } from "@d20/gm-core/sheet/conditions"
import { withDamage } from "@d20/gm-core/sheet/death"
import { placeCharacters, standingWords } from "@d20/gm-core/sheet/placement"
import { metres } from "@d20/gm-core/sheet/space"
import { storyText } from "@d20/gm-core/story/render"
import { setDiceSource } from "@d20/gm-core/utils/game-utils"
import { findCurrentActor, isDying } from "@d20/gm-core/utils/turn-actors"
import { buildLocalWikiTurnCharacters } from "@d20/gm-core/wiki-adventures/characters"
import { castIdFor, partyScene, portraitFor, sceneFor } from "./scenes-node"
import { encounterFloor } from "./floor"
import { game, type Packs, suggest, transitionsOf } from "./game"
import { type HostJob, type HostPost, hostLoop } from "./host"
import { judgeSays, leadingTo } from "./judged-way"
import { LocalStore } from "./store"

const packs: Packs = JSON.parse(readFileSync(new URL("../src-tauri/resources/packs.json", import.meta.url), "utf8"))
const pack = packs["covert-cargo"]
console.log = console.warn = console.error = () => {}
const unused = async (): Promise<never> => {
  throw new Error("Unexpected model request")
}

test("every Covert Cargo encounter has a 3D scene with a figure and a portrait for everyone in it", () => {
  const players = pack.artifacts.manifest.premadeCharacterIds.map((characterId) => ({ characterId, userId: "local-player" }))
  const encounters = Object.values(pack.artifacts.encounters)
  assert.equal(encounters.length, 13)
  for (const encounter of encounters) {
    const authored = sceneFor(encounter.id)
    assert.ok(authored, `${encounter.id} has no scene`)
    const characters = buildLocalWikiTurnCharacters({ artifacts: pack.artifacts, encounter, players })
    const scene = partyScene(authored, characters)
    assert.deepEqual(scene.staging, authored.staging, `${encounter.id}: the premade party stands in its authored places`)
    for (const c of characters) {
      assert.ok(castIdFor(scene.staging.cast, c), `${encounter.id}: ${c.name} has no figure`)
      // Thalbern brings his art from The Midnight Summons, and the men of Nightfall at the Pier theirs from later adventures.
      assert.match(portraitFor(scene, c) ?? "", /^\/stage\/fixtures\/(covert-cargo|the-midnight-summons|welcome-to-kordavos|the-road-to-kordavos)\/[a-z-]+-portrait\.jpg$/, `${encounter.id}: ${c.name}`)
    }
  }
})

test("Poppen and Thalbern open unseen, and stay so through a skip, doing nothing and a Sneak", async () => {
  const POPPEN = "1749307435667"
  for (const [how, sneaks] of [["skip", false], ["do nothing", false], ["skip", true], ["do nothing", true]] as const) {
    const dir = mkdtempSync(join(tmpdir(), "d20-unseen-"))
    const store = new LocalStore(join(dir, "save.sqlite"), transitionsOf(packs))
    // The model writes his words, and reads even a bare "do nothing" as hiding.
    const llm = { generateText: unused, generateObject: async () => ({ object: { beats: [{ kind: "action", who: POPPEN, text: "Poppen keeps still in the brush.", private: true }], check: "hide", fight: false } }) } as unknown as Llm
    try {
      const play = game(store, packs, llm)
      await play({ kind: "start", provider: "claude", adventure: "covert-cargo" })
      const poppen = () => store.current().characters.find((c) => c.id === POPPEN)!
      const rolls = () => store.current().story.filter((beat) => beat.kind === "roll").length
      assert.deepEqual(store.current().characters.filter((c) => c.conditions?.some((entry) => entry.id === "invisible")).map((c) => c.id).sort(), [POPPEN, "thalbern"])
      const turnId = store.current()._id
      if (sneaks) {
        setDiceSource(() => 0.99)
        const from = poppen().position!
        await play({ kind: "step", turnId, characterId: POPPEN, command: { at: { x: from.x, y: from.y - 15 }, how: "walk", sneak: true } })
        assert.equal(rolls(), 1)
      }
      await play(how === "skip" ? { kind: "skip", turnId, characterId: POPPEN } : { kind: "reply", turnId, characterId: POPPEN, text: "do nothing" })
      assert.equal(rolls(), sneaks ? 1 : 0, `${how}, sneaks ${sneaks}`)
      assert.equal(poppen().rollRequired, undefined)
      assert.equal(poppen().isComplete, true)
      assert.deepEqual(poppen().conditions?.map((entry) => entry.id), ["invisible"])
    } finally {
      setDiceSource()
      store.close()
      rmSync(dir, { recursive: true, force: true })
    }
  }
})

test("the real core walks Covert Cargo from the pier into the cabin and back to Kordavos, with map staging for the GM", async () => {
  const dir = mkdtempSync(join(tmpdir(), "d20-cargo-"))
  const store = new LocalStore(join(dir, "save.sqlite"), transitionsOf(packs))
  try {
    await game(store, packs, { generateText: unused, generateObject: unused })({ kind: "start", provider: "claude", adventure: "covert-cargo" })
    assert.equal(store.current().encounterId, "the-shipment")
    // Everyone starts where the pier's floor stages them, in feet: Poppen's bushes are at (-5, 4.3) metres.
    const feet = (name: string) => {
      const at = store.current().characters.find((c) => c.name === name)?.position
      return at && [Math.round(at.x * 10) / 10, Math.round(at.y * 10) / 10]
    }
    assert.deepEqual(feet("Poppen Quickfoot"), [-16.4, 14.1])
    assert.ok(
      store.current().characters.every((c) => c.position),
      "someone on the pier has no position"
    )
    const prompts: string[] = []
    for (const next of ["the-fake", "battle-on-the-boat", "the-crate", "return-to-the-city"]) {
      store.current().characters.forEach((c) => {
        c.hasReplied = true
        c.isComplete = true
      })
      store.save()
      const llm: Llm = {
        generateText: unused,
        generateObject: async ({ schema, prompt }) => {
          prompts.push(prompt)
          return { object: schema.parse({ nextEncounterId: next, beats: [{ kind: "narration", text: `On to ${next}.` }], adventurePatch: {} }) }
        },
      }
      await game(store, packs, leadingTo(store, next, llm))({ kind: "continue", turnId: store.current()._id })
      assert.equal(store.current().encounterId, next)
      // A new encounter stages everyone afresh: in the cabin fight Thalbern's thicket is at (-1.4, -6.4) metres.
      assert.ok(
        store.current().characters.every((c) => c.position),
        `${next}: someone has no position`
      )
      if (next === "battle-on-the-boat") assert.deepEqual(feet("Thalbern"), [-4.6, -21])
      const floor = await encounterFloor(next)
      assert.ok(floor, next)
      const where = standingWords(placeCharacters(store.current().characters, floor), floor) ?? ""
      assert.match(where, /- Lyra Silvanus, /)
      assert.match(where, /- Poppen Quickfoot, /)
      assert.match(where, /- Thalbern, /)
    }
    // Nobody knows what the crate holds, so no prompt may say, not even in a flag's name.
    for (const prompt of prompts) assert.doesNotMatch(prompt, /oath ?stone|sitting stone|stone seat|carved stone|seat of old/i)
    // The GM saw the pier's places while deciding the first move.
    assert.match(prompts[0], /the cabin door/)
    // And who knows whom: the rule every adventure gets, and this adventure's premise.
    assert.match(prompts[0], /WHO KNOWS WHAT:/)
    assert.match(prompts[0], /ADVENTURE PREMISE[^\n]*\nLyra, Poppen and Thalbern have never met/)
    // The two watchers are apart, each unknown to the other until a check passes, and the elves leave when paid.
    assert.match(prompts[0], /Poppen and Thalbern do not know of each other/)
    assert.match(prompts[0], /Perception check, DC 15/)
    assert.match(prompts[0], /Once Silas hands over the payment they leave the boat/)
    // Where everyone stands is the engine's, in feet: Poppen's bushes are 5 metres west of the origin and Reinhard
    // stands in the saloon, so the two are tens of feet apart.
    assert.match(prompts[0], /- Poppen Quickfoot, [^\n]*Reinhard \d\d/)
    assert.match(prompts[0], /- Thalbern, /)
    assert.match(prompts[0], /the thicket on the bank below the stern/)
  } finally {
    store.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test("the premise that the three heroes are strangers reaches the replies offered to a player", async () => {
  const dir = mkdtempSync(join(tmpdir(), "d20-cargo-"))
  const store = new LocalStore(join(dir, "save.sqlite"), transitionsOf(packs))
  try {
    await game(store, packs, { generateText: unused, generateObject: unused })({ kind: "start", provider: "claude", adventure: "covert-cargo" })
    const turn = store.current()
    const actor = findCurrentActor(turn.characters)!
    let prompt = ""
    const llm: Llm = {
      generateText: unused,
      generateObject: async (args) => {
        prompt = args.prompt
        return { object: args.schema.parse({ suggestions: [{ label: "Wait", text: `${actor.name} waits.` }] }) }
      },
    }
    await suggest(store.state, packs, llm, { kind: "suggest", turnId: turn._id, characterId: actor.id })
    assert.match(prompt, /ADVENTURE PREMISE[^\n]*\nLyra, Poppen and Thalbern have never met/)
    assert.match(prompt, /does not say a stranger's name/)
    // Still nothing from the GM's own notes.
    assert.ok(!prompt.includes("Verodynian Oath Stone"))
  } finally {
    store.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

// A model that answers each of the core's requests by its schema. `advance` is the GM's answer on turn advance.
function stubLlm(
  advance: () => Record<string, unknown>,
  npcAction: Record<string, unknown> = { actionSummary: "Cuts at the mage.", beats: [{ kind: "narration", text: "The blade comes down." }], actionType: "attack" }
): Llm {
  return judgeSays({}, {
    generateText: async () => ({ text: "Steel rings in the saloon." }),
    generateObject: async ({ schema }) => {
      const answers = [
        advance(),
        npcAction,
        { beats: [{ kind: "narration", text: "The blade bites deep." }], effects: [] },
        // A plain Strength check, with nothing at stake, so nothing the model says can touch Lyra.
        { check: "strength", difficulty: "very-easy" },
      ]
      for (const answer of answers) {
        const parsed = schema.safeParse(answer)
        if (parsed.success) return { object: parsed.data }
      }
      // The check after each turn for a way out of the scene: none is met.
      if (schema.safeParse({ met: false }).success) return { object: schema.parse({ met: false }) }
      throw new Error("Unexpected model request")
    },
  })
}

// The adventure with no one's turns planned for them, so Reinhard does what the stand-in model says (see
// thrown-overboard.test.ts for the turns the game plans him).
const choosing: Packs = structuredClone(packs)
for (const ref of choosing["covert-cargo"].artifacts.encounters["battle-on-the-boat"].npcRefs) delete ref.throwsOverboard

async function inTheBattle(run: (store: LocalStore, play: (llm: Llm) => Promise<unknown>) => Promise<void>, played = packs) {
  const dir = mkdtempSync(join(tmpdir(), "d20-cargo-"))
  const store = new LocalStore(join(dir, "save.sqlite"), transitionsOf(packs))
  const done = (ids: (c: { type: string }) => boolean) => {
    for (const c of store.current().characters) if (ids(c)) c.hasReplied = c.isComplete = true
    store.save()
  }
  const play = (llm: Llm) => game(store, played, llm)({ kind: "continue", turnId: store.current()._id })
  try {
    await game(store, played, { generateText: unused, generateObject: unused })({ kind: "start", provider: "claude", adventure: "covert-cargo" })
    for (const next of ["the-fake", "battle-on-the-boat"]) {
      done(() => true)
      await play(leadingTo(store, next, stubLlm(() => ({ nextEncounterId: next, beats: [{ kind: "narration", text: `On to ${next}.` }], adventurePatch: {} }))))
    }
    done((c) => c.type === "pc")
    await run(store, play)
  } finally {
    store.close()
    rmSync(dir, { recursive: true, force: true })
  }
}
const lyra = (store: LocalStore) => store.current().characters.find((c) => c.name === "Lyra Silvanus")!

test("a killing blow leaves a hero alive, and nobody comes to the rescue: Thalbern is one of the heroes", async () => {
  await inTheBattle(async (store, play) => {
    assert.deepEqual(
      store
        .current()
        .characters.filter((c) => c.type === "pc")
        .map((c) => c.name)
        .sort(),
      ["Lyra Silvanus", "Poppen Quickfoot", "Thalbern"]
    )
    const fightGoesOn = () => ({ nextEncounterId: "battle-on-the-boat", beats: [{ kind: "narration", text: "Reinhard raises his mace again." }], adventurePatch: {} })
    // The engine's blow takes Lyra to 0, and nothing the model says that round kills her.
    Object.assign(lyra(store), withDamage(lyra(store), lyra(store).hitPoints!).character)
    store.save()
    await play(stubLlm(fightGoesOn))
    assert.equal(store.current().encounterId, "battle-on-the-boat")
    // She is Unconscious and dying.
    assert.deepEqual([lyra(store).hitPoints, lyra(store).healthPercent, lyra(store).dead, conditionWords(lyra(store)).includes("Unconscious")], [0, 0, undefined, true])
    assert.equal(isDying(lyra(store)), true)
    assert.deepEqual(
      store
        .current()
        .characters.filter((c) => c.type === "npc")
        .map((c) => c.name)
        .sort(),
      ["Reinhard", "Silas"]
    )

    // Nor can a patch end the Unconscious of 0 hit points: only healing does.
    for (const c of store.current().characters) c.hasReplied = c.isComplete = true
    store.save()
    const dying = () => ({
      nextEncounterId: "battle-on-the-boat",
      beats: [{ kind: "narration", text: "Lyra goes down on one knee." }],
      adventurePatch: { characterUpdates: [{ characterId: lyra(store).id, conditionsEnded: ["unconscious"] }] },
    })
    await play(stubLlm(dying))
    assert.equal(store.current().encounterId, "battle-on-the-boat")
    assert.deepEqual([lyra(store).hitPoints, lyra(store).dead, conditionWords(lyra(store)).includes("Unconscious")], [0, undefined, true])
    assert.equal(isDying(lyra(store)), true)

    // Silas runs on his turn and is out of the encounter, and the fight ends at the crate.
    for (const c of store.current().characters) if (c.name !== "Silas") c.hasReplied = c.isComplete = true
    for (const c of store.current().characters) if (c.type === "npc" && c.name === "Reinhard") Object.assign(c, { hitPoints: 0, healthPercent: 0, dead: true })
    store.save()
    const runs = { actionSummary: "Silas runs.", beats: [{ kind: "narration", text: "Silas goes over the bow rail." }], actionType: "flee" }
    const round = store.current()._id
    const toTheCrate = stubLlm(() => ({ nextEncounterId: "the-crate", beats: [{ kind: "narration", text: "The river takes him." }], adventurePatch: {} }), runs)
    await play(toTheCrate)
    assert.equal(store.state!.turns.find((t) => t._id === round)!.characters.find((c) => c.name === "Silas")!.fled, true)
    // His run is read before the round ends, on a Continue of its own.
    assert.equal(store.current()._id, round)
    await play(toTheCrate)
    assert.equal(store.current().encounterId, "the-crate")
  })
})

// The model for a round where each NPC walks to the saloon door and does nothing else there.
const walksOff = (): Llm => judgeSays({}, {
  generateText: async () => ({ text: "Boots ring on the boards." }),
  generateObject: async ({ schema }) => {
    for (const answer of [
      { nextEncounterId: "battle-on-the-boat", beats: [{ kind: "narration", text: "The fight goes on." }], adventurePatch: {} },
      { actionSummary: "Walks to the saloon door.", beats: [{ kind: "narration", text: "He turns for the door." }], actionType: "other" },
      { beats: [{ kind: "narration", text: "He reaches the door." }], effects: [] },
      { check: "none", moveTo: "cabinDoor" },
    ]) {
      const parsed = schema.safeParse(answer)
      if (parsed.success) return { object: parsed.data }
    }
    // The check after each turn for a way out of the scene: none is met.
    if (schema.safeParse({ met: false }).success) return { object: schema.parse({ met: false }) }
    throw new Error("Unexpected model request")
  },
})

test("a hero is offered a reaction, the round waits, and the answer plays the NPC's turn on", async () => {
  await inTheBattle(async (store, play) => {
    // Lyra stands 5 feet south of Reinhard, with no one else near. He walks off to the saloon door.
    const reinhard = () => store.current().characters.find((c) => c.name === "Reinhard")!
    const silas = () => store.current().characters.find((c) => c.name === "Silas")!
    lyra(store).position = { x: reinhard().position!.x, y: reinhard().position!.y + 5 }
    silas().hasReplied = silas().isComplete = true
    store.save()
    const was = { at: reinhard().position, story: store.current().story.length, hitPoints: reinhard().hitPoints }
    await play(walksOff())
    // His turn has stopped on the offer and written nothing: he has not moved, and the story is as it was.
    const offered = store.current().reaction
    assert.deepEqual([offered?.offer.id, offered?.offer.to, offered?.npc, offered?.answer], ["opportunity-attack", lyra(store).id, reinhard().id, undefined])
    assert.match(offered?.text ?? "", /Reinhard is leaving Lyra Silvanus's reach/)
    assert.deepEqual([reinhard().position, store.current().story.length, reinhard().isComplete], [was.at, was.story, false])
    // The round waits: playing on changes nothing while the offer stands.
    await play(walksOff())
    assert.ok(store.current().reaction)
    assert.equal(store.current().story.length, was.story)
    // She takes it. His turn is played on with the same reading: she strikes, he walks on, and she has reacted.
    await game(store, choosing, walksOff())({ kind: "react", turnId: store.current()._id, characterId: lyra(store).id, take: true })
    assert.equal(store.current().reaction, undefined)
    const told = store.current().story.slice(was.story)
    assert.deepEqual(
      told.flatMap((beat) => (beat.kind === "feature" ? [[beat.name, beat.character]] : [])),
      [["Opportunity Attack", lyra(store).id]]
    )
    assert.equal(told.filter((beat) => beat.kind === "roll").length, 1)
    assert.notDeepEqual(reinhard().position, was.at)
    assert.equal(reinhard().isComplete, true)
    assert.ok(lyra(store).turnEffects?.some((effect) => effect.id === "reacted"))
  }, choosing)
})

test("a hero who walks out of an NPC's reach is struck at, and one who Disengages is not", async () => {
  const walk = async (check: "none" | "disengage") => {
    let told: { features: string[]; rolls: number } | undefined
    await inTheBattle(async (store) => {
      const reinhard = () => store.current().characters.find((c) => c.name === "Reinhard")!
      lyra(store).position = { x: reinhard().position!.x, y: reinhard().position!.y + 5 }
      // Silas stands by the door she walks to: he is sent off, so only Reinhard's reach is left.
      store.current().characters.find((c) => c.name === "Silas")!.position = { x: 100, y: 100 }
      Object.assign(lyra(store), { hasReplied: false, isComplete: false })
      // Initiative is rolled at random, and she has to act before the men she walks away from.
      for (const c of store.current().characters) c.initiative = c.id === lyra(store).id ? 20 : 5
      store.save()
      const was = store.current().story.length
      const llm = walksOff()
      const picks: Llm = {
        ...llm,
        generateObject: async (request) =>
          request.schema.safeParse({ check, moveTo: "cabinDoor" }).success ? { object: request.schema.parse({ check, moveTo: "cabinDoor" }) } : llm.generateObject(request),
      }
      await game(store, packs, picks)({ kind: "reply", turnId: store.current()._id, characterId: lyra(store).id, text: "Lyra walks to the saloon door." })
      const after = store.current().story.slice(was)
      told = {
        // A blow that drops her is told as she falls ("Down"), which is not what this test is about.
        features: after.flatMap((beat) => (beat.kind === "feature" && beat.name !== "Down" ? [`${beat.name} by ${beat.character === reinhard().id ? "Reinhard" : beat.character}`] : [])),
        rolls: after.filter((beat) => beat.kind === "roll").length,
      }
      assert.equal(!!reinhard().turnEffects?.some((effect) => effect.id === "reacted"), check === "none")
    })
    return told
  }
  // Reinhard takes his Opportunity Attack at once: an NPC follows its standing order with no wait.
  assert.deepEqual(await walk("none"), { features: ["Opportunity Attack by Reinhard"], rolls: 1 })
  assert.deepEqual(await walk("disengage"), { features: [], rolls: 0 })
})

test("an offer no one answers follows the hero's standing order when it runs out", async () => {
  await inTheBattle(async (store, play) => {
    const reinhard = () => store.current().characters.find((c) => c.name === "Reinhard")!
    const silas = () => store.current().characters.find((c) => c.name === "Silas")!
    lyra(store).position = { x: reinhard().position!.x, y: reinhard().position!.y + 5 }
    silas().hasReplied = silas().isComplete = true
    store.save()
    const was = store.current().story.length
    await play(walksOff())
    assert.ok(store.current().reaction)
    // The wait runs out. By default she takes every Opportunity Attack.
    store.current().reaction!.expiresAt = 0
    store.save()
    // A game master that fails to play his turn on says so, and the next Continue tries again.
    const down = async () => Promise.reject(new Error("The model is down."))
    await assert.rejects(play({ generateText: down, generateObject: down }), /The model is down/)
    assert.ok(store.current().reaction)
    await play(walksOff())
    assert.equal(store.current().reaction, undefined)
    assert.equal(
      store
        .current()
        .story.slice(was)
        .filter((beat) => beat.kind === "feature" && beat.name === "Opportunity Attack").length,
      1
    )
  }, choosing)
  // Told never to take one, she is not asked, and he walks off untroubled.
  await inTheBattle(async (store, play) => {
    const reinhard = () => store.current().characters.find((c) => c.name === "Reinhard")!
    const silas = () => store.current().characters.find((c) => c.name === "Silas")!
    lyra(store).position = { x: reinhard().position!.x, y: reinhard().position!.y + 5 }
    silas().hasReplied = silas().isComplete = true
    store.save()
    await game(store, choosing, walksOff())({ kind: "orders", turnId: store.current()._id, characterId: lyra(store).id, orders: { "opportunity-attack": "never" } })
    const was = store.current().story.length
    await play(walksOff())
    assert.equal(store.current().reaction, undefined)
    assert.equal(reinhard().isComplete, true)
    assert.equal(
      store
        .current()
        .story.slice(was)
        .filter((beat) => beat.kind === "feature").length,
      0
    )
  }, choosing)
})

// The host's worker on a hosted game, with the local save as the website's store. It claims `jobs`, then a Continue it
// queues itself, the first only. `waits` is how many times it goes idle before it stops, sleeping `sleep` ms each time.
async function hostRun(store: LocalStore, jobs: HostJob[], llm: Llm, waits = 1, sleep = 0) {
  const queued: string[] = []
  const finished: { jobId: string; error?: string }[] = []
  const post: HostPost = async (_path, body) => {
    const b = body as { op: string; jobId: string; error?: string; turnId: string; kind: HostJob["kind"] }
    if (b.op === "claim") return { job: jobs.shift() ?? null }
    if (b.op === "queue") {
      queued.push(b.kind)
      if (queued.length === 1) jobs.push({ _id: "auto", adventureId: store.state!.adventure._id, turnId: b.turnId, kind: b.kind, userId: "local-player" })
      return { jobId: "auto" }
    }
    finished.push({ jobId: b.jobId, error: b.error })
    return { ok: true }
  }
  let left = waits
  await hostLoop({
    adventureId: store.state!.adventure._id,
    post,
    store,
    packs: choosing,
    llm,
    emit: () => {},
    stopped: () => left <= 0,
    wait: async () => {
      left--
      if (sleep) await new Promise((resolve) => setTimeout(resolve, sleep))
    },
  })
  return { queued, finished }
}

test("hosted: the worker waits on an offer, a guest's answer plays the turn on, and one that runs out is continued once", async () => {
  const offerLyra = async (store: LocalStore, play: (llm: Llm) => Promise<unknown>) => {
    const reinhard = store.current().characters.find((c) => c.name === "Reinhard")!
    lyra(store).position = { x: reinhard.position!.x, y: reinhard.position!.y + 5 }
    const silas = store.current().characters.find((c) => c.name === "Silas")!
    silas.hasReplied = silas.isComplete = true
    store.save()
    await play(walksOff())
    assert.ok(store.current().reaction)
  }
  // The round the offer stopped, which the host's GM may have ended since.
  const round = (store: LocalStore, id: string) => store.state!.turns.find((t) => t._id === id)!
  const struck = (store: LocalStore, id: string, from: number) =>
    round(store, id)
      .story.slice(from)
      .filter((beat) => beat.kind === "feature" && beat.name === "Opportunity Attack").length
  // The offer stands: the idle worker queues nothing. Lyra's player lets it pass, and Reinhard walks off unstruck.
  await inTheBattle(async (store, play) => {
    await offerLyra(store, play)
    const id = store.current()._id
    const was = store.current().story.length
    assert.deepEqual((await hostRun(store, [], walksOff())).queued, [])
    const userId = (lyra(store) as { userId?: string }).userId ?? "local-player"
    const answer: HostJob = { _id: "react", adventureId: store.state!.adventure._id, turnId: store.current()._id, kind: "react", userId, characterId: lyra(store).id, take: false }
    const { finished } = await hostRun(store, [answer], walksOff())
    assert.deepEqual(finished[0], { jobId: "react", error: undefined })
    assert.equal(round(store, id).reaction, undefined)
    assert.equal(round(store, id).characters.find((c) => c.name === "Reinhard")!.isComplete, true)
    assert.equal(struck(store, id, was), 0)
  }, choosing)
  // No one answers. Once the wait runs out the idle worker queues one Continue, and her standing order strikes.
  await inTheBattle(async (store, play) => {
    await offerLyra(store, play)
    const id = store.current()._id
    const was = store.current().story.length
    store.current().reaction!.expiresAt = Date.now() + 30
    store.save()
    const { queued, finished } = await hostRun(store, [], walksOff(), 2, 60)
    assert.equal(queued[0], "continue")
    assert.equal(finished[0].error, undefined)
    assert.equal(round(store, id).reaction, undefined)
    assert.equal(struck(store, id, was), 1)
  }, choosing)
})

test("the stage walks Aelar onto the bank trail when paid, leaves both elves' exits to the engine, and lays out the fight's losers", () => {
  type Staging = {
    walks?: { cast: string; when: string; via?: unknown[] }[]
    exits?: { cast: string; when?: string; to?: string; via?: unknown[]; lands?: unknown; shot?: string }[]
  }
  const stagingOf = (id: string) => sceneFor(id)!.staging as Staging
  const exits = (id: string) => stagingOf(id).exits ?? []
  const walks = stagingOf("the-transaction").walks ?? []
  const paid = exits("the-transaction")
  assert.deepEqual(paid.map((e) => e.cast).sort(), ["npcs-1749184389465", "npcs-1749243869357"])
  const intro = pack.artifacts.encounters["the-transaction"].sections.intro ?? ""
  const aelarWalk = walks.find((w) => w.cast === "npcs-1749184389465")
  assert.ok(aelarWalk && intro.includes(aelarWalk.when), "Aelar's walk cue is a line of the intro")
  assert.ok(aelarWalk.via?.length, "Aelar walks by the gangway, not through the hull")
  const aelarExit = paid.find((e) => e.cast === "npcs-1749184389465")!
  assert.equal(aelarExit.when, undefined, "Aelar stays on stage until the engine marks him fled/left")
  assert.equal(aelarExit.to, "trail")
  assert.ok(aelarExit.via?.length, "Aelar exits along the bank trail")
  const fighterExit = paid.find((e) => e.cast === "npcs-1749243869357")!
  assert.equal(fighterExit.when, undefined, "the spearman stays on stage until the engine marks him fled/left")
  assert.equal(fighterExit.to, "trail")
  assert.ok(fighterExit.via?.length, "up the bank trail")
  assert.deepEqual(
    exits("battle-on-the-boat").map((e) => [e.cast, e.when, e.to]),
    [
      ["npcs-1749163978757", undefined, undefined],
      ["npcs-1749181492795", undefined, "bow"],
    ]
  )
})

test("the fight is written to end with Lyra in the river, on a pier the tug has left", async () => {
  await inTheBattle(async (store, play) => {
    for (const c of store.current().characters) c.hasReplied = c.isComplete = true
    store.save()
    const stub = leadingTo(store, "overboard", stubLlm(() => ({ nextEncounterId: "overboard", beats: [{ kind: "narration", text: "Reinhard heaves her over the rail." }], adventurePatch: {} })))
    const prompts: string[] = []
    await play({
      ...stub,
      generateObject: async (args) => {
        prompts.push(args.prompt)
        return stub.generateObject(args)
      },
    })
    const asked = prompts.find((p) => p.includes("throw Lyra into the river")) ?? ""
    assert.match(asked, /throw Lyra into the river and cast off with the crate for Kordavos/)
    assert.equal(store.current().encounterId, "overboard")
    assert.equal(store.state!.adventure.worldState?.flags["cargo.lyraWet"], true)
    assert.equal(store.state!.adventure.worldState?.flags["cargo.outcome"], "overboard")
    assert.match(storyText(store.current().story), /Lyra plunges into the black, cold river/)
    assert.deepEqual(
      store.current().characters.map((c) => c.type),
      ["pc", "pc", "pc"]
    )
    const scene = sceneFor("overboard")!
    assert.equal(scene.set.title, "The pier after the tug has gone")
    for (const gone of ["saloon", "crate", "cabinDoor", "bow", "stern"]) assert.equal(gone in scene.set.marks, false, gone)
    // On the pier Lyra stands at (-0.9, 5.6) metres and Thalbern at (-1.4, -6.4).
    const floor = await encounterFloor("overboard")
    assert.ok(floor)
    const placed = placeCharacters(store.current().characters, floor)
    const metresOf = (name: string) => {
      const at = placed.find((c) => c.name === name)?.position
      return at && [Math.round(metres(at.x) * 10) / 10, Math.round(metres(at.y) * 10) / 10]
    }
    assert.deepEqual(metresOf("Lyra Silvanus"), [-0.9, 5.6])
    assert.deepEqual(metresOf("Thalbern"), [-1.4, -6.4])
    const where = standingWords(placed, floor) ?? ""
    assert.match(where, /- Lyra Silvanus, /)
    assert.doesNotMatch(where, /the tug's main cabin/)
  })
})

test("fleeing on foot leads to the empty pier, a dry book and the woods", async () => {
  await inTheBattle(async (store, play) => {
    for (const nextEncounterId of ["the-escape", "the-end"]) {
      for (const c of store.current().characters) c.hasReplied = c.isComplete = true
      store.save()
      await play(leadingTo(store, nextEncounterId, stubLlm(() => ({ nextEncounterId, beats: [{ kind: "narration", text: "They run." }], adventurePatch: {} }))))
      assert.equal(store.current().encounterId, nextEncounterId)
    }
    const flags = store.state!.adventure.worldState!.flags
    assert.equal(flags["cargo.path"], "woods-hiding")
    assert.equal(flags["cargo.outcome"], "escaped")
    assert.equal(flags["crate.reachedKordavos"], true)
    assert.notEqual(flags["cargo.lyraWet"], true)
    assert.equal("crate" in sceneFor("the-escape")!.set.marks, false)
  })
})

test("slipping down the Mordava sets road.approach=river-bank so Welcome to Kordavos opens at the Eastern Quay", async () => {
  await inTheBattle(async (store, play) => {
    for (const nextEncounterId of ["the-crate", "down-the-mordava"]) {
      for (const c of store.current().characters) c.hasReplied = c.isComplete = true
      store.save()
      await play(leadingTo(store, nextEncounterId, stubLlm(() => ({ nextEncounterId, beats: [{ kind: "narration", text: "They slip along the reeds." }], adventurePatch: {} }))))
      assert.equal(store.current().encounterId, nextEncounterId)
    }
    assert.equal(store.state!.adventure.status, "completed")
    const flags = store.state!.adventure.worldState!.flags
    assert.equal(flags["cargo.path"], "kordavos-road")
    assert.equal(flags["road.approach"], "river-bank")
    assert.equal(flags["crate.reachedKordavos"], false)
  })
})

test("a fight the heroes win follows its own transition, however hurt they are", async () => {
  await inTheBattle(async (store, play) => {
    // Lyra takes 3 from the engine, short of 0.
    Object.assign(lyra(store), withDamage(lyra(store), 3).character)
    for (const c of store.current().characters) c.hasReplied = c.isComplete = true
    store.save()
    await play(leadingTo(store, "the-crate", stubLlm(() => ({ nextEncounterId: "the-crate", beats: [{ kind: "narration", text: "Reinhard falls." }], adventurePatch: {} }))))
    assert.equal(store.current().encounterId, "the-crate")
  })
})

test("Covert Cargo opens in exploration mode for the non-combat standoff, while battle-on-the-boat enforces strict combat initiative", async () => {
  const dir = mkdtempSync(join(tmpdir(), "d20-cargo-combat-"))
  const store = new LocalStore(join(dir, "save.sqlite"), transitionsOf(packs))
  try {
    await game(store, packs, { generateText: unused, generateObject: unused })({ kind: "start", provider: "claude", adventure: "covert-cargo" })
    const opening = store.current()
    assert.equal(opening.encounterId, "the-shipment")
    assert.equal(opening.mode, "exploration")

    // Transitioning into battle-on-the-boat (via the-fake) starts strict combat initiative order.
    for (const next of ["the-fake", "battle-on-the-boat"]) {
      for (const c of store.current().characters) c.hasReplied = c.isComplete = true
      store.save()
      await game(store, packs, leadingTo(store, next, stubLlm(() => ({ nextEncounterId: next, beats: [], adventurePatch: {} }))))({ kind: "continue", turnId: store.current()._id })
    }
    const turn = store.current()
    assert.equal(turn.encounterId, "battle-on-the-boat")
    assert.equal(turn.mode, "combat")

    // Strict initiative order applies: a lower-initiative PC cannot jump ahead of a higher-initiative PC.
    const lyraChar = turn.characters.find((c) => c.name === "Lyra Silvanus")!
    const otherPc = turn.characters.find((c) => c.type === "pc" && c.id !== lyraChar.id)!
    for (const c of turn.characters) {
      if (c.id === otherPc.id) c.initiative = 20
      else if (c.id === lyraChar.id) c.initiative = 2
      else c.initiative = 5
    }
    store.save()
    await assert.rejects(
      () => game(store, packs, { generateText: unused, generateObject: unused })({ kind: "reply", turnId: turn._id, characterId: lyraChar.id, text: "I speak out of turn." }),
      /another character's turn/i
    )
  } finally {
    store.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test("Covert Cargo regression: Aelar leaves in the-transaction intro, overboard keeps bank positions & sceneFacts, and suggest() sees prior turn after waitsOnAnswer", async () => {
  await inTheBattle(async (store, play) => {
    const turn = store.current()
    const poppenChar = turn.characters.find((c) => c.name === "Poppen Quickfoot")!
    const thalbernChar = turn.characters.find((c) => c.name === "Thalbern")!
    const poppenSpot = { x: -2.4 * 3.28084, y: 9.2 * 3.28084 }
    const thalbernSpot = { x: 0.9 * 3.28084, y: 7.8 * 3.28084 }
    poppenChar.position = poppenSpot
    thalbernChar.position = thalbernSpot
    turn.sceneFacts = [{ id: "strangers-fought", text: "Arrows and sling stones came from the bank during the fight." }]
    for (const c of turn.characters) c.hasReplied = c.isComplete = true
    store.save()

    await play(leadingTo(store, "overboard", stubLlm(() => ({ nextEncounterId: "overboard", beats: [], adventurePatch: {} }))))
    const over = store.current()
    assert.equal(over.encounterId, "overboard")
    assert.deepEqual(over.characters.find((c) => c.name === "Poppen Quickfoot")?.position, poppenSpot)
    assert.deepEqual(over.characters.find((c) => c.name === "Thalbern")?.position, thalbernSpot)
    assert.ok(over.sceneFacts?.some((f) => f.id === "strangers-fought"))

    // Quiet round after waitsOnAnswer (empty story): suggest() still receives prior turn + standing + sceneState.
    const lyraChar = over.characters.find((c) => c.name === "Lyra Silvanus")!
    const prevTurn = {
      ...structuredClone(over),
      _id: "prev-overboard",
      order: over.order,
      story: [{ kind: "line" as const, by: { step: "reply" as const, character: thalbernChar.id }, speaker: thalbernChar.id, to: lyraChar.id, text: "Are you unharmed?" }],
    }
    const quietTurn = { ...structuredClone(over), _id: "quiet-overboard", order: over.order + 1, story: [] }
    store.state!.turns = [...store.state!.turns.slice(0, -1), prevTurn, quietTurn]
    store.state!.adventure.currentTurnId = quietTurn._id
    for (const c of quietTurn.characters) {
      c.initiative = c.id === lyraChar.id ? 20 : 5
      c.hasReplied = false
      c.isComplete = false
    }
    store.save()

    const suggestPrompts: string[] = []
    await suggest(
      store.state,
      packs,
      {
        generateText: unused,
        generateObject: async ({ prompt }) => {
          suggestPrompts.push(prompt)
          return { object: { suggestions: [{ label: "Answer Thalbern", text: 'Lyra nods. "I am unharmed."' }] } } as never
        },
      },
      { kind: "suggest", turnId: quietTurn._id, characterId: lyraChar.id }
    )
    assert.equal(suggestPrompts.length, 1)
    assert.match(suggestPrompts[0], /Are you unharmed\?/)
    assert.match(suggestPrompts[0], /The pier just before dawn/)
    assert.match(suggestPrompts[0], /Arrows and sling stones came from the bank/)
  })

  // Choice 2B (CC-4): Aelar stays live on the bank trail for a 1-round intercept window with the scrollcase pocketable.
  const dir = mkdtempSync(join(tmpdir(), "d20-cargo-tx-"))
  const store = new LocalStore(join(dir, "save.sqlite"), transitionsOf(packs))
  try {
    await game(store, packs, { generateText: unused, generateObject: unused })({ kind: "start", provider: "claude", adventure: "covert-cargo" })
    for (const c of store.current().characters) c.hasReplied = c.isComplete = true
    store.save()
    await game(store, packs, leadingTo(store, "the-transaction", stubLlm(() => ({ nextEncounterId: "the-transaction", beats: [], adventurePatch: {} }))))({ kind: "continue", turnId: store.current()._id })
    const tx = store.current()
    assert.equal(tx.encounterId, "the-transaction")
    const aelar = tx.characters.find((c) => c.name === "Aelar Moonglimmer")
    assert.ok(aelar && aelar.type === "npc")
    assert.notEqual(aelar.fled, true)
    assert.equal(aelar.proactive, true, "Aelar acts proactively on the bank trail even when players focus on Silas")
    assert.ok(aelar.position && aelar.position.x < 0 && aelar.position.y > 25, "Aelar starts off the boat on the bank trail, not trapped inside the cabin")
    assert.ok(tx.story.some((b) => b.kind === "line" && b.speaker === aelar.id), "Aelar speaks in the intro before stepping onto the pier")
    assert.ok(pack.artifacts.encounters["the-transaction"].pockets?.some((p) => p.id === "aelar-scrollcase" && p.npcId === aelar.id))
    const txStaging = JSON.parse(readFileSync(new URL("../../../packages/stage/src/stagings/covert-cargo/the-transaction.json", import.meta.url), "utf8")) as {
      walks?: Array<{ cast: string; when: string }>
      exits?: Array<{ cast: string; when?: string; to?: string }>
    }
    assert.ok(txStaging.walks?.some((w) => w.cast === aelar.id && w.when === "steps off the boat"), "Aelar walks out of the cabin onto the bank trail during the intro")
    const aelarExit = txStaging.exits?.find((e) => e.cast === aelar.id)
    assert.ok(aelarExit && !aelarExit.when && aelarExit.to === "trail", "Aelar only exits off-stage when the engine marks him fled/left")
    assert.equal(typeof tx.updatedAt, "number")
  } finally {
    store.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test("the spearman facing Thalbern is still there, and can answer him, once Silas has paid", async () => {
  const SPEARMAN = "npcs-1749243869357"
  const dir = mkdtempSync(join(tmpdir(), "d20-cargo-spear-"))
  const store = new LocalStore(join(dir, "save.sqlite"), transitionsOf(packs))
  const goTo = async (next: string) => {
    for (const c of store.current().characters) c.hasReplied = c.isComplete = true
    store.save()
    await game(store, packs, leadingTo(store, next, stubLlm(() => ({ nextEncounterId: next, beats: [], adventurePatch: {} }))))({ kind: "continue", turnId: store.current()._id })
    assert.equal(store.current().encounterId, next)
  }
  const spearman = () => store.current().characters.find((c) => c.id === SPEARMAN)
  try {
    await game(store, packs, { generateText: unused, generateObject: unused })({ kind: "start", provider: "claude", adventure: "covert-cargo" })
    await goTo("the-disturbance")
    // Where the playthrough of January 1 had him, five feet from Thalbern below the stern.
    const facing = { x: -3.44, y: -6.07 }
    spearman()!.position = facing
    await goTo("the-transaction")
    const after = spearman()
    assert.ok(after && after.type === "npc" && !after.fled, "he is in the scene")
    assert.deepEqual(after.position, facing, "he stands where he stood, not back at the gangway")
    assert.equal(after.proactive, true, "he takes his own turn, so he is seen to go")
  } finally {
    store.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test("Covert Cargo regression: dropping Concentration clears Detect Magic on a non-concentration cast, and moving into an Out Of Range ruling keeps a movement beat", async () => {
  await inTheBattle(async (store) => {
    // 1. Lyra is concentrating on Detect Magic and explicitly drops it while casting non-concentration Charm Person.
    const l = lyra(store)
    l.concentration = { spell: "detect-magic" }
    l.spellEffects = [{ spell: "detect-magic", by: l.id, amount: 1 }]
    const reinhard = store.current().characters.find((c) => c.name === "Reinhard")!
    const thalbern = store.current().characters.find((c) => c.name === "Thalbern")!
    const silas = store.current().characters.find((c) => c.name === "Silas")!
    for (const c of store.current().characters) {
      if (c.type === "pc") {
        c.hasReplied = false
        c.isComplete = false
      }
      if (c.id === l.id) c.initiative = 20
      else if (c.id === thalbern.id) c.initiative = 15
      else c.initiative = 5
    }
    store.save()

    const mockLlm = (pick: Record<string, unknown>, replyBeat: Record<string, unknown>): Llm => judgeSays({}, {
      generateText: async () => ({ text: "" }),
      generateObject: async ({ schema }) => {
        for (const candidate of [
          pick,
          { beats: [replyBeat] },
          { actionSummary: "Waits.", beats: [{ kind: "narration", text: "He waits." }], actionType: "pass" },
          { beats: [{ kind: "narration", text: "The spell resolves." }], effects: [] },
          { met: false },
        ]) {
          const parsed = schema.safeParse(candidate)
          if (parsed.success) return { object: parsed.data }
        }
        throw new Error("Unexpected model request")
      },
    })

    await game(
      store,
      packs,
      mockLlm(
        { check: "cast", spell: "charm-person", target: reinhard.id, dropConcentration: true },
        { kind: "action", actor: l.id, text: "Lyra lets Detect Magic fade and weaves a charm." }
      )
    )({ kind: "reply", turnId: store.current()._id, characterId: l.id, text: "Lyra lets Detect Magic go and casts Charm Person on Reinhard." })
    const afterLyra = lyra(store)
    assert.equal(afterLyra.concentration, undefined)
    assert.equal(Boolean(afterLyra.spellEffects?.some((e) => e.spell === "detect-magic")), false)
    assert.ok(store.current().story.some((b) => b.kind === "feature" && b.name === "Concentration Ended"))

    // 2. Thalbern at the stern trying to shove Silas at the cabin door moves 30 ft and comes up short:
    // the story keeps a factual movement action beat alongside the Out Of Range ruling.
    const tNow = store.current().characters.find((c) => c.id === thalbern.id)!
    tNow.position = { x: 17.06, y: -28.22 }
    store.save()
    const beforeCount = store.current().story.length
    await game(
      store,
      packs,
      mockLlm(
        { check: "unarmed-shove-push", target: silas.id },
        { kind: "action", actor: thalbern.id, text: "Thalbern draws his sword and bursts inside." }
      )
    )({ kind: "reply", turnId: store.current()._id, characterId: thalbern.id, text: "draw his sword then burst inside" })
    const added = store.current().story.slice(beforeCount)
    assert.ok(added.some((b) => b.kind === "feature" && b.name === "Out Of Range"))
    assert.ok(
      added.some((b) => b.kind === "action" && b.actor === thalbern.id && /moves \d+ feet forward, coming up short/i.test(b.text)),
      "Out Of Range ruling after moving must still leave a movement action beat"
    )

    // 3. Thalbern, Frightened by a Fear spell, writes a shot. The spell rules his turn: he runs, and no arrow is told.
    store.current().characters = store.current().characters.map((c) =>
      c.id === thalbern.id ? { ...c, position: { x: -4.6, y: -21 }, isComplete: false, hasReplied: false, actionUsed: undefined, movementUsed: undefined, conditions: [{ id: "frightened", source: silas.id, spell: "fear", turns: 9 }] } : c
    ) as never
    store.save()
    const beforeFear = store.current().story.length
    await game(
      store,
      packs,
      mockLlm({ check: "attack", weapon: "longbow", target: silas.id }, { kind: "action", who: thalbern.id, to: silas.id, text: "Thalbern looses an arrow at Silas.", effect: { kind: "arrow" } })
    )({ kind: "reply", turnId: store.current()._id, characterId: thalbern.id, text: "shoot Silas" })
    const feared = store.current().story.slice(beforeFear)
    assert.ok(feared.some((b) => b.kind === "feature" && b.name === "Fear"), JSON.stringify(feared))
    assert.ok(feared.some((b) => b.kind === "move" && b.character === thalbern.id))
    assert.ok(!feared.some((b) => b.kind === "action" && b.actor === thalbern.id), "a shot that was never made is not told")
  })
})
