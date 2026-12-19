import assert from "node:assert/strict"
import test from "node:test"
import { ABOVE_GAP_PX, BUBBLE_HYSTERESIS_PX, type BubbleSide, pickBubbleSide, shouldPlaceBubbleAbove } from "./stage-dialogue-layout"

test("Poppen close-up does not oscillate between above-head (4 lines) and left-of-face (3 lines)", () => {
  // Mirrors Poppen at the Gates of Kordavos: centered padding wraps to 4 lines (~117px)
  // which does not clear SAFE_TOP (150px), while side padding wraps to 3 lines (~95px)
  // which previously tricked the next frame into jumping back above.
  const y = 270
  const safeTop = 150
  const aboveOffsetHeight = 117
  const x = 994
  const roomWidth = 1440
  const ppm = 400
  const sideOffsetWidth = 500
  const scale = 1

  let currentSide: BubbleSide | null = null
  const placements: BubbleSide[] = []

  for (let frame = 0; frame < 10; frame++) {
    const above = shouldPlaceBubbleAbove({ y, safeTop, scale, aboveOffsetHeight, currentSide })
    currentSide = above ? "" : pickBubbleSide({ x, roomWidth, scale, ppm, sideOffsetWidth, currentSide })
    placements.push(currentSide)
  }

  assert.deepEqual(placements, Array(10).fill("l"))
})

test("shouldPlaceBubbleAbove applies vertical hysteresis against slight drift across the threshold", () => {
  const safeTop = 150
  const aboveOffsetHeight = 100
  const scale = 1
  // Exact threshold where clearance === 0: y = 150 + 12 + 100 = 262
  const thresholdY = safeTop + ABOVE_GAP_PX + aboveOffsetHeight

  // Starts above when right at threshold.
  assert.equal(shouldPlaceBubbleAbove({ y: thresholdY, safeTop, scale, aboveOffsetHeight, currentSide: null }), true)
  // Drops below threshold by 1px -> switches beside.
  assert.equal(shouldPlaceBubbleAbove({ y: thresholdY - 1, safeTop, scale, aboveOffsetHeight, currentSide: "" }), false)
  // Drifts back 2px above threshold -> stays beside within hysteresis band.
  assert.equal(shouldPlaceBubbleAbove({ y: thresholdY + 2, safeTop, scale, aboveOffsetHeight, currentSide: "l" }), false)
  assert.equal(shouldPlaceBubbleAbove({ y: thresholdY + BUBBLE_HYSTERESIS_PX - 1, safeTop, scale, aboveOffsetHeight, currentSide: "l" }), false)
  // Once headroom clears hysteresis -> returns above.
  assert.equal(shouldPlaceBubbleAbove({ y: thresholdY + BUBBLE_HYSTERESIS_PX, safeTop, scale, aboveOffsetHeight, currentSide: "l" }), true)
})

test("pickBubbleSide applies horizontal hysteresis and picks the roomier side in tight viewports", () => {
  const roomWidth = 1000
  const scale = 1
  const ppm = 200 // gap = 40
  const sideOffsetWidth = 400
  // rightRoom === 0 when x + 40 + 400 = 984 -> x = 544
  const thresholdX = 544

  assert.equal(pickBubbleSide({ x: thresholdX, roomWidth, scale, ppm, sideOffsetWidth, currentSide: null }), "r")
  assert.equal(pickBubbleSide({ x: thresholdX + 1, roomWidth, scale, ppm, sideOffsetWidth, currentSide: "r" }), "l")
  // Drifting back slightly left does not immediately snap back to right.
  assert.equal(pickBubbleSide({ x: thresholdX - 5, roomWidth, scale, ppm, sideOffsetWidth, currentSide: "l" }), "l")
  assert.equal(pickBubbleSide({ x: thresholdX - BUBBLE_HYSTERESIS_PX, roomWidth, scale, ppm, sideOffsetWidth, currentSide: "l" }), "r")

  // Narrow viewport where neither side fits inside margins: picks whichever side has more room.
  assert.equal(pickBubbleSide({ x: 180, roomWidth: 500, scale: 1, ppm: 200, sideOffsetWidth: 360, currentSide: null }), "r")
  assert.equal(pickBubbleSide({ x: 320, roomWidth: 500, scale: 1, ppm: 200, sideOffsetWidth: 360, currentSide: null }), "l")
})
