import assert from "node:assert/strict"
import test from "node:test"
import { formatPathReadout } from "./tactics"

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
