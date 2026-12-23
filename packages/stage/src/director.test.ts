import assert from "node:assert/strict"
import test from "node:test"
import { compose, planTakes, type ComposeContext, type Moment } from "./director"

const ctx: ComposeContext = {
  cast: [
    { id: "barok-redbeard", name: "Barok Redbeard", role: "Clan leader", art: { front: "" }, x: 2.1, z: 17.6, ry: -Math.PI / 2, height: 1.92, walking: false, walk: 0, stride: 0 },
    { id: "larya-halloway", name: "Larya Halloway", role: "Clan leader", art: { front: "" }, x: 0.3, z: 17.6, ry: Math.PI / 2, height: 1.8, walking: false, walk: 0, stride: 0 },
  ],
}

test("tense close-up cuts cleanly when switching speakers across untagged narration", () => {
  const moments: (Moment | null)[] = [
    { kind: "line", speaker: "barok-redbeard", listener: "larya-halloway", tone: "tense" },
    null, // untagged narration between speakers
    { kind: "line", speaker: "larya-halloway", listener: "barok-redbeard", tone: "tense" },
    { kind: "line", speaker: "larya-halloway", listener: "barok-redbeard", tone: "tense" },
  ]
  const plans = planTakes(moments, "turn-1")
  assert.equal(plans[0]?.cut, undefined)
  assert.equal(plans[1], null)
  assert.equal(plans[2]?.cut, true)
  assert.equal(plans[3]?.cut, undefined)

  const barokTake = compose(plans[0]!, ctx)
  const laryaSwitchTake = compose(plans[2]!, ctx)
  const laryaSameTake = compose(plans[3]!, ctx)

  assert.equal(barokTake?.cut, false)
  assert.equal(laryaSwitchTake?.cut, true)
  assert.equal(laryaSameTake?.cut, false)
})

test("hushed close-up cuts when switching speakers and glides when staying on the same speaker", () => {
  const moments: (Moment | null)[] = [
    { kind: "action", actor: "barok-redbeard", target: "larya-halloway" },
    { kind: "line", speaker: "larya-halloway", listener: "barok-redbeard", tone: "hushed" },
    { kind: "line", speaker: "larya-halloway", listener: "barok-redbeard", tone: "hushed" },
  ]
  const plans = planTakes(moments, "turn-2")
  assert.equal(compose(plans[1]!, ctx)?.cut, true)
  assert.equal(compose(plans[2]!, ctx)?.cut, false)
})
