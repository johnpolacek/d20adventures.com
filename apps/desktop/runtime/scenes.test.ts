import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import type { Llm } from "@d20/gm-core"
import { castHotspots } from "@d20/gm-core/sheet/encounter-mode"
import { placeCharacters, standingWords } from "@d20/gm-core/sheet/placement"
import { between, FEET_PER_METRE, solidAt } from "@d20/gm-core/sheet/space"
import { authoredStory } from "@d20/gm-core/story/authored"
import { cleanStoryWithStats } from "@d20/gm-core/story/clean"
import { storyParagraphs } from "@d20/gm-core/story/render"
import { applyIntroVariants } from "@d20/gm-core/story/world-state"
import { buildLocalWikiTurnCharacters } from "@d20/gm-core/wiki-adventures/characters"
import { resolveCastFacings } from "../src/stage-facing"
import { castIdFor, partyScene, portraitFor, SCENES, sceneFor, scenePlaces } from "./scenes-node"
import { encounterFloor } from "./floor"
import { game, type Packs } from "./game"
import { LocalStore } from "./store"

const packs: Packs = JSON.parse(readFileSync(new URL("../src-tauri/resources/packs.json", import.meta.url), "utf8"))
const pack = packs["welcome-to-kordavos"]
console.log = console.warn = console.error = () => {}
const unused = async (): Promise<never> => {
  throw new Error("Unexpected model request")
}
async function setup(party = ["branka-stoneveil", "milos-radan", "thalbern"]) {
  const dir = mkdtempSync(join(tmpdir(), "d20-scenes-"))
  const path = join(dir, "save.sqlite")
  let store = new LocalStore(path, pack.artifacts.graph.encounterTransitions)
  await game(store, packs, { generateText: unused, generateObject: unused })({ kind: "start", provider: "claude", party: party.map((id) => ({ id, ai: false })) })
  return {
    get store() {
      return store
    },
    reopen() {
      store.close()
      store = new LocalStore(path, pack.artifacts.graph.encounterTransitions)
    },
    close() {
      store.close()
      rmSync(dir, { recursive: true, force: true })
    },
  }
}
// The real core advances the round to `encounter`; returns the GM prompt so map staging can be checked.
async function advance(store: LocalStore, encounter: string) {
  store.current().characters.forEach((c) => {
    c.hasReplied = true
    c.isComplete = true
  })
  store.save()
  let prompt = ""
  const llm: Llm = {
    generateText: unused,
    async generateObject({ schema, prompt: text }) {
      prompt = text
      return { object: schema.parse({ nextEncounterId: encounter, beats: [{ kind: "narration", text: "The party moves on." }], adventurePatch: {} }) }
    },
  }
  await game(store, packs, llm)({ kind: "continue", turnId: store.current()._id })
  return prompt
}
type Characters = ReturnType<LocalStore["current"]>["characters"]
// What the engine tells the GM of an encounter's place, with these characters placed on its floor as it opens.
async function standing(encounter: string, characters: Characters) {
  const floor = await encounterFloor(encounter)
  return floor && standingWords(placeCharacters(characters, floor), floor)
}

test("Poppen approaches and addresses the spice trader behind him, even if a clicked reply names the wrong destination", async () => {
  const poppen = "1749307435667"
  for (const clicked of [false, true]) {
    const run = await setup([poppen, "thalbern", "1749159962941"])
    try {
      const turn = run.store.current()
      const floor = (await encounterFloor(turn.encounterId))!
      const extras = castHotspots(turn.hotspots, floor.cast, (id) => floor.places.some((p) => p.id === id))
      assert.deepEqual(extras.map((h) => h.id), ["oskar"])
      const trader = floor.cast.find((c) => c.id === "oskar")!.at
      const wagoner = floor.cast.find((c) => c.id === "queue-teamster")!.at
      const before = turn.characters.find((c) => c.id === poppen)!.position!
      assert.ok(wagoner.y < before.y && before.y < trader.y)
      const prompts: string[] = []
      const llm: Llm = {
        generateText: unused,
        async generateObject({ schema, prompt }) {
          prompts.push(prompt)
          const to = clicked ? undefined : "oskar"
          const beats = [
            { kind: "action", who: poppen, to, pace: "walk", text: "Poppen sidles over to the grumbling spice trader." },
            { kind: "line", who: poppen, to, text: "What do they haul?" },
          ]
          return { object: schema.parse(prompt.includes("A player has written") ? { beats } : { check: "none", moveTo: clicked ? "queueHead" : "oskar", fight: false }) }
        },
      }
      await game(run.store, packs, llm)({
        kind: "reply",
        characterId: poppen,
        turnId: turn._id,
        text: 'Poppen sidles over to the grumbling spice trader. "What do they haul?"',
        ...(clicked ? { target: { kind: "place", id: "oskar", label: "Spice Trader" } } : {}),
      })
      assert.ok(prompts.some((p) => p.includes("oskar: Spice Trader")))
      assert.ok(prompts.some((p) => p.includes("oskar (Spice Trader)")))
      const result = run.store.current()
      const after = result.characters.find((c) => c.id === poppen)!.position!
      assert.ok(after.y > before.y && between(after, trader) < between(after, wagoner))
      assert.ok(Math.abs(between(after, trader) - 5) < 0.02, "stops beside Oskar")
      const beats = result.story.filter((b) => b.by.step === "reply")
      assert.ok(beats.some((b) => b.kind === "action" && b.target === "oskar"))
      assert.ok(beats.some((b) => b.kind === "line" && b.to === "oskar"))
      const goals = resolveCastFacings({
        cast: floor.cast.map(({ id, at }) => ({ id, x: at.x / FEET_PER_METRE, z: at.y / FEET_PER_METRE, ry: 0, height: 1.7 })),
        paragraphs: storyParagraphs(beats),
        reading: false,
        paragraph: 0,
        heard: 0,
        castOf: (id) => id && (id === poppen || extras.some((h) => h.id === id)) ? id : undefined,
        isOnStage: () => true,
        isDown: () => false,
        isHiddenCast: () => false,
        sameRoom: () => true,
      })
      assert.equal(goals.get(poppen)?.gaze, "oskar")
      assert.equal(goals.get("oskar")?.gaze, poppen)
      assert.ok(!goals.get("queue-teamster")?.fromStory)
    } finally {
      run.close()
    }
  }
})

// A label that matches no one is dropped as the intro is read, and the camera stays where it was. Every figure an intro
// introduces must stand on its set, with a turn of their own or without one.
test("every label in an intro names someone or somewhere in its scene, and everyone it introduces has a figure", async () => {
  const wrong: string[] = []
  for (const [plan, { artifacts }] of Object.entries(packs)) {
    const players = artifacts.manifest.premadeCharacterIds.map((characterId) => ({ characterId, userId: "local-player" }))
    for (const encounter of Object.values(artifacts.encounters)) {
      const staged = sceneFor(encounter.id)?.staging.cast
      const characters = buildLocalWikiTurnCharacters({ artifacts, encounter, players })
      const scene = { cast: characters, places: scenePlaces(encounter.id), staged: (await encounterFloor(encounter.id))?.cast }
      const intro = encounter.sections.intro ?? ""
      for (const text of [intro, ...(encounter.variants ?? []).map((v) => applyIntroVariants(v.opening ?? intro, [v.intro].flatMap((i) => i ?? [])))]) {
        const { beats, stats } = cleanStoryWithStats(authoredStory(text, scene), scene, { step: "intro" })
        for (const drop of stats.drops ?? []) wrong.push(`${plan}/${encounter.id}: ${drop}`)
        for (const b of beats) {
          const id = "introduces" in b ? b.introduces : undefined
          const who = characters.find((c) => c.id === id)
          if (id && staged && !(who ? castIdFor(staged, who) : staged.some((c) => c.id === id))) wrong.push(`${plan}/${encounter.id}: introduces "${id}", who has no figure`)
        }
      }
    }
  }
  assert.deepEqual([...new Set(wrong)], [])
})

test("the gate book is marked on the pages, with Garlan and the visitor on opposite sides", async () => {
  for (const id of ["the-gates-of-kordavos", "the-front-of-the-line"]) {
    const floor = (await encounterFloor(id))!
    const book = pack.artifacts.encounters[id].hotspots!.find((h) => h.label === "The Gate Book")!
    const pages = book.at ?? SCENES[id].set.marks[book.id].at
    // Only the visitor at the front should automatically walk to a clicked destination.
    assert.equal(floor.places.some((p) => p.id === book.id), id === "the-front-of-the-line")
    const table = floor.solids.find((s) => s.kind === "rect" && Math.abs(s.halfWidth / FEET_PER_METRE - 1.4) < 0.001 && Math.abs(s.x / FEET_PER_METRE + 0.9) < 0.001)!
    // The open pages are offset from the centre of ledgerTable in builders/checkpoint.ts.
    assert.ok(Math.abs(pages[0] - (table.x / FEET_PER_METRE - 0.55)) < 0.01)
    assert.ok(Math.abs(pages[1] - (table.y / FEET_PER_METRE + 0.05)) < 0.01)
    const visitor = floor.places.find((p) => p.id === "ledger")!.at
    const sergeant = floor.cast.find((c) => c.id === "garlan")!.at
    assert.ok(sergeant.y < table.y && table.y < visitor.y)
    for (const at of [sergeant, visitor]) {
      assert.ok(!solidAt(floor.solids, at))
      assert.ok(Math.abs(at.x / FEET_PER_METRE - pages[0]) < 0.01)
      assert.ok(Math.abs(at.y / FEET_PER_METRE - pages[1]) < 1)
    }
  }
})

test("the whole party starts on the Blackthorn balcony, including the spare spot", () => {
  const balcony = sceneFor("the-chase")!
  const heroes = Array.from({ length: 5 }, (_, i) => ({ id: "new-" + i, name: "Hero " + i, type: "pc" }))
  for (const count of [3, 4, 5]) {
    const { cast, shots } = partyScene(balcony, heroes.slice(0, count)).staging
    const pcs = cast.filter((m) => m.id !== "covenant-assassin")
    assert.equal(pcs.length, count)
    assert.ok(pcs.every((m) => m.y === 5.4))
    assert.deepEqual(shots?.party.subjects, pcs.map((m) => m.id))
    if (count === 5) assert.deepEqual(pcs[4].at, [17.4, -15.9])
  }
})

// The three onlookers with a purse to lift. They wear the crowd's figures, so they have no portrait of their own.
const ONLOOKERS = ["fair-dockhand", "fair-fur-merchant", "fair-old-farmer"]

test("every authored scene is a real encounter, and every festival character has its own figure and portrait", async () => {
  for (const id of Object.keys(SCENES))
    assert.ok(
      Object.values(packs).some((p) => p.artifacts.encounters[id]),
      `${id} is an encounter`
    )
  const run = await setup()
  try {
    await advance(run.store, "the-front-of-the-line")
    await advance(run.store, "the-harvest-festival")
    const turn = run.store.current()
    const authored = sceneFor(turn.encounterId)
    assert.ok(authored)
    // The scene as the app shows it, with the party seated.
    const scene = partyScene(authored, turn.characters)
    assert.equal(turn.characters.length, 7 + ONLOOKERS.length)
    for (const id of ONLOOKERS) assert.ok(turn.characters.some((c) => c.id === id), `${id} is in the square`)
    // Content ids, so no one in the square can resolve to the unrelated `liora` assassin.
    assert.deepEqual(
      turn.characters.map((c) => castIdFor(scene.staging.cast, c)),
      turn.characters.map((c) => c.id)
    )
    assert.equal(castIdFor(scene.staging.cast, { id: "liora", name: "Cowled Assassin" }), undefined)
    for (const c of turn.characters) if (!ONLOOKERS.includes(c.id)) assert.match(portraitFor(scene, c) ?? "", /-portrait\.jpg$/, `${c.name} has a portrait`)
  } finally {
    run.close()
  }
})

test("the gate keeps first-name figures, Clan Conflict, the Dragonbone Inn, the Old Grand Library, the Silver Serpent, the docks, the Lower Districts, the Black Market, the auction, the street, cellar and tunnel kits, the Blackthorn mansion and the forgotten temple have their scenes, and an encounter without one falls back to story view", async () => {
  const run = await setup()
  try {
    // The heroes wait in the line alone, then meet Garlan at the front.
    for (const [encounter, cast] of [
      ["the-gates-of-kordavos", ["branka", "milos", "thalbern"]],
      ["the-front-of-the-line", ["branka", "garlan", "milos", "thalbern"]],
    ] as const) {
      if (run.store.current().encounterId !== encounter) await advance(run.store, encounter)
      const authoredGate = sceneFor(run.store.current().encounterId)
      assert.ok(authoredGate)
      const gate = partyScene(authoredGate, run.store.current().characters)
      assert.deepEqual(
        run.store
          .current()
          .characters.map((c) => castIdFor(gate.staging.cast, c))
          .sort(),
        cast
      )
    }
    await advance(run.store, "the-harvest-festival")
    await advance(run.store, "clan-conflict")
    // The two leaders stand on the festival square with figures of their own.
    const conflict = run.store.current()
    const scene = sceneFor(conflict.encounterId)
    assert.ok(scene)
    const leaders = conflict.characters.filter((c) => c.type === "npc" && !ONLOOKERS.includes(c.id))
    assert.deepEqual(leaders.map((c) => c.id).sort(), ["barok-redbeard", "larya-halloway"])
    for (const c of leaders) {
      assert.equal(castIdFor(scene.staging.cast, c), c.id)
      assert.match(portraitFor(scene, c) ?? "", /^\/stage\/fixtures\/welcome-to-kordavos\/.+-portrait\.jpg$/)
    }
    // The authored Welcome to Kordavos scenes after the square, each NPC with a figure and a portrait of their own.
    for (const [encounter, npcs, where] of [
      ["the-dragonbone-inn", ["bram"], /Dragonbone Inn[\s\S]*the corner table/],
      ["an-unsolicited-opportunity", ["beric", "eamon"], /Dragonbone Inn[\s\S]*the corner table/],
      ["morning-at-the-dragonbone", ["bram", "elara"], /Dragonbone Inn[\s\S]*the corner table/],
      ["the-old-grand-library", ["eldrin-varokich", "sister-danica"], /Old Grand Library[\s\S]*the red door/],
      ["the-silver-serpent-tavern", ["harron"], /Silver Serpent[\s\S]*the carved sea map/],
      ["arrival-at-the-docks", ["loric-windrider", "petra-velan", "tor-marros"], /Kordavos docks[\s\S]*Warehouse 14/],
      ["mystery-cargo", ["npcs-1749163978757", "npcs-1749181492795", "scarface-alaric"], /Warehouse 14[\s\S]*the chained crate/],
      ["the-beast-escapes", ["astrid-blackthorn", "forest-drake"], /drake[\s\S]*the gangway/],
      ["the-aftermath", ["astrid-blackthorn", "petra-velan"], /burst open[\s\S]*the cargo hatch/],
      ["an-invitation", ["astrid-blackthorn"], /near the gangway[\s\S]*the quay/],
      ["welcome-to-the-lower-districts", [], /Lower Districts[\s\S]*the archway under the bridge-house/],
      ["beset-by-street-urchins", ["finn-swiftfoot", "mara-redleaf"], /urchins[\s\S]*the mouth of the side alley/],
      ["finding-the-black-market", [], /crooked dagger[\s\S]*the carved sign in the paving/],
      ["the-entrance-to-the-black-market", ["garrick"], /crumbling buildings[\s\S]*the curtained doorway/],
      ["labyrinthine-stalls", ["grendel-one-eye", "mizrith-the-cackler", "rae-the-scarred", "vera-azimov", "vesk-the-fence"], /Black Market[\s\S]*the auction house door/],
    ] as const) {
      await advance(run.store, encounter)
      const here = run.store.current()
      const scene = sceneFor(here.encounterId)
      assert.ok(scene, encounter)
      const people = here.characters.filter((c) => c.type === "npc")
      assert.deepEqual(people.map((c) => c.id).sort(), npcs)
      for (const c of people) {
        assert.equal(castIdFor(scene.staging.cast, c), c.id)
        assert.match(portraitFor(scene, c) ?? "", /^\/stage\/fixtures\/(?:welcome-to-kordavos|covert-cargo)\/.+-portrait\.jpg$/)
      }
      assert.match((await standing(here.encounterId, here.characters)) ?? "", where)
    }
    // The auction, then the street kit's scenes. Bram waits at the inn during the ambush, so he has no figure there.
    for (const [encounter, npcs, figures, where] of [
      ["the-auction-begins", ["auctioneer"], 1, /auction house[\s\S]*the auctioneer's lectern/],
      ["a-relic-of-old-valkara", ["auctioneer", "silverhand", "silverhand-representative"], 3, /relic map[\s\S]*the side exit/],
      ["the-winning-bid", ["auctioneer", "silverhand", "silverhand-representative"], 3, /sold[\s\S]*the side exit/],
      ["shadowing-silverhand", ["aldith", "kaelen", "silverhand", "silverhand-representative"], 4, /old lanes[\s\S]*the archway under the bridge-house/],
      ["the-hideout", ["aldith", "kaelen"], 2, /abandoned warehouse[\s\S]*the hideout's door/],
      ["face-to-face-with-silverhand", ["silverhand"], 1, /back room[\s\S]*Silverhand's end of the table/],
      ["the-ambush", ["cowl-archer", "liora"], 2, /parapets overlooking the lane[\s\S]*the door with the arrow in it[\s\S]*Cowled Assassin, 39 feet up/],
    ] as const) {
      await advance(run.store, encounter)
      const here = run.store.current()
      const people = here.characters.filter((c) => c.type === "npc")
      assert.deepEqual(people.map((c) => c.id).sort(), npcs)
      if (!where) continue
      const scene = sceneFor(here.encounterId)
      assert.ok(scene, encounter)
      const staged = people.filter((c) => castIdFor(scene.staging.cast, c) === c.id)
      assert.equal(staged.length, figures, encounter)
      for (const c of staged) assert.match(portraitFor(scene, c) ?? "", /^\/stage\/fixtures\/welcome-to-kordavos\/.+-portrait\.jpg$/)
      assert.match((await standing(here.encounterId, here.characters)) ?? "", where)
    }
    // An encounter with no scene falls back to story view, which keeps the party's faces from the authored scenes.
    const party = run.store.current().characters
    assert.equal(sceneFor("no-such-encounter"), undefined)
    assert.equal(await standing("no-such-encounter", party), undefined)
    for (const pc of party.filter((c) => c.type === "pc")) assert.ok(portraitFor(undefined, pc))
    // The floor stays true for a save in which Astrid died. Only the live cast can put her here.
    for (const id of ["the-aftermath", "an-invitation", "the-blackthorns", "a-distraction", "the-hunt-for-the-assassin", "into-the-catacombs", "the-sealed-door", "big-empty", "forgotten-temple", "the-dust-settles", "vengeance-of-the-blackthorn"]) {
      const floor = await encounterFloor(id)
      assert.ok(floor?.where && !floor.where.includes("Astrid"), id)
    }
    // Every NPC reads the floor's words on its turn, so they do not say who hides where. Silas was told of Poppen in the bushes.
    for (const id of ["the-shipment", "the-transaction", "the-disturbance", "the-fake", "battle-on-the-boat", "the-owlbear-prowls"]) {
      const floor = await encounterFloor(id)
      assert.ok(floor?.where && !/Poppen|Thalbern/.test(floor.where), id)
    }
    // The endings in the great square, reached only through the final choice.
    assert.match((await standing("the-new-dawn", party)) ?? "", /Key of Ilmarin[\s\S]*the balcony/)
    assert.match((await standing("vengeance-of-the-blackthorn", party)) ?? "", /coffin[\s\S]*the bier/)
    assert.match((await standing("the-dust-settles", party)) ?? "", /truce talks[\s\S]*the reading table/)
    // The Blackthorn mansion.
    for (const [encounter, where] of [
      ["entry-to-the-ball", /grand staircase[\s\S]*the foot of the grand staircase/],
      ["inside-the-ball", /masquerade[\s\S]*the grand doors/],
      ["the-blackthorns", /Lord Thaddeus[\s\S]*the middle of the ballroom/],
      ["the-lady-and-the-bishop", /Seraphina[\s\S]*the window by the colonnade/],
      ["a-distraction", /Aelindor[\s\S]*the foot of the stage/],
      ["the-speech", /drake[\s\S]*the curtained cage/],
      ["death-to-the-murderer", /hooded figure[\s\S]*the doors to the balcony/],
      ["through-the-halls", /grand stair[\s\S]*the steps down to the cellars/],
      ["the-rangers-quarters", /carved with branches[\s\S]*the door carved with branches/],
      ["the-lavish-corridor", /guards[\s\S]*the carved door of Thaddeus's chambers/],
      ["thaddeus-blackthorns-private-chambers", /mahogany desk[\s\S]*the glass cabinet/],
      ["the-chase", /rope[\s\S]*the drain grate under the ivy/],
      ["the-hunt-for-the-assassin", /drain grate[\s\S]*the drain grate under the ivy/],
    ] as const)
      assert.match((await standing(encounter, party)) ?? "", where, encounter)
    // The wine cellar, below the mansion.
    assert.match((await standing("the-wine-cellar", party)) ?? "", /barrel vault[\s\S]*the rack on the far wall/)
    // The forgotten temple.
    assert.match((await standing("forgotten-temple", party)) ?? "", /oaks[\s\S]*the altar/)
    assert.match((await standing("final-confrontation", party)) ?? "", /empty marble altar[\s\S]*the shadows behind the altar/)
    assert.equal((await encounterFloor("final-confrontation"))?.cast.find((c) => c.id === "joran-antonov")?.name, "Joran Antonov")
    // The catacombs, reached from the mansion's grounds.
    assert.match((await standing("into-the-catacombs", party)) ?? "", /powder kegs[\s\S]*the end of the fuse/)
    assert.match((await standing("through-the-labyrinth", party)) ?? "", /west spur[\s\S]*center path[\s\S]*east spur[\s\S]*the crystal runes/)
    assert.match((await standing("the-sealed-door", party)) ?? "", /black iron door[\s\S]*the black iron door/)
    assert.match((await standing("big-empty", party)) ?? "", /grey dust[\s\S]*the archway at the far end/)
  } finally {
    run.close()
  }
})

test("positions are on the turn's characters, staged afresh where a new encounter moves the party, and kept through its rounds and a reopen", async () => {
  const run = await setup()
  try {
    const at = (id: string) => run.store.current().characters.find((c) => c.id === id)?.position
    // The engine places everyone as the adventure opens.
    for (const c of run.store.current().characters) assert.ok(c.position, `${c.name} is placed`)
    run.store.current().characters.find((c) => c.id === "branka-stoneveil")!.position = { x: 1, y: 2 }
    run.store.save()
    await advance(run.store, "the-front-of-the-line")
    const front = run.store.current()
    const floor = await encounterFloor(front.encounterId)
    assert.ok(floor)
    assert.deepEqual(
      front.characters.map((c) => c.position),
      placeCharacters(front.characters, floor).map((c) => c.position)
    )
    assert.notDeepEqual(at("branka-stoneveil"), { x: 1, y: 2 })
    await advance(run.store, "the-harvest-festival")

    // Where the engine moved someone is saved on the turn, and survives reopening.
    run.store.current().characters.find((c) => c.id === "milos-radan")!.position = { x: -30, y: 12 }
    run.store.save()
    run.reopen()
    assert.deepEqual(at("milos-radan"), { x: -30, y: 12 })

    // The next festival round keeps where everyone stands, and the GM sees it with the square's named places.
    const prompt = await advance(run.store, "the-harvest-festival")
    assert.equal(run.store.current().encounterId, "the-harvest-festival")
    assert.equal(run.store.state!.turns.length, 4)
    assert.deepEqual(at("milos-radan"), { x: -30, y: 12 })
    assert.match(prompt, /festival square/)
    assert.match(prompt, /Named places: [^\n]*Dmitri's stall/)
    assert.match(prompt, /- Milos Radan, [^\n]*Borina Runetongue \d+/)
    assert.match(prompt, /- Borina Runetongue, /)

    await advance(run.store, "clan-conflict")
    assert.notDeepEqual(at("milos-radan"), { x: -30, y: 12 })
    assert.ok(at("milos-radan"))
  } finally {
    run.close()
  }
})

test("underground arrivals keep the chosen crossing through a save and put Joran only in the confrontation", async () => {
  const { undergroundChanges } = await import("../src/catacombs")
  for (const stair of [false, true]) {
    const run = await setup()
    try {
      const store = run.store
      store.state!.adventure.currentEncounterId = store.current().encounterId = "the-hunt-for-the-assassin"
      store.save()
      const route = ["into-the-catacombs", "through-the-labyrinth", "the-sealed-door", ...(stair ? [] : ["big-empty"]), "forgotten-temple", "final-confrontation"]
      for (const id of route) {
        await advance(store, id)
        const turn = store.current()
        assert.equal(turn.encounterId, id)
        const floor = await encounterFloor(id)
        assert.ok(floor)
        assert.deepEqual(turn.characters.map(c => c.position), placeCharacters(turn.characters, floor).map(c => c.position), id)
        assert.equal(turn.characters.some(c => c.id === "joran-antonov"), id === "final-confrontation")
      }
      run.reopen()
      const turns = run.store.state!.turns
      assert.deepEqual(turns.slice(1).map(t => t.encounterId), route)
      for (const t of turns.slice(-2)) assert.equal(undergroundChanges(t, turns), stair ? "priest-stair" : "")
    } finally {
      run.close()
    }
  }
})
