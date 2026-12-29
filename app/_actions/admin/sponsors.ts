"use server"

import { revalidatePath } from "next/cache"
import { api } from "@/convex/_generated/api"
import type { Id } from "@/convex/_generated/dataModel"
import { requireAdmin } from "@/lib/auth-utils"
import { convex } from "@/lib/convex/server"
import { serverSecret } from "@/lib/convex/server-secret"
import { checkProfile } from "@/lib/sponsors/math"
import { stripe } from "@/lib/sponsors/server"

// The owner's controls on demo sponsors, on /admin/sponsors. Every one checks the caller is an admin.

async function admin() {
  const { isAdmin } = await requireAdmin()
  if (!isAdmin) throw new Error("Forbidden")
  return serverSecret()
}

function refresh() {
  revalidatePath("/admin/sponsors")
  revalidatePath("/sponsors")
}

export async function approveSponsor(id: string) {
  await convex.mutation(api.sponsors.approve, { secret: await admin(), id: id as Id<"demoSponsors"> })
  refresh()
}

export async function editSponsor(id: string, input: { displayName: string; url?: string; message?: string; anonymous: boolean }) {
  const secret = await admin()
  const checked = checkProfile(input)
  if (!checked.ok) return { error: checked.error }
  // An anonymous sponsor's name stays on file for the owner, though it is never shown.
  const profile = checked.profile.anonymous ? { ...checked.profile, displayName: input.displayName.trim() } : checked.profile
  await convex.mutation(api.sponsors.edit, { secret, id: id as Id<"demoSponsors">, ...profile })
  refresh()
  return { ok: true }
}

export async function setSponsorHidden(id: string, hidden: boolean) {
  await convex.mutation(api.sponsors.setHidden, { secret: await admin(), id: id as Id<"demoSponsors">, hidden })
  refresh()
}

/** Refunds the whole payment through Stripe, then takes the sponsor out of line. */
export async function refundSponsor(id: string) {
  const secret = await admin()
  const rows = await convex.query(api.sponsors.adminList, { secret })
  const row = rows.find((r) => r._id === id)
  if (!row) return { error: "No such sponsor." }
  if (row.status === "refunded") return { ok: true }
  if (!row.stripePaymentIntentId) return { error: "This sponsorship has no payment to refund." }
  try {
    await stripe().refunds.create({ payment_intent: row.stripePaymentIntentId }, { idempotencyKey: `sponsor-refund-${row._id}` })
  } catch (error) {
    // Refunded already, here or at Stripe: only our own row is behind.
    if ((error as { code?: string } | null)?.code !== "charge_already_refunded") {
      console.error("sponsors: refund failed:", error)
      return { error: error instanceof Error ? error.message : "The refund failed." }
    }
  }
  await convex.mutation(api.sponsors.markRefunded, { secret, id: row._id })
  refresh()
  return { ok: true }
}

/** What one demo playthrough is reckoned to cost, in US dollars, for the estimate on /sponsors. */
export async function setPlaythroughEstimate(estPlaythroughUsd: number) {
  const secret = await admin()
  if (!Number.isFinite(estPlaythroughUsd) || estPlaythroughUsd <= 0) throw new Error("The estimate must be more than zero.")
  await convex.mutation(api.aiBudget.setEstimate, { secret, estPlaythroughUsd })
  revalidatePath("/admin")
  revalidatePath("/sponsors")
}
