import { z } from "zod"

// The client holds the conversation. Never send its action draft, a save or a proposed answer.
export const topics = {
  movement: "How far can I move?",
  actions: "What can I do?",
  effects: "What’s affecting me?",
} as const
export const questionSchema = z.union([
  z.object({ topic: z.enum(["movement", "actions", "effects"]) }).strict(),
  z
    .object({
      question: z.string().trim().min(1).max(600),
      history: z.array(z.object({ question: z.string().max(600), answer: z.string().max(1800) }).strict()).max(4),
    })
    .strict(),
])
export type Question = z.infer<typeof questionSchema>
export type Ask = (turnId: string, characterId: string, request: Question) => Promise<string>
