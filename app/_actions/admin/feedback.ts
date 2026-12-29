"use server"

import { revalidatePath } from "next/cache"
import { requireAdmin } from "@/lib/auth-utils"
import { changeTriage } from "@/lib/feedback/store"

// Resolve and reopen a player's note from /admin/feedback.

/** Resolves a note, or puts a resolved one back among the open ones. */
export async function setFeedbackResolved(id: string, resolved: boolean): Promise<{ error?: string }> {
  const { isAdmin } = await requireAdmin()
  if (!isAdmin) throw new Error("Forbidden")
  // A note's id as the store writes it, since it becomes part of a storage key.
  if (typeof id !== "string" || !/^\d{13}-\w+-[0-9a-f-]{36}$/.test(id)) return { error: "No such note." }
  try {
    await changeTriage(id, { do: resolved ? "resolve" : "reopen" })
  } catch (error) {
    console.error("[feedback] resolve failed", error)
    return { error: error instanceof Error ? error.message : "That did not save." }
  }
  // The layout too, since its sidebar counts the open notes.
  revalidatePath("/admin", "layout")
  return {}
}
