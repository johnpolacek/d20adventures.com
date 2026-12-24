import { auth } from "@clerk/nextjs/server"
import { type Llm, createGmCore } from "@d20/gm-core"
import { after } from "next/server"
import type { Id } from "@/convex/_generated/dataModel"
import { maybeTriggerStoryviewAutoGeneration } from "@/lib/services/turn-audio-service"
import { serverContent } from "./content"
import { playBilling } from "./billing"
import { createServerDecider } from "./decider"
import { createServerLlm } from "./llm"
import { serverStore } from "./store"

export function createServerCore(opts?: { llm?: Llm }) {
  return createGmCore({
    llm: opts?.llm ?? createServerLlm(playBilling),
    decider: createServerDecider(playBilling),
    store: serverStore,
    content: serverContent,
    identity: async () => (await auth()).userId,
    narration: { afterTurn: (turnId) => after(() => maybeTriggerStoryviewAutoGeneration(turnId as Id<"turns">)) },
    npcTurnsPerCall: 1,
    sleep: async () => {},
  })
}
