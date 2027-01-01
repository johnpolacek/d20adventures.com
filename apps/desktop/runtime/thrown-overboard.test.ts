import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import type { Llm } from "@d20/gm-core"
import { inWater } from "@d20/gm-core/sheet/space"
import type { StoryBeat } from "@d20/gm-core/story/beats"
import type { TurnCharacter } from "@d20/gm-core/types/adventure"
import { encounterFloor } from "./floor"
import { commandSchema, game, type Packs, transitionsOf } from "./game"
import { judgeSays } from "./judged-way"
import { LocalStore } from "./store"

// Covert Cargo's fight on the tug, played with a stand-in game master: Reinhard's turns against Lyra are the game's to
// plan (plans/judged-encounters-gaps.md, gap 17), so the story and the record agree on whether she went over the side.

const packs: Packs = JSON.parse(readFileSync(new URL("../src-tauri/resources/packs.json", import.meta.url), "utf8"))
console.log = console.warn = console.error = () => {}
const LYRA = "1749159962941"
const POPPEN = "1749307435667"
const REINHARD = "npcs-1749163978757"
const SILAS = "npcs-1749181492795"
const FIGHT = "battle-on-the-boat"
const hidden = [{ id: "invisible", dc: 40 }]
type At = { x: number; y: number }

/** One round of the fight or more, with Lyra and Reinhard where they are put, and the others hidden ashore. */
async function round(stand: { lyra: At; reinhard: At; more?: Partial<Record<string, object>>; rounds?: number }) {
  const dir = mkdtempSync(join(tmpdir(), "d20-overboard-"))
  const store = new LocalStore(join(dir, "save.sqlite"), transitionsOf(packs))
  const prompts: string[] = []
  const teller: Llm = {
    generateText: async () => ({ text: "", usage: undefined }) as never,
    generateObject: async ({ schema, prompt }) => {
      prompts.push(prompt)
      const to = /the story goes on to '([\w-]+)'/.exec(prompt)?.[1] ?? store.current().encounterId
      const beats = [{ kind: "narration", text: "The water slides by." }]
      for (const reply of [{ actionSummary: "Waits.", beats, actionType: "pass" }, { nextEncounterId: to, beats, adventurePatch: {}, yields: [] }, { check: "none", difficulty: "very-easy" }, { beats, effects: [] }, {}]) {
        const parsed = schema.safeParse(reply)
        if (parsed.success) return { object: parsed.data }
      }
      throw new Error(`No reply for: ${prompt.slice(0, 200)}`)
    },
  }
  const play = (command: object) => game(store, packs, judgeSays({}, teller), { dropIn: true })(commandSchema.parse(command))
  try {
    await play({ kind: "start", provider: "claude", adventure: "covert-cargo", party: [LYRA, POPPEN, "thalbern"].map((id) => ({ id, ai: false })), dropIn: { encounter: FIGHT } })
    const now = store.current()
    const places = (await encounterFloor(FIGHT))!.places
    const place = (id: string) => ({ ...places.find((entry) => entry.id === id)!.at })
    for (const c of now.characters) {
      if (c.id === POPPEN || c.id === "thalbern") Object.assign(c, { position: place(c.id === POPPEN ? "bank" : "trail"), conditions: hidden })
      if (c.id === LYRA) Object.assign(c, { position: stand.lyra })
      if (c.id === REINHARD) Object.assign(c, { position: stand.reinhard })
      Object.assign(c, stand.more?.[c.id])
    }
    prompts.length = 0
    const ended: { story: StoryBeat[]; who: (id: string) => TurnCharacter; adrift: boolean; next: string; flags?: object }[] = []
    for (let n = 0; n < (stand.rounds ?? 1); n++) {
      const at = store.current()
      for (const c of at.characters) if (c.type === "pc") Object.assign(c, { hasReplied: true, isComplete: true })
      at.story.push({ kind: "narration", by: { step: "npc" }, text: "The moment passes." })
      store.save()
      for (let tries = 0; tries < 8 && store.current()._id === at._id; tries++) await play({ kind: "continue", turnId: at._id })
      const played = store.state!.turns.find((turn) => turn._id === at._id)!
      ended.push({
        story: played.story as StoryBeat[],
        who: (id) => played.characters.find((c) => c.id === id) as TurnCharacter,
        adrift: store.state!.adventure.worldState?.flags["cargo.adrift"] === true,
        next: store.current().encounterId,
      })
    }
    return { ...ended[ended.length - 1], ended, prompts }
  } finally {
    store.close()
    rmSync(dir, { recursive: true, force: true })
  }
}
const choosing = (prompts: string[], name: string) => prompts.filter((prompt) => prompt.includes("set actionType") && prompt.includes(`If ${name} goes anywhere this turn`))

test("Reinhard steps round Lyra and shoves her out into the river, and the scene goes on from there", async () => {
  // He is between her and the window, as he was in a played game. Stunned, she fails the save whatever it rolls.
  const { story, who, next, prompts } = await round({ lyra: { x: 15, y: -9 }, reinhard: { x: 11.5, y: -9 }, more: { [LYRA]: { conditions: [{ id: "stunned" }] } } })
  const floor = (await encounterFloor(FIGHT))!
  assert.ok(inWater(floor.water, who(LYRA).position!), "she is in the river")
  assert.ok(story.some((beat) => beat.kind === "move" && beat.character === REINHARD), "he went round her")
  assert.equal(next, "overboard")
  // The game chose his turn, so he is asked only to tell it. Silas chose his own.
  assert.equal(choosing(prompts, "Reinhard").length, 0)
  assert.equal(choosing(prompts, "Silas").length, 1)
  assert.ok(prompts.some((prompt) => /FAILS .* against Reinhard's Shove .* and is pushed out through .* into the river/.test(prompt)), "the one who tells it is told she went over")
})

test("with Silas out of the fight, or charmed by her, Reinhard chooses his own turn", async () => {
  const stand = { lyra: { x: 15, y: -7 }, reinhard: { x: 13.1, y: -3.3 } }
  const alone = await round({ ...stand, more: { [SILAS]: { hitPoints: 0, dead: true } } })
  assert.equal(choosing(alone.prompts, "Reinhard").length, 1)
  const friendly = await round({ ...stand, more: { [REINHARD]: { conditions: [{ id: "charmed", source: LYRA, span: "lasting" }] } } })
  assert.equal(choosing(friendly.prompts, "Reinhard").length, 1)
})

test("charmed, Silas crouches over the mooring line on one turn and cuts it on the next", async () => {
  // In a played game he stood over it for four rounds, told to let a turn go by and always waiting for one more.
  const { ended, prompts } = await round({
    lyra: { x: -7.9, y: 30.8 },
    reinhard: { x: 15.75, y: 1.3 },
    more: { [LYRA]: { conditions: hidden }, [SILAS]: { position: { x: 17.06, y: 7.71 }, conditions: [{ id: "charmed", source: LYRA, span: "lasting" }] } },
    rounds: 2,
  })
  const told = (n: number) => ended[n].story.flatMap((beat) => (beat.by.step === "npc" && beat.by.character === SILAS && "text" in beat ? [beat.text] : []))
  assert.match(told(0).join(" "), /crouches low behind the rail, his blade on the mooring line/)
  assert.ok(ended[0].story.some((beat) => beat.kind === "move" && beat.character === SILAS), "he walks there")
  assert.ok(ended[0].who(SILAS).turnEffects?.some((effect) => effect.id === "dodging"))
  assert.equal(ended[0].adrift, false)
  assert.match(told(1).join(" "), /cuts the mooring line.*casts off/)
  assert.equal(ended[1].adrift, true)
  assert.equal(choosing(prompts, "Silas").length, 0, "the game chose both turns")
})

test("Lyra is down on the gangway, and Reinhard heaves her into the river", async () => {
  const { story, who, next, prompts } = await round({
    lyra: { x: 3.81, y: 24.7 },
    reinhard: { x: 6.68, y: 20.34 },
    more: { [LYRA]: { hitPoints: 0, conditions: [{ id: "unconscious", span: "lasting" }] } },
  })
  const floor = (await encounterFloor(FIGHT))!
  assert.ok(inWater(floor.water, who(LYRA).position!), "she is in the river")
  assert.ok(!story.some((beat) => beat.kind === "roll" && beat.attack), "and he strikes at no one")
  assert.equal(choosing(prompts, "Reinhard").length, 0)
  assert.ok(prompts.some((prompt) => /is in the river, down, and cannot swim/.test(prompt)), "nobody is told she swims")
  assert.equal(next, "overboard")
})
