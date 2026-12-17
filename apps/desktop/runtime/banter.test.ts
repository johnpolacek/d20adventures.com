import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, it } from "node:test"
import type { Llm } from "@d20/gm-core"
import { game, type Packs, suggest, transitionsOf } from "./game"
import { LocalStore } from "./store"

const LYRA = "1749159962941"
const BRANKA = "branka-stoneveil"
const MILOS = "milos-radan"

const packs: Packs = JSON.parse(readFileSync(new URL("../src-tauri/resources/packs.json", import.meta.url), "utf8"))

describe("Desktop runtime: unprompted party banter at The Gates of Kordavos", () => {
  it("fires Branka/Milos banter after intro, strips any unauthorized human line, feeds suggest(), and stays idempotent", async () => {
    const dir = mkdtempSync(join(tmpdir(), "d20-banter-"))
    try {
      const store = new LocalStore(join(dir, "save.sqlite"), transitionsOf(packs))
      const prompts: string[] = []

      const stubLlm: Llm = {
        async generateObject({ prompt }) {
          prompts.push(prompt)
          if (prompt.includes("unprompted party banter")) {
            return {
              object: {
                topic: "Blackthorn wagons at the gate",
                beats: [
                  { kind: "action", who: BRANKA, text: "Branka eyes the Blackthorn supply wagons rolling past the line." },
                  { kind: "line", who: BRANKA, to: MILOS, text: "My great-grandfather kept that surety law, priest, and they wave those carts straight through." },
                  // Model mistakenly tries to write a line & action for the human hero — engine must drop both!
                  { kind: "action", who: LYRA, text: "Lyra snaps her book shut and frowns." },
                  { kind: "line", who: LYRA, to: BRANKA, text: "That is outrageous!" },
                  { kind: "line", who: MILOS, to: BRANKA, text: "Patience, dwarf. A loud grievance only buys a longer wait at the arch." },
                ],
              },
            } as never
          }
          if (prompt.includes("offer 3 different things")) {
            return {
              object: {
                suggestions: [
                  { label: "Join their talk", text: 'Lyra looks up from her damp pages. "If the gate law binds strangers together, we might as well trade names."' },
                  { label: "Watch the wagons", text: "Lyra studies the Blackthorn crests on the passing supply wagons." },
                  { label: "Ask the spice trader", text: 'Lyra turns to the grey-bearded trader behind them. "Have the guards let Blackthorn carts pass all morning?"' },
                ],
              },
            } as never
          }
          return { object: { beats: [] } } as never
        },
        async generateText() {
          return { text: "" }
        },
      }

      const run = game(store, packs, stubLlm)
      await run({
        kind: "start",
        provider: "claude",
        adventure: "welcome-to-kordavos",
        party: [
          { id: LYRA, ai: false },
          { id: BRANKA, ai: true },
          { id: MILOS, ai: true },
        ],
        replace: true,
      })

      const turn = store.current()
      assert.equal(turn.encounterId, "the-gates-of-kordavos")
      const introCount = turn.story.length
      assert.ok(introCount > 0)

      // 1. Trigger unprompted banter right after intro
      await run({ kind: "banter", turnId: turn._id })

      const afterBanter = store.current()
      const banterBeats = afterBanter.story.filter((b) => b.by.step === "banter")
      assert.equal(banterBeats.length, 3, "Expected Branka action + Branka line + Milos line")
      // Strict anti-hijack check: zero beats attributed to human Lyra
      assert.equal(
        banterBeats.some((b) => (b.kind === "line" && b.speaker === LYRA) || (b.kind === "action" && b.actor === LYRA)),
        false
      )
      // Strangers rule was enforced in banter prompt
      assert.match(prompts[0], /NAMES BRANKA STONEVEIL HAS NOT HEARD:/)
      assert.equal(store.state?.adventure.worldState?.banterHistory?.length, 1)
      assert.equal(store.state?.adventure.worldState?.banterHistory?.[0]?.encounterId, "the-gates-of-kordavos")

      // 2. Second banter call on same turn is a clean idempotent no-op (zero extra LLM calls)
      const callsBefore = prompts.length
      await run({ kind: "banter", turnId: turn._id })
      assert.equal(prompts.length, callsBefore)
      assert.equal(store.current().story.length, afterBanter.story.length)

      // 3. Human player's suggest() sees the banter in Recent Narrative and can suggest chiming in
      const suggestions = await suggest(store.state, packs, stubLlm, { kind: "suggest", turnId: turn._id, characterId: LYRA })
      assert.equal(suggestions.length, 3)
      const suggestPrompt = prompts[prompts.length - 1]
      assert.match(suggestPrompt, /My great-grandfather kept that surety law/)
      assert.match(suggestPrompt, /Patience, dwarf/)
      assert.match(suggestPrompt, /traded remarks or banter/)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it("no-ops cleanly if the human player already replied before banter runs", async () => {
    const dir = mkdtempSync(join(tmpdir(), "d20-banter-race-"))
    try {
      const store = new LocalStore(join(dir, "save.sqlite"), transitionsOf(packs))
      let banterCalls = 0

      const stubLlm: Llm = {
        async generateObject({ prompt }) {
          if (prompt.includes("unprompted party banter")) {
            banterCalls++
            return { object: { beats: [{ kind: "line", who: BRANKA, to: MILOS, text: "Should not run." }] } } as never
          }
          if (prompt.includes("requiresRoll") || prompt.includes("Roll Requirement")) {
            return { object: { requiresRoll: false } } as never
          }
          return { object: { beats: [{ kind: "action", who: LYRA, text: "Lyra studies the festival banners overhead." }] } } as never
        },
        async generateText() {
          return { text: "" }
        },
      }

      const run = game(store, packs, stubLlm)
      await run({
        kind: "start",
        provider: "claude",
        adventure: "welcome-to-kordavos",
        party: [
          { id: LYRA, ai: false },
          { id: BRANKA, ai: true },
          { id: MILOS, ai: true },
        ],
        replace: true,
      })

      const turn = store.current()
      await run({ kind: "reply", turnId: turn._id, characterId: LYRA, text: "Lyra studies the festival banners overhead." })
      await run({ kind: "banter", turnId: turn._id })

      assert.equal(banterCalls, 0)
      assert.equal(store.current().story.some((b) => b.by.step === "banter"), false)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
