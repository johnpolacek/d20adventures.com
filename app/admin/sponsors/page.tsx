import type { Metadata } from "next"
import { api } from "@/convex/_generated/api"
import { LedgerHead } from "@/components/layout/ledger-page"
import { SponsorDesk } from "@/components/admin/sponsor-desk"
import { requireAdmin } from "@/lib/auth-utils"
import { convex } from "@/lib/convex/server"
import { serverSecret } from "@/lib/convex/server-secret"
import { usd } from "@/lib/sponsors/math"

export const dynamic = "force-dynamic"
export const metadata: Metadata = { title: "Sponsors" }

// Demo sponsors, newest first: those held by the moderation check at the top, to approve, fix or refund.
export default async function AdminSponsorsPage() {
  const { isAdmin } = await requireAdmin()
  if (!isAdmin) return <LedgerHead title="Access Denied" />

  const rows = await convex.query(api.sponsors.adminList, { secret: serverSecret() })
  const held = rows.filter((row) => row.status === "pending_review")
  const paid = rows.filter((row) => row.status !== "refunded").reduce((sum, row) => sum + row.paidCents, 0)
  const left = rows.filter((row) => row.status === "active" || row.status === "queued").reduce((sum, row) => sum + row.remainingUsd, 0)

  return (
    <>
      <LedgerHead
        title="Sponsors"
        subtitle={rows.length === 0 ? "None yet" : `${rows.length} paid, ${usd(paid / 100)} in all, ${usd(left)} of demo play left in line${held.length ? `, ${held.length} held for review` : ""}`}
      />
      <SponsorDesk
        rows={[...held, ...rows.filter((row) => row.status !== "pending_review")].map((row) => ({
          id: row._id,
          status: row.status,
          hidden: Boolean(row.hidden),
          displayName: row.displayName,
          url: row.url,
          message: row.message,
          anonymous: row.anonymous,
          email: row.email,
          userId: row.userId,
          paidCents: row.paidCents,
          budgetUsd: row.budgetUsd,
          remainingUsd: row.remainingUsd,
          moderationReason: row.moderationReason,
          paidAt: row.paidAt ?? row.createdAt,
          refundable: Boolean(row.stripePaymentIntentId) && row.status !== "refunded",
        }))}
      />
    </>
  )
}
