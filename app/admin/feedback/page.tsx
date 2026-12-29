import type { Metadata } from "next"
import Link from "next/link"
import type { CSSProperties } from "react"
import { CopyEmailButton } from "@/components/admin/copy-email-button"
import { CopyPromptButton } from "@/components/admin/copy-prompt-button"
import { ResolveFeedbackButton } from "@/components/admin/resolve-feedback-button"
import { LedgerHead } from "@/components/layout/ledger-page"
import { requireAdmin } from "@/lib/auth-utils"
import { clerkClient } from "@/lib/clerk"
import { listFeedback } from "@/lib/feedback/store"
import { isOpen, refOf, type Status, STATUS_LABELS } from "@/lib/feedback/triage"

export const dynamic = "force-dynamic"
export const metadata: Metadata = { title: "Feedback" }

const TONES: Record<Status, string> = {
  new: "",
  ready: "is-accent",
  "needs-you": "is-warn",
  "in-progress": "is-accent",
  fixed: "is-good",
  shipped: "is-good",
  closed: "",
}

export default async function AdminFeedbackPage({ searchParams }: { searchParams: Promise<{ resolved?: string }> }) {
  const { isAdmin } = await requireAdmin()
  if (!isAdmin) return <LedgerHead title="Access Denied" />

  const showResolved = (await searchParams).resolved === "1"
  const all = await listFeedback()
  const open = all.filter((row) => isOpen(row.triage.status))
  const resolved = all.length - open.length
  const rows = showResolved ? all : open
  const users = await clerkClient.users.getUserList({ userId: [...new Set(rows.map((row) => row.userId))], limit: 100 }).catch(() => null)
  const names = new Map(users?.data.map((user) => [user.id, user.primaryEmailAddress?.emailAddress ?? user.emailAddresses[0]?.emailAddress ?? user.username ?? user.id]))
  const emails = new Map(
    users?.data.flatMap((user) => {
      const email = user.primaryEmailAddress?.emailAddress ?? user.emailAddresses[0]?.emailAddress
      return email ? [[user.id, email] as const] : []
    })
  )

  return (
    <>
      <LedgerHead
        title="Feedback"
        subtitle={all.length === 0 ? "None yet" : `${open.length} unresolved, ${resolved} resolved, newest first`}
        actions={
          (resolved > 0 || showResolved) && (
            <Link href={showResolved ? "/admin/feedback" : "/admin/feedback?resolved=1"} scroll={false} className="up-btn">
              {showResolved ? "Hide Resolved" : "Show Resolved"}
            </Link>
          )
        }
      />
      {all.length > 0 && rows.length === 0 && <p className="up-small">Every note is resolved.</p>}
      <ul className="grid gap-4">
        {rows.map((row, index) => {
          const email = emails.get(row.userId)
          return (
            <li key={row.id} className={`up-panel up-panel-body ${index < 40 ? "enter-rise" : ""}`} style={{ "--i": Math.min(index, 8) } as CSSProperties}>
              <div className="up-small flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className={`up-pill ${TONES[row.triage.status]}`}>{STATUS_LABELS[row.triage.status]}</span>
                <span className="font-mono">{refOf(row.id)}</span>
                <span>{new Date(row.createdAt).toLocaleString("en-US", { timeZone: "America/Chicago" })}</span>
                {email ? (
                  <span className="inline-flex items-center gap-1">
                    <a href={`mailto:${email}?subject=${encodeURIComponent("Your D20 Adventures feedback")}`} className="underline underline-offset-2 hover:opacity-80">
                      {email}
                    </a>
                    <CopyEmailButton email={email} />
                  </span>
                ) : (
                  <span>{names.get(row.userId) ?? row.userId}</span>
                )}
              <span className="up-pill capitalize">{row.source}</span>
              <span className="up-pill capitalize">{row.kind}</span>
              {row.rating !== undefined && <span className="tracking-wider" style={{ color: "var(--up-warn)" }}>{"★".repeat(row.rating) + "☆".repeat(Math.max(0, 5 - row.rating))}</span>}
              <ResolveFeedbackButton id={row.id} resolved={!isOpen(row.triage.status)} />
            </div>
            {row.message && <p className="mt-3 whitespace-pre-wrap">{row.message}</p>}
            {row.bestMoment && (
              <p className="mt-3 whitespace-pre-wrap">
                <span className="up-small">Best Moment: </span>
                {row.bestMoment}
              </p>
            )}
            {row.broke && (
              <p className="mt-3 whitespace-pre-wrap">
                <span className="up-small">What Broke: </span>
                {row.broke}
              </p>
            )}
            {row.screenshotUrls.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {row.screenshotUrls.map((url) => (
                  <a key={url} href={url} target="_blank" rel="noopener noreferrer" className="transition-[opacity,scale] duration-150 ease-snap hover:opacity-80 active:scale-[0.97]">
                    <img src={url} alt="Screenshot" className="h-28 rounded border object-cover" style={{ borderColor: "var(--up-line)" }} />
                  </a>
                ))}
              </div>
            )}
            {row.diagnostics && (
              <details className="mt-3 rounded border p-2.5" style={{ borderColor: "var(--up-line)", background: "var(--up-code)" }}>
                <summary className="up-small cursor-pointer select-none font-medium">Attached Sanitized Diagnostics</summary>
                <pre className="mt-2 max-h-60 overflow-auto whitespace-pre-wrap font-mono text-xs" style={{ color: "var(--up-text)" }}>
                  {row.diagnostics}
                </pre>
              </details>
            )}
            {row.triage.summary && (
              <p className="mt-3">
                <span className="up-small">Assessment: </span>
                {row.triage.summary}
              </p>
            )}
            {row.triage.type && (
              <p className="up-small mt-1">
                {row.triage.type}, {row.triage.severity} severity, {row.triage.confidence} confidence
              </p>
            )}
            {row.triage.reason && <p className="mt-2 whitespace-pre-wrap">{row.triage.reason}</p>}
            {row.triage.commit && (
              <p className="up-small mt-2">
                Fixed in{" "}
                <a href={`https://github.com/johnpolacek/d20adventures.com/commit/${row.triage.commit}`} target="_blank" rel="noopener noreferrer" className="up-link font-mono">
                  {row.triage.commit}
                </a>
              </p>
            )}
            {row.triage.prompt && (
              <figure className="up-prompt !mt-3 !mb-0">
                <div className="up-prompt-head">
                  <strong>Suggested Prompt</strong>
                  <CopyPromptButton prompt={row.triage.prompt} />
                </div>
                <div className="up-prompt-body">
                  <pre className="max-h-60 overflow-auto">{row.triage.prompt}</pre>
                </div>
              </figure>
            )}
            <dl className="up-small mt-3 flex flex-wrap gap-x-4 gap-y-1 !text-xs">
              {Object.entries(row.context)
                .filter(([, value]) => value)
                .map(([key, value]) => (
                  <div key={key} className="flex gap-1">
                    <dt>{key}:</dt>
                    <dd style={{ color: "var(--up-muted)" }}>
                      {key === "playtestingSessionId" ? (
                        <Link href={`/admin/playtesting/${encodeURIComponent(value)}`} className="up-link font-mono">
                          {value}
                        </Link>
                      ) : (
                        value
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
            </li>
          )
        })}
      </ul>
    </>
  )
}
