import assert from "node:assert/strict"
import { test } from "node:test"
import {
  criticalMoment,
  encounterTitleOpen,
  initiativeCard,
  initiativeLock,
  initiativeOpen,
  levelGainedLand,
  levelGainedOpen,
  restPasses,
} from "./moments"

test("moment cues are safe no-ops when no AudioContext exists (SSR / Node / sound off)", () => {
  assert.doesNotThrow(() => {
    criticalMoment()
    initiativeOpen()
    initiativeCard(0)
    initiativeCard(3)
    initiativeLock()
    levelGainedOpen()
    levelGainedLand()
    encounterTitleOpen()
    restPasses("long", true)
  })
})
