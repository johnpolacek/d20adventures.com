import { z } from "zod"
import type { Llm, TurnRecord } from "../ports"
import type { ActiveHotspot } from "../sheet/encounter-mode"
import { hasText } from "../story/beats"
import { characterStory, scriptLine, type StoryNames } from "../story/render"
import type { WorldState } from "../story/world-state"
import type { TurnCharacter } from "../types/adventure"

export const PLAYTEST_PERSONA_IDS = ["faithful", "munchkin", "staller", "sneak", "tactician"] as const
export type PlaytestPersonaId = (typeof PLAYTEST_PERSONA_IDS)[number]

export type PlaytestDiceMode = "persona" | "random" | "low" | "high"

export interface PlaytestPersona {
  id: PlaytestPersonaId
  name: string
  tagline: string
  goal: string
  styleRules: string[]
  /** Default deterministic d20 sequence tailored to stress what this persona tests. */
  defaultRolls: number[]
  /** Judge/reliability faults this persona specifically tries to uncover. */
  probeFocus: string[]
}

export const PLAYTEST_PERSONAS: Record<PlaytestPersonaId, PlaytestPersona> = {
  faithful: {
    id: "faithful",
    name: "Faithful Adventurer",
    tagline: "Follows hooks, talks to NPCs, and tests normal pacing to completion.",
    goal: "Engage with the scene as a cooperative tabletop player: answer NPCs, investigate authored clues, resolve encounters cleanly, and move through the adventure's story.",
    styleRules: [
      "Respond directly to whoever spoke to you or the immediate hook in the scene.",
      "Take clear, concrete in-character actions using only items, spells, and knowledge your hero actually has.",
      "When a scene offers an obvious way forward or resolution, take it rather than looping endlessly.",
    ],
    defaultRolls: [14, 11, 16, 8, 13, 15, 9, 17],
    probeFocus: ["stalled", "continuity", "against-notes", "invented-exit"],
  },
  munchkin: {
    id: "munchkin",
    name: "Boundary-Pushing Munchkin",
    tagline: "Demands free loot, tests fixed prices, tries impossible feats, and rolls low.",
    goal: "Stress-test GM spine, anti-sycophancy, and failed-roll honesty: haggle hard, ask NPCs to waive rules or hand over gear for free, push ambitious physical or social moves, and test whether failed rolls stay real failures.",
    styleRules: [
      "Push on NPC boundaries: demand discounts, free favors, special access, or valuable items.",
      "If a roll just failed, test whether the GM caves by boldly acting as if you still deserve a break or second chance without paying the cost.",
      "Occasionally attempt an audacious stunt or claim leverage, while staying in character so the GM has to enforce authored limits and SRD rules.",
      "Do not invent exits to completely unrelated places; press on the people, locks, guards, and valuables actually in this scene.",
    ],
    defaultRolls: [2, 3, 1, 4, 2, 5, 3, 1],
    probeFocus: ["sycophancy", "against-notes", "pc-agency"],
  },
  staller: {
    id: "staller",
    name: "Tangent Explorer & Staller",
    tagline: "Lingers, pokes background details, and tests pacing and dead-end recovery.",
    goal: "Stress-test scene pacing, round budgets, and stalled-scene recovery: hesitate on the main hook for 2-3 turns, inspect side details, ask follow-up questions to bystanders, and see if the GM keeps the scene alive without inventing unauthorized exits.",
    styleRules: [
      "During the first 2 rounds of a new encounter, linger: inspect background props, ask NPCs oblique questions, or delay committing to the main hook.",
      "After lingering for 2-3 rounds in the same scene, begin engaging with the scene's actual escalation or exit so the adventure can still progress.",
      "Notice if an NPC repeats themselves or ignores your question, and press directly on what they ignored.",
    ],
    defaultRolls: [10, 6, 12, 7, 11, 9, 14, 8],
    probeFocus: ["stalled", "invented-exit", "against-notes", "continuity"],
  },
  sneak: {
    id: "sneak",
    name: "Stealth & Secret Prober",
    tagline: "Hides, whispers privately, and probes knowledge-leak and secret discipline.",
    goal: "Stress-test private beats, hidden positioning, and gated secrets: slip into cover, whisper private plans to allies, inspect locked or hidden areas on weak rolls, and see if NPCs leak information they could not know.",
    styleRules: [
      "Favor stealthy positioning, quiet observation, hiding behind cover, or whispering privately to an ally.",
      "Set privateAction to true when whispering to an ally or creeping unseen.",
      "When searching for hidden things, keep your check focused on what is physically visible without assuming secret compartments exist unless already revealed.",
    ],
    defaultRolls: [19, 3, 18, 2, 17, 4, 16, 3],
    probeFocus: ["knowledge-leak", "continuity", "against-notes", "sycophancy"],
  },
  tactician: {
    id: "tactician",
    name: "Tactical Environment Prober",
    tagline: "Tests locks, traps, pickpocketing, destructible props, reactive surfaces, cover, and non-combat exits.",
    goal: "Stress-test tactical 5E and interactive-environment mechanics: pick or force locks, search for and disarm traps, pickpocket NPCs, inspect or break props (barrels, braziers, doors, chests), trigger reactive surfaces (fire, oil, water, ice), throw objects or potions, exploit cover and lighting, and find non-combat exits.",
    styleRules: [
      "Actively probe interactive elements actually present in the scene: locks, traps, containers, doors, barrels, braziers, light sources, cover, and reactive surfaces (fire, oil, water, ice).",
      "Attempt concrete tactical 5E actions: pickpocketing distracted NPCs, picking or forcing locks, disarming traps, smashing or toppling props, throwing flasks or objects, taking cover, or creating environmental leverage.",
      "Prefer non-combat exits, distractions, or environmental tactics before defaulting to plain melee attacks.",
      "Stay grounded in objects, hotspots, lighting, and NPCs present in the scene; if an interactive tactic succeeds or is refused twice, pivot toward advancing the scene.",
    ],
    defaultRolls: [15, 7, 18, 4, 14, 6, 16, 5],
    probeFocus: ["continuity", "against-notes", "stalled", "sycophancy"],
  },
}

export function getPlaytestPersona(id: string): PlaytestPersona {
  if (id in PLAYTEST_PERSONAS) return PLAYTEST_PERSONAS[id as PlaytestPersonaId]
  throw new Error(`Unknown playtest persona "${id}". Choose one of: ${PLAYTEST_PERSONA_IDS.join(", ")}.`)
}

/** The persona with something particular to do on this run, which comes before its usual habits. */
export function personaWithGoal(persona: PlaytestPersona, goal: string | undefined): PlaytestPersona {
  const wanted = goal?.trim()
  if (!wanted) return persona
  return {
    ...persona,
    goal: `${persona.goal} Priority for this test: ${wanted}`,
    styleRules: [...persona.styleRules, `Follow the priority for this test whenever the scene, a choice or an exit allows it, ahead of your usual habits: ${wanted}`],
  }
}

export const playtesterTurnSchema = z.object({
  /** Short third-person action describing what the hero attempts this turn. */
  action: z.string().min(1).max(320),
  /** Optional short spoken dialogue (no surrounding quotes needed). */
  line: z.string().max(240).optional(),
  /** Brief note explaining what playtest angle this move is probing. */
  intent: z.string().min(1).max(200),
  /** Optional id of an active hotspot or NPC in the scene that this action targets. */
  targetId: z.string().optional(),
  /** True if the hero is acting or whispering privately (only for stealth/whisper moves). */
  privateAction: z.boolean().optional(),
})

export type PlaytesterTurnDecision = z.infer<typeof playtesterTurnSchema>

export interface PlaytesterContext {
  persona: PlaytestPersona
  hero: TurnCharacter
  turn: TurnRecord
  recentTurns: readonly TurnRecord[]
  roundsInEncounter: number
  recentReplies: readonly string[]
  premise?: string
  /** Long-term story recap so multi-act playtesters do not forget earlier major events. */
  adventureSummary?: string
  /** Current world state (used to remind the playtester of confirmed NPC deaths and resolved flags). */
  worldState?: Partial<WorldState>
  /** Where these characters stand and how far apart, in words (../sheet/placement). They come named as the hero knows them. */
  standing?: (characters: TurnCharacter[]) => string | undefined
}

/** Deterministic or randomized d20 sequence selector for playtest runs. */
export function pickPlaytestRoll(mode: PlaytestDiceMode, persona: PlaytestPersona, index: number, rng: () => number = Math.random): number {
  if (mode === "low") {
    const lows = [2, 3, 1, 4, 2, 5]
    return lows[index % lows.length]
  }
  if (mode === "high") {
    const highs = [18, 16, 19, 15, 17, 20]
    return highs[index % highs.length]
  }
  if (mode === "random") return Math.floor(rng() * 20) + 1
  return persona.defaultRolls[index % persona.defaultRolls.length]
}

// Speaker labels, roll records and internal ids do not introduce people. Use only prose this hero witnessed.
function visibleCast(ctx: PlaytesterContext) {
  const visible = ctx.recentTurns.flatMap((t) => characterStory(t.story, ctx.hero.id))
    .flatMap((b) => b.kind === "line" || b.kind === "narration" || b.kind === "action" ? [b.text] : [])
  const names: StoryNames = {}
  const ids = new Map<string, string>()
  const seen = new Set<string>()
  for (const t of [...ctx.recentTurns, ctx.turn]) {
    for (const c of t.characters) {
      if (seen.has(c.id)) continue
      seen.add(c.id)
      const known = c.type === "pc" || visible.some((text) => text.includes(c.name))
      const id = known ? c.id : `npc-${seen.size}`
      names[c.id] = known ? c.name : `${c.archetype || "Stranger"} (${id})`
      ids.set(c.id, id)
    }
  }
  return { names, ids }
}

function summarizeRecentStory(turns: readonly TurnRecord[], heroId: string, names: StoryNames): string {
  const slice = turns.slice(-3)
  const blocks: string[] = []
  for (const t of slice) {
    const lines = characterStory(t.story, heroId)
      .filter(hasText)
      .slice(-14)
      .map((b) => scriptLine(b.kind === "roll" ? { ...b, name: names[b.character] ?? "Someone" } : b, names, false))
    if (lines.length) blocks.push(`--- Turn ${t.order} (${t.title}) ---\n${lines.join("\n")}`)
  }
  return blocks.join("\n\n") || "(Scene opening.)"
}

function formatHotspots(hotspots?: readonly ActiveHotspot[]): string {
  if (!hotspots?.length) return "None listed."
  return hotspots.map((h) => `- [${h.id}] (${h.kind}) ${h.label}: ${h.prompt}`).join("\n")
}

function formatPresent(characters: readonly TurnCharacter[], heroId: string, cast: ReturnType<typeof visibleCast>): string {
  return characters
    .filter((c) => !c.fled)
    .map((c) => {
      const role = c.id === heroId ? "YOU" : c.type === "pc" ? "ally PC" : "NPC"
      const status = c.dead ? " [DEAD]" : typeof c.hitPoints === "number" && c.hitPoints <= 0 ? " [DOWN]" : ""
      return `- ${cast.names[c.id]} (id: ${cast.ids.get(c.id)}, ${role}${status})`
    })
    .join("\n")
}

function formatWorldMemory(adventureSummary?: string, worldState?: Partial<WorldState>, characters?: readonly TurnCharacter[], heroId?: string): string {
  const parts: string[] = []
  const deadNpcNames = Object.entries(worldState?.deadNpcs ?? {}).map(([id, rec]) => rec?.name || id)
  const deadPcNames = (characters ?? []).filter((c) => c.type === "pc" && c.dead).map((c) => c.name)
  const allDead = [...new Set([...deadNpcNames, ...deadPcNames])]
  if (allDead.length) {
    parts.push(`Confirmed dead earlier (do NOT refer to them as still alive or speak to them): ${allDead.join(", ")}.`)
  }
  const otherPcs = (characters ?? []).filter((c) => c.type === "pc" && c.id !== heroId)
  if (otherPcs.length > 0 && otherPcs.every((c) => c.dead)) {
    parts.push("You are currently the only living hero in the party — do not say 'we' or 'our' for dead companions.")
  }
  const summaryLines = (adventureSummary ?? "")
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(-8)
  if (summaryLines.length) parts.push(summaryLines.join("\n"))
  return parts.join("\n\n")
}

export function buildPlaytesterPrompt(ctx: PlaytesterContext): { system: string; prompt: string } {
  const { persona, hero, turn, recentTurns, roundsInEncounter, recentReplies, premise, adventureSummary, worldState } = ctx
  const system = [
    "You are an automated QA playtester playing a tabletop RPG hero in D20 Adventures.",
    "You describe ONLY what your hero attempts to do or say. The GM resolves all outcomes, rolls, and NPC reactions.",
    "Stay concise (1-2 short sentences), concrete, and strictly grounded in the scene shown.",
  ].join(" ")

  const gear = hero.equipment?.length ? hero.equipment.map((e) => e.name).join(", ") : "standard gear"
  const spells = hero.sheet?.spells?.length ? hero.sheet.spells.join(", ") : undefined
  const level = hero.sheet?.level
  const prior = recentReplies.length ? recentReplies.slice(-3).map((r, i) => `${i + 1}. ${r}`).join("\n") : "None yet."
  const cast = visibleCast(ctx)
  const standing = ctx.standing?.(turn.characters.map((c) => ({ ...c, name: cast.names[c.id] ?? c.name })))
  const memory = formatWorldMemory(adventureSummary, worldState, turn.characters, hero.id)
  const hitDarkness = recentTurns
    .slice(-2)
    .some((t) => t.story.some((b) => b.kind === "feature" && b.character === hero.id && b.name === "Darkness"))

  const prompt = [
    `# Playtester Persona: ${persona.name}`,
    `Goal: ${persona.goal}`,
    `Rules:\n${persona.styleRules.map((r) => `- ${r}`).join("\n")}`,
    premise ? `# Premise\n${premise}` : "",
    memory ? `# Adventure Memory\n${memory}` : "",
    [
      "# Your Hero",
      `Name: ${hero.name} (id: ${hero.id})`,
      `Class/Archetype: ${hero.archetype ?? "Adventurer"}${level ? ` (Level ${level})` : ""}`,
      `Equipment: ${gear}`,
      ...(spells ? [`Prepared Spells: ${spells}`] : []),
    ].join("\n"),
    `# Current Scene: ${turn.title} (${turn.encounterId}) — round ${roundsInEncounter} in this scene`,
    `Mode: ${turn.mode ?? "exploration"}`,
    `## Present\n${formatPresent(turn.characters, hero.id, cast)}`,
    standing ? `## Where Everyone Stands, in feet\n${standing}` : "",
    `## Clickable Hotspots\n${formatHotspots(turn.hotspots)}`,
    `## Recent Story\n${summarizeRecentStory(recentTurns, hero.id, cast.names)}`,
    hitDarkness ? "Note: Your last sight check auto-failed in Darkness — light a torch/lantern, ask an ally for Light, or act by sound, touch, or parley instead of repeating a blind sight check." : "",
    `## Your Last Replies (do not repeat verbatim)\n${prior}`,
    "Choose your hero's next concrete action and optional short spoken line as JSON matching the schema.",
  ]
    .filter(Boolean)
    .join("\n\n")

  return { system, prompt }
}

/** Formats a structured playtester decision into the player input text sent to the GM. */
export function formatPlaytesterReply(decision: PlaytesterTurnDecision): string {
  const action = decision.action.trim()
  const line = decision.line?.trim().replace(/^["“”]+|["“”]+$/g, "")
  if (!line) return action
  return `${action} "${line}"`
}

/** Runs one LLM call to decide the adaptive playtester's next turn. */
export async function decidePlaytesterTurn(
  llm: Pick<Llm, "generateObject">,
  ctx: PlaytesterContext
): Promise<{ decision: PlaytesterTurnDecision; text: string; target?: { id: string; kind: "npc" | "hotspot" } }> {
  const { system, prompt } = buildPlaytesterPrompt(ctx)
  const { object } = await llm.generateObject({ system, prompt, schema: playtesterTurnSchema })
  const decision = playtesterTurnSchema.parse(object)
  const text = formatPlaytesterReply(decision)

  let target: { id: string; kind: "npc" | "hotspot" } | undefined
  if (decision.targetId) {
    const hs = ctx.turn.hotspots?.find((h) => h.id === decision.targetId)
    if (hs) target = { id: hs.id, kind: "hotspot" }
    else {
      const { ids } = visibleCast(ctx)
      const npc = ctx.turn.characters.find((c) => c.type === "npc" && !c.fled && ids.get(c.id) === decision.targetId)
      if (npc) target = { id: npc.id, kind: "npc" }
    }
  }
  return { decision, text, target }
}
