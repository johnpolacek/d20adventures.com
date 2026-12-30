import assert from "node:assert/strict"
import { test } from "node:test"
import { outlineSent } from "@d20/bench"
import { type CheckProbe, sentOf } from "../check-probe"
import { loadArraySuite } from "../eval-suites"

// The bench outlines the game's own prompts by their headings, so a prompt laid out anew must fail here, not show a
// scene as rules on the site (packages/bench/src/sent.ts).
test("every V2 case's own prompt outlines with its scene apart from the rules", async () => {
  const off: string[] = []
  for (const probe of loadArraySuite<CheckProbe>("check-probes.json", "bench-v2")) {
    const sent = await sentOf(probe)
    const { sections } = outlineSent(sent)
    const scene = sections.filter((s) => s.scene).map((s) => s.title)
    const reads = !probe.kind || probe.kind === "sequence"
    if (!scene.length || (reads && !["Character Context", "Actor Menus & Current Scene Details"].every((title) => scene.includes(title)))) off.push(`${probe.id}: ${scene.join(", ") || "no scene"}`)
    // The app sends everyone's saved state with every call, so a test does too, with the health the test gives them. An
    // NPC's turn reads of the others only what shows: how hurt they are, with no hit points.
    const state = sent.match(/\nCURRENT SAVED CHARACTER STATE [^\n]*\n(\[.*\])/)?.[1]
    const everyone = (state ? JSON.parse(state) : []) as { id: string; hitPoints?: number; healthPercent?: number; dead?: boolean }[]
    if (!scene.includes("Saved Character State") || !everyone.length) off.push(`${probe.id}: no saved state`)
    for (const c of everyone) {
      const want = probe.deadOn?.includes(c.id) ? 0 : probe.hitPointsOn?.[c.id]
      const unsaid = c.hitPoints === undefined && probe.kind === "npc-turn" && c.id !== probe.actor
      if (c.healthPercent === undefined || (c.healthPercent === 0) !== (want === 0) || (!unsaid && (c.hitPoints === undefined || (want !== undefined && c.hitPoints !== want)))) off.push(`${probe.id}: ${c.id} at ${c.hitPoints} (${c.healthPercent}%), wanted ${want ?? "their most"}`)
    }
  }
  assert.deepEqual(off, [])
})
