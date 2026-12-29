import { type ReactNode, Suspense } from "react"
import { AdminSidebar } from "@/components/admin/admin-sidebar"
import { LedgerDesk } from "@/components/layout/ledger-page"
import { requireAdmin } from "@/lib/auth-utils"
import { countOpenFeedback } from "@/lib/feedback/store"
import "./admin.css"

/** How many notes are unresolved, beside Feedback in the sidebar. Nothing when there are none. */
async function FeedbackBadge() {
  const count = await countOpenFeedback().catch((error) => {
    console.error("[admin] feedback count failed", error)
    return 0
  })
  if (count === 0) return null
  return (
    <span className="up-pill is-accent ml-auto tabular-nums">
      {count}
      <span className="sr-only"> unresolved</span>
    </span>
  )
}

// Admin is used, not read, so it sits on Ledger's desk, light or dark as the header's switch sets it.
// Admins get the section sidebar beside every page. Each page still checks access itself.
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const { isAdmin } = await requireAdmin()
  const badge = (
    <Suspense fallback={null}>
      <FeedbackBadge />
    </Suspense>
  )
  return <LedgerDesk side={isAdmin ? <AdminSidebar local={process.env.NODE_ENV === "development"} feedbackBadge={badge} /> : undefined}>{children}</LedgerDesk>
}
