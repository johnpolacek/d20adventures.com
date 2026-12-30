import assert from "node:assert/strict"
import { test } from "node:test"
import { formatBenchCents, formatBenchSeconds, isSlowGm, matchBenchMetrics, organizeGmChoices } from "./gm-bench"
import { CLI, currentGmChoice, gmChoices, gmDisplayLabel } from "./gm-picker"

test("gmChoices expands providers with model options and falls back to CLI labels", () => {
  const choices = gmChoices(["claude", "codex", "ollama"], {
    claude: {
      name: "Claude Sonnet 4.6",
      effort: "medium",
      options: [
        { value: "sonnet", name: "Claude Sonnet 4.6" },
        { value: "opus", name: "Claude Opus 4.6" },
      ],
    },
    ollama: {
      name: "qwen3:14b",
      source: "Ollama",
      options: [{ value: "qwen3:14b", name: "qwen3:14b" }],
    },
  })
  assert.deepEqual(
    choices.map((c) => [c.key, c.name, c.effort, c.source]),
    [
      ["claude:sonnet", "Claude Sonnet 4.6", "medium", undefined],
      ["claude:opus", "Claude Opus 4.6", "medium", undefined],
      ["codex", "Codex", undefined, undefined],
      ["ollama:qwen3:14b", "qwen3:14b", undefined, "Ollama"],
    ]
  )
})

test("currentGmChoice matches explicit picked model, CLI default, or provider fallback", () => {
  const models = {
    claude: {
      name: "Claude Sonnet 4.6",
      options: [
        { value: "sonnet", name: "Claude Sonnet 4.6" },
        { value: "opus", name: "Claude Opus 4.6" },
      ],
    },
  }
  const choices = gmChoices(["claude", "codex"], models)
  assert.equal(currentGmChoice(choices, models, "claude", "opus")?.key, "claude:opus")
  assert.equal(currentGmChoice(choices, models, "claude", undefined)?.key, "claude:sonnet")
  assert.equal(currentGmChoice(choices, models, "codex", undefined)?.key, "codex")
})

test("gmDisplayLabel formats a saved provider even before providers finish loading", () => {
  assert.equal(gmDisplayLabel([], {}, "claude", undefined), "Claude")
  assert.equal(gmDisplayLabel([], {}, "ollama", "qwen3:14b"), "qwen3:14b")
  assert.equal(
    gmDisplayLabel([], { claude: { options: [{ value: "opus", name: "Claude Opus 4.6" }] } }, "claude", "opus"),
    "Claude Opus 4.6"
  )
})

test("matchBenchMetrics matches published D20 Bench models across CLIs and OpenRouter without false positives", () => {
  assert.equal(matchBenchMetrics({ key: "claude:opus", provider: "claude", model: "opus", name: "Claude Opus 5.5" })?.id, "claude-opus")
  assert.equal(matchBenchMetrics({ key: "codex:gpt-6.2-sol", provider: "codex", model: "gpt-6.2-sol", name: "GPT-6.2-Sol" })?.id, "gpt-sol")
  assert.equal(matchBenchMetrics({ key: "antigravity:gemini-helium-medium", provider: "antigravity", model: "gemini-helium-medium", name: "Gemini Helium" })?.id, "gemini-helium")
  assert.equal(matchBenchMetrics({ key: "grok:grok-4.7", provider: "grok", model: "grok-4.7", name: "Grok 4.7" })?.id, "grok")
  assert.equal(
    matchBenchMetrics({ key: "openai:deepseek/deepseek-v4.1-flash", provider: "openai", model: "deepseek/deepseek-v4.1-flash", name: "DeepSeek V4.1 Flash", source: "OpenRouter" })?.id,
    "deepseek-v4.1-flash"
  )
  assert.equal(
    matchBenchMetrics({ key: "opencode:openrouter/qwen/qwen4-max", provider: "opencode", model: "openrouter/qwen/qwen4-max", name: "Qwen4 Max" })?.id,
    "qwen4-max"
  )

  // An alias follows the model it stands for, not the one it stood for when the bench ran.
  const opus = { key: "claude:opus", provider: "claude", model: "opus" }
  assert.equal(matchBenchMetrics({ ...opus, name: "Claude Opus", resolved: "claude-opus-5-5" })?.carried, undefined)
  for (const moved of [{ ...opus, name: "Claude Opus 9", resolved: "claude-opus-9" }, { ...opus, name: "Claude Opus 9" }]) {
    const score = matchBenchMetrics(moved)
    assert.equal(score?.carried, true)
    assert.match(score!.name, /^Claude Opus 5/)
  }
  assert.equal(matchBenchMetrics({ key: "openai:opus", provider: "openai", model: "opus", name: "opus" }), undefined)

  // Untested sibling models must not falsely inherit another model's score.
  assert.equal(matchBenchMetrics({ key: "codex:gpt-6.3-astra", provider: "codex", model: "gpt-6.3-astra", name: "GPT-6.3-Astra" }), undefined)
  assert.equal(matchBenchMetrics({ key: "codex:gpt-6.1-sol", provider: "codex", model: "gpt-6.1-sol", name: "GPT-6.1-Sol" }), undefined)
  assert.equal(matchBenchMetrics({ key: "grok:grok-4.7-build-fast", provider: "grok", model: "grok-4.7-build-fast", name: "Grok 4.7 Build Fast" }), undefined)
  assert.equal(matchBenchMetrics({ key: "ollama:qwen3:14b", provider: "ollama", model: "qwen3:14b", name: "qwen3:14b" }), undefined)
})

test("organizeGmChoices highlights Claude recommendations and tucks untested Codex variants into Other Models", () => {
  const choices = gmChoices(["claude", "codex"], {
    claude: {
      name: "Claude Opus 5.5",
      effort: "medium",
      options: [
        { value: "opus", name: "Claude Opus 5.5" },
        { value: "sonnet", name: "Claude Sonnet 5.5" },
        { value: "haiku", name: "Claude Haiku 5.5" },
      ],
    },
    codex: {
      name: "GPT-6.2-Sol",
      effort: "medium",
      options: [
        { value: "gpt-6.3-astra", name: "GPT-6.3-Astra" },
        { value: "gpt-6.2-astra", name: "GPT-6.2-Astra" },
        { value: "gpt-6.2-sol", name: "GPT-6.2-Sol" },
        { value: "gpt-6.1-terra", name: "GPT-6.1 Terra" },
        { value: "gpt-6.1-sol", name: "GPT-6.1-Sol" },
        { value: "gpt-6-luna", name: "GPT-6-Luna" },
      ],
    },
  })

  const org = organizeGmChoices(choices, CLI)
  assert.equal(org.hasBenchmarked, true)
  assert.deepEqual(
    org.recommended.map((c) => [c.key, c.badge]),
    [
      ["claude:opus", "Best Overall"],
      ["claude:sonnet", "Fast & Balanced"],
    ]
  )
  assert.deepEqual(
    org.benchmarked.map((c) => c.key),
    ["codex:gpt-6.2-sol", "codex:gpt-6-luna", "claude:haiku"]
  )
  assert.equal(org.otherCount, 4)
  assert.equal(org.other.length, 1)
  assert.equal(org.other[0].label, "Codex")
})

test("organizeGmChoices surfaces top-tier, fast, budget, and highest-score leaders across all CLIs", () => {
  const choices = gmChoices(["claude", "codex", "antigravity", "grok", "opencode"], {
    claude: {
      effort: "medium",
      options: [
        { value: "opus", name: "Claude Opus 5.5" },
        { value: "sonnet", name: "Claude Sonnet 5.5" },
        { value: "haiku", name: "Claude Haiku 5.5" },
      ],
    },
    codex: {
      effort: "medium",
      options: [
        { value: "gpt-6.2-sol", name: "GPT-6.2-Sol" },
        { value: "gpt-6-luna", name: "GPT-6-Luna" },
      ],
    },
    antigravity: {
      effort: "medium",
      options: [
        { value: "gemini-4-neon-medium", name: "Gemini 4 Neon" },
        { value: "gemini-helium-medium", name: "Gemini Helium" },
        { value: "gemini-4-hydrogen-medium", name: "Gemini 4 Hydrogen" },
      ],
    },
    grok: {
      options: [
        { value: "grok-4.7", name: "Grok 4.7" },
        { value: "grok-4.7-build-fast", name: "Grok 4.7 Build Fast" },
      ],
    },
    opencode: {
      options: [
        { value: "openrouter/deepseek/deepseek-v4.1-flash", name: "DeepSeek V4.1 Flash" },
        { value: "openrouter/qwen/qwen4-max", name: "Qwen4 Max" },
        { value: "openrouter/google/gemini-3.5-flash-lite", name: "Gemini 3.5 Flash-Lite" },
      ],
    },
  })

  const org = organizeGmChoices(choices, CLI)
  assert.deepEqual(
    org.recommended.map((c) => [c.bench?.id, c.badge]),
    [
      ["claude-opus", "Best Overall"],
      ["claude-sonnet", "Fast & Balanced"],
      ["gemini-helium", "Fast & Smart"],
      ["deepseek-v4.1-flash", "Best Value"],
      ["grok", "Highest Score"],
    ]
  )
  // Remaining benchmarked models are ordered highest score first.
  assert.deepEqual(
    org.benchmarked.map((c) => c.bench?.id),
    ["gemini-neon", "qwen4-max", "gemini-3.5-flash-lite", "gpt-sol", "gemini-hydrogen", "gpt-luna", "claude-haiku"]
  )
  assert.equal(org.otherCount, 1)
  assert.equal(org.other[0].choices[0].key, "grok:grok-4.7-build-fast")
})

test("organizeGmChoices deduplicates the same bench model across OpenCode and OpenRouter", () => {
  const choices = gmChoices(["opencode", "openai"], {
    opencode: {
      options: [{ value: "openrouter/deepseek/deepseek-v4.1-flash", name: "DeepSeek V4.1 Flash" }],
    },
    openai: {
      source: "OpenRouter",
      options: [
        { value: "deepseek/deepseek-v4.1-flash", name: "DeepSeek V4.1 Flash" },
        { value: "qwen/qwen4-max", name: "Qwen4 Max" },
      ],
    },
  })

  const org = organizeGmChoices(choices, CLI, { currentKey: "openai:deepseek/deepseek-v4.1-flash" })
  const deepseekRecs = org.recommended.filter((c) => c.bench?.id === "deepseek-v4.1-flash")
  assert.equal(deepseekRecs.length, 1)
  assert.equal(deepseekRecs[0].key, "openai:deepseek/deepseek-v4.1-flash")
  assert.equal(org.benchmarked.some((c) => c.key === "opencode:openrouter/deepseek/deepseek-v4.1-flash"), true)
})

test("organizeGmChoices handles local-only providers cleanly when nothing is benchmarked", () => {
  const choices = gmChoices(["ollama", "lmstudio"], {
    ollama: { source: "Ollama", options: [{ value: "qwen3:14b", name: "qwen3:14b" }] },
    lmstudio: { source: "LM Studio", options: [{ value: "gemma-4-12b", name: "gemma-4-12b" }] },
  })
  const org = organizeGmChoices(choices, CLI)
  assert.equal(org.hasBenchmarked, false)
  assert.equal(org.recommended.length, 0)
  assert.equal(org.benchmarked.length, 0)
  assert.equal(org.otherCount, 2)
  assert.deepEqual(
    org.other.map((g) => g.label),
    ["Ollama", "LM Studio"]
  )
})

test("formatting helpers match D20 Bench conventions", () => {
  assert.equal(formatBenchSeconds(4.3), "4.3s")
  assert.equal(formatBenchSeconds(26.1), "26.1s")
  assert.equal(formatBenchCents(0.09), "0.1¢")
  assert.equal(formatBenchCents(3.99), "4.0¢")
  assert.equal(formatBenchCents(10.24), "10¢")
  assert.equal(formatBenchCents(null), "—")
  assert.equal(isSlowGm({ medianSec: 5.1 }), false)
  assert.equal(isSlowGm({ medianSec: 16.8 }), true)
})
