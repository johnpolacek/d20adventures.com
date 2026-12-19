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
  "gemini-helium": "#4f6b92",
  "gemini-hydrogen": "#7189b2",
  "gemini-3.5-flash-lite": "#9bb0cf",
  "deepseek-v4.1-flash": "#6e4f8c",
  "minimax-m4": "#66702f",
  "qwen4-max": "#b85c38",
}

export const modelOf = (id: string) => benchModels.find((m) => m.id === id)

export const REPO = "https://github.com/johnpolacek/d20adventures.com"
export const repoFile = (path: string) => `${REPO}/blob/main/${path}`
export const repoCommit = (sha: string) => `${REPO}/commit/${sha}`

export const categorySlugs: Record<string, string> = {
  Storytelling: "storytelling",
  "Combat & Space": "combat",
  "Combat & Hazards": "combat",
  Spellcasting: "spellcasting",
  "Spellcasting & Components": "spellcasting",
  "5E Rules & Features": "rules",
  "5E Rules & Senses": "rules",
  "Saying No & Boundaries": "boundaries",
  "NPCs & Pacing": "npcs-pacing",
}

// Where each page lives. Runs count from 1. The full tests by models matrix also sits on the home page.
export const href = {
  method: "/method",
  versions: "/versions",
  version: (id: string) => `/versions/${id}`,
  models: "/models",
  model: (id: string) => `/models/${id}`,
  playthroughs: "/playthroughs",
  tests: "/tests",
  matrix: "/#tests",
  category: (name: string) => (name === "Storytelling" || name === "Playthrough Reliability" ? "/playthroughs" : `/tests#${categorySlugs[name] ?? ""}`),
  test: (id: string, model?: string) => `/tests/${id}${model ? `#${model}` : ""}`,
  plan: (id: string, model?: string) => `/playthroughs/${id}${model ? `#${model}` : ""}`,
  run: (plan: string, model: string, run: number) => `/playthroughs/${plan}/${model}/${run}`,
}
