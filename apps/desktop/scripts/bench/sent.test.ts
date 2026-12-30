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
    const { sections } = outlineSent(await sentOf(probe))
    const scene = sections.filter((s) => s.scene).map((s) => s.title)
    const reads = !probe.kind || probe.kind === "sequence"
    if (!scene.length || (reads && !["Character Context", "Actor Menus & Current Scene Details"].every((title) => scene.includes(title)))) off.push(`${probe.id}: ${scene.join(", ") || "no scene"}`)
  }
  assert.deepEqual(off, [])
})
