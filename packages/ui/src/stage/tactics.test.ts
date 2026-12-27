import assert from "node:assert/strict"
import test from "node:test"
import type { TargetFacts } from "@d20/gm-core/sheet/awareness"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { formatPathReadout, stealthOf, TacticsTag } from "./tactics"

const lyra: TargetFacts = { id: "lyra", name: "Lyra", foe: false, feet: 15, marks: [], odds: [], tone: "ally", verdict: "Ally", notes: [] }
const veiled: TargetFacts = { ...lyra, marks: [{ name: "Invisible", kind: "condition" }] }

test("a tag wears a stealth badge for one who hides or is invisible, and none otherwise", () => {
  const tag = (props: Parameters<typeof TacticsTag>[0]) => renderToStaticMarkup(createElement(TacticsTag, props))
  assert.doesNotMatch(tag({ target: lyra }), /Hidden|Invisible/)
  assert.match(tag({ target: lyra, hidden: true }), /<svg[\s\S]*Hidden/)
  assert.match(tag({ target: veiled }), /<svg[\s\S]*Invisible/)
  // The button's own name says it too.
  assert.match(tag({ target: lyra, hidden: true, onChoose: () => {} }), /aria-label="Lyra, 15 feet, Hidden"/)
})

test("stealthOf reads only a condition, not a spell of that name", () => {
  assert.equal(stealthOf(lyra), null)
  assert.equal(stealthOf(veiled), "Invisible")
  assert.equal(stealthOf(veiled, true), "Hidden")
  assert.equal(stealthOf({ marks: [{ name: "Invisible", kind: "spell" }] }), null)
})

test("formatPathReadout formats walk, dash, difficult terrain, and opportunity attacks cleanly", () => {
  const walk = formatPathReadout({
    feet: 25,
    path: [],
    threats: [],
    needs: "move",
    blocked: false,
  })
  assert.deepEqual(walk, {
    mode: "Walk",
    distance: "25 ft",
    extras: [],
    tone: "move",
    threatens: false,
  })

  const dashDifficult = formatPathReadout({
    feet: 45,
    path: [],
    threats: [{ name: "Reinhard", at: { x: 0, y: 0 } }],
    needs: "dash",
    blocked: false,
    difficultTerrain: true,
  })
  assert.deepEqual(dashDifficult, {
    mode: "Dash",
    distance: "45 ft",
    extras: ["Difficult terrain", "Opportunity attack"],
    tone: "far",
    threatens: true,
  })

  const farClimb = formatPathReadout({
    feet: 70,
    path: [],
    threats: [
      { name: "Reinhard", at: { x: 0, y: 0 } },
      { name: "Silas", at: { x: 2, y: 0 } },
    ],
    needs: "more",
    blocked: false,
    climbing: true,
  })
  assert.deepEqual(farClimb, {
    mode: "Out of reach",
    distance: "70 ft",
    extras: ["Climb", "2 opportunity attacks"],
    tone: "far",
    threatens: true,
  })
})
