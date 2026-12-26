import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import type { Llm } from "@d20/gm-core"
import { MUSIC } from "@d20/ui/sound/music"
import { CATALOG } from "../../../lib/store/catalog"
import { discoverLocalWikiAdventures } from "../../../lib/wiki-adventures/discovery"
import { discoverAdventureStage } from "../../../lib/wiki-adventures/stage-discovery"
import { type Drop, dropSpec } from "../scripts/drop-spec"
import { loadPack, root } from "../scripts/scene-judge"
import { SKIRMISHES, skirmishProblems } from "../scripts/skirmish"
import { commandSchema, game, type Packs, transitionsOf } from "./game"
import { LocalStore } from "./store"

const read = (file: string) => readFileSync(new URL(file, import.meta.url), "utf8")
const packs: Packs = { ...JSON.parse(read("../src-tauri/resources/packs.json")), [SKIRMISHES]: loadPack(SKIRMISHES) }
const drops: Record<string, Drop> = JSON.parse(read("../scripts/drops.json"))
const stage = discoverAdventureStage("realm-of-myr", SKIRMISHES, root)
const { encounters, manifest, characterSheets } = packs[SKIRMISHES].artifacts
console.log = console.warn = console.error = () => {}
const unused = async (): Promise<never> => {
  throw new Error("Unexpected model request")
}
const offline: Llm = { generateText: unused, generateObject: unused }

async function drop(name: string, more: Partial<Drop> = {}, dropIn = true) {
  const spec = dropSpec(packs, { ...drops[name], ...more })
  const dir = mkdtempSync(join(tmpdir(), "d20-skirmish-"))
  const store = new LocalStore(join(dir, "save.sqlite"), transitionsOf(packs))
  try {
    await game(store, packs, offline, { dropIn })(commandSchema.parse({ kind: "start", provider: "claude", adventure: spec.adventure, party: spec.party.map((id) => ({ id, ai: spec.ai.includes(id) })), dropIn: spec.dropIn }))
    return structuredClone(store.state!)
  } finally {
    store.close()
    rmSync(dir, { recursive: true, force: true })
  }
}

test("every skirmish opens in combat and stages every fighter as a figure", () => {
  const fights = Object.values(encounters).filter((e) => e.mode === "combat")
  assert.ok(fights.length)
  for (const fight of fights) {
    assert.deepEqual(skirmishProblems(fight, stage), [], fight.id)
    assert.ok(Object.hasOwn(MUSIC, stage.scenes[fight.id].score!), fight.id)
    // Its own name drops into it, with heroes the staging has marks for.
    const { adventure, party, dropIn } = dropSpec(packs, drops[fight.id])
    assert.equal(adventure, SKIRMISHES)
    assert.ok(dropIn.story)
    assert.ok(dropIn.level)
    for (const id of party) assert.ok(stage.scenes[fight.id].party!.includes(id), `${fight.id} ${id}`)
    // It ends somewhere, so the game closes when the last foe is down.
    assert.ok(fight.transitions.length, fight.id)
  }
})

test("a skirmish that is not ready says why", () => {
  const fight = encounters["temple-skirmish"]
  assert.deepEqual(skirmishProblems(encounters["temple-held"], stage), ["does not open in combat", "has no foes", "names no battle music"])
  assert.deepEqual(skirmishProblems(fight, { ...stage, scenes: {} }), ["has no staging"])
  assert.deepEqual(skirmishProblems({ ...fight, npcRefs: [{ ...fight.npcRefs[0], id: "forest-drake" }] }, stage), ["does not stage forest-drake"])
  assert.deepEqual(skirmishProblems(fight, { ...stage, figures: { ...stage.figures, thalbern: "" } }), ["has no figure for thalbern"])
})

test("Last Stand in the Forgotten Temple begins mid-fight, four heroes of level 3 against five foes", async () => {
  const save = await drop("temple-skirmish")
  const [turn] = save.turns
  assert.equal(save.turns.length, 1)
  assert.equal(turn.encounterId, "temple-skirmish")
  assert.equal(turn.mode, "combat")
  const heroes = turn.characters.filter((c) => c.type === "pc")
  const foes = turn.characters.filter((c) => c.type === "npc")
  assert.deepEqual(heroes.map((h) => h.name.split(" ")[0]).sort(), ["Branka", "Lyra", "Poppen", "Thalbern"])
  assert.deepEqual(foes.map((f) => f.id).sort(), ["ancient-undead", "ancient-undead-2", "covenant-assassin", "covenant-cultist", "covenant-cultist-2"])
  for (const hero of heroes) {
    assert.equal(hero.sheet?.level, 3, hero.name)
    assert.equal(hero.levelDue, undefined, hero.name)
  }
  for (const c of turn.characters) {
    assert.equal(c.healthPercent, 100, c.name)
    assert.ok(c.position, c.name)
    assert.equal(typeof c.initiative, "number", c.name)
  }
  // Nobody begins inside a foe's reach, so the first move is a choice.
  for (const h of heroes) for (const f of foes) assert.ok(Math.hypot(h.position!.x - f.position!.x, h.position!.y - f.position!.y) > 10, `${h.name} ${f.name}`)
  assert.ok(turn.story?.length)
})

test("any heroes at any level can take the stand", async () => {
  const save = await drop("temple-skirmish", { party: ["thalbern", "poppen"], ai: ["poppen"], level: 5 })
  const heroes = save.turns[0].characters.filter((c) => c.type === "pc")
  assert.deepEqual(heroes.map((h) => [h.id, h.sheet?.level, h.controlledBy]).sort(), [["1749307435667", 5, "ai"], ["thalbern", 5, undefined]])
})

test("the skirmishes give away nothing of the adventures for sale", () => {
  const told = JSON.stringify([manifest, encounters, characterSheets, stage.scenes, Object.values(drops).filter((d) => encounters[d.encounter])])
  for (const word of ["Kordavos", "Joran", "Ilmarin", "Blackthorn", "Thaddeus", "Masquerade", "catacomb", "Zephyra", "Clan", "Harvest"]) assert.ok(!new RegExp(word, "i").test(told), word)
})

test("a shipped game holds no skirmish and refuses to open one", async () => {
  await assert.rejects(drop("temple-skirmish", {}, false), /only in a development build/)
  assert.equal(manifest.internal, true)
  assert.ok(!CATALOG.some((e) => e.id === SKIRMISHES))
  assert.ok(!discoverLocalWikiAdventures(root).some((d) => d.planId === SKIRMISHES))
  // Only pnpm drop, and the recorder it starts, build them in.
  const { scripts } = JSON.parse(read("../package.json")) as { scripts: Record<string, string> }
  for (const [name, run] of Object.entries(scripts)) assert.ok(!run.includes("--skirmishes"), name)
  assert.ok(!read("../src-tauri/tauri.conf.json").includes("--skirmishes"))
})
