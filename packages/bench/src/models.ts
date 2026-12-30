// The models D20 Bench runs, picked 2026-12-01: each AI's top model and its low-price one, plus Sonnet. `model` is
// the slug its CLI takes, as each CLI listed it on that day, and names one version. Claude's CLI also has an `alias`
// for its newest model of a line, which moves: "opus" was Opus 5.5 when bench-v1 ran and Opus 5.6 by 2026-12-29. A run
// asks for `model`, and `wrongModel` refuses one that another version answered. Models run at `benchEffort` unless
// `effort` overrides it.

export type Provider = "claude" | "codex" | "grok" | "antigravity" | "opencode"
export type Tier = "top" | "mid" | "low"

export type BenchModel = {
  id: string
  provider: Provider
  model: string
  /** The CLI's moving name for this line of models, which bench-v1's runs asked for. */
  alias?: string
  name: string
  maker: string
  tier: Tier
  effort?: string
}

export const benchEffort = "medium"
export const modelEffort = (model: Pick<BenchModel, "effort">) => model.effort ?? benchEffort

/** Why a run is not this model's: it asked for another, or another answered. Nothing when it is. */
export function wrongModel(model: Pick<BenchModel, "model" | "alias">, ran: { askedModel?: string; resolvedModel?: string }): string | undefined {
  if (ran.askedModel !== model.model && (!model.alias || ran.askedModel !== model.alias)) return `asked for model ${ran.askedModel ?? "the default"}, not ${model.model}`
  if (ran.resolvedModel && ran.resolvedModel !== model.model) return `ran on resolved model ${ran.resolvedModel}, not ${model.model}`
  if (!ran.resolvedModel && ran.askedModel !== model.model) return `asked for ${ran.askedModel}, with no resolved model to show it was ${model.model}`
}

export const benchModels: BenchModel[] = [
  { id: "claude-opus-5.6", provider: "claude", model: "claude-opus-5-6", alias: "opus", name: "Claude Opus 5.6", maker: "Anthropic", tier: "top" },
  { id: "claude-sonnet-5.6", provider: "claude", model: "claude-sonnet-5-6", alias: "sonnet", name: "Claude Sonnet 5.6", maker: "Anthropic", tier: "mid" },
  { id: "claude-opus", provider: "claude", model: "claude-opus-5-5", alias: "opus", name: "Claude Opus 5.5", maker: "Anthropic", tier: "top" },
  { id: "claude-sonnet", provider: "claude", model: "claude-sonnet-5-5", alias: "sonnet", name: "Claude Sonnet 5.5", maker: "Anthropic", tier: "mid" },
  { id: "claude-haiku", provider: "claude", model: "claude-haiku-5-5", alias: "haiku", name: "Claude Haiku 5.5", maker: "Anthropic", tier: "low" },
  { id: "gpt-sol", provider: "codex", model: "gpt-6.2-sol", name: "GPT-6.2 Sol", maker: "OpenAI", tier: "top" },
  { id: "gpt-luna", provider: "codex", model: "gpt-6-luna", name: "GPT-6 Luna", maker: "OpenAI", tier: "low" },
  { id: "grok", provider: "grok", model: "grok-4.7", name: "Grok 4.7", maker: "xAI", tier: "top", effort: "low" },
  { id: "grok-fast", provider: "grok", model: "grok-4.7-build-fast", name: "Grok 4.7 Build Fast", maker: "xAI", tier: "low" },
  { id: "gemini-neon", provider: "antigravity", model: "gemini-4-neon-medium", name: "Gemini 4 Neon", maker: "Google", tier: "top" },
  { id: "gemini-helium", provider: "antigravity", model: "gemini-helium-medium", name: "Gemini Helium", maker: "Google", tier: "low" },
  { id: "gemini-hydrogen", provider: "antigravity", model: "gemini-4-hydrogen-medium", name: "Gemini 4 Hydrogen", maker: "Google", tier: "low" },
  { id: "gemini-3.5-flash-lite", provider: "opencode", model: "openrouter/google/gemini-3.5-flash-lite", name: "Gemini 3.5 Flash-Lite", maker: "Google", tier: "low" },
  { id: "deepseek-v4.1-flash", provider: "opencode", model: "openrouter/deepseek/deepseek-v4.1-flash", name: "DeepSeek V4.1 Flash", maker: "DeepSeek", tier: "low", effort: "low" },
  { id: "minimax-m4", provider: "opencode", model: "openrouter/minimax/minimax-m4", name: "MiniMax M4", maker: "MiniMax", tier: "top" },
  { id: "qwen4-max", provider: "opencode", model: "openrouter/qwen/qwen4-max", name: "Qwen4 Max", maker: "Alibaba", tier: "top", effort: "low" },
]
