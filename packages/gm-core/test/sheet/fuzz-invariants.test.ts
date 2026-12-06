import assert from "node:assert/strict"
import test from "node:test"
import { ABANDONED_MS, type GmJobKind, isAssetJob, type JobLane, MAX_PARALLEL_EXPLORATION, type SchedulableJob, selectNextJob } from "../../src/host/jobs"
import { splitCopper, toCopper } from "../../src/sheet/coins"
import type { EncounterMode } from "../../src/sheet/encounter-mode"
import type { Focus } from "../../src/sheet/focus"
import { addPackEntries, type PackEntryData, packEntryCount, removePackEntryAt, samePackEntry } from "../../src/sheet/party-pack"
import { diffCharacters, type MergeableTurn, mergeTurnFields, type TurnMerge } from "../../src/story/merge-turn"
import { createRng, d20sFor, type Rng, rollD20, rollDie } from "../../src/utils/game-utils"

const pick = <T>(rng: Rng, items: readonly T[]): T => items[Math.floor(rng() * items.length)]
const int = (rng: Rng, min: number, max: number) => min + Math.floor(rng() * (max - min + 1))

test("fuzz: createRng, rollD20, rollDie, and d20sFor are deterministic and strictly bounded", () => {
  const a = createRng("midnight-summons:turn-4")
  const b = createRng("midnight-summons:turn-4")
  for (let i = 0; i < 200; i++) {
    assert.equal(a(), b())
  }
  const c = createRng("midnight-summons:turn-5")
  assert.notEqual(createRng("midnight-summons:turn-4")(), c())

  const rng = createRng(0xdecafbad)
  const dieSizes = [4, 6, 8, 10, 12, 20, 100]
  for (let trial = 0; trial < 500; trial++) {
    const d20 = rollD20(rng)
    assert.ok(Number.isInteger(d20) && d20 >= 1 && d20 <= 20)

    const sides = pick(rng, dieSizes)
    const rolled = rollDie(sides, rng)
    assert.ok(Number.isInteger(rolled) && rolled >= 1 && rolled <= sides)

    const mode = pick(rng, ["normal", "advantage", "disadvantage"] as const)
    const sentCount = int(rng, 0, 3)
    const sent = Array.from({ length: sentCount }, () => rollD20(rng))
    const dice = d20sFor(mode, sent, rng)
    assert.equal(dice.length, mode === "normal" ? 1 : 2)
    for (const v of dice) assert.ok(v >= 1 && v <= 20)
    if (sent.length > 0) assert.equal(dice[0], sent[0])
  }
})

test("fuzz: mergeTurnFields preserves mode monotonicity, story prefix, focus union, and character patches", () => {
  type Char = { id: string; hp: number; initiative: number }
  const rng = createRng(0x11223344)

  for (let trial = 0; trial < 400; trial++) {
    let turn: MergeableTurn<string, Char, string> = {
      story: ["intro"],
      characters: [
        { id: "lyra", hp: 20, initiative: int(rng, 1, 20) },
        { id: "poppen", hp: 16, initiative: int(rng, 1, 20) },
        { id: "thalbern", hp: 24, initiative: int(rng, 1, 20) },
      ],
      mode: pick(rng, [undefined, "exploration", "combat"] as (EncounterMode | undefined)[]),
    }

    const steps = int(rng, 2, 10)
    for (let s = 0; s < steps; s++) {
      const beforeMode = turn.mode
      const beforeStory = [...turn.story]
      const beforeFocus = turn.focus

      const merge: TurnMerge<string, Char, string> = {}
      if (rng() < 0.7) merge.appendStory = Array.from({ length: int(rng, 1, 3) }, (_, i) => `b-${trial}-${s}-${i}`)
      if (rng() < 0.6) {
        const after = turn.characters.map((c) => (rng() < 0.4 ? { ...c, hp: Math.max(0, c.hp - int(rng, 1, 5)) } : c))
        if (rng() < 0.2) after.push({ id: `summon-${s}`, hp: 10, initiative: int(rng, 1, 20) })
        merge.patchCharacters = diffCharacters(turn.characters, after)
      }
      if (rng() < 0.4) merge.mode = pick(rng, ["exploration", "combat"] as const)
      if (rng() < 0.5) {
        const roll = rng()
        if (roll < 0.25) merge.focus = { set: null }
        else if (roll < 0.65) {
          const id = pick(rng, ["f1", "f2"])
          const pulled = [pick(rng, ["lyra", "poppen", "thalbern"])]
          merge.focus = { set: { id, kind: "place", label: "Gate", pulled } satisfies Focus }
        } else {
          merge.focus = { pullIn: pick(rng, ["lyra", "poppen", "thalbern"]) }
        }
      }

      const patch = mergeTurnFields(turn, merge)
      const next: MergeableTurn<string, Char, string> = {
        story: patch.story ?? turn.story,
        characters: patch.characters ?? turn.characters,
        mode: patch.mode ?? turn.mode,
        focus: "focus" in patch ? patch.focus : turn.focus,
        reaction: "reaction" in patch ? patch.reaction : turn.reaction,
      }

      // 1. Mode monotonicity: combat never downgrades
      if (beforeMode === "combat") assert.equal(next.mode, "combat", `trial ${trial} step ${s}`)
      // 2. Story is strictly append-only
      assert.deepEqual(next.story.slice(0, beforeStory.length), beforeStory, `trial ${trial} step ${s}`)
      // 3. Entering combat sorts characters by initiative descending
      if (beforeMode !== "combat" && next.mode === "combat") {
        for (let i = 1; i < next.characters.length; i++) {
          assert.ok(next.characters[i - 1].initiative >= next.characters[i].initiative, `trial ${trial} step ${s}`)
        }
      }
      // 4. Focus pulled list has no duplicates and preserves prior pulled members for same focus id
      if (next.focus) {
        assert.equal(new Set(next.focus.pulled).size, next.focus.pulled.length, `trial ${trial} step ${s}`)
        if (beforeFocus && beforeFocus.id === next.focus.id) {
          for (const who of beforeFocus.pulled) {
            assert.ok(next.focus.pulled.includes(who), `trial ${trial} step ${s} dropped ${who}`)
          }
        }
      }
      // 5. Cast size never shrinks across merges
      assert.ok(next.characters.length >= turn.characters.length, `trial ${trial} step ${s}`)
      turn = next
    }
  }
})

test("fuzz: selectNextJob upholds parallel cap, target exclusion, exclusive starvation-freedom, and abandonment", () => {
  type FuzzJob = SchedulableJob & { lane: JobLane }
  const rng = createRng(0x55aa33cc)
  const kinds: GmJobKind[] = ["reply", "roll", "continue", "suggest", "skip", "react", "paint", "figure"]
  const keysPool = ["hero:a", "hero:b", "hero:c", "npc:1", "npc:2", "prop:1"]
  const NOW = 1_000_000

  const makeLane = (kind: GmJobKind): JobLane => {
    if (kind === "continue" || kind === "react") return { exclusive: true }
    if (kind === "suggest" || isAssetJob(kind)) return { exclusive: false, keys: [] }
    const count = int(rng, 1, 2)
    const keys = Array.from({ length: count }, () => pick(rng, keysPool))
    return { exclusive: false, keys: [...new Set(keys)] }
  }

  for (let trial = 0; trial < 500; trial++) {
    const runningCount = int(rng, 0, 5)
    const queuedCount = int(rng, 0, 8)
    const running: FuzzJob[] = Array.from({ length: runningCount }, (_, i) => {
      const kind = pick(rng, kinds)
      const stale = rng() < 0.2
      const ts = stale ? NOW - ABANDONED_MS - int(rng, 0, 60_000) : NOW - int(rng, 1, ABANDONED_MS - 1)
      return { _id: `r-${trial}-${i}`, kind, createdAt: ts, startedAt: ts, lane: makeLane(kind) }
    })
    const queued: FuzzJob[] = Array.from({ length: queuedCount }, (_, i) => {
      const kind = pick(rng, kinds)
      return { _id: `q-${trial}-${i}`, kind, createdAt: NOW - (queuedCount - i) * 100, lane: makeLane(kind) }
    })

    const { abandoned, next } = selectNextJob(running, queued, NOW, { lane: (j) => j.lane })

    // 1. Every stale running job is reported abandoned, and no live job is
    const expectedAbandoned = running.filter((j) => NOW - (j.heartbeatAt ?? j.startedAt ?? j.createdAt) >= ABANDONED_MS)
    assert.deepEqual(
      abandoned.map((j) => j._id),
      expectedAbandoned.map((j) => j._id),
      `trial ${trial}`
    )

    if (!next) continue
    const live = running.filter((j) => !abandoned.includes(j))
    const liveActions = live.filter((j) => j.kind !== "suggest" && !isAssetJob(j.kind))
    const liveExclusive = liveActions.some((j) => j.lane.exclusive)
    const liveAsset = live.some((j) => isAssetJob(j.kind))
    const liveGameplay = live.some((j) => !isAssetJob(j.kind))

    if (isAssetJob(next.kind)) {
      assert.equal(liveAsset, false, `trial ${trial}: asset overlap`)
      assert.equal(liveGameplay, false, `trial ${trial}: asset while gameplay active`)
    } else if (next.kind === "suggest") {
      assert.equal(liveExclusive, false, `trial ${trial}: suggest during exclusive`)
      assert.equal(
        live.some((j) => j.kind === "suggest"),
        false,
        `trial ${trial}: duplicate suggest`
      )
    } else {
      assert.equal(liveExclusive, false, `trial ${trial}: action during exclusive`)
      if (next.lane.exclusive) {
        assert.equal(liveActions.length, 0, `trial ${trial}: exclusive while actions running`)
      } else {
        assert.ok(liveActions.length < MAX_PARALLEL_EXPLORATION, `trial ${trial}: exceeded parallel cap`)
        const heldKeys = new Set(liveActions.flatMap((j) => (j.lane.exclusive ? [] : j.lane.keys)))
        for (const k of next.lane.keys) {
          assert.equal(heldKeys.has(k), false, `trial ${trial}: key collision on ${k}`)
        }
        // Starvation freedom: no queued exclusive action may sit ahead of `next`
        const idx = queued.indexOf(next)
        const earlierExclusive = queued.slice(0, idx).some((j) => j.kind !== "suggest" && !isAssetJob(j.kind) && j.lane.exclusive)
        assert.equal(earlierExclusive, false, `trial ${trial}: jumped ahead of queued exclusive job`)
      }
    }
  }
})

test("fuzz: SRD copper split and PartyPack add/remove conserve totals with no duplicate slots", () => {
  const rng = createRng(0x99887766)
  for (let trial = 0; trial < 400; trial++) {
    const cp = int(rng, 0, 500_000)
    const { gp, sp, cp: rem } = splitCopper(cp)
    assert.ok(gp >= 0 && sp >= 0 && sp < 10 && rem >= 0 && rem < 10)
    assert.equal(toCopper(gp, "gp") + toCopper(sp, "sp") + toCopper(rem, "cp"), cp)
  }

  const catalog: PackEntryData[] = [
    { id: "torch", kind: "equipment" },
    { id: "rations", kind: "equipment" },
    { id: "basic-poison", kind: "poison" },
    { id: "sapphire", kind: "custom", name: "Sapphire", valueCp: 5000 },
  ]
  for (let trial = 0; trial < 200; trial++) {
    let entries: PackEntryData[] = []
    let expectedTotal = 0
    for (let step = 0; step < 15; step++) {
      if (entries.length === 0 || rng() < 0.65) {
        const item = pick(rng, catalog)
        const qty = int(rng, 1, 5)
        entries = addPackEntries(entries, [{ ...item, count: qty }])
        expectedTotal += qty
      } else {
        const idx = int(rng, 0, entries.length - 1)
        const avail = packEntryCount(entries[idx])
        const take = int(rng, 1, avail + 2)
        const res = removePackEntryAt(entries, idx, take)
        entries = res.entries
        if (take > avail) {
          assert.equal(res.removed, undefined, `trial ${trial} step ${step}: over-remove should be atomic no-op`)
        } else {
          assert.ok(res.removed)
          assert.equal(packEntryCount(res.removed), take)
          expectedTotal -= take
        }
      }
      const actualTotal = entries.reduce((sum, e) => sum + packEntryCount(e), 0)
      assert.equal(actualTotal, expectedTotal, `trial ${trial} step ${step}`)
      for (let i = 0; i < entries.length; i++) {
        assert.ok(packEntryCount(entries[i]) >= 1)
        for (let j = i + 1; j < entries.length; j++) {
          assert.equal(samePackEntry(entries[i], entries[j]), false, `trial ${trial} step ${step}: duplicate slot`)
        }
      }
    }
  }
})
