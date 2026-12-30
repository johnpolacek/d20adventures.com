import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import type { Llm } from "@d20/gm-core"
import { game, type Packs, transitionsOf } from "./game"
import { LocalStore } from "./store"

const packs: Packs = JSON.parse(readFileSync(new URL("../src-tauri/resources/packs.json", import.meta.url), "utf8"))
const refused = async () => {
  throw new Error("A step must never invoke the LLM")
}
const noLlm: Llm = { generateObject: refused, generateText: refused }

test("a step by pointing walks the hero with zero LLM calls, keeps their turn, and says why it is refused", async () => {
  const dir = mkdtempSync(join(tmpdir(), "d20-step-"))
  const store = new LocalStore(join(dir, "save.db"), transitionsOf(packs))
  const play = game(store, packs, noLlm)
  try {
    await play({ kind: "start", provider: "claude", adventure: "covert-cargo", party: ["1749159962941", "1749307435667", "thalbern"].map((id) => ({ id, ai: false })) })
    const turn = store.current()
    const hero = turn.characters.find((c) => c.type === "pc" && c.position)!
    const from = hero.position!
    // One of the four ways off is open ground.
    let moved = false
    for (const [x, y] of [[8, 0], [-8, 0], [0, 8], [0, -8]]) {
      moved = await play({ kind: "step", turnId: turn._id, characterId: hero.id, command: { at: { x: from.x + x, y: from.y + y }, how: "walk" } }).then(
        () => true,
        () => false
      )
      if (moved) break
    }
    assert.ok(moved)
    const after = store.current()
    const now = after.characters.find((c) => c.id === hero.id)!
    assert.ok(Math.hypot(now.position!.x - from.x, now.position!.y - from.y) > 3)
    assert.equal(after._id, turn._id)
    assert.ok(after.story.some((beat) => beat.kind === "move" && beat.character === hero.id))
    assert.ok(!now.isComplete)
    await assert.rejects(play({ kind: "step", turnId: turn._id, characterId: hero.id, command: { at: { x: now.position!.x, y: now.position!.y }, how: "walk" } }), /Already there/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
