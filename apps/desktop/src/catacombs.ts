import type { TurnRecord } from "@d20/gm-core"

type Turn = Pick<TurnRecord, "encounterId" | "order" | "sceneFacts" | "roomChanges"> & Partial<Pick<TurnRecord, "story">>
export const wardens = ["ancient-undead", "ancient-undead-2", "ancient-undead-3"]

// Never let the current save's latest outcome leak into a past turn.
export function awake(turn: Turn | undefined) {
  return (
    !!turn &&
    turn.encounterId === "big-empty" &&
    (turn.sceneFacts?.some((f) => f.id === "wardens-awake") || turn.story?.some((b) => b.kind === "action" && !!b.actor && wardens.includes(b.actor))) ===
      true
  )
}

export function undergroundChanges(shown: Turn | undefined, turns: readonly Turn[], leavingFor?: string) {
  if (!shown) return ""
  const has = (id: string) => shown.sceneFacts?.some((f) => f.id === id)
  switch (shown.encounterId) {
    case "into-the-catacombs":
      if (shown.roomChanges?.length) return shown.roomChanges.join(",")
      return has("powder-blast") ? "powder-blast" : has("fuse-out") ? "fuse-out" : has("fuse-burning") ? "fuse-burning" : "unlit"
    case "through-the-labyrinth":
      return leavingFor === "the-sealed-door" ? "shifting-tunnel-fork:solved" : (shown.roomChanges?.join(",") ?? "")
    case "the-sealed-door":
      if (leavingFor === "forgotten-temple" || has("priest-stair")) return "priest-stair"
      return shown.roomChanges?.join(",") ?? ""
    case "forgotten-temple":
    case "final-confrontation": {
      const past = turns.filter((t) => t.order <= shown.order && t.encounterId !== "forgotten-temple" && t.encounterId !== "final-confrontation")
      const from = past.reduce<Turn | undefined>((last, t) => (!last || t.order > last.order ? t : last), undefined)
      return [from?.encounterId === "the-sealed-door" && "priest-stair", has("key-on-altar") && "key-on-altar"].filter(Boolean).join(",")
    }
    default:
      return ""
  }
}
