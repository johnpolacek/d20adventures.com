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
import { encounterFloor } from "./floor"
import { game, type Packs, transitionsOf } from "./game"
import { LocalStore } from "./store"

const packs: Packs = JSON.parse(readFileSync(new URL("../src-tauri/resources/packs.json", import.meta.url), "utf8"))
const pack = packs["the-road-to-kordavos"]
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
    "the-old-watchtower": /a mossy hollow off the path[\s\S]*the great roots/,
  }
  const expectedNpcs: Record<string, number> = {
    "well-met": 3,
    "the-fortune-teller": 1,
    "the-gates-ahead": 0,
    "the-old-watchtower": 2,
    "the-river-approach": 0,
  }
  const encounters = Object.values(pack.artifacts.encounters)
  assert.equal(encounters.length, 5)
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
    const placed: { id: string; type?: string; name: string; position?: { x: number; y: number } }[] = placeCharacters(characters, floor)
    const mustBePlaced = encounter.id === "the-old-watchtower" ? placed.filter((c) => c.type === "pc") : placed
    assert.ok(
      mustBePlaced.every((c) => c.position),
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
      ["shrine", "wagon", "milestone", "roadAhead"]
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
