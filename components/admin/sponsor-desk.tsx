"use client"

import { useState, useTransition } from "react"
import { approveSponsor, editSponsor, refundSponsor, setSponsorHidden } from "@/app/_actions/admin/sponsors"
import { CopyEmailButton } from "@/components/admin/copy-email-button"
import { Input } from "@d20/ui/input"
import { Textarea } from "@d20/ui/textarea"
import { MESSAGE_MAX, NAME_MAX, usd } from "@/lib/sponsors/math"
import type { SponsorStatus } from "@/lib/sponsors/queue"

type Row = {
  id: string
  status: SponsorStatus
  hidden: boolean
  displayName: string
  url?: string
  message?: string
  anonymous: boolean
  email?: string
  userId?: string
  paidCents: number
  budgetUsd: number
  remainingUsd: number
  moderationReason?: string
  paidAt: number
  refundable: boolean
}

const label: Record<SponsorStatus, string> = {
  pending_payment: "Unpaid",
  pending_review: "Held",
  queued: "Queued",
  active: "Active",
  depleted: "Spent",
  refunded: "Refunded",
}
const tone: Partial<Record<SponsorStatus, string>> = { pending_review: "is-warn", active: "is-accent", queued: "is-good" }

/** The owner's list of demo sponsors, each with its controls. */
export function SponsorDesk({ rows }: { rows: Row[] }) {
  if (rows.length === 0) return <p className="up-empty">No sponsors yet</p>
  return (
    <ul className="grid gap-4">
      {rows.map((row) => (
        <SponsorCard key={row.id} row={row} />
      ))}
    </ul>
  )
}

function SponsorCard({ row }: { row: Row }) {
  const [editing, setEditing] = useState(false)
  const [confirmRefund, setConfirmRefund] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, run] = useTransition()
  const act = (work: () => Promise<{ error?: string } | { ok: boolean } | void>) =>
    run(async () => {
      setError(null)
      try {
        const result = await work()
        if (result && "error" in result && result.error) setError(result.error)
      } catch (err) {
        setError(err instanceof Error ? err.message : "That did not work.")
      }
    })

  return (
    <li className="up-panel up-panel-body">
      <div className="up-small flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className={`up-pill ${tone[row.status] ?? ""}`}>{label[row.status]}</span>
        {row.hidden && <span className="up-pill">Hidden</span>}
        {row.anonymous && <span className="up-pill">Anonymous</span>}
        <span>{new Date(row.paidAt).toLocaleString("en-US", { timeZone: "America/Chicago" })}</span>
        <span>
          {usd(row.paidCents / 100)} paid, {usd(row.remainingUsd)} of {usd(row.budgetUsd)} left
        </span>
        {row.email && (
          <span className="inline-flex items-center gap-1">
            <span>{row.email}</span>
            <CopyEmailButton email={row.email} />
          </span>
        )}
        {row.userId && <span className="font-mono">{row.userId}</span>}
      </div>

      {editing ? (
        <EditForm row={row} busy={busy} onCancel={() => setEditing(false)} onSave={(input) => act(async () => {
          const result = await editSponsor(row.id, input)
          if (result && "ok" in result) setEditing(false)
          return result
        })} />
      ) : (
        <div className="mt-3">
          <p className="font-semibold">{row.displayName || <span className="up-small">No Name</span>}</p>
          {row.url && (
            <p className="up-small break-all">
              <a href={row.url} target="_blank" rel="noopener noreferrer nofollow ugc">
                {row.url}
              </a>
            </p>
          )}
          {row.message && <p className="mt-1 italic">“{row.message}”</p>}
          {row.moderationReason && <p className="up-small up-bad mt-2">Held: {row.moderationReason}</p>}
        </div>
      )}

      {!editing && (
        <div className="mt-3 flex flex-wrap gap-2">
          {row.status === "pending_review" && (
            <button type="button" className="up-btn is-xs is-primary" disabled={busy} onClick={() => act(() => approveSponsor(row.id))}>
              Approve
            </button>
          )}
          <button type="button" className="up-btn is-xs" disabled={busy} onClick={() => setEditing(true)}>
            Edit
          </button>
          <button type="button" className="up-btn is-xs" disabled={busy} onClick={() => act(() => setSponsorHidden(row.id, !row.hidden))}>
            {row.hidden ? "Unhide" : "Hide"}
          </button>
          {row.refundable &&
            (confirmRefund ? (
              <>
                <button type="button" className="up-btn is-xs" style={{ color: "var(--up-bad)" }} disabled={busy} onClick={() => act(() => refundSponsor(row.id))}>
                  Refund {usd(row.paidCents / 100)} Through Stripe
                </button>
                <button type="button" className="up-btn is-xs is-ghost" disabled={busy} onClick={() => setConfirmRefund(false)}>
                  Cancel
                </button>
              </>
            ) : (
              <button type="button" className="up-btn is-xs" disabled={busy} onClick={() => setConfirmRefund(true)}>
                Refund
              </button>
            ))}
        </div>
      )}
      {error && <p className="up-small up-bad mt-2">{error}</p>}
    </li>
  )
}

function EditForm({ row, busy, onCancel, onSave }: { row: Row; busy: boolean; onCancel: () => void; onSave: (input: { displayName: string; url?: string; message?: string; anonymous: boolean }) => void }) {
  const [displayName, setDisplayName] = useState(row.displayName)
  const [url, setUrl] = useState(row.url ?? "")
  const [message, setMessage] = useState(row.message ?? "")
  const [anonymous, setAnonymous] = useState(row.anonymous)
  return (
    <form
      className="up-form mt-3"
      onSubmit={(event) => {
        event.preventDefault()
        onSave({ displayName, url, message, anonymous })
      }}
    >
      <Input plain aria-label="Display Name" maxLength={NAME_MAX} value={displayName} onChange={(e) => setDisplayName(e.target.value)} className="up-field" />
      <Input plain aria-label="Link" placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} className="up-field" />
      <Textarea plain aria-label="Message" rows={2} maxLength={MESSAGE_MAX} value={message} onChange={(e) => setMessage(e.target.value)} className="up-field" />
      <label className="up-small flex items-center gap-2">
        <input type="checkbox" checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)} />
        Anonymous
      </label>
      <div className="flex gap-2">
        <button type="submit" className="up-btn is-xs is-primary" disabled={busy}>
          Save
        </button>
        <button type="button" className="up-btn is-xs is-ghost" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  )
}
