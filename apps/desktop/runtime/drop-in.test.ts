import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import type { Llm } from "@d20/gm-core"
import { hazardsAfterRoll } from "@d20/gm-core/sheet/hazards"
import { applyWorldEffects } from "@d20/gm-core/story/world-state"
import type { DropIn } from "./drop-in"
import { commandSchema, game, type Packs, transitionsOf } from "./game"
import { LocalStore } from "./store"

const packs: Packs = JSON.parse(readFileSync(new URL("../src-tauri/resources/packs.json", import.meta.url), "utf8"))
console.log = console.warn = console.error = () => {}
const unused = async (): Promise<never> => {
  throw new Error("Unexpected model request")
}
const offline: Llm = { generateText: unused, generateObject: unused }
const LYRA = "1749159962941"
const POPPEN = "1749307435667"

async function drop(dropIn: DropIn, party: string[], opts: { dropIn?: boolean; adventure?: string; ai?: string[] } = { dropIn: true }) {
  const dir = mkdtempSync(join(tmpdir(), "d20-drop-"))
  const store = new LocalStore(join(dir, "save.sqlite"), transitionsOf(packs))
  try {
    const command = commandSchema.parse({ kind: "start", provider: "claude", adventure: opts.adventure ?? "welcome-to-kordavos", party: party.map((id) => ({ id, ai: !!opts.ai?.includes(id) })), dropIn })
    await game(store, packs, offline, { dropIn: opts.dropIn })(command)
    return structuredClone(store.state!)
  } finally {
    store.close()
    rmSync(dir, { recursive: true, force: true })
  }
}

test("a drop-in begins at the drake with the heroes asked for, at the adventure's level and full health", async () => {
  const save = await drop({ encounter: "the-beast-escapes" }, ["thalbern", LYRA, POPPEN], { dropIn: true, ai: [LYRA] })
  const [turn] = save.turns
  assert.equal(save.turns.length, 1)
  assert.equal(turn.encounterId, "the-beast-escapes")
  assert.equal(save.adventure.currentEncounterId, "the-beast-escapes")
  assert.equal(turn.mode, "combat")
  assert.ok(turn.story?.length)
  const heroes = turn.characters.filter((c) => c.type === "pc")
  assert.deepEqual(heroes.map((h) => h.id).sort(), [LYRA, POPPEN, "thalbern"].sort())
  assert.ok(turn.characters.some((c) => c.id === "forest-drake"))
  for (const hero of heroes) {
    assert.equal(hero.sheet?.level, 2, hero.name)
    assert.equal(hero.levelDue, undefined, hero.name)
    assert.equal(hero.healthPercent, 100, hero.name)
    assert.ok(hero.position, hero.name)
    assert.equal(hero.controlledBy, hero.id === LYRA ? "ai" : undefined)
  }
  // They have travelled together, so each has heard the others' names.
  assert.equal(save.adventure.knowledge?.length, 3)
})

test("a drop-in passes the player limits and takes a hero of another adventure", async () => {
  const alone = await drop({ encounter: "the-beast-escapes" }, ["branka-stoneveil"])
  assert.equal(alone.turns[0].characters.filter((c) => c.type === "pc").length, 1)
  const visitor = await drop({ encounter: "the-shipment" }, ["thalbern", "milos-radan"], { dropIn: true, adventure: "covert-cargo" })
  assert.ok(visitor.turns[0].characters.some((c) => c.id === "milos-radan" && c.sheet))
})

test("a drop-in sets what happened before, the road, the level and whether the heroes are strangers", async () => {
  const flags = packs["welcome-to-kordavos"].artifacts.manifest.worldFlags!
  assert.ok(flags["drake.outcome"].values?.includes("captured"))
  const save = await drop({ encounter: "the-aftermath", flags: { "drake.outcome": "captured" }, story: "They netted the drake.", strangers: true, level: 4 }, ["thalbern", LYRA])
  assert.equal(save.adventure.worldState?.flags["drake.outcome"], "captured")
  assert.equal(save.road, "They netted the drake.")
  assert.equal(save.adventure.knowledge, undefined)
  assert.ok(save.turns[0].characters.filter((c) => c.type === "pc").every((c) => c.sheet?.level === 4))
})

test("a drop-in refuses a scene, flag or party the adventure cannot hold", async () => {
  await assert.rejects(drop({ encounter: "nowhere" }, ["thalbern"]), /no encounter/)
  await assert.rejects(drop({ encounter: "the-aftermath", flags: { "drake.mood": "calm" } }, ["thalbern"]), /no world flag/)
  await assert.rejects(drop({ encounter: "the-aftermath", flags: { "drake.outcome": "asleep" } }, ["thalbern"]), /takes/)
  await assert.rejects(drop({ encounter: "the-beast-escapes" }, ["nobody"]), /not in your roster/)
  // The stage has nowhere to stand a second hero on the trail.
  await assert.rejects(drop({ encounter: "broken-silence" }, ["thalbern", "milos-radan"], { dropIn: true, adventure: "the-midnight-summons" }), /has places for 1 hero\./)
})

test("a shipped build refuses a drop-in", async () => {
  await assert.rejects(drop({ encounter: "the-beast-escapes" }, ["thalbern"], {}), /only in a development build/)
  // The runtime allows it by the variable only the debug app sets, and the app clears every other one.
  const main = readFileSync(new URL("./main.ts", import.meta.url), "utf8")
  assert.match(main, /dropIn: process\.env\.D20_DEV_BUILD === "1"/)
  const shell = readFileSync(new URL("../src-tauri/src/main.rs", import.meta.url), "utf8")
  assert.match(shell, /#\[cfg\(debug_assertions\)\]\s*\{\s*command\.env\("D20_DEV_BUILD", "1"\)/)
})

test("the way into Thaddeus's study is held until its door is unlocked, and picking the lock opens it", async () => {
  const [CORRIDOR, STUDY] = ["the-lavish-corridor", "thaddeus-blackthorns-private-chambers"]
  const enter: Llm = { generateText: unused, generateObject: async ({ schema }) => ({ object: schema.parse({ nextEncounterId: STUDY, beats: [{ kind: "narration", text: "The heroes slip inside." }] }) }) }
  const dir = mkdtempSync(join(tmpdir(), "d20-door-"))
  const store = new LocalStore(join(dir, "save.sqlite"), transitionsOf(packs))
  try {
    await game(store, packs, offline, { dropIn: true })(commandSchema.parse({ kind: "start", provider: "claude", adventure: "welcome-to-kordavos", party: [{ id: "thalbern", ai: false }], dropIn: { encounter: CORRIDOR } }))
    // The guards have gone, and the round is over.
    for (const c of store.current().characters) Object.assign(c, { isComplete: true, hasReplied: true, ...(c.type === "npc" ? { fled: true } : {}) })
    store.save()
    const goIn = () => game(store, packs, enter)({ kind: "continue", turnId: store.current()._id })
    await assert.rejects(goIn(), /transition rejected/)
    assert.equal(store.current().encounterId, CORRIDOR)
    const picked = hazardsAfterRoll({
      encounterId: CORRIDOR,
      encounter: packs["welcome-to-kordavos"].artifacts.encounters[CORRIDOR],
      hazard: { kind: "lock", id: "study-door-lock", action: "pick" },
      characters: store.current().characters,
      rollerId: "thalbern",
      result: { total: 15, success: true },
      d20: () => 10,
      roll: () => 1,
    })
    assert.deepEqual(picked.worldEffects, { setFlags: { "mansion.studyDoorOpen": true } })
    const { adventure } = store.state!
    adventure.worldState = applyWorldEffects(adventure.worldState, picked.worldEffects)
    store.save()
    await goIn()
    assert.equal(store.current().encounterId, STUDY)
  } finally {
    store.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
