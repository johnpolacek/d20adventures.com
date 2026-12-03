import { benchModels } from "@d20/bench"

// Each model's color, the same on every chart and page: one muted ink for each maker, darkest for its top model, so a
// maker's models read as a family.
export const colors: Record<string, string> = {
  "claude-opus": "#7a2a2e",
  "claude-sonnet": "#a8483f",
  "claude-haiku": "#c98572",
  "gpt-sol": "#8f6420",
  "gpt-luna": "#c49a52",
  grok: "#2c625d",
  "grok-fast": "#6b9f97",
  "gemini-neon": "#2e4a70",
  "gemini-hydrogen": "#7189b2",
}

export const modelOf = (id: string) => benchModels.find((m) => m.id === id)

// Where each page lives. Runs count from 1. The tests by models matrix is on the home page.
export const href = {
  method: "/method",
  model: (id: string) => `/models/${id}`,
  tests: "/#tests",
  test: (id: string, model?: string) => `/tests/${id}${model ? `#${model}` : ""}`,
  plan: (id: string, model?: string) => `/playthroughs/${id}${model ? `#${model}` : ""}`,
  run: (plan: string, model: string, run: number) => `/playthroughs/${plan}/${model}/${run}`,
}
