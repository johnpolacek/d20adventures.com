import assert from "node:assert/strict"
import test from "node:test"
import type { StoryBeat } from "@d20/gm-core/story/beats"
import { extractCombatCallouts } from "./combat-callouts"
import type { StagedEffectEntry } from "./stage-choreographer"

const sentenceOf = () => 0

test("extractCombatCallouts builds damage, crit, miss/block/ward, save, heal, and condition callouts from resolved beats", () => {
  const by = { step: "roll" as const, character: "lyra" }
  const paragraphs: { text: string; beats: StoryBeat[] }[] = [
    {
      text: "Lyra hurls a Fire Bolt at Reinhard.",
      beats: [
        {
          kind: "roll",
          by,
          character: "lyra",
          name: "Lyra",
          check: "Fire Bolt",
          spell: "Fire Bolt",
          natural: 20,
          total: 25,
          dc: 14,
          success: true,
          attack: {
            target: "reinhard",
            critical: true,
            damage: [{ type: "fire", dice: [8, 6], bonus: 0, total: 14 }],
            taken: 14,
          },
          conditions: [
            { target: "reinhard", condition: "burning" },
            { target: "reinhard", condition: "prone", ends: true },
          ],
        },
      ],
    },
    {
      text: "Silas raises his shield against Thalbern's arrow.",
      beats: [
        {
          kind: "roll",
          by: { step: "roll", character: "thalbern" },
          character: "thalbern",
          name: "Thalbern",
          check: "Longbow",
          natural: 5,
          total: 10,
          dc: 16,
          success: false,
          attack: { target: "silas", strike: "arrow" },
        },
      ],
    },
    {
      text: "Reinhard ducks clear of the blast and takes half damage.",
      beats: [
        {
          kind: "roll",
          by: { step: "roll", character: "reinhard" },
          character: "reinhard",
          name: "Reinhard",
          check: "Dexterity Saving Throw",
          spell: "Fireball",
          natural: 16,
          total: 18,
          dc: 14,
          success: true,
          harm: [{ target: "reinhard", kind: "damage", dice: [4, 3], bonus: 0, type: "fire", amount: 7 }],
        },
      ],
    },
    {
      text: "Lyra speaks a Healing Word and sends three arcane darts.",
      beats: [
        {
          kind: "feature",
          by: { step: "reply", character: "lyra" },
          character: "lyra",
          name: "Healing Word",
          spell: "healing-word",
          text: "Healing Word restores 9 hit points to Thalbern.",
          target: "thalbern",
          harm: [{ target: "thalbern", kind: "healing", dice: [5], bonus: 4, amount: 9, restored: 9 }],
        },
        {
          kind: "feature",
          by: { step: "reply", character: "lyra" },
          character: "lyra",
          name: "Magic Missile",
          spell: "magic-missile",
          text: "Three darts of force strike Silas.",
          target: "silas",
          harm: [
            { target: "silas", kind: "damage", dice: [3], bonus: 1, type: "force", amount: 4 },
            { target: "silas", kind: "damage", dice: [4], bonus: 1, type: "force", amount: 5 },
            { target: "silas", kind: "damage", dice: [2], bonus: 1, type: "force", amount: 3 },
          ],
        },
      ],
    },
  ]

  const staged = new Map<number, (StagedEffectEntry & { s: number })[]>([
    [
      0,
      [
        {
          key: "turn-1:0:fx",
          beat: { kind: "action", by, actor: "lyra", target: "reinhard", text: "", effect: { kind: "bolt", element: "fire" } },
          spell: "fire-bolt",
          effect: true,
          miss: false,
          outcome: "crit",
          s: 0,
        },
      ],
    ],
    [
      1,
      [
        {
          key: "turn-1:1:fx",
          beat: { kind: "action", by, actor: "thalbern", target: "silas", text: "", effect: { kind: "arrow" } },
          effect: true,
          miss: true,
          s: 0,
        },
      ],
    ],
    [
      3,
      [
        {
          key: "turn-1:3:fx",
          beat: { kind: "action", by, actor: "lyra", target: "silas", text: "", effect: { kind: "bolt", element: "arcane" } },
          spell: "magic-missile",
          darts: ["silas", "silas", "silas"],
          effect: true,
          miss: false,
          s: 0,
        },
      ],
    ],
  ])

  const turn = {
    _id: "turn-1",
    characters: [
      { id: "lyra" },
      { id: "thalbern" },
      { id: "reinhard" },
      { id: "silas", sheet: { shield: true } },
    ],
  }

  const result = extractCombatCallouts(paragraphs, turn, staged, sentenceOf)

  // Paragraph 0: crit fire damage + Burning badge (ended prone ignored), both linked to Fire Bolt effect key.
  const p0 = result.get(0)!
  assert.equal(p0.length, 2)
  assert.deepEqual(
    p0.map(({ target, text, tag, tone, kind, effectKey }) => ({ target, text, tag, tone, kind, effectKey })),
    [
      { target: "reinhard", text: "-14 fire", tag: "CRIT", tone: "fire", kind: "number", effectKey: "turn-1:0:fx" },
      { target: "reinhard", text: "Burning", tag: undefined, tone: "fire", kind: "badge", effectKey: "turn-1:0:fx" },
    ]
  )

  // Paragraph 1: miss against shield-bearing defender -> "Blocked", linked to arrow effect key.
  const p1 = result.get(1)!
  assert.equal(p1.length, 1)
  assert.equal(p1[0].text, "Blocked")
  assert.equal(p1[0].tone, "miss")
  assert.equal(p1[0].effectKey, "turn-1:1:fx")

  // Paragraph 2: save succeeded -> "Saved" + half fire damage "-7 fire".
  const p2 = result.get(2)!
  assert.deepEqual(
    p2.map((c) => [c.target, c.text, c.tone, c.kind]),
    [
      ["reinhard", "Saved", "saved", "status"],
      ["reinhard", "-7 fire", "fire", "number"],
    ]
  )

  // Paragraph 3: Healing Word (+9, standalone) + grouped Magic Missile force damage (-12 force, bound to effect).
  const p3 = result.get(3)!
  assert.deepEqual(
    p3.map((c) => [c.target, c.text, c.tone, c.effectKey]),
    [
      ["thalbern", "+9", "heal", undefined],
      ["silas", "-12 force", "force", "turn-1:3:fx"],
    ]
  )
})
