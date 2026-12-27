"use client"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@d20/ui/alert-dialog"
import { Button } from "@d20/ui/button"
import { RefreshCw, Sparkles, Trash2 } from "@d20/ui/pen-icons"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@d20/ui/select"
import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"
import { formatSlugTitle } from "@/lib/admin/slug-title"
import { formatPlatform, type PlaytestFilters } from "@/lib/playtesting/metrics"

const ALL = "__all__"

export function PlaytestingFilterBar(props: {
  dataset: "real" | "synthetic"
  filters: PlaytestFilters
  facets: {
    adventures: string[]
    appVersions: string[]
    platforms: string[]
    providers: string[]
    models: string[]
  }
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const { dataset, filters, facets } = props

  const pushParams = (patch: Record<string, string | boolean | undefined>) => {
    const params = new URLSearchParams()
    const nextDataset = (patch.dataset as string | undefined) ?? dataset
    if (nextDataset === "synthetic") params.set("dataset", "synthetic")

    const merged: Record<string, string | boolean | undefined> = {
      days: filters.days ?? "30",
      adventure: filters.adventure,
      appVersion: filters.appVersion,
      platform: filters.platform,
      provider: filters.provider,
      model: filters.model,
      fingerprint: filters.fingerprint,
      onlyErrors: filters.onlyErrors,
      onlyTranscripts: filters.onlyTranscripts,
      devBuilds: filters.devBuilds,
      ...patch,
    }
    delete merged.dataset

    for (const [k, v] of Object.entries(merged)) {
      if (v === undefined || v === false || v === "" || v === ALL) continue
      if (k === "days" && v === "30") continue
      params.set(k, v === true ? "1" : String(v))
    }

    const qs = params.toString()
    startTransition(() => {
      router.push(qs ? `/admin/playtesting?${qs}` : "/admin/playtesting")
    })
  }

  const hasFilters = Boolean(
    filters.adventure ||
      filters.appVersion ||
      filters.platform ||
      filters.provider ||
      filters.model ||
      filters.fingerprint ||
      filters.onlyErrors ||
      filters.onlyTranscripts ||
      filters.devBuilds ||
      (filters.days && filters.days !== "30")
  )

  return (
    <div className="up-panel up-panel-body mb-4 space-y-3" aria-busy={pending}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Dataset source">
          <Button
            variant="plain"
            type="button"
            role="tab"
            aria-selected={dataset === "real"}
            className={`up-btn is-xs ${dataset === "real" ? "is-primary" : ""}`}
            onClick={() => pushParams({ dataset: "real", fingerprint: undefined })}
          >
            Real Player Data
          </Button>
          <Button
            variant="plain"
            type="button"
            role="tab"
            aria-selected={dataset === "synthetic"}
            className={`up-btn is-xs ${dataset === "synthetic" ? "is-primary" : ""}`}
            onClick={() => pushParams({ dataset: "synthetic", fingerprint: undefined })}
          >
            Synthetic Test Data
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ["7", "7d"],
              ["30", "30d"],
              ["90", "90d"],
              ["all", "All"],
            ] as const
          ).map(([val, label]) => (
            <Button
              key={val}
              variant="plain"
              type="button"
              className={`up-btn is-xs ${(filters.days ?? "30") === val ? "is-primary" : ""}`}
              onClick={() => pushParams({ days: val })}
            >
              {label}
            </Button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <FilterSelect
          label="Adventure"
          value={filters.adventure ?? ALL}
          onChange={(v) => pushParams({ adventure: v === ALL ? undefined : v })}
          options={[
            { value: ALL, label: "All adventures" },
            ...facets.adventures.map((id) => ({ value: id, label: formatSlugTitle(id) })),
          ]}
        />
        <FilterSelect
          label="Version"
          value={filters.appVersion ?? ALL}
          onChange={(v) => pushParams({ appVersion: v === ALL ? undefined : v })}
          options={[
            { value: ALL, label: "All versions" },
            ...facets.appVersions.map((ver) => ({ value: ver, label: `v${ver}` })),
          ]}
        />
        <FilterSelect
          label="Platform"
          value={filters.platform ?? ALL}
          onChange={(v) => pushParams({ platform: v === ALL ? undefined : v })}
          options={[
            { value: ALL, label: "All platforms" },
            ...facets.platforms.map((p) => {
              const [os, arch] = p.split("/")
              return { value: p, label: formatPlatform(os ?? p, arch) }
            }),
          ]}
        />
        <FilterSelect
          label="Provider"
          value={filters.provider ?? ALL}
          onChange={(v) => pushParams({ provider: v === ALL ? undefined : v })}
          options={[
            { value: ALL, label: "All providers" },
            ...facets.providers.map((p) => ({ value: p, label: p })),
          ]}
        />
        <FilterSelect
          label="Model"
          value={filters.model ?? ALL}
          onChange={(v) => pushParams({ model: v === ALL ? undefined : v })}
          options={[
            { value: ALL, label: "All models" },
            ...facets.models.map((m) => ({ value: m, label: m })),
          ]}
        />

        <Button
          variant="plain"
          type="button"
          className={`up-btn is-xs ${filters.onlyErrors ? "is-primary" : ""}`}
          onClick={() => pushParams({ onlyErrors: !filters.onlyErrors })}
        >
          Errors only
        </Button>
        <Button
          variant="plain"
          type="button"
          className={`up-btn is-xs ${filters.onlyTranscripts ? "is-primary" : ""}`}
          onClick={() => pushParams({ onlyTranscripts: !filters.onlyTranscripts })}
        >
          With transcript
        </Button>
        <Button
          variant="plain"
          type="button"
          className={`up-btn is-xs ${filters.devBuilds ? "is-primary" : ""}`}
          onClick={() => pushParams({ devBuilds: !filters.devBuilds })}
        >
          Dev builds
        </Button>

        {hasFilters && (
          <Button
            variant="plain"
            type="button"
            className="up-btn is-xs"
            onClick={() =>
              pushParams({
                days: "30",
                adventure: undefined,
                appVersion: undefined,
                platform: undefined,
                provider: undefined,
                model: undefined,
                fingerprint: undefined,
                onlyErrors: false,
                onlyTranscripts: false,
                devBuilds: false,
              })
            }
          >
            Reset
          </Button>
        )}
      </div>

      {filters.fingerprint && (
        <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
          <span className="up-small">Filtering by error fingerprint:</span>
          <code className="up-code">{filters.fingerprint}</code>
          <Button
            variant="plain"
            type="button"
            className="up-btn is-xs"
            onClick={() => pushParams({ fingerprint: undefined })}
          >
            Clear
          </Button>
        </div>
      )}
    </div>
  )
}

function FilterSelect(props: {
  label: string
  value: string
  onChange: (value: string) => void
  options: Array<{ value: string; label: string }>
}) {
  const currentLabel = props.options.find((o) => o.value === props.value)?.label ?? props.label
  return (
    <Select
      value={props.value}
      onValueChange={(next) => {
        if (typeof next === "string") props.onChange(next)
      }}
    >
      <SelectTrigger
        aria-label={props.label}
        className="up-field is-sm !h-auto !w-auto min-w-[130px] max-w-[210px] !border-[var(--up-line)] !bg-[var(--up-bg)] !text-[var(--up-text)]"
      >
        <SelectValue>{currentLabel}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {props.options.map((opt) => (
          <SelectItem key={opt.value} value={opt.value}>
            {opt.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export function PlaytestingAdminActions(props: { hasSyntheticData: boolean }) {
  const router = useRouter()
  const [busy, setBusy] = useState<"seed" | "clear" | "purge" | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const seedSynthetic = async () => {
    setBusy("seed")
    setNotice(null)
    try {
      const res = await fetch("/api/admin/playtesting/seed", { method: "POST" })
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; sessions?: number; seededTranscripts?: number; error?: string }
      if (!res.ok) {
        setNotice(data.error ?? "Could not seed synthetic sessions.")
      } else {
        setNotice(`Seeded ${data.sessions ?? 0} synthetic sessions (${data.seededTranscripts ?? 0} transcripts).`)
        router.push("/admin/playtesting?dataset=synthetic")
        router.refresh()
      }
    } finally {
      setBusy(null)
    }
  }

  const clearSynthetic = async () => {
    setBusy("clear")
    setNotice(null)
    try {
      const res = await fetch("/api/admin/playtesting/seed", { method: "DELETE" })
      const data = (await res.json().catch(() => ({}))) as { deletedSessions?: number; error?: string }
      if (!res.ok) setNotice(data.error ?? "Could not clear synthetic data.")
      else {
        setNotice(`Removed ${data.deletedSessions ?? 0} synthetic sessions.`)
        router.refresh()
      }
    } finally {
      setBusy(null)
    }
  }

  const purgeExpired = async () => {
    setBusy("purge")
    setNotice(null)
    try {
      const res = await fetch("/api/admin/playtesting/purge", { method: "POST" })
      const data = (await res.json().catch(() => ({}))) as { deletedEvents?: number; deletedSessions?: number; deletedTranscripts?: number; error?: string }
      if (!res.ok) setNotice(data.error ?? "Retention purge failed.")
      else {
        setNotice(`Purged ${data.deletedSessions ?? 0} sessions, ${data.deletedEvents ?? 0} events, ${data.deletedTranscripts ?? 0} transcripts.`)
        router.refresh()
      }
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="flex flex-col items-end gap-1.5">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button
          variant="plain"
          type="button"
          className="up-btn is-xs"
          loading={busy === "seed"}
          loadingLabel="Seeding…"
          disabled={busy !== null}
          onClick={() => void seedSynthetic()}
        >
          <Sparkles aria-hidden="true" className="size-3.5" />
          Seed Synthetic Data
        </Button>

        {props.hasSyntheticData && (
          <AlertDialog>
            <AlertDialogTrigger
              render={
                <Button variant="plain" type="button" className="up-btn is-xs is-bad" disabled={busy !== null}>
                  <Trash2 aria-hidden="true" className="size-3.5" />
                  Clear Synthetic
                </Button>
              }
            />
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Clear all synthetic test sessions?</AlertDialogTitle>
                <AlertDialogDescription>
                  Removes synthetic test sessions, events, errors, and transcripts only. Real player data is never touched.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction variant="destructive" onClick={() => void clearSynthetic()}>Clear synthetic data</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}

        <Button
          variant="plain"
          type="button"
          className="up-btn is-xs"
          loading={busy === "purge"}
          loadingLabel="Purging…"
          disabled={busy !== null}
          onClick={() => void purgeExpired()}
        >
          <RefreshCw aria-hidden="true" className="size-3.5" />
          Purge Expired
        </Button>
      </div>
      {notice && <p className="up-small !text-xs">{notice}</p>}
    </div>
  )
}

export function DeletePlaytestSessionButton(props: { sessionId: string; isSynthetic: boolean }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)

  const remove = async () => {
    setBusy(true)
    try {
      const res = await fetch(`/api/admin/playtesting/sessions/${encodeURIComponent(props.sessionId)}`, { method: "DELETE" })
      if (res.ok) {
        router.push(props.isSynthetic ? "/admin/playtesting?dataset=synthetic" : "/admin/playtesting")
        router.refresh()
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <AlertDialog>
      <AlertDialogTrigger
        render={
          <Button variant="plain" type="button" className="up-btn is-xs is-bad" loading={busy} loadingLabel="Deleting…">
            <Trash2 aria-hidden="true" className="size-3.5" />
            Delete Session
          </Button>
        }
      />
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this playtesting session?</AlertDialogTitle>
          <AlertDialogDescription>
            Permanently removes this session&apos;s summary, timeline events, error records, and any stored private transcript.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={() => void remove()}>Delete session</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
