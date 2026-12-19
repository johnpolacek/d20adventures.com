import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import type { Llm } from "@d20/gm-core"
import { turnScript } from "@d20/gm-core/story/turn"
import { findCurrentActor } from "@d20/gm-core/utils/turn-actors"
import type { z } from "zod"
import { game, type Packs, suggest } from "./game"
import { LocalStore } from "./store"

// The first of a fake model's answers that the asked-for schema takes.
const firstFit = <T extends z.ZodTypeAny>(schema: T, ...answers: unknown[]): z.infer<T> => {
  for (const answer of answers) {
    const parsed = schema.safeParse(answer)
    if (parsed.success) return parsed.data
  }
  return schema.parse(answers[0])
}

test("saved adventures list newest first and resume swaps the archived one in", async () => {
  const { store, path, cleanup } = setup()
  try {
    const run = game(store, packs, failLlm)
    assert.deepEqual(store.saves(), [])
    await run({ kind: "start", provider: "claude" })
    const first = store.state!.adventure._id
    store.state!.adventure.status = "completed"
    store.save()
    await run({ kind: "start", provider: "codex", replace: true })
    const second = store.state!.adventure._id
    await run({ kind: "start", provider: "claude", replace: true })
    const third = store.state!.adventure._id

    const listed = store.saves()
    assert.deepEqual(
      listed.map((s) => s.adventureId),
      [third, second, first]
    )
    assert.equal(listed[0].archiveId, undefined)
    assert.equal(listed[2].status, "completed")
    assert.equal(listed[0].round, 1)
    assert.equal(listed[0].planId, "welcome-to-kordavos")
    assert.ok(listed[0].party.length > 0)

    await run({ kind: "resume", archiveId: listed[2].archiveId! })
    assert.equal(store.state!.adventure._id, first)
    assert.deepEqual(
      store.saves().map((s) => s.adventureId),
      [first, third, second]
    )
    await assert.rejects(() => run({ kind: "resume", archiveId: listed[2].archiveId! }), /no longer saved/)
    assert.equal(store.state!.adventure._id, first)

    const reopened = new LocalStore(path)
    assert.equal(reopened.state!.adventure._id, first)
    assert.equal(reopened.saves().length, 3)
    reopened.db.close()
  } finally {
    cleanup()
  }
})
test("removing a saved adventure deletes an archived one by id, or the current one", async () => {
  const { store, path, cleanup } = setup()
  try {
    const run = game(store, packs, failLlm)
    await run({ kind: "start", provider: "claude" })
    const first = store.state!.adventure._id
    await run({ kind: "start", provider: "claude", replace: true })
    const archived = store.saves()[1]
    assert.equal(archived.adventureId, first)
    await run({ kind: "remove", archiveId: archived.archiveId })
    assert.equal(store.saves().length, 1)
    await assert.rejects(() => run({ kind: "remove", archiveId: archived.archiveId }), /no longer saved/)
    await run({ kind: "remove" })
    assert.equal(store.state, null)
    assert.deepEqual(store.saves(), [])
    const reopened = new LocalStore(path)
    assert.equal(reopened.state, null)
    reopened.db.close()
    await run({ kind: "start", provider: "claude" })
    assert.equal(store.saves().length, 1)
  } finally {
    cleanup()
  }
})
test("archiving keeps a saved adventure but lists it apart, and restoring lists it again", async () => {
  const { store, path, cleanup } = setup()
  try {
    const run = game(store, packs, failLlm)
    await run({ kind: "start", provider: "claude" })
    const first = store.state!.adventure._id
    await run({ kind: "start", provider: "claude", replace: true })
    const archived = store.saves()[1]
    await run({ kind: "archive", archiveId: archived.archiveId })
    assert.equal(store.saves()[1].hidden, true)
    await run({ kind: "archive" })
    assert.equal(store.state, null)
    assert.deepEqual(
      store.saves().map((s) => s.hidden),
      [true, true]
    )
    const reopened = new LocalStore(path)
    assert.equal(reopened.state, null)
    assert.equal(reopened.saves().length, 2)
    reopened.db.close()
    const old = store.saves().find((s) => s.adventureId === first)!
    await run({ kind: "archive", archiveId: old.archiveId, restore: true })
    assert.equal(store.saves().find((s) => s.adventureId === first)!.hidden, false)
    await assert.rejects(() => run({ kind: "archive" }), /no longer saved/)
  } finally {
    cleanup()
  }
})
test("archives from before summaries are listed after reopening", async () => {
  const { store, path, cleanup } = setup()
  try {
    const run = game(store, packs, failLlm)
    await run({ kind: "start", provider: "claude" })
    const first = store.state!.adventure._id
    await run({ kind: "start", provider: "claude", replace: true })
    store.db.prepare("UPDATE archive SET summary=NULL").run()
    const reopened = new LocalStore(path)
    assert.equal(reopened.saves()[1].adventureId, first)
    reopened.db.close()
    // A summary from before the card showed the scene and party is written again.
    const old = { ...store.saves()[1] } as Record<string, unknown>
    delete old.heroes
    delete old.encounterId
    store.db.prepare("UPDATE archive SET summary=?").run(JSON.stringify(old))
    const upgraded = new LocalStore(path)
    assert.ok(upgraded.saves()[1].encounterId)
    assert.ok(upgraded.saves()[1].heroes?.length)
    upgraded.db.close()
  } finally {
    cleanup()
  }
})

test("suggested replies come from what the players have read, for the hero whose turn it is", async () => {
  const { store, cleanup } = setup()
  try {
    await game(store, packs, failLlm)({ kind: "start", provider: "claude" })
    const turn = store.current()
    // Starting initiative is rolled, and the guard can roll highest. Put a hero up first.
    const first = turn.characters.find((c) => c.type === "pc")!
    for (const c of turn.characters) c.initiative = c.id === first.id ? 20 : 0
    store.save()
    const actor = findCurrentActor(turn.characters)!
    assert.equal(actor.id, first.id)
    const other = turn.characters.find((c) => c.id !== actor.id)!
    let prompt = ""
    const four = [1, 2, 3, 4].map((n) => ({ label: `Choice ${n}`, text: `${actor.name} tries idea ${n}.` }))
    const llm: Llm = {
      generateText: failLlm.generateText,
      generateObject: async (args) => {
        prompt = args.prompt
        return { object: args.schema.parse({ suggestions: four }) }
      },
    }
    const before = JSON.stringify(store.state)
    assert.deepEqual(await suggest(store.state, packs, llm, { kind: "suggest", turnId: turn._id, characterId: actor.id }), four.slice(0, 3))
    assert.equal(JSON.stringify(store.state), before)
    assert.ok(prompt.includes(`Name: ${actor.name}`) && prompt.includes(turnScript(turn)))
    // Only the hero's own saved state, and none of the encounter's GM instructions.
    assert.ok(prompt.includes(`"id":"${actor.id}"`) && !prompt.includes(`"id":"${other.id}"`))
    const gmNotes = pack.artifacts.encounters[turn.encounterId].sections.gmNotes
    assert.ok(gmNotes && !prompt.includes(gmNotes.slice(0, 80)))
    // The premise players know: the heroes meet at the gate as strangers. And whose names this hero has not heard.
    assert.match(prompt, /ADVENTURE PREMISE[^\n]*\nThe heroes come to the gates of Kordavos alone/)
    assert.match(prompt, new RegExp(`NAMES ${actor.name.toUpperCase()} HAS NOT HEARD: `))

    // In exploration Open Spotlight another pending hero can also ask for suggestions; combat locks to initiative order.
    assert.deepEqual(await suggest(store.state, packs, llm, { kind: "suggest", turnId: turn._id, characterId: other.id }), four.slice(0, 3))
    turn.mode = "combat"
    store.save()
    await assert.rejects(() => suggest(store.state, packs, llm, { kind: "suggest", turnId: turn._id, characterId: other.id }), /another character/)
    await assert.rejects(() => suggest(store.state, packs, llm, { kind: "suggest", turnId: "stale", characterId: actor.id }), /another character/)
    await assert.rejects(() => suggest(null, packs, llm, { kind: "suggest", turnId: turn._id, characterId: actor.id }), /another character/)
    await assert.rejects(() => suggest(store.state, packs, failLlm, { kind: "suggest", turnId: turn._id, characterId: actor.id }), /offline/)
  } finally {
    cleanup()
  }
})
const packs: Packs = JSON.parse(readFileSync(new URL("../src-tauri/resources/packs.json", import.meta.url), "utf8"))
const pack = packs["welcome-to-kordavos"]
const quiet = () => {}
console.log = console.warn = console.error = quiet
function setup() {
  const dir = mkdtempSync(join(tmpdir(), "d20-store-test-")),
    path = join(dir, "save.sqlite")
  const store = new LocalStore(path, pack.artifacts.graph.encounterTransitions)
  return {
    store,
    path,
    cleanup: () => {
      store.close()
      rmSync(dir, { recursive: true, force: true })
    },
  }
}
const failLlm: Llm = {
  generateText: async () => {
    throw new Error("offline")
  },
  generateObject: async () => {
    throw new Error("offline")
  },
}
test("authored start survives reopening, duplicate start and overlapping work are rejected", async () => {
  const { store, path, cleanup } = setup()
  try {
    store.acquire()
    const run = game(store, packs, failLlm)
    await run({ kind: "start", provider: "claude" })
    assert.equal(store.current().encounterId, "the-gates-of-kordavos")
    assert.equal(store.current().characters.filter((c) => c.type === "pc").length, 3)
    const second = new LocalStore(path)
    assert.equal(second.current()._id, store.current()._id)
    assert.throws(() => second.acquire(), /already|still running/)
    // Closing a non-owner connection must not release another connection's lease.
    second.close()
    const third = new LocalStore(path)
    assert.throws(() => third.acquire(), /already|still running/)
    third.close()
    await assert.rejects(() => run({ kind: "start", provider: "codex" }), /already saved/)
  } finally {
    cleanup()
  }
})
test("reply storage and real roll services keep dice across failures and reject stale input", async () => {
  const { store, path, cleanup } = setup()
  try {
    const run = game(store, packs, failLlm)
    await run({ kind: "start", provider: "claude", party: ["branka-stoneveil", "milos-radan", "thalbern"].map((id) => ({ id, ai: false })) })
    // The roll is Branka's, whatever the turn order: her bonus is worked out by hand below.
    const turn = store.current(),
      pc = turn.characters.find((c) => c.name === "Branka Stoneveil")!
    turn.characters.forEach((c) => {
      c.isComplete = c.id !== pc.id
      c.initiative = c.id === pc.id ? 20 : 0
    })
    const good: Llm = {
      generateText: async () => ({ text: `${pc.name} argues for a lower gate fee.` }),
      generateObject: async ({ schema }) => ({
        object: firstFit(
          schema,
          { check: "persuasion", difficulty: "easy" },
          {
            beats: [{ kind: "narration", text: `${pc.name} argues for a lower gate fee.` }],
          }
        ),
      }),
    }
    // Use the storage port for the roll fixture, then the real resolution pipeline.
    await store.submitReply({
      turnId: turn._id,
      characterId: pc.id,
      story: [
        { kind: "reply", by: { step: "reply", character: pc.id }, character: pc.id, text: "I bargain." },
        { kind: "action", by: { step: "reply", character: pc.id }, actor: pc.id, text: "She bargains for entry." },
      ],
      // A stale modifier: the bonus is read from the sheet again when the roll resolves.
      rollRequirement: { check: { kind: "skill", skill: "persuasion" }, rollType: "Persuasion", difficulty: 10, modifier: 2, mode: "normal" },
    })
    await assert.rejects(() => store.submitReply({ turnId: turn._id, characterId: pc.id, story: [] }), /already acted/)
    await assert.rejects(() => run({ kind: "roll", turnId: turn._id, characterId: pc.id, result: 14 }), /offline/)
    const reloaded = new LocalStore(path)
    assert.deepEqual(reloaded.state!.rolls[`${turn._id}:${pc.id}`], [14])
    reloaded.db.close()
    await game(store, packs, good)({ kind: "roll", turnId: turn._id, characterId: pc.id, result: 1 })
    // The kept 14, not the new 1. Branka has Cha 8 (-1) and no Persuasion proficiency: 14 - 1 = 13.
    assert.equal(store.current().characters.find((c) => c.id === pc.id)!.rollResult, 13)
    assert.equal(store.current().characters.find((c) => c.id === pc.id)!.isComplete, true)
    await assert.rejects(() => run({ kind: "reply", turnId: "stale", characterId: pc.id, text: "another action" }), /already advanced/)
  } finally {
    cleanup()
  }
})
test("a spell with nothing to throw is resolved as the reply is read: healed, told in the story, and its slot spent", async () => {
  const { store, cleanup } = setup()
  try {
    await game(store, packs, failLlm)({ kind: "start", provider: "claude", party: ["branka-stoneveil", "milos-radan", "thalbern"].map((id) => ({ id, ai: false })) })
    const turn = store.current()
    const milos = turn.characters.find((c) => c.name.startsWith("Milos"))!
    const branka = turn.characters.find((c) => c.name.startsWith("Branka"))!
    turn.characters.forEach((c) => {
      c.isComplete = c.id !== milos.id
      c.initiative = c.id === milos.id ? 20 : 0
    })
    // Branka, a Fighter with 14 hit points, is down to 3.
    Object.assign(branka, { hitPoints: 3, healthPercent: 21 })
    store.save()
    const llm: Llm = {
      generateText: async () => ({ text: "Milos calls a word of healing to Branka." }),
      generateObject: async ({ schema }) => ({
        object: firstFit(schema, { check: "cast", spell: "healing-word", targets: [branka.id] }, { beats: [{ kind: "narration", text: "Warmth closes the cut on Branka's arm." }] }),
      }),
    }
    await game(store, packs, llm)({ kind: "reply", turnId: turn._id, characterId: milos.id, text: "I call out a Healing Word to Branka." })
    const after = store.current()
    const caster = after.characters.find((c) => c.id === milos.id)!
    // Healing Word is 2d4 and Milos's Wisdom modifier of 3: 5 to 11, on her 3, held to her 14.
    const healed = after.characters.find((c) => c.id === branka.id)!.hitPoints!
    assert.ok(healed >= 8 && healed <= 14, `healed to ${healed}`)
    // One of his two level 1 slots is spent, and his turn is over with nothing left to throw.
    assert.deepEqual([caster.spellSlots, caster.isComplete, caster.rollRequired], [[1], true, undefined])
    const cast = after.story.find((beat) => beat.kind === "feature")
    assert.ok(cast?.kind === "feature")
    assert.deepEqual([cast.name, cast.character, cast.target, cast.harm?.[0].kind, cast.harm?.[0].bonus], ["Healing Word", milos.id, branka.id, "healing", 3])
    assert.ok((cast.harm?.[0].amount ?? 0) >= 5 && (cast.harm?.[0].amount ?? 0) <= 11)
    // The game master told it after the engine settled it.
    assert.ok(after.story.some((beat) => beat.kind === "narration" && beat.text.includes("Warmth closes the cut")))
  } finally {
    cleanup()
  }
})
test("skip ends the hero's turn with nothing written and no AI, and only for the hero whose turn it is", async () => {
  const { store, path, cleanup } = setup()
  try {
    const run = game(store, packs, failLlm)
    await run({ kind: "start", provider: "claude" })
    const turn = store.current()
    // Combat mode enforces strict initiative order on skip.
    turn.mode = "combat"
    const pcs = turn.characters.filter((c) => c.type === "pc")
    turn.characters.forEach((c) => {
      c.initiative = c.id === pcs[0].id ? 20 : c.id === pcs[1].id ? 10 : 0
    })
    store.save()
    const told = JSON.stringify(turn.story)
    await assert.rejects(() => run({ kind: "skip", turnId: turn._id, characterId: pcs[1].id }), /another character/)
    await assert.rejects(() => run({ kind: "skip", turnId: "stale", characterId: pcs[0].id }), /already advanced/)
    await run({ kind: "skip", turnId: turn._id, characterId: pcs[0].id })
    const skipped = store.current().characters.find((c) => c.id === pcs[0].id)!
    assert.equal(skipped.hasReplied && skipped.isComplete, true)
    assert.equal(JSON.stringify(store.current().story), told)
    assert.equal(findCurrentActor(store.current().characters)?.id, pcs[1].id)
    const reopened = new LocalStore(path)
    assert.equal(reopened.current().characters.find((c) => c.id === pcs[0].id)!.isComplete, true)
    reopened.db.close()
    // A hero with a reply sent and a roll pending cannot be skipped.
    Object.assign(store.current().characters.find((c) => c.id === pcs[1].id)!, { hasReplied: true })
    store.save()
    await assert.rejects(() => run({ kind: "skip", turnId: turn._id, characterId: pcs[1].id }), /pending roll/)
  } finally {
    cleanup()
  }
})
test("party names persist without a roll or a GM call, including an explicit clear", async () => {
  const { store, path, cleanup } = setup()
  try {
    const run = game(store, packs, failLlm)
    await run({ kind: "start", provider: "claude" })
    const turnId = store.current()._id
    const rename = (name: string) => run({ kind: "nameParty", turnId, name })
    for (const name of ["  The Lantern Keepers  ", "Garlan's Strays", ""]) {
      await rename(name)
      const reopened = new LocalStore(path)
      try {
        assert.equal(reopened.state!.adventure.partyName, name.trim())
        assert.equal(reopened.current()._id, turnId)
      } finally {
        reopened.close()
      }
    }
    await assert.rejects(() => rename("Two\nlines"))
    await assert.rejects(() => rename("x".repeat(61)))
  } finally {
    cleanup()
  }
})

test("only the heroes' choice on leaving the gate names the party", async () => {
  for (const { choice, manual, expected } of [
    { choice: "The Lantern Keepers", expected: "The Lantern Keepers" },
    { choice: undefined, expected: undefined },
    { choice: "x".repeat(61), expected: undefined },
    { choice: "A stale choice", manual: "The Silver Road", expected: "The Silver Road" },
    { choice: "A stale choice", manual: "", expected: "" },
  ]) {
    const { store, cleanup } = setup()
    try {
      await game(store, packs, failLlm)({ kind: "start", provider: "codex" })
      const advance = async (nextEncounterId: string, chosenPartyName?: string) => {
        const turn = store.current()
        for (const c of turn.characters) c.isComplete = c.hasReplied = true
        store.save()
        let prompt = ""
        const model: Llm = {
          ...failLlm,
          generateObject: async ({ schema, prompt: text }) => {
            prompt = text
            if (manual !== undefined && nextEncounterId === "the-harvest-festival") {
              await game(store, packs, failLlm)({ kind: "nameParty", turnId: turn._id, name: manual })
            }
            return { object: schema.parse({
              nextEncounterId,
              chosenPartyName,
              beats: [{ kind: "narration", text: chosenPartyName ? "Garlan turns the page." : "Garlan writes Garlan's Strays in his book." }],
              adventurePatch: {},
            }) }
          },
        }
        await game(store, packs, model)({ kind: "continue", turnId: turn._id })
        assert.equal(store.current().encounterId, nextEncounterId)
        return prompt
      }
      assert.doesNotMatch(await advance("the-front-of-the-line", "Too Early"), /chosenPartyName/)
      assert.equal(store.state!.adventure.partyName, undefined)
      assert.match(await advance("the-harvest-festival", choice), /chosenPartyName/)
      assert.equal(store.state!.adventure.partyName, expected)
      if (choice === "The Lantern Keepers") {
        assert.match(await advance("the-harvest-festival"), /Current party name .*The Lantern Keepers/)
      }
    } finally {
      cleanup()
    }
  }
})

test("real core advances through authored graph and atomically retains state across restart", async () => {
  const { store, path, cleanup } = setup()
  try {
    await game(store, packs, failLlm)({ kind: "start", provider: "codex" })
    const turn = store.current()
    turn.characters.forEach((c) => {
      c.isComplete = true
      c.hasReplied = true
    })
    store.save()
    const model: Llm = {
      ...failLlm,
      generateObject: async ({ schema }) => ({
        object: schema.parse({
          nextEncounterId: "the-front-of-the-line",
          beats: [{ kind: "narration", text: "The line moves up to the sergeant's table." }],
          adventurePatch: { summaryDelta: "Waited in the line.", discoveries: [{ id: "law", type: "fact", title: "Festival law", text: "No one enters alone.", visibility: "player" }] },
        }),
      }),
    }
    await game(store, packs, model)({ kind: "continue", turnId: turn._id })
    assert.equal(store.current().encounterId, "the-front-of-the-line")
    assert.equal(store.state!.turns.length, 2)
    assert.equal(store.state!.adventure.discoveries.length, 1)
    assert.equal(store.state!.adventure.adventureSummaryMarkdown, "Waited in the line.")
    const reopened = new LocalStore(path)
    assert.deepEqual(reopened.state, JSON.parse(JSON.stringify(store.state)))
    reopened.db.close()
    await assert.rejects(() => game(store, packs, model)({ kind: "continue", turnId: turn._id }), /already advanced/)
  } finally {
    cleanup()
  }
})
test("new game archives the saved adventure, even a finished one, and a plain start still refuses to overwrite", async () => {
  const { store, path, cleanup } = setup()
  try {
    const run = game(store, packs, failLlm)
    await run({ kind: "start", provider: "claude" })
    const first = store.state!.adventure._id
    store.state!.adventure.status = "completed"
    store.current().characters[0].position = { x: 1, y: 2 }
    store.save()
    await assert.rejects(() => run({ kind: "start", provider: "codex" }), /already saved/)
    assert.equal(store.state!.adventure._id, first)

    await run({ kind: "start", provider: "codex", replace: true })
    const second = store.state!.adventure._id
    assert.notEqual(second, first)
    assert.equal(store.state!.provider, "codex")
    assert.equal(store.state!.adventure.status, "active")
    assert.equal(store.current().encounterId, "the-gates-of-kordavos")
    assert.equal(store.state!.turns.length, 1)
    assert.notDeepEqual(store.current().characters[0].position, { x: 1, y: 2 })

    const reopened = new LocalStore(path)
    assert.equal(reopened.state!.adventure._id, second)
    const archived = (reopened.db.prepare("SELECT json FROM archive ORDER BY id").all() as { json: string }[]).map((r) => JSON.parse(r.json))
    assert.equal(archived.length, 1)
    assert.equal(archived[0].adventure._id, first)
    assert.equal(archived[0].adventure.status, "completed")
    assert.deepEqual(archived[0].turns[0].characters[0].position, { x: 1, y: 2 })
    reopened.db.close()

    await run({ kind: "start", provider: "claude", replace: true })
    assert.equal((store.db.prepare("SELECT count(*) AS n FROM archive").get() as { n: number }).n, 2)
  } finally {
    cleanup()
  }
})
test("overlapping commands isolate inferenceFailure per invocation", async () => {
  const { store, cleanup } = setup()
  try {
    let releaseFail!: () => void
    const heldFail = new Promise<void>((resolve) => {
      releaseFail = resolve
    })
    const flakyLlm: Llm = {
      generateText: async () => {
        await heldFail
        throw new Error("cli crashed mid-call")
      },
      generateObject: async () => {
        await heldFail
        throw new Error("cli crashed mid-call")
      },
    }
    const run = game(store, packs, flakyLlm)
    await run({ kind: "start", provider: "claude" })
    const turn = store.current()
    const pc = findCurrentActor(turn.characters)!
    const before = JSON.stringify(store.state)

    // Start a reply whose inference will fail, then run a concurrent `load` before the failure resolves.
    const inFlight = run({ kind: "reply", turnId: turn._id, characterId: pc.id, text: "I inspect the gate." })
    await new Promise((resolve) => setTimeout(resolve, 5))
    await run({ kind: "load" })
    releaseFail()

    await assert.rejects(() => inFlight, /cli crashed mid-call/)
    // The failed invocation must still preserve the retryable checkpoint and never commit fallback state.
    assert.equal(JSON.stringify(store.state), before)
  } finally {
    cleanup()
  }
})
test("setProvider switches the active save's GM provider and model without LLM calls", async () => {
  const { store, path, cleanup } = setup()
  try {
    const unused = async () => {
      throw new Error("should not call LLM")
    }
    const run = game(store, packs, { generateText: unused, generateObject: unused })
    await assert.rejects(() => run({ kind: "setProvider", provider: "codex" }), /No adventure is saved/)

    await run({ kind: "start", provider: "claude", model: "opus" })
    assert.equal(store.state!.provider, "claude")
    assert.equal(store.state!.model, "opus")

    await run({ kind: "setProvider", provider: "ollama", model: "qwen3:14b" })
    assert.equal(store.state!.provider, "ollama")
    assert.equal(store.state!.model, "qwen3:14b")

    // Switching to a provider without an explicit model clears the previous model override.
    await run({ kind: "setProvider", provider: "codex" })
    assert.equal(store.state!.provider, "codex")
    assert.equal(store.state!.model, undefined)

    // Persisted in SQLite across reopen.
    const reopened = new LocalStore(path)
    assert.equal(reopened.state!.provider, "codex")
    assert.equal(reopened.state!.model, undefined)
    reopened.db.close()

    // Invalid model slug for a strict provider is rejected.
    await assert.rejects(() => run({ kind: "setProvider", provider: "claude", model: "bad/model:slug" }))
  } finally {
    cleanup()
  }
})
