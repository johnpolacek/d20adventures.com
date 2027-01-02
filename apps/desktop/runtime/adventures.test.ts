import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import type { Llm } from "@d20/gm-core"
import { conditionWords } from "@d20/gm-core/sheet/conditions"
import { stable, withDamage } from "@d20/gm-core/sheet/death"
import { spotlightActor } from "@d20/gm-core/sheet/encounter-mode"
import { findCurrentActor, takesTurn } from "@d20/gm-core/utils/turn-actors"
import { castIdFor, portraitFor, sceneFor } from "./scenes-node"
import { adventureList, game, type Packs, suggest, transitionsOf } from "./game"
import { leadingTo } from "./judged-way"
import { LocalStore } from "./store"

const packs: Packs = JSON.parse(readFileSync(new URL("../src-tauri/resources/packs.json", import.meta.url), "utf8"))
console.log = console.warn = console.error = () => {}
const unused = async (): Promise<never> => {
  throw new Error("Unexpected model request")
}
const offline: Llm = { generateText: unused, generateObject: unused }

test("all three public Myr adventures are bundled, share no encounter ids, and start with their own heroes", async () => {
  assert.deepEqual(
    adventureList(packs).map((a) => [a.id, a.title, a.start, a.players]),
    [
      ["welcome-to-kordavos", "Welcome to Kordavos", "the-gates-of-kordavos", [3, 5]],
      ["the-midnight-summons", "The Midnight Summons", "broken-silence", [1, 1]],
      ["covert-cargo", "Covert Cargo", "the-shipment", [3, 3]],
    ]
  )
  const ids = Object.values(packs).flatMap((p) => Object.keys(p.artifacts.encounters))
  assert.equal(new Set(ids).size, ids.length)

  const dir = mkdtempSync(join(tmpdir(), "d20-adventures-"))
  const store = new LocalStore(join(dir, "save.sqlite"), transitionsOf(packs))
  try {
    const run = game(store, packs, offline)
    await run({ kind: "start", provider: "claude", adventure: "the-midnight-summons" })
    assert.equal(store.state!.adventure.planId, "the-midnight-summons")
    assert.equal(store.state!.adventure.title, "The Midnight Summons")
    assert.equal(store.current().encounterId, "broken-silence")
    assert.deepEqual(
      store
        .current()
        .characters.filter((c) => c.type === "pc")
        .map((c) => c.id),
      ["thalbern"]
    )
    await run({ kind: "start", provider: "claude", replace: true })
    assert.equal(store.state!.adventure.planId, "welcome-to-kordavos")
    assert.equal(store.current().characters.filter((c) => c.type === "pc").length, 3)
    await assert.rejects(() => run({ kind: "start", provider: "claude", adventure: "not-installed", replace: true }), /not installed/)
    assert.equal(store.state!.adventure.planId, "welcome-to-kordavos")
  } finally {
    store.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test("the real core plays The Midnight Summons through the owlbear to its ending, and Wollandora's rescue", async () => {
  const dir = mkdtempSync(join(tmpdir(), "d20-midnight-"))
  const path = join(dir, "save.sqlite")
  const store = new LocalStore(path, transitionsOf(packs))
  const thalbern = () => store.current().characters.find((c) => c.id === "thalbern")!
  // The GM's answer at the round's end: the encounter to go on to, and the round's patch.
  const gm = (next: string, adventurePatch: Record<string, unknown> = {}): Llm => ({
    generateText: unused,
    generateObject: async ({ prompt, schema }) => {
      asked.push(prompt ?? "")
      return { object: schema.parse({ nextEncounterId: next, beats: [{ kind: "narration", text: `Thalbern goes on to ${next}.` }], adventurePatch }) }
    },
  })
  // Each prompt the round-end GM was given.
  const asked: string[] = []
  const everyoneDone = () => {
    for (const c of store.current().characters) c.hasReplied = c.isComplete = true
    store.save()
  }
  const staged = (encounterId: string) => {
    // Every Midnight Summons encounter has a scene with a figure for every character in the turn.
    const scene = sceneFor(encounterId)
    assert.ok(scene, encounterId)
    for (const c of store.current().characters) {
      if (scene) assert.equal(castIdFor(scene.staging.cast, c), c.id)
      assert.match(portraitFor(scene, c) ?? "", /^\/stage\/fixtures\/the-midnight-summons\/.+-portrait\.jpg$/)
    }
  }
  try {
    await game(store, packs, offline)({ kind: "start", provider: "claude", adventure: "the-midnight-summons" })
    // Thalbern fails a Constitution save that puts 1d4 + 10 Bludgeoning at stake. The engine rolls 11 to 14, at
    // least his 11 hit points and short of 11 more, so he drops to 0, Unconscious and dying, not killed outright.
    for (const c of store.current().characters) if (c.id !== "thalbern") c.hasReplied = c.isComplete = true
    Object.assign(thalbern(), {
      hasReplied: true,
      rollRequired: {
        check: { kind: "save", ability: "con" },
        rollType: "Constitution Saving Throw",
        difficulty: 30,
        modifier: 0,
        mode: "normal",
        stakes: [{ on: "failure", target: "thalbern", kind: "damage", dice: "1d4 + 10", type: "bludgeoning" }],
      },
    })
    store.save()
    const told: Llm = {
      generateText: unused,
      generateObject: async ({ schema }) => ({ object: schema.parse({ beats: [{ kind: "narration", text: "The Owlbear is upon him." }] }) }),
    }
    await game(store, packs, told)({ kind: "roll", turnId: store.current()._id, characterId: "thalbern", result: 2 })
    const fell = store.current().story.find((beat) => beat.kind === "roll")
    const harm = fell?.kind === "roll" ? fell.harm : undefined
    assert.deepEqual(
      harm?.map((h) => [h.target, h.kind, h.bonus, h.type]),
      [["thalbern", "damage", 10, "bludgeoning"]]
    )
    assert.ok(harm![0].amount >= 11 && harm![0].amount <= 14)
    assert.deepEqual([thalbern().hitPoints, thalbern().dead, conditionWords(thalbern()).includes("Unconscious")], [0, undefined, true])
    // The round ends with the Owlbear upon him, and he is still dying.
    everyoneDone()
    await game(store, packs, leadingTo(store, "owlbear-confrontation", gm("owlbear-confrontation")))({ kind: "continue", turnId: store.current()._id })
    assert.equal(store.current().encounterId, "owlbear-confrontation")
    assert.ok(store.current().characters.some((c) => c.type === "npc" && /owlbear/i.test(c.name)))
    staged("owlbear-confrontation")
    assert.deepEqual([thalbern().hitPoints, conditionWords(thalbern()).includes("Unconscious"), thalbern().deathSaves], [0, true, { successes: 0, failures: 0 }])
    // His turn is a Death Saving Throw against 10, with no bonus, which the player throws. The Owlbear has acted.
    for (const c of store.current().characters) if (c.type === "npc") c.hasReplied = c.isComplete = true
    store.save()
    assert.equal(findCurrentActor(store.current().characters)?.id, "thalbern")
    assert.deepEqual(thalbern().rollRequired, { deathSave: true, rollType: "Death Saving Throw", difficulty: 10, modifier: 0, mode: "normal" })
    // A 12 is a success. No model is asked.
    await game(store, packs, offline)({ kind: "roll", turnId: store.current()._id, characterId: "thalbern", result: 12 })
    const save = store.current().story.at(-1)
    assert.deepEqual(save?.kind === "roll" && [save.check, save.natural, save.modifier, save.total, save.dc, save.success], ["Death Saving Throw", 12, 0, 12, 10, true])
    assert.deepEqual([thalbern().deathSaves, thalbern().isComplete, thalbern().rollRequired], [{ successes: 1, failures: 0 }, true, undefined])
    // The fight would go on, so Wollandora comes, and Thalbern is back at 1 hit point, conscious.
    await game(store, packs, leadingTo(store, "owlbear-confrontation", gm("owlbear-confrontation")))({ kind: "continue", turnId: store.current()._id })
    // The GM is shown the rescue's intro and told to stop where it begins, so Wollandora does not arrive twice.
    assert.match(asked.at(-1)!, /\n\nThe Rescue:\nA hero is down\.[^\n]+set nextEncounterId to 'owlbear-confrontation'[^\n]+\n[^\n]+\n[\s\S]*Wollandora steps from the shadows[\s\S]*Wollandora: "That's enough, beast of the wood!"[\s\S]*Tell none of it[^\n]+\n\n/)
    assert.doesNotMatch(asked.at(-1)!, /leads to encounter ID: 'timely-rescue'/)
    assert.equal(store.current().encounterId, "timely-rescue")
    staged("timely-rescue")
    assert.deepEqual([thalbern().hitPoints, conditionWords(thalbern()).includes("Unconscious"), thalbern().deathSaves, thalbern().rollRequired], [1, false, undefined, undefined])
    // Even after earlier encounters drop from the recent narrative, suggestions still know Wollandora is Thalbern's trusted friend.
    const rescueSuggestPrompts: string[] = []
    await suggest(
      store.state,
      packs,
      {
        generateText: unused,
        generateObject: async ({ prompt }) => {
          rescueSuggestPrompts.push(prompt)
          return { object: { suggestions: [{ label: "Thank Wollandora", text: 'Thalbern nods. "Thank you, Wollandora."' }] } } as never
        },
      },
      { kind: "suggest", turnId: store.current()._id, characterId: "thalbern" }
    )
    assert.equal(rescueSuggestPrompts.length, 1)
    assert.match(rescueSuggestPrompts[0], /Others present in the scene: Wollandora \(trusted old friend\)/)
    assert.match(rescueSuggestPrompts[0], /KNOWN RELATIONSHIPS \(Thalbern already knows these people; they are NOT strangers\)/)
    assert.match(rescueSuggestPrompts[0], /ADVENTURE PREMISE[\s\S]*Wollandora[\s\S]*trusted old friend/)
    let atStones = 0
    for (const next of ["meeting-at-the-stones", "preparing-for-the-city"]) {
      if (next === "preparing-for-the-city") atStones = store.state!.adventure.clock!.seconds
      everyoneDone()
      await game(store, packs, leadingTo(store, next, gm(next)))({ kind: "continue", turnId: store.current()._id })
      assert.equal(store.current().encounterId, next)
      staged(next)
      // The rescue is played and no hero is down: the GM hears of none.
      assert.doesNotMatch(asked.at(-1)!, /The Rescue:/)
    }
    assert.equal(store.state!.adventure.status, "completed")
    assert.equal(store.current().isFinalEncounter, true)
    assert.deepEqual(
      store.state!.turns.map((t) => t.encounterId),
      ["broken-silence", "owlbear-confrontation", "timely-rescue", "meeting-at-the-stones", "preparing-for-the-city"]
    )
    await assert.rejects(() => game(store, packs, offline)({ kind: "continue", turnId: store.current()._id }), /complete/)
    const reopened = new LocalStore(path)
    assert.equal(reopened.state!.adventure.status, "completed")
    assert.equal(reopened.current().previousClockSeconds, atStones)
    assert.ok(reopened.state!.adventure.clock!.seconds - atStones >= 8 * 3600)
    reopened.db.close()
  } finally {
    store.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test("a hidden Thalbern watches the Owlbear come out, and acts before it does", async () => {
  const dir = mkdtempSync(join(tmpdir(), "d20-prowls-"))
  const store = new LocalStore(join(dir, "save.sqlite"), transitionsOf(packs))
  const gm = (next: string): Llm => ({
    generateText: unused,
    generateObject: async ({ schema }) => ({ object: schema.parse({ nextEncounterId: next, beats: [{ kind: "narration", text: `Thalbern goes on to ${next}.` }], adventurePatch: {} }) }),
  })
  try {
    await game(store, packs, offline)({ kind: "start", provider: "claude", adventure: "the-midnight-summons" })
    for (const c of store.current().characters) c.hasReplied = c.isComplete = true
    store.save()
    await game(store, packs, leadingTo(store, "the-owlbear-prowls", gm("the-owlbear-prowls")))({ kind: "continue", turnId: store.current()._id })
    assert.equal(store.current().encounterId, "the-owlbear-prowls")
    const scene = sceneFor("the-owlbear-prowls")
    assert.ok(scene)
    for (const c of store.current().characters) assert.equal(castIdFor(scene.staging.cast, c), c.id)
    assert.ok(store.current().characters.some((c) => c.type === "npc" && c.id === "owlbear"))
    assert.equal(findCurrentActor(store.current().characters)?.id, "thalbern")
  } finally {
    store.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test("falling to 0 HP in Owlbear Confrontation always triggers Timely Rescue even if the model returns Meeting at the Stones", async () => {
  const dir = mkdtempSync(join(tmpdir(), "d20-owlbear-rescue-"))
  const store = new LocalStore(join(dir, "save.sqlite"), transitionsOf(packs))
  const asked: string[] = []
  const gm = (next: string): Llm => ({
    generateText: unused,
    generateObject: async ({ prompt, schema }) => {
      asked.push(prompt ?? "")
      return { object: schema.parse({ nextEncounterId: next, beats: [{ kind: "narration", text: "The owlbear rears back to finish the fallen ranger." }], adventurePatch: {} }) }
    },
  })
  const thalbern = () => store.current().characters.find((c) => c.id === "thalbern")!
  try {
    await game(store, packs, offline)({ kind: "start", provider: "claude", adventure: "the-midnight-summons" })
    for (const c of store.current().characters) c.hasReplied = c.isComplete = true
    store.save()
    await game(store, packs, leadingTo(store, "owlbear-confrontation", gm("owlbear-confrontation")))({ kind: "continue", turnId: store.current()._id })
    assert.equal(store.current().encounterId, "owlbear-confrontation")
    // Owlbear knocks Thalbern to 0 HP while still standing.
    Object.assign(thalbern(), withDamage(thalbern(), 18, { rules: { playerDeath: false } }).character)
    for (const c of store.current().characters) c.hasReplied = c.isComplete = true
    store.save()
    // Even if the model returns meeting-at-the-stones (reproducing adventure j570yswen8skp2h7akp6yag2hh8ky8vw),
    // the prompt omits non-rescue transitions and the core deterministically routes to timely-rescue and revives Thalbern.
    await game(store, packs, leadingTo(store, "meeting-at-the-stones", gm("meeting-at-the-stones")))({ kind: "continue", turnId: store.current()._id })
    assert.doesNotMatch(asked.at(-1)!, /leads to encounter ID: 'meeting-at-the-stones'/)
    assert.equal(store.current().encounterId, "timely-rescue")
    assert.equal(thalbern().hitPoints, 1)
    assert.equal(conditionWords(thalbern()).includes("Unconscious"), false)
    assert.equal(takesTurn(thalbern()), true)
    assert.equal(spotlightActor(store.current())?.id, "thalbern")
  } finally {
    store.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test("a lone Stable hero outside combat wakes at 1 HP after 1d4 hours instead of soft-locking", async () => {
  const dir = mkdtempSync(join(tmpdir(), "d20-stable-wake-"))
  const store = new LocalStore(join(dir, "save.sqlite"), transitionsOf(packs))
  const gm = (next: string): Llm => ({
    generateText: unused,
    generateObject: async ({ schema }) => ({ object: schema.parse({ nextEncounterId: next, beats: [], adventurePatch: {} }) }),
  })
  const thalbern = () => store.current().characters.find((c) => c.id === "thalbern")!
  try {
    await game(store, packs, offline)({ kind: "start", provider: "claude", adventure: "the-midnight-summons" })
    for (const c of store.current().characters) c.hasReplied = c.isComplete = true
    store.save()
    await game(store, packs, leadingTo(store, "owlbear-confrontation", gm("owlbear-confrontation")))({ kind: "continue", turnId: store.current()._id })
    for (const c of store.current().characters) c.hasReplied = c.isComplete = true
    store.save()
    await game(store, packs, leadingTo(store, "meeting-at-the-stones", gm("meeting-at-the-stones")))({ kind: "continue", turnId: store.current()._id })
    assert.equal(store.current().encounterId, "meeting-at-the-stones")
    // Force Thalbern to Stable at 0 HP with no active foes (as happened after 3 failed death saves with playerDeath: false).
    Object.assign(thalbern(), stable(thalbern()))
    for (const c of store.current().characters) c.hasReplied = c.isComplete = true
    const clockBefore = store.state!.adventure.clock?.seconds ?? 0
    store.save()
    await game(store, packs, leadingTo(store, "meeting-at-the-stones", gm("meeting-at-the-stones")))({ kind: "continue", turnId: store.current()._id })
    assert.equal(store.current().encounterId, "meeting-at-the-stones")
    assert.equal(thalbern().hitPoints, 1)
    assert.equal(thalbern().deathSaves, undefined)
    assert.equal(takesTurn(thalbern()), true)
    assert.equal(spotlightActor(store.current())?.id, "thalbern")
    assert.ok(store.current().story.some((b) => b.kind === "feature" && b.name === "Recovered"))
    const clockAfter = store.state!.adventure.clock?.seconds ?? 0
    assert.ok(clockAfter - clockBefore >= 3600 && clockAfter - clockBefore <= 4 * 3600 + 60)
  } finally {
    store.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
