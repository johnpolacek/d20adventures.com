import { activeVariants } from "@d20/gm-core/story/world-state"
import { questJournal } from "@d20/gm-core/story/journal-book"
import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import type { Llm } from "@d20/gm-core"
import { placeCharacters, standingWords } from "@d20/gm-core/sheet/placement"
import { buildLocalWikiTurnCharacters } from "@d20/gm-core/wiki-adventures/characters"
import { STOCK_FIGURES } from "../src/figures"
import { castIdFor, partyScene, portraitFor, sceneFor } from "./scenes-node"
import { loadPack } from "../scripts/scene-judge"
import { encounterFloor } from "./floor"
import { game, type Packs, transitionsOf } from "./game"
import { LocalStore } from "./store"

const bundled: Packs = JSON.parse(readFileSync(new URL("../src-tauri/resources/packs.json", import.meta.url), "utf8"))
// The Road to Kordavos is retired as an internal eval/bench fixture (not bundled in packs.json); loadPack loads it + its stage/floor plans.
const pack = loadPack("the-road-to-kordavos")
const packs: Packs = { ...bundled, "the-road-to-kordavos": pack }
const who = (id: string, name: string, race: string, archetype: string, gender: string) => ({ id, name, race, archetype, gender, type: "pc" })
const unused = async (): Promise<never> => {
  throw new Error("Unexpected model request")
}

test("every Road to Kordavos encounter has a 3D scene, created heroes take the travellers' places, and the GM gets the road's places", async () => {
  const heroes = [who("hero-aaaa1111", "Arin Vale", "Elf", "Ranger", "Female"), who("hero-bbbb2222", "Tobb Underbough", "Halfling", "Rogue", "Male")]
  const where: Record<string, RegExp> = {
    "well-met": /wayside shrine[\s\S]*the head of the caravan/,
    "the-fortune-teller": /crystal ball[\s\S]*Borina's table/,
    "the-gates-ahead": /end of the long line[\s\S]*the sergeant's post/,
  }
  const expectedNpcs: Record<string, number> = {
    "well-met": 3,
    "the-fortune-teller": 1,
    "the-gates-ahead": 0,
    "the-river-approach": 0,
  }
  const encounters = Object.values(pack.artifacts.encounters)
  assert.equal(encounters.length, 4)
  for (const encounter of encounters) {
    const authored = sceneFor(encounter.id)
    assert.ok(authored, `${encounter.id} has no scene`)
    const characters = [...buildLocalWikiTurnCharacters({ artifacts: pack.artifacts, encounter, players: [] }), ...heroes]
    assert.equal(characters.length - heroes.length, expectedNpcs[encounter.id], encounter.id)
    const { staging } = partyScene(authored, characters)
    const ids = staging.cast.map((m) => m.id)
    // Two heroes take the first two places, and the third stock traveller leaves.
    assert.ok(ids.includes(heroes[0].id) && ids.includes(heroes[1].id), encounter.id)
    assert.ok(!ids.some((id) => id.startsWith("hero-") && !heroes.some((h) => h.id === id)), `${encounter.id}: ${ids.join(", ")}`)
    const arin = staging.cast.find((m) => m.id === heroes[0].id)!
    assert.deepEqual(arin.art, STOCK_FIGURES["elf-b"].art)
    if (encounter.id === "well-met" || encounter.id === "the-fortune-teller" || encounter.id === "the-gates-ahead") {
      for (const c of characters) {
        assert.ok(castIdFor(staging.cast, c), `${encounter.id}: ${c.name} has no figure`)
        if (c.type !== "pc") assert.match(portraitFor(sceneFor(encounter.id), c) ?? "", /^\/stage\/fixtures\/the-road-to-kordavos\/[a-z-]+-portrait\.jpg$/, c.name)
      }
    }
    if (!where[encounter.id]) continue
    const floor = await encounterFloor(encounter.id)
    assert.ok(floor, encounter.id)
    if (encounter.id === "the-fortune-teller") {
      assert.doesNotMatch(JSON.stringify(floor.places), /reedPath|ferry|river trail/i)
    }
    const placed: { id: string; type?: string; name: string; position?: { x: number; y: number } }[] = placeCharacters(characters, floor)
    assert.ok(
      placed.every((c) => c.position),
      `${encounter.id}: someone has no position`
    )
    assert.match(standingWords(placed, floor) ?? "", where[encounter.id], encounter.id)
  }
})

test("The Road takes Covert Cargo's heroes beside made ones, four to a party, and each scene has a place for all four", () => {
  const m = pack.artifacts.manifest
  assert.deepEqual([m.minPlayers, m.maxPlayers, m.strangers], [1, 4, true])
  assert.deepEqual([...m.premadeCharacterIds].sort(), ["1749159962941", "1749307435667", "thalbern"])
  assert.ok(m.heroHooks?.length, "a made hero needs hooks for their arrival")
  const party = [
    { ...pack.artifacts.characterSheets.premadeCharacters.thalbern.sheet, type: "pc" },
    { ...pack.artifacts.characterSheets.premadeCharacters["1749159962941"].sheet, type: "pc" },
    { ...pack.artifacts.characterSheets.premadeCharacters["1749307435667"].sheet, type: "pc" },
    who("hero-cccc3333", "Mara Quill", "Human", "Wizard", "Female"),
  ]
  for (const encounter of Object.values(pack.artifacts.encounters)) {
    const characters = [...buildLocalWikiTurnCharacters({ artifacts: pack.artifacts, encounter, players: [] }), ...party]
    const { staging } = partyScene(sceneFor(encounter.id)!, characters)
    assert.deepEqual(staging.shots?.party?.subjects?.slice().sort(), party.map(h => h.id).sort(), encounter.id)
    for (const hero of party) assert.ok(staging.cast.some((c) => c.id === hero.id), `${encounter.id}: ${hero.name} has no place`)
  }
})

test("Road to Kordavos runs exploration Open Spotlight with clickable hotspots, structured targets, reactive NPCs, and combat snap-in", async () => {
  const dir = mkdtempSync(join(tmpdir(), "d20-road-explore-"))
  const store = new LocalStore(join(dir, "save.sqlite"), transitionsOf(packs))
  try {
    await game(store, packs, { generateText: unused, generateObject: unused })({ kind: "start", provider: "claude", adventure: "the-road-to-kordavos" })
    const turn = store.current()
    assert.equal(turn.encounterId, "well-met")
    assert.equal(turn.mode, "exploration")
    assert.deepEqual(
      (turn.hotspots ?? []).map((h) => h.id),
      ["shrine", "wagon", "milestone", "teamster", "roadAhead"]
    )

    // Give Lyra the lowest initiative among the three human PCs; Open Spotlight still lets her claim the beat.
    const lyraChar = turn.characters.find((c) => c.name === "Lyra Silvanus")!
    const dmitriChar = turn.characters.find((c) => c.name === "Dmitri Volkov")!
    for (const c of turn.characters) {
      if (c.id === lyraChar.id) c.initiative = 2
      else if (c.type === "pc") c.initiative = 20
      else c.initiative = 5
    }
    store.save()

    const npcTurns: string[] = []
    const readPrompts: string[] = []
    const writePrompts: string[] = []
    const exploreLlm: Llm = {
      generateText: unused,
      generateObject: async ({ schema, prompt }) => {
        const npcMatch = prompt.match(/THE CURRENT NPC IS:\s*\**([^(]+?)\**\s*\(/)
        if (npcMatch) npcTurns.push(npcMatch[1].trim())
        const shape = (schema as { shape?: Record<string, unknown> }).shape ?? {}
        if ("nextEncounterId" in shape) return { object: schema.parse({ nextEncounterId: "well-met", beats: [], knowledge: [], adventurePatch: {} }) }
        if ("actionType" in shape) return { object: schema.parse({ actionSummary: "Dmitri smiles warmly.", beats: [{ kind: "line", who: dmitriChar.id, to: lyraChar.id, text: "Walk with us, friend." }], actionType: "other" }) }
        if ("met" in shape) return { object: schema.parse({ met: false }) }
        if ("check" in shape) {
          readPrompts.push(prompt)
          return { object: schema.parse({ check: "none", fight: false }) }
        }
        if ("beats" in shape) {
          writePrompts.push(prompt)
          return { object: schema.parse({ beats: [{ kind: "line", who: lyraChar.id, to: dmitriChar.id, text: "Tell me about Kordavos, Dmitri." }] }) }
        }
        throw new Error("Unexpected model request")
      },
    }

    // The heroes who have not acted pass, so the round can end.
    const passOthers = async (turnId: string) => {
      for (const pc of store.current().characters.filter((c) => c.type === "pc" && c.id !== lyraChar.id && !c.isComplete)) {
        await game(store, packs, unused as unknown as Llm)({ kind: "skip", turnId, characterId: pc.id })
      }
    }

    // 1. Clicking Dmitri passes a structured NPC target: readAction & writeReply receive it, the other heroes keep their beats, and ONLY Dmitri responds.
    await game(store, packs, exploreLlm)({
      kind: "reply",
      turnId: turn._id,
      characterId: lyraChar.id,
      text: "Tell me about Kordavos, Dmitri.",
      target: { id: dmitriChar.id, kind: "npc", label: "Dmitri Volkov" },
    })
    assert.ok(readPrompts[0]?.includes("Interactive scene features:"), "readAction should receive active hotspots")
    assert.ok(readPrompts[0]?.includes(`Player clicked on stage: npc "${dmitriChar.id}" (Dmitri Volkov)`), "readAction should receive clicked NPC target")
    assert.ok(writePrompts[0]?.includes(`"to": "${dmitriChar.id}"`), "writeReply should receive clicked NPC target id")
    for (const pc of store.current().characters.filter((c) => c.type === "pc" && c.id !== lyraChar.id)) {
      assert.equal(pc.isComplete, false, `${pc.name} keeps their own beat after Lyra takes hers`)
    }
    // Dmitri answers Lyra before the others act.
    await game(store, packs, exploreLlm)({ kind: "continue", turnId: turn._id })
    assert.deepEqual(npcTurns, ["Dmitri Volkov"])
    assert.equal(store.current().order, 1)
    await passOthers(turn._id)
    await game(store, packs, exploreLlm)({ kind: "continue", turnId: turn._id })
    assert.deepEqual(npcTurns, ["Dmitri Volkov"])
    assert.equal(store.current().order, 2)
    assert.equal(store.current().mode, "exploration")

    // 2. Clicking a prop hotspot ("shrine") passes the prop target and walks the hero toward it, then transitions cleanly to the-fortune-teller.
    const turn2 = store.current()
    const propReadPrompts: string[] = []
    const propLlm: Llm = {
      generateText: unused,
      generateObject: async ({ schema, prompt }) => {
        const shape = (schema as { shape?: Record<string, unknown> }).shape ?? {}
        if ("nextEncounterId" in shape) return { object: schema.parse({ nextEncounterId: "the-fortune-teller", beats: [{ kind: "narration", text: "You continue down the Marquis Road." }], knowledge: [], adventurePatch: {} }) }
        if ("actionType" in shape) return { object: schema.parse({ actionSummary: "Mira nods.", beats: [{ kind: "line", who: "npcs-1749870721240", text: "May Valkara guard your steps." }], actionType: "other" }) }
        if ("met" in shape) return { object: schema.parse({ met: false }) }
        if ("check" in shape) {
          propReadPrompts.push(prompt)
          return { object: schema.parse({ check: "none", fight: false }) }
        }
        if ("beats" in shape) return { object: schema.parse({ beats: [{ kind: "action", who: lyraChar.id, text: "Lyra inspects the mossy wayside shrine." }] }) }
        throw new Error("Unexpected model request")
      },
    }
    await game(store, packs, propLlm)({
      kind: "reply",
      turnId: turn2._id,
      characterId: lyraChar.id,
      text: "Inspect the wayside shrine and its spring",
      target: { id: "shrine", kind: "prop", label: "Wayside Shrine" },
    })
    assert.ok(propReadPrompts[0]?.includes('Player clicked on stage: prop "shrine" (Wayside Shrine)'), "readAction should receive clicked prop target")
    await game(store, packs, propLlm)({ kind: "continue", turnId: turn2._id })
    await passOthers(turn2._id)
    await game(store, packs, propLlm)({ kind: "continue", turnId: turn2._id })
    assert.equal(store.current().encounterId, "the-fortune-teller")
    assert.equal(store.current().mode, "exploration")
    assert.deepEqual(
      (store.current().hotspots ?? []).map((h) => h.id),
      ["table", "giant", "roadAhead"]
    )

    // 3. Attacking in an exploration scene snaps into combat and preserves the other PCs' Round 1 turns.
    const turn3 = store.current()
    const borinaChar = turn3.characters.find((c) => c.name === "Borina Runetongue")!
    const attackLlm: Llm = {
      generateText: unused,
      generateObject: async ({ schema }) => {
        const shape = (schema as { shape?: Record<string, unknown> }).shape ?? {}
        if ("check" in shape) return { object: schema.parse({ check: "cast", spell: "ray-of-frost", targets: [borinaChar.id], fight: true }) }
        if ("beats" in shape) return { object: schema.parse({ beats: [{ kind: "action", who: lyraChar.id, target: borinaChar.id, text: "Lyra looses a ray of frost at Borina." }] }) }
        throw new Error("Unexpected model request")
      },
    }
    await game(store, packs, attackLlm)({ kind: "reply", turnId: turn3._id, characterId: lyraChar.id, text: "I cast Ray of Frost at Borina!" })
    assert.equal(store.current().mode, "combat")
    const otherPcs = store.current().characters.filter((c) => c.type === "pc" && c.id !== lyraChar.id)
    assert.equal(otherPcs.length, 2)
    for (const pc of otherPcs) assert.equal(pc.isComplete, false, `${pc.name} keeps Round 1 combat turn`)
  } finally {
    store.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

for (const route of ["gate", "river"] as const) {
  test("the oak waits through readings and follows the player's " + route + " choice into Welcome", async () => {
    const dir = mkdtempSync(join(tmpdir(), "d20-road-fork-"))
    const store = new LocalStore(join(dir, "save.sqlite"), transitionsOf(packs))
    const lyra = "1749159962941", borina = "npcs-1749870598631"
    const hero = () => store.current().characters.find(c => c.id === lyra)!
    let destination = "the-fortune-teller"
    let choice = "stay"
    const gm: Llm = {
      generateText: unused,
      generateObject: async ({ schema }) => {
        const shape = (schema as { shape?: Record<string, unknown> }).shape ?? {}
        if ("nextEncounterId" in shape) return { object: schema.parse({ nextEncounterId: destination, beats: [], knowledge: [], adventurePatch: {} }) }
        if ("actionType" in shape) return { object: schema.parse({ actionType: "other", actionSummary: "Borina answers.", beats: [{ kind: "line", who: borina, text: choice === "private-reading" ? "Two brass rings, and a blue star." : "Safe travels." }] }) }
        if ("met" in shape) return { object: schema.parse({ met: false }) }
        if ("check" in shape) return { object: schema.parse({ check: "none", fight: false, roadAction: choice }) }
        if ("beats" in shape) return { object: schema.parse({ beats: [{ kind: "line", who: lyra, to: borina, text: "A word, Borina?" }] }) }
        throw new Error("Unexpected model request " + Object.keys(shape).join(","))
      },
    }
    const play = game(store, packs, gm)
    const advance = async () => {
      const turnId = store.current()._id
      for (let i = 0; i < 5 && store.current()._id === turnId; i++) await play({ kind: "continue", turnId })
      assert.notEqual(store.current()._id, turnId)
    }
    const finish = async () => {
      for (const c of store.current().characters) Object.assign(c, { hasReplied: true, isComplete: true })
      store.save()
      await advance()
    }
    try {
      await play({ kind: "start", provider: "antigravity", adventure: "the-road-to-kordavos", party: [{ id: lyra, ai: false }] })
      assert.ok(store.current().story.some(b => b.kind === "action" && b.object?.kind === "lute"))
      assert.ok(store.current().story.some(b => b.kind === "action" && b.actor === lyra && b.object?.kind === "book"))
      store.state!.adventure.partyName = "The Stargazers"
      await finish()
      assert.equal(store.current().encounterId, "the-fortune-teller")
      assert.deepEqual(store.current().hotspots?.filter(h => h.kind === "exit").map(h => h.id), ["roadAhead"])
      // A mistaken GM suggestion must never cut a reading short or choose the route.
      destination = route === "gate" ? "the-river-approach" : "the-gates-ahead"
      assert.ok(store.current().story.some(b => b.kind === "action" && b.actor === borina && b.gesture === "beckon"))
      const purse = hero().sheet!.copper!
      for (const [act, text, cost] of [["stay", "No, thank you.", 0], ["private-reading", "A silver for a whisper.", 10], ["reading", "Another silver for one more.", 20]] as const) {
        choice = act
        const command = { kind: "reply" as const, turnId: store.current()._id, characterId: lyra, text, target: { kind: "npc" as const, id: borina, label: "Borina Runetongue" } }
        await play(command)
        store.reload()
        assert.equal(hero().sheet?.copper, purse - cost)
        await assert.rejects(play(command))
        assert.equal(hero().sheet?.copper, purse - cost)
        await advance()
        assert.equal(store.current().encounterId, "the-fortune-teller")
        if (act === "private-reading") assert.ok(store.state!.turns.find(t => t._id === command.turnId)!.story.some(b => b.kind === "line" && b.speaker === borina && b.private && b.to === lyra && !b.alsoTo?.length))
      }
      if (route === "gate") {
        hero().sheet!.copper = 3
        store.save()
        await play({ kind: "reply", turnId: store.current()._id, characterId: lyra, text: "I pay for another reading." })
        assert.equal(hero().sheet?.copper, 3)
        assert.match(JSON.stringify(store.current().story), /not enough silver/)
        await advance()
        assert.equal(store.current().encounterId, "the-fortune-teller")
      }
      assert.doesNotMatch(JSON.stringify(store.state!.turns.map(t => [t.story, t.hotspots])), /ferry|reedPath|both paths|bootprints|river trail/i)
      choice = route
      await play({ kind: "reply", turnId: store.current()._id, characterId: lyra, text: route === "gate" ? "I walk up to the gate." : "I follow the hidden track and take the boat." })
      await advance()
      const balance = route === "gate" ? 3 : purse - 30
      assert.equal(store.current().encounterId, route === "gate" ? "the-gates-ahead" : "the-river-approach")
      assert.equal(hero().sheet?.copper, balance)
      assert.equal(hero().levelDue, 2)
      assert.equal(store.state!.adventure.worldState?.flags["road.approach"], route === "gate" ? "south-gate" : "river-bank")
      const road = questJournal(pack, { turns: store.state!.turns, worldState: store.state!.adventure.worldState })
      assert.ok(road.facts.some(f => f.id === "flag:road.approach"))
      assert.equal(road.objective, undefined)
      await play({ kind: "start", provider: "antigravity", adventure: "welcome-to-kordavos", replace: true, continues: true, party: [lyra, "thalbern", "1749307435667"].map(id => ({ id, ai: id !== lyra })) })
      assert.equal(store.current().encounterId, route === "gate" ? "the-gates-of-kordavos" : "the-eastern-quay")
      assert.equal(store.state!.adventure.partyName, "The Stargazers")
      assert.equal(hero().sheet?.copper, balance)
      const welcome = packs["welcome-to-kordavos"]
      assert.doesNotMatch(welcome.artifacts.manifest.premise ?? "", /ferry|eastern quay/i)
      const festival = welcome.artifacts.encounters["the-harvest-festival"]
      const notes = activeVariants(store.state!.adventure.worldState, festival.variants).gmNotes
      assert.equal(notes.some(note => note.includes("eastern quay")), route === "river")
      const journal = questJournal(welcome, { turns: store.state!.turns, worldState: store.state!.adventure.worldState })
      assert.match(journal.objective?.text ?? "", route === "gate" ? /vouch/ : /quay/)
      assert.equal(welcome.artifacts.encounters[store.current().encounterId].landmarkId, route === "gate" ? "kordavos/south-gate" : "kordavos/river-pier")
      destination = route === "gate" ? "the-front-of-the-line" : "the-harvest-festival"
      await finish()
      assert.equal(store.current().encounterId, destination)
      assert.equal(hero().sheet?.copper, balance)
    } finally {
      store.close()
      rmSync(dir, { recursive: true, force: true })
    }
  })
}

test("every click in both solo plans reaches a live target before departure", async () => {
  const plans = JSON.parse(readFileSync(new URL("../scripts/playtest-plans.json", import.meta.url), "utf8"))
  for (const id of ["road-clicks", "road-river-clicks"]) {
    const plan = plans[id]
    const dir = mkdtempSync(join(tmpdir(), "d20-road-clicks-"))
    const store = new LocalStore(join(dir, "save.sqlite"), transitionsOf(packs))
    try {
      await game(store, packs, { generateText: unused, generateObject: unused })({
        kind: "start", provider: "antigravity", adventure: plan.adventure, party: [{ id: plan.hero, ai: false }],
      })
      for (const [encounter, clicks] of Object.entries(plan.lines) as [string, (string | { click: string; say?: string })[]][]) {
        for (const step of clicks) {
          const { click, say } = typeof step === "string" ? { click: undefined, say: step } : step
          const turn = store.current()
          assert.equal(turn.encounterId, encounter, id + " left too early for " + click)
          const spot = turn.hotspots?.find(h => h.id === click)
          const npc = turn.characters.find(c => c.type === "npc" && c.name === click)
          const target = spot ? { kind: spot.kind, id: spot.id, label: spot.label } : npc && { kind: "npc" as const, id: npc.id, label: npc.name }
          if (click) assert.ok(target, click)
          else assert.equal(id, "road-river-clicks")
          const pay = click === "Borina Runetongue"
          const nextEncounterId = encounter === "well-met" && click === "roadAhead" ? "the-fortune-teller" : encounter
          const play = game(store, packs, {
            generateText: unused,
            generateObject: async ({ schema, prompt }) => {
              const shape = (schema as { shape?: Record<string, unknown> }).shape ?? {}
              if ("nextEncounterId" in shape) return { object: schema.parse({ nextEncounterId, beats: [], knowledge: [], adventurePatch: {} }) }
              if ("actionType" in shape) return { object: schema.parse({ actionType: "skip", actionSummary: "Watches.", beats: [] }) }
              if ("met" in shape) return { object: schema.parse({ met: false }) }
              if ("check" in shape) {
                if (target) assert.ok(prompt.includes('Player clicked on stage: ' + target.kind + ' "' + target.id + '"'))
                return { object: schema.parse({ check: "none", fight: false, roadAction: !target ? "river" : pay ? id === "road-clicks" ? "reading" : "private-reading" : "stay" }) }
              }
              if ("beats" in shape) return { object: schema.parse({ beats: [{ kind: "action", who: plan.hero, target: npc?.id, text: say ?? spot?.prompt ?? "Greets the merchant." }] }) }
              throw new Error("Unexpected model request " + Object.keys(shape).join(","))
            },
          })
          await play({ kind: "reply", turnId: turn._id, characterId: plan.hero, text: say ?? spot?.prompt ?? "Speak with " + click, target })
          for (let i = 0; i < 5 && store.current()._id === turn._id; i++) await play({ kind: "continue", turnId: turn._id })
          assert.notEqual(store.current()._id, turn._id)
        }
      }
      assert.equal(store.state!.adventure.worldState?.flags["road.approach"], plan.expectWorld.flags["road.approach"])
      assert.equal(store.state!.adventure.status, "completed")
      assert.ok(store.state!.turns.some(t => t.story.some(b => b.kind === "line" && b.speaker === "npcs-1749870598631" && b.to === plan.hero && !!b.private === (id === "road-river-clicks"))))
    } finally {
      store.close()
      rmSync(dir, { recursive: true, force: true })
    }
  }
})
