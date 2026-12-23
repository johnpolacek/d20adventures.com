import {
  DEFAULT_FIGURE_POLICY,
  DEFAULT_PORTRAIT_POLICY,
  DEFAULT_PORTRAIT_REPAINTS,
  type FigureJobMaker,
  type FigureJobMode,
  figureCaption,
  type FigurePolicy,
  type HostFigureCapabilities,
  type PortraitPolicy,
  rankStock3DFigures,
} from "@d20/gm-core/host/figures"
import { served } from "@d20/stage/served"
import { Heading } from "@d20/ui/typography/heading"
import { type ReactNode, useEffect, useRef, useState } from "react"
import { textShadow } from "@d20/ui/typography/styles"
import { Button, buttonClassName, Option } from "@d20/ui/button"
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@d20/ui/collapsible"
import { Input } from "@d20/ui/input"
import { Label } from "@d20/ui/label"
import { Presence, Swap } from "@d20/ui/presence"
import { Textarea } from "@d20/ui/textarea"
import { siteLabel } from "@d20/ui/site"
import { cn } from "@/lib/utils"
import type { GuestHero, GuestSeat, HostedSummary } from "../../../lib/host/server"
import type { HostedJob } from "../runtime/host-commands"
import type { LocalFigureOption } from "../runtime/local-figures"
import { CharacterArtPicker } from "./character-art"
import { isLocalSiteUrl } from "./site"
import { type RowMotion, useLeaving } from "@d20/ui/leaving"

const wellClass = "rounded-xl border border-white/10 bg-black/45 p-4 shadow-[inset_0_2px_8px_rgba(0,0,0,0.5)]"
const barClass = "flex items-center gap-2 rounded-lg border border-white/15 bg-black/45 py-1 pr-1 pl-3 transition-colors focus-within:border-primary-400/70"
const rowClass = "rounded-lg border border-white/10 bg-white/[0.035] px-3 py-2.5"

// A link to send a friend, with Copy tucked inside the bar.
function InviteLink({ label, url, tag }: { label: string; url: string; tag?: string }) {
  const [copied, setCopied] = useState(false)
  const copy = () =>
    void navigator.clipboard.writeText(url).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    })
  return (
    <div className={barClass}>
      {tag && <span className="shrink-0 font-mono text-4xs uppercase tracking-label text-accent-300">{tag}</span>}
      <Input plain readOnly value={url} onFocus={(e) => e.currentTarget.select()} aria-label={label} className="min-w-0 flex-1 bg-transparent font-sans text-xs text-white/85 outline-none" />
      <Button
        variant="outline"
        size="xs"
        className={cn("shrink-0 px-3", copied && "border-roll-success/45 bg-roll-success/20 text-roll-success")}
        onClick={copy}
      >
        <Swap id={copied ? "copied" : "copy"} motion="pop" as="span" className="inline-block">
          {copied ? "Copied" : "Copy"}
        </Swap>
      </Button>
    </div>
  )
}

// The table chat, shared with the guests' lobby and the game: the lines so far and a box to send one.
function TableChat({ chat, onSend }: { chat: { from: string; text: string }[]; onSend: (text: string) => Promise<boolean> }) {
  const [draft, setDraft] = useState("")
  const [sending, setSending] = useState(false)
  const list = useRef<HTMLDivElement>(null)
  // Lines said since the lobby opened come in. The ones already there are simply there.
  const [before] = useState(chat.length)
  useEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight
  }, [chat.length])
  const send = async () => {
    const text = draft.trim()
    if (!text || sending) return
    setSending(true)
    if (await onSend(text)) setDraft("")
    setSending(false)
  }
  return (
    <div className={wellClass}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className={siteLabel}>Table chat</div>
        <span className="font-sans text-2xs text-white/50">{chat.length > 0 ? `${chat.length} ${chat.length === 1 ? "line" : "lines"}` : "Live lobby chat"}</span>
      </div>
      {chat.length > 0 && (
        <div ref={list} className="mb-2.5 max-h-36 space-y-1 overflow-y-auto text-sm">
          {chat.map((m, i) => (
            <p key={i} className={i >= before ? "enter-rise" : undefined}>
              <span className="text-accent-300">{m.from}</span> <span className="text-zinc-300">{m.text}</span>
            </p>
          ))}
        </div>
      )}
      <form
        className={barClass}
        onSubmit={(e) => {
          e.preventDefault()
          void send()
        }}
      >
        <Input
          plain
          value={draft}
          maxLength={1000}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Say something"
          aria-label="Table chat message"
          className="min-w-0 flex-1 bg-transparent font-sans text-xs text-white outline-none placeholder:italic placeholder:text-white/45"
        />
        <Button variant="outline" size="xs" type="submit" className="shrink-0 px-3" disabled={sending || !draft.trim()}>
          Send
        </Button>
      </form>
    </div>
  )
}

type SeatRequest = NonNullable<HostedSummary["requests"]>[number]
// characterId names one of a guest's heroes.
type ReadSheet = (userId: string, characterId?: string) => Promise<GuestHero | null>

const ATTRIBUTES = [
  ["strength", "Str"],
  ["dexterity", "Dex"],
  ["constitution", "Con"],
  ["intelligence", "Int"],
  ["wisdom", "Wis"],
  ["charisma", "Cha"],
] as const

// A guest's hero sheet, as the host reads it before or after seating them.
function HeroSheet({ hero }: { hero: GuestHero }) {
  const lists = [
    ["Skills", hero.skills],
    ["Abilities", hero.specialAbilities],
    ["Spells", hero.spells?.map((s) => s.name)],
    ["Equipment", hero.equipment?.map((e) => e.name)],
  ] as const
  const prose = [
    ["Appearance", hero.appearance],
    ["Background", hero.background],
    ["Personality", hero.personality],
    ["Motivation", hero.motivation],
  ] as const
  return (
    <div className="mt-3 space-y-2.5 border-t border-white/10 pt-3 text-sm text-zinc-300">
      <dl className="grid grid-cols-6 gap-1 text-center">
        {ATTRIBUTES.map(([key, label]) => (
          <div key={key} className="rounded border border-white/5 bg-white/5 py-1">
            <dt className="font-mono text-3xs uppercase text-primary-200">{label}</dt>
            <dd className="font-display text-base text-white">{hero.attributes[key]}</dd>
          </div>
        ))}
      </dl>
      {prose.map(
        ([label, text]) =>
          text && (
            <p key={label}>
              <span className={cn(siteLabel, "mr-2")}>{label}</span>
              {text}
            </p>
          )
      )}
      {lists.map(([label, items]) =>
        items?.length ? (
          <p key={label}>
            <span className={cn(siteLabel, "mr-2")}>{label}</span>
            {items.join(", ")}
          </p>
        ) : null
      )}
    </div>
  )
}

// Sheet opens a guest's hero under their row. It is read from the website when first opened, and the panel opens once
// it has the hero. The row spreads `root` on its Collapsible.
function useSheet(userId: string, read: ReadSheet, characterId?: string) {
  const [hero, setHero] = useState<GuestHero | null>(null)
  const [open, setOpen] = useState(false)
  const [reading, setReading] = useState(false)
  const onOpenChange = async (next: boolean) => {
    if (!next) return setOpen(false)
    setOpen(true)
    if (hero) return
    setReading(true)
    setHero(await read(userId, characterId).catch(() => null))
    setReading(false)
  }
  const root = { open: open && Boolean(hero), onOpenChange: (next: boolean) => void onOpenChange(next) }
  const button = (
    <CollapsibleTrigger className={buttonClassName("outline", "xs")} disabled={reading}>
      Sheet
    </CollapsibleTrigger>
  )
  const sheet = <CollapsiblePanel>{hero && <HeroSheet hero={hero} />}</CollapsiblePanel>
  return { root, button, sheet }
}

// Reject and Remove each take an optional note for the guest, in a field that opens under the row with the cursor
// in it.
function useNote(action: string, who: string, busy: boolean, onSend: (note?: string) => void) {
  const [note, setNote] = useState<string | null>(null)
  const field = useRef<HTMLInputElement>(null)
  const open = note !== null
  useEffect(() => {
    if (open) field.current?.focus()
  }, [open])
  const form = (
    <Presence show={open} motion="drop" asChild>
      {open && (
        <form
          className="mt-2.5 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            onSend(note.trim() || undefined)
          }}
        >
          <Input
            ref={field}
            value={note}
            maxLength={300}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Note for the guest"
            aria-label={`Note for ${who}`}
            className="h-8 flex-1 text-xs"
          />
          <Button variant="outline" size="xs" onClick={() => setNote(null)}>
            Cancel
          </Button>
          <Button variant="destructive" size="xs" type="submit" disabled={busy}>
            {action}
          </Button>
        </form>
      )}
    </Presence>
  )
  return { open, start: () => setNote(""), form }
}

export type AssignFigureArgs = {
  userId: string
  characterId: string
  mode: "stock" | "local" | "clear"
  figureId?: string
  localDir?: string
}

export type QueueFigureArgs = {
  userId: string
  characterId: string
  mode: FigureJobMode
  baseId?: string
  maker?: FigureJobMaker
  recolor?: string
  sheetHash?: string
}

function latestFigureJob(jobs: HostedJob[] | undefined, characterId: string) {
  return jobs?.find((j) => j.kind === "figure" && j.characterId === characterId)
}

function FigurePicker({
  userId,
  seats,
  jobs,
  capabilities,
  localFigures,
  busy,
  onAssign,
  onQueue,
}: {
  userId: string
  seats: GuestSeat[]
  jobs?: HostedJob[]
  capabilities?: HostFigureCapabilities | null
  localFigures?: LocalFigureOption[]
  busy: boolean
  onAssign: (args: AssignFigureArgs) => void
  onQueue?: (args: QueueFigureArgs) => void
}) {
  const [notes, setNotes] = useState<Record<string, string>>({})
  return (
    <div className="mt-3 space-y-3 border-t border-white/10 pt-3">
      {seats.map((seat) => {
        const ranked = rankStock3DFigures({ race: seat.race, gender: seat.gender, archetype: seat.archetype })
        const current = seat.figure
        const job = latestFigureJob(jobs, seat.characterId)
        const building = job?.status === "queued" || job?.status === "running"
        const baseId = current?.baseId ?? ranked[0]?.id
        const badge = !current ? "2D standee" : current.kind === "stock" ? `Stock 3D · ${figureCaption(current) ?? current.baseId}` : current.kind === "variant" ? `Variant · ${current.label ?? "Custom"}` : `Custom 3D · ${current.label ?? "Uploaded"}`
        return (
          <div key={seat.characterId} className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                {seats.length > 1 && <div className="truncate font-display text-sm text-white">{seat.name}</div>}
                <div className="truncate font-sans text-2xs text-white/65">{badge}</div>
              </div>
              {current && (
                <Button
                  variant="outline"
                  size="xs"
                  disabled={busy}
                  onClick={() => onAssign({ userId, characterId: seat.characterId, mode: "clear" })}
                >
                  Use 2D standee
                </Button>
              )}
            </div>
            {building && (
              <div className="flex items-center gap-2 rounded-lg border border-accent-300/35 bg-accent-300/10 px-2.5 py-1.5 font-sans text-xs text-accent-200">
                <span aria-hidden="true" className="size-2 shrink-0 animate-pulse rounded-full bg-accent-300" />
                <span className="truncate">
                  {job.progress ?? (job.status === "queued" ? `Queued ${job.figureRequest?.mode === "sculpt" ? "3D sculpt" : "$0 variant"}…` : "Building 3D figure…")}
                </span>
              </div>
            )}
            {job?.status === "failed" && job.error && (
              <div className="rounded-lg border border-red-400/30 bg-red-500/10 px-2.5 py-1.5 font-sans text-xs text-red-200">{job.error}</div>
            )}
            {onQueue && (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="space-y-1.5 rounded-lg border border-white/10 bg-white/[0.025] p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className={siteLabel}>$0 Blender variant</span>
                    <span className="font-mono text-4xs text-white/50">~30s · $0</span>
                  </div>
                  <p className="font-sans text-3xs text-white/60">Recolors the base body and projects a custom face from this hero&apos;s description.</p>
                  {capabilities?.variant ? (
                    <div className="space-y-1.5">
                      <Input
                        value={notes[seat.characterId] ?? ""}
                        maxLength={300}
                        onChange={(e) => setNotes((n) => ({ ...n, [seat.characterId]: e.target.value }))}
                        placeholder="Optional colors (e.g. forest cloak, dark leather)"
                        aria-label={`Color preference for ${seat.name}`}
                        className="h-7 text-xs"
                      />
                      <Button
                        variant="outline"
                        size="xs"
                        disabled={busy || building}
                        onClick={() =>
                          onQueue({
                            userId,
                            characterId: seat.characterId,
                            mode: "variant",
                            baseId,
                            ...(notes[seat.characterId]?.trim() ? { recolor: notes[seat.characterId].trim() } : {}),
                          })
                        }
                      >
                        {building && job?.figureRequest?.mode === "variant" ? "Building…" : "Build $0 variant"}
                      </Button>
                    </div>
                  ) : (
                    <div className="font-sans text-3xs text-white/45">Install Blender (see Settings) to unlock.</div>
                  )}
                </div>
                <div className="space-y-1.5 rounded-lg border border-white/10 bg-white/[0.025] p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className={siteLabel}>Sculpt custom 3D</span>
                    <span className="font-mono text-4xs text-white/50">fal + Blender</span>
                  </div>
                  <p className="font-sans text-3xs text-white/60">Preview the A-pose sheet first, then sculpt &amp; rig using your own fal key.</p>
                  {seat.sheetPreview && (
                    <div className="overflow-hidden rounded border border-white/10 bg-black/50">
                      <img src={served(seat.sheetPreview.sheet)} alt={`${seat.name} A-pose reference`} className="max-h-28 w-full object-contain" />
                    </div>
                  )}
                  {capabilities?.sculpt ? (
                    <div className="flex flex-wrap gap-1.5">
                      <Button
                        variant="outline"
                        size="xs"
                        disabled={busy || building}
                        onClick={() => onQueue({ userId, characterId: seat.characterId, mode: "sheet" })}
                      >
                        {seat.sheetPreview ? "Repaint sheet" : capabilities.painter.available ? "Preview sheet ($0)" : "Preview sheet (~$0.04)"}
                      </Button>
                      <Button
                        variant="outline"
                        size="xs"
                        disabled={busy || building}
                        onClick={() =>
                          onQueue({
                            userId,
                            characterId: seat.characterId,
                            mode: "sculpt",
                            maker: "lowpoly",
                            ...(seat.sheetPreview ? { sheetHash: seat.sheetPreview.hash } : {}),
                          })
                        }
                      >
                        Low Poly (~$0.40)
                      </Button>
                      <Button
                        variant="outline"
                        size="xs"
                        disabled={busy || building}
                        onClick={() =>
                          onQueue({
                            userId,
                            characterId: seat.characterId,
                            mode: "sculpt",
                            maker: "hi3d",
                            ...(seat.sheetPreview ? { sheetHash: seat.sheetPreview.hash } : {}),
                          })
                        }
                      >
                        Hi3D (~$2.30)
                      </Button>
                    </div>
                  ) : (
                    <div className="font-sans text-3xs text-white/45">
                      {!capabilities?.blender.available && !capabilities?.fal.configured
                        ? "Needs Blender and a fal API key in Settings."
                        : !capabilities?.blender.available
                          ? "Install Blender (see Settings) to rig sculpts."
                          : "Add your fal API key in Settings to unlock."}
                    </div>
                  )}
                </div>
              </div>
            )}
            {localFigures && localFigures.length > 0 && (
              <div className="space-y-1.5">
                <div className={siteLabel}>Your local 3D figures</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {localFigures.map((fig) => {
                    const active = current?.kind === "custom" && current.label === fig.name
                    return (
                      <button
                        key={fig.dir}
                        type="button"
                        disabled={busy}
                        onClick={() => onAssign({ userId, characterId: seat.characterId, mode: "local", localDir: fig.dir })}
                        className={cn(
                          "flex items-center gap-2 rounded-lg border px-2 py-1.5 text-left transition-colors disabled:opacity-50",
                          active
                            ? "border-accent-300/70 bg-accent-300/15 text-white"
                            : "border-white/10 bg-white/[0.03] text-white/80 hover:border-white/25 hover:bg-white/[0.07]"
                        )}
                      >
                        {fig.thumb && <img src={fig.thumb} alt="" className="size-8 shrink-0 rounded object-cover" />}
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-sans text-xs font-medium">{fig.name}</span>
                          <span className="block truncate font-sans text-3xs text-white/50">{fig.role ?? "Upload GLB"}</span>
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
            <div className="space-y-1.5">
              <div className={siteLabel}>Stock 3D figures</div>
              <div className="grid max-h-48 grid-cols-3 gap-1.5 overflow-y-auto pr-0.5">
                {ranked.map((fig) => {
                  const active = current?.kind === "stock" && current.baseId === fig.id
                  return (
                    <button
                      key={fig.id}
                      type="button"
                      disabled={busy}
                      onClick={() => onAssign({ userId, characterId: seat.characterId, mode: "stock", figureId: fig.id })}
                      className={cn(
                        "flex items-center gap-2 rounded-lg border px-2 py-1.5 text-left transition-colors disabled:opacity-50",
                        active
                          ? "border-accent-300/70 bg-accent-300/15 text-white"
                          : "border-white/10 bg-white/[0.03] text-white/80 hover:border-white/25 hover:bg-white/[0.07]"
                      )}
                    >
                      <img src={served(fig.thumb)} alt="" className="size-8 shrink-0 rounded bg-black/40 object-cover" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-sans text-xs font-medium">{fig.role}</span>
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}

// A host-owned hero (played by the host or AI) at the table, with the same 3D figure picker as guests.
function HostHeroRow({
  seat,
  busy,
  motion,
  jobs,
  capabilities,
  localFigures,
  onAssignFigure,
  onQueueFigure,
}: {
  seat: GuestSeat & { userId: string }
  busy: boolean
  motion?: RowMotion
  jobs?: HostedJob[]
  capabilities?: HostFigureCapabilities | null
  localFigures?: LocalFigureOption[]
  onAssignFigure?: (args: AssignFigureArgs) => void
  onQueueFigure?: (args: QueueFigureArgs) => void
}) {
  const [pickingFigure, setPickingFigure] = useState(false)
  const activeJob = latestFigureJob(jobs, seat.characterId)
  const jobRunning = activeJob?.status === "queued" || activeJob?.status === "running"
  const figureLabel = jobRunning
    ? "Building 3D…"
    : seat.figure
      ? `3D · ${figureCaption(seat.figure) ?? "Figure"}`
      : "3D Figure"
  return (
    <li {...motion} className={cn(rowClass, motion?.className)}>
      <div className="flex items-center justify-between gap-2.5">
        <span className="min-w-0 flex-1 truncate font-display text-base">{seat.name}</span>
        <div className="flex shrink-0 items-center gap-2">
          {onAssignFigure && (
            <Button
              variant="outline"
              size="xs"
              disabled={busy}
              className={cn((pickingFigure || jobRunning) && "border-accent-300/60 bg-accent-300/15 text-accent-200")}
              onClick={() => setPickingFigure((v) => !v)}
            >
              {figureLabel}
            </Button>
          )}
          <span
            className={cn(
              "shrink-0 rounded-full border px-2.5 py-0.5 font-sans text-3xs font-medium",
              seat.ai
                ? "border-sky-400/30 bg-sky-400/10 text-sky-200"
                : "border-accent-300/25 bg-accent-300/10 text-accent-200"
            )}
          >
            {seat.ai ? "AI" : "Host"}
          </span>
        </div>
      </div>
      <Presence show={Boolean(pickingFigure && onAssignFigure)} motion="drop" asChild>
        {pickingFigure && onAssignFigure && (
          <FigurePicker
            userId={seat.userId}
            seats={[seat]}
            jobs={jobs}
            capabilities={capabilities}
            localFigures={localFigures}
            busy={busy}
            onAssign={onAssignFigure}
            onQueue={onQueueFigure}
          />
        )}
      </Presence>
    </li>
  )
}

// A guest at the table, with their hero's sheet and 3D figure picker. Remove takes them out before the game starts, with an optional note.
function Guest({
  guest,
  busy,
  motion,
  jobs,
  capabilities,
  localFigures,
  onSheet,
  onRemove,
  onAssignFigure,
  onQueueFigure,
}: {
  guest: { userId: string; name: string; seats?: GuestSeat[] }
  busy: boolean
  motion?: RowMotion
  jobs?: HostedJob[]
  capabilities?: HostFigureCapabilities | null
  localFigures?: LocalFigureOption[]
  onSheet: ReadSheet
  onRemove: (note?: string) => void
  onAssignFigure?: (args: AssignFigureArgs) => void
  onQueueFigure?: (args: QueueFigureArgs) => void
}) {
  const { root, button, sheet } = useSheet(guest.userId, onSheet)
  const note = useNote("Remove", guest.name, busy, onRemove)
  const [pickingFigure, setPickingFigure] = useState(false)
  const seats = guest.seats ?? []
  const activeJob = seats.map((s) => latestFigureJob(jobs, s.characterId)).find((j) => j?.status === "queued" || j?.status === "running")
  const singleFigure = seats.length === 1 ? seats[0].figure : undefined
  const figureLabel = activeJob
    ? "Building 3D…"
    : singleFigure
      ? `3D · ${figureCaption(singleFigure) ?? "Figure"}`
      : seats.length > 0
        ? "3D Figure"
        : null
  return (
    <Collapsible render={<li {...motion} className={cn(rowClass, motion?.className)} />} {...root}>
      <div className="flex items-center gap-2.5">
        <span className="min-w-0 flex-1 truncate font-display text-base">{guest.name}</span>
        <Presence show={!note.open} motion="fade" initial={false} className="flex items-center gap-2">
          {onAssignFigure && figureLabel && (
            <Button
              variant="outline"
              size="xs"
              disabled={busy}
              className={cn((pickingFigure || activeJob) && "border-accent-300/60 bg-accent-300/15 text-accent-200")}
              onClick={() => setPickingFigure((v) => !v)}
            >
              {figureLabel}
            </Button>
          )}
          {button}
          <Button variant="outline" size="xs" disabled={busy} onClick={note.start}>
            Remove
          </Button>
        </Presence>
      </div>
      {note.form}
      <Presence show={Boolean(pickingFigure && onAssignFigure && seats.length > 0)} motion="drop" asChild>
        {pickingFigure && onAssignFigure && seats.length > 0 && (
          <FigurePicker
            userId={guest.userId}
            seats={seats}
            jobs={jobs}
            capabilities={capabilities}
            localFigures={localFigures}
            busy={busy}
            onAssign={onAssignFigure}
            onQueue={onQueueFigure}
          />
        )}
      </Presence>
      {sheet}
    </Collapsible>
  )
}

// A guest asking for an open seat with their own hero: Approve seats them, Reject takes an optional note for them.
function Request({
  request,
  busy,
  motion,
  onAnswer,
  onSheet,
}: {
  request: SeatRequest
  busy: boolean
  motion?: RowMotion
  onAnswer: (approve: boolean, note?: string) => void
  onSheet: ReadSheet
}) {
  const { root, button, sheet } = useSheet(request.userId, onSheet, request.characterId)
  const note = useNote("Reject", request.player, busy, (text) => onAnswer(false, text))
  return (
    <Collapsible render={<li {...motion} className={cn("rounded-lg border border-accent-300/30 bg-accent-300/[0.06] px-3 py-2.5", motion?.className)} />} {...root}>
      <div className="flex items-center gap-2.5">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate font-display text-base text-accent-200">{request.name}</span>
            <span className="shrink-0 font-mono text-4xs uppercase tracking-label text-accent-300">Request</span>
          </div>
          <div className="truncate font-sans text-2xs text-white/60">
            {[request.race, request.archetype].filter(Boolean).join(" ")} · {request.player}
          </div>
        </div>
        <Presence show={!note.open} motion="fade" initial={false} className="flex items-center gap-2">
          {button}
          <Button variant="outline" size="xs" disabled={busy} onClick={note.start}>
            Reject
          </Button>
          <Button variant="primary" size="xs" disabled={busy} onClick={() => onAnswer(true)}>
            Approve
          </Button>
        </Presence>
      </div>
      {note.form}
      {sheet}
    </Collapsible>
  )
}

// Diamond seat-fill pips: gold for seated heroes, amber-tinted for pending requests, hollow for open seats.
function SeatPips({ seated, pending, total }: { seated: number; pending: number; total: number }) {
  if (total <= 0 || total > 12) return null
  return (
    <span className="inline-flex items-center gap-1.5" aria-hidden="true">
      {Array.from({ length: total }).map((_, idx) => {
        const filled = idx < seated
        const asking = !filled && idx < seated + pending
        return (
          <span
            key={idx}
            className={cn(
              "size-2 rotate-45 border transition-colors",
              filled
                ? "border-accent-200 bg-accent-300 shadow-[0_0_8px_rgba(252,211,77,0.55)]"
                : asking
                  ? "border-accent-300 bg-accent-300/30"
                  : "border-white/30 bg-transparent"
            )}
          />
        )
      })}
    </span>
  )
}

export type HostProfileInput = {
  handle: string
  displayName: string
  bio?: string
  schedule?: string
  heroPolicy?: string
  voicePolicy?: string
}

function suggestHostDefaults(accountLabel?: string): { handle: string; displayName: string } {
  const raw = (accountLabel ?? "").trim()
  if (!raw) return { handle: "", displayName: "" }
  const base = raw.includes("@") ? raw.split("@")[0] ?? "" : raw
  const handle = base
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32)
  const displayName = raw.includes("@") ? base : raw
  return { handle, displayName }
}

function hostInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return "D20"
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

// Shown on a host's first hosted table before they have claimed a permanent d20adventures.com/@handle link.
// Follows A · The Split Preview: form on the left, live mini Playbill preview (Live / Offline) on the right.
function FirstHostHandleModal(props: {
  accountLabel?: string
  adventureTitle: string
  openSeatCount: number
  onSave: (input: HostProfileInput) => Promise<string | null>
  onSkip: () => void
}) {
  const defaults = suggestHostDefaults(props.accountLabel)
  const [handle, setHandle] = useState(defaults.handle)
  const [displayName, setDisplayName] = useState(defaults.displayName)
  const [schedule, setSchedule] = useState("")
  const [bio, setBio] = useState("")
  const [previewMode, setPreviewMode] = useState<"live" | "offline">("live")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const previewHandle = handle.trim().replace(/^@+/, "").toLowerCase() || "yourname"
  const previewName = displayName.trim() || "Your Name"
  const previewSchedule = schedule.trim() || "Between Sessions"
  const previewBio = bio.trim() || "Story-first 5e tables, newcomers welcome."
  const initials = hostInitials(previewName)

  const submit = async () => {
    setSaving(true)
    setError(null)
    const err = await props.onSave({
      handle,
      displayName,
      schedule: schedule.trim() || undefined,
      bio: bio.trim() || undefined,
      heroPolicy: "Custom or pre-gen",
      voicePolicy: "Optional",
    })
    setSaving(false)
    if (err) setError(err)
  }

  return (
    <div className="absolute inset-0 z-20 grid place-items-center bg-black/80 p-4 backdrop-blur-xs">
      <div className="relative max-h-[94%] w-[min(56rem,95vw)] overflow-y-auto rounded-2xl border border-accent-300/35 bg-[#0b0b10] text-left shadow-[0_0_0_5px_rgba(0,0,0,0.82),0_26px_70px_rgba(0,0,0,0.95)]">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 stage-grain opacity-40" />
        <div className="relative grid grid-cols-1 lg:grid-cols-[1.05fr_0.95fr]">
          {/* Left: Form */}
          <div className="flex flex-col gap-4 p-6 sm:p-7">
            <div>
              <div className={siteLabel}>First Time Hosting</div>
              <Heading variant="h2" className="mt-1 text-2xl leading-tight" style={textShadow}>
                Claim Your Permanent Host Link
              </Heading>
              <p className="mt-2 font-sans text-xs leading-relaxed text-white/80">
                Instead of sending a new invite URL every game, share one address —{" "}
                <span className="font-mono text-accent-200">d20adventures.com/@{previewHandle}</span> — that works whether your table is open or between sessions.
              </p>
            </div>

            <div className="space-y-3 rounded-xl border border-white/10 bg-black/45 p-4 font-sans">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="first-host-handle" className="text-xs text-white/80">
                    Handle
                  </Label>
                  <div className="flex items-center rounded-md border border-white/15 bg-black/50 px-2.5 focus-within:border-accent-300/65">
                    <span className="font-mono text-xs text-accent-300">@</span>
                    <Input
                      id="first-host-handle"
                      plain
                      autoFocus
                      value={handle}
                      onChange={(e) => setHandle(e.target.value)}
                      placeholder="yourname"
                      className="h-9 w-full bg-transparent pl-1 font-mono text-xs text-white outline-none"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="first-host-name" className="text-xs text-white/80">
                    Display Name
                  </Label>
                  <Input
                    id="first-host-name"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="How players know you"
                    className="h-9 text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label htmlFor="first-host-schedule" className="text-xs text-white/80">
                  Usual Time <span className="text-white/45">(optional)</span>
                </Label>
                <Input
                  id="first-host-schedule"
                  value={schedule}
                  onChange={(e) => setSchedule(e.target.value)}
                  placeholder="Fridays · 8 PM CT"
                  className="h-9 text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="first-host-bio" className="text-xs text-white/80">
                  About Your Table <span className="text-white/45">(optional)</span>
                </Label>
                <Textarea
                  id="first-host-bio"
                  rows={2}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Story-first 5e tables, newcomers welcome."
                  className="text-xs"
                />
              </div>
            </div>

            {error && <p className="font-sans text-xs text-roll-failure">{error}</p>}

            <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1">
              <Button variant="ghost" size="sm" type="button" disabled={saving} onClick={props.onSkip}>
                Skip for now
              </Button>
              <Button
                size="sm"
                type="button"
                loading={saving}
                loadingLabel="Claiming…"
                disabled={saving || !handle.trim() || !displayName.trim()}
                onClick={() => void submit()}
              >
                Claim My Host Link
              </Button>
            </div>
          </div>

          {/* Right: Live Mini Playbill Preview */}
          <aside
            className="flex flex-col gap-3.5 border-t border-accent-300/15 bg-[#110e0b] p-6 lg:border-t-0 lg:border-l"
            style={{ backgroundImage: "radial-gradient(ellipse 80% 70% at 50% 0, rgba(252,211,77,0.08), transparent 65%)" }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className={siteLabel}>What Players See</span>
              <div className="inline-flex rounded-full border border-white/15 bg-black/50 p-0.5" role="group" aria-label="Preview state">
                {(["live", "offline"] as const).map((mode) => (
                  <Button
                    key={mode}
                    variant="plain"
                    type="button"
                    aria-pressed={previewMode === mode}
                    onClick={() => setPreviewMode(mode)}
                    className={cn(
                      "rounded-full px-2.5 py-1 font-mono text-4xs uppercase tracking-label transition-colors",
                      previewMode === mode ? "bg-accent-300 font-bold text-[#15110d]" : "text-white/60 hover:text-white"
                    )}
                  >
                    {mode}
                  </Button>
                ))}
              </div>
            </div>

            <div className="overflow-hidden rounded-lg border border-white/15 bg-[#0b0a09] shadow-[0_16px_36px_rgba(0,0,0,0.7)]">
              <div className="flex items-center gap-1.5 border-b border-white/10 bg-[#14110e] px-3 py-2">
                <span className="h-1.5 w-1.5 rounded-full bg-white/20" />
                <span className="h-1.5 w-1.5 rounded-full bg-white/20" />
                <span className="h-1.5 w-1.5 rounded-full bg-white/20" />
                <span className="ml-1.5 truncate font-mono text-4xs text-accent-200">
                  d20adventures.com/@{previewHandle}
                </span>
              </div>

              <div className="grid grid-cols-[120px_minmax(0,1fr)] items-start gap-3 p-3.5">
                <div className="rounded-[4px] border border-accent-300/20 bg-[#13100d] p-2.5">
                  <div className="grid h-7 w-7 place-items-center rounded-full border border-accent-300/70 bg-[#241d15] font-display text-4xs font-bold text-accent-200">
                    {initials}
                  </div>
                  <div className="mt-1.5 truncate font-display text-xs font-semibold leading-tight text-white">
                    {previewName}
                  </div>
                  <div className="truncate font-mono text-4xs text-accent-200">@{previewHandle}</div>
                  {previewMode === "live" ? (
                    <div className="mt-2 rounded-[3px] border border-roll-success/45 bg-roll-success/15 px-1.5 py-0.5 font-mono text-4xs uppercase tracking-wide text-roll-success">
                      ● Live Now
                    </div>
                  ) : (
                    <div className="mt-2 rounded-[3px] border border-white/15 bg-white/5 px-1.5 py-0.5 font-mono text-4xs uppercase tracking-wide text-white/55">
                      Offline
                    </div>
                  )}
                  <p className="mt-2 line-clamp-3 font-serif text-4xs leading-snug text-white/75">{previewBio}</p>
                  <div className="mt-2 truncate border-t border-white/10 pt-1.5 font-sans text-4xs text-white/55">
                    {previewSchedule}
                  </div>
                </div>

                {previewMode === "live" ? (
                  <div className="overflow-hidden rounded-[4px] border border-accent-300/30 bg-[#13100d]">
                    <div
                      className="h-16 w-full"
                      style={{
                        background:
                          "radial-gradient(ellipse 80% 90% at 50% 25%, rgba(252,211,77,0.22), rgba(19,16,13,0.95) 75%), linear-gradient(135deg, #2b2116, #0d0a08)",
                      }}
                    />
                    <div className="p-2.5">
                      <div className="font-mono text-4xs uppercase tracking-label text-accent-300">Now Hosting</div>
                      <div className="mt-0.5 truncate font-display text-xs font-semibold text-accent-200">
                        {props.adventureTitle}
                      </div>
                      <div className="mt-0.5 font-serif text-4xs text-white/70">
                        {props.openSeatCount > 0
                          ? `Table open · ${props.openSeatCount} open ${props.openSeatCount === 1 ? "seat" : "seats"}`
                          : "Table open"}
                      </div>
                      <span className="mt-2 inline-block rounded-[3px] bg-action-600 px-2.5 py-1 font-display text-4xs uppercase tracking-wide text-white">
                        Take a Seat
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-[4px] border border-white/15 bg-gradient-to-br from-[#17130f] to-[#100d0b] p-3">
                    <div className="font-mono text-4xs uppercase tracking-label text-accent-300">
                      {schedule.trim() ? "Next Scheduled Table" : "Between Sessions"}
                    </div>
                    <div className="mt-1 font-display text-xs font-semibold text-white">{previewSchedule}</div>
                    <p className="mt-1 font-serif text-4xs leading-relaxed text-white/70">
                      Bookmark this link to join when the next table opens, or play the solo demo while you wait.
                    </p>
                    <span className="mt-2 inline-block rounded-[3px] bg-action-600 px-2.5 py-1 font-display text-4xs uppercase tracking-wide text-white">
                      Play Solo Demo
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="mt-auto space-y-1.5 font-sans text-xs text-white/65">
              <div>
                <span className="font-semibold text-accent-200">When live:</span> Guests land straight at your open table to claim a seat.
              </div>
              <div>
                <span className="font-semibold text-accent-200">When offline:</span> Acts as your host landing page with your schedule &amp; past games.
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  )
}

// A hosted game before it starts: recessed session wells for invites, the table (with seat pips and approval requests),
// and table chat, above a readiness strip and Home / Start.
export function HostedLobby(props: {
  summary: HostedSummary
  // The table chat, where the website carries it.
  chat?: { from: string; text: string }[]
  onChat: (text: string) => Promise<boolean>
  busy: boolean
  jobs?: HostedJob[]
  capabilities?: HostFigureCapabilities | null
  localFigures?: LocalFigureOption[]
  accountLabel?: string
  onSaveHostProfile?: (input: HostProfileInput) => Promise<string | null>
  onAnswer: (userId: string, approve: boolean, note?: string, characterId?: string) => void
  onSheet: ReadSheet
  onRemove: (userId: string, note?: string) => void
  onAssignFigure?: (args: AssignFigureArgs) => void
  onQueueFigure?: (args: QueueFigureArgs) => void
  onSetFigurePolicy?: (policy: FigurePolicy) => void
  onSetPortraitPolicy?: (policy: PortraitPolicy) => void
  onSetPortraitRepaints?: (repaints: number) => void
  onSaveFalKey?: (key: string) => Promise<void>
  // Where guests choose first, the heroes nobody chose that go to AI. The rest are the host's.
  onStart: (ais?: string[]) => void
  onHome: () => void
  // Host-only Game Master picker and Settings shortcut.
  gameMaster?: ReactNode
  // Dev builds only: lets the host switch between localhost and d20adventures.com from the lobby.
  devSite?: {
    otherLabel: string
    onSwitch: () => void
  }
}) {
  const seats = props.summary.seats ?? []
  const requests = props.summary.requests ?? []
  const guests = props.summary.guests ?? []
  const hostSeats = props.summary.hostSeats ?? []
  const figurePolicy: FigurePolicy = props.summary.figurePolicy ?? DEFAULT_FIGURE_POLICY
  const portraitPolicy: PortraitPolicy = props.summary.portraitPolicy ?? DEFAULT_PORTRAIT_POLICY
  const portraitRepaints = props.summary.portraitRepaints ?? DEFAULT_PORTRAIT_REPAINTS
  // The heroes nobody has chosen, where guests choose first. Guests take all but the last, which is the host's.
  const left = props.summary.left ?? []
  const hostHeroes = hostSeats.length
    ? []
    : props.summary.party.slice(0, props.summary.party.length - guests.reduce((n, g) => n + (g.heroes ?? 1), 0))
  // Who plays each hero nobody chose, by id, as the host sets it. Unset, the first is the host's and the rest AI.
  const [plays, setPlays] = useState<Record<string, "you" | "ai">>({})
  // On first host (no @handle claimed yet), interrupt once with the setup modal unless skipped.
  const [skippedHandleSetup, setSkippedHandleSetup] = useState(false)
  const [manualHandleSetup, setManualHandleSetup] = useState(false)
  const showHandleModal = Boolean(props.onSaveHostProfile && !props.summary.hostUrl && (!skippedHandleSetup || manualHandleSetup))
  const unchosen = props.summary.unchosen
  const playsOf = (id: string) => plays[id] ?? (unchosen?.[0]?.id === id ? "you" : "ai")
  const ais = unchosen?.filter((h) => playsOf(h.id) === "ai").map((h) => h.id)
  const nobody = Boolean(unchosen?.length && ais?.length === unchosen.length && guests.length === 0)
  // Why Start waits, shown in the readiness bar above it.
  const waitsFor = nobody ? "Someone must play a hero." : props.summary.watching && guests.length === 0 ? "Waiting for a guest to join." : null
  // Links, requests and people at the table come in one after another, and one taken or gone is seen to go.
  const seatRows = useLeaving(seats, (seat) => seat.id)
  const requestRows = useLeaving(requests, (r) => `${r.userId}:${r.characterId ?? r.name}`)
  const unchosenRows = useLeaving(unchosen ?? [], (h) => h.id)
  const hostSeatRows = useLeaving(hostSeats, (s) => s.characterId, { from: unchosen?.length ?? 0 })
  const hostRows = useLeaving(hostHeroes, (name) => name, { from: (unchosen?.length ?? 0) + hostSeats.length })
  const guestRows = useLeaving(guests, (guest) => guest.userId, { from: (unchosen?.length ?? 0) + hostSeats.length + hostHeroes.length })

  const seatedCount = props.summary.party.length + (unchosen?.length ? unchosen.length : left.length ? 1 : 0)
  const openCount = seats.length + props.summary.open + (unchosen?.length ? 0 : Math.max(0, left.length - 1))
  const totalSeats = seatedCount + openCount
  const hasInvite = seatRows.length > 0 || left.length > 1 || props.summary.open > 0 || !props.summary.held
  const localInvite =
    isLocalSiteUrl(props.summary.invite) || isLocalSiteUrl(props.summary.openInvite) || seats.some((s) => isLocalSiteUrl(s.invite))
  const inviteHeading = props.summary.open > 0
    ? `Invite · ${props.summary.flex ? "Open invite" : "Any hero"}`
    : left.length > 1
      ? `Invite · Guest's choice · ${left.length - 1} open`
      : seatRows.length > 0
        ? "Invite · Held seats"
        : "Invite link"
  const inviteMeta = props.summary.open > 0 ? (props.summary.approval ? "You approve" : "Auto-approve") : null
  const tableEmpty = seatedCount === 0 && requests.length === 0 && left.length === 0

  return (
    <div className="absolute inset-0 z-panel grid place-items-center bg-black/70 font-serif text-white">
      <section className="relative flex max-h-[94%] w-[min(37.5rem,94vw)] flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0b0b10] text-left shadow-[0_0_0_5px_rgba(0,0,0,0.78),0_26px_70px_rgba(0,0,0,0.9)]">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 stage-grain opacity-40" />
        <div className="relative space-y-4 overflow-y-auto p-6 sm:p-7">
          <div>
            <div className={siteLabel}>Hosting</div>
            <Heading variant="h1" className="mt-1 text-3xl sm:text-3xl" style={textShadow}>
              {props.summary.title}
            </Heading>
          </div>

          {props.gameMaster && <div className={wellClass}>{props.gameMaster}</div>}

          {hasInvite && (
            <div className={wellClass}>
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className={siteLabel}>{inviteHeading}</div>
                {inviteMeta && <span className="font-sans text-2xs text-white/55">{inviteMeta}</span>}
              </div>
              <div className="space-y-2">
                {props.summary.hostUrl ? (
                  <InviteLink
                    label="Your permanent host page link"
                    url={props.summary.hostUrl}
                    tag={props.summary.hostHandle ? `@${props.summary.hostHandle}` : "Host"}
                  />
                ) : (
                  props.onSaveHostProfile && (
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-dashed border-accent-300/35 bg-accent-300/[0.06] px-3 py-2 font-sans text-xs text-accent-100">
                      <span>Want a short permanent link like <span className="font-mono text-accent-200">d20adventures.com/@you</span>?</span>
                      <Button variant="outline" size="xs" type="button" onClick={() => setManualHandleSetup(true)}>
                        Claim @handle
                      </Button>
                    </div>
                  )
                )}
                <Presence show={props.summary.open > 0}>
                  <InviteLink label="Invite link for any hero" url={props.summary.openInvite} />
                </Presence>
                <Presence show={left.length > 1}>
                  <InviteLink label="Invite link for a guest's choice of hero" url={props.summary.invite} />
                </Presence>
                {seatRows.map(({ key, item: seat, motion }) => (
                  <div key={key} {...motion}>
                    <InviteLink label={`Invite link for ${seat.name}`} url={seat.invite} tag={seat.name} />
                  </div>
                ))}
                {!props.summary.held && <InviteLink label="Invite link" url={props.summary.invite} />}
              </div>
              {(localInvite || props.devSite) && (
                <div
                  className={cn(
                    "mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 font-sans text-xs",
                    localInvite
                      ? "border-accent-400/30 bg-accent-400/10 text-accent-200"
                      : "border-white/15 bg-white/[0.04] text-white/75"
                  )}
                >
                  <span>
                    {localInvite
                      ? "Local dev server — invite links only work on this computer."
                      : "Live site (d20adventures.com) — friends can join, local web edits will not appear here."}
                  </span>
                  {props.devSite && (
                    <Button variant="outline" size="xs" type="button" disabled={props.busy} onClick={props.devSite.onSwitch}>
                      Switch to {props.devSite.otherLabel}
                    </Button>
                  )}
                </div>
              )}
            </div>
          )}

          {props.onSetFigurePolicy && (
            <div className={wellClass}>
              <div className={cn(siteLabel, "mb-3")}>Player Character Art</div>
              <CharacterArtPicker
                portrait={portraitPolicy}
                repaints={portraitRepaints}
                figure={figurePolicy}
                capabilities={props.capabilities}
                disabled={props.busy}
                onPortrait={(policy) => props.onSetPortraitPolicy?.(policy)}
                onRepaints={(n) => props.onSetPortraitRepaints?.(n)}
                onFigure={props.onSetFigurePolicy}
                onSaveFalKey={props.onSaveFalKey}
              />
            </div>
          )}

          <div className={wellClass}>
            <div className="mb-2.5 flex items-center justify-between gap-3">
              <div className={siteLabel}>
                At the table · {totalSeats > 0 ? `${seatedCount}/${totalSeats}` : seatedCount}
              </div>
              <div className="flex items-center gap-2.5">
                {props.summary.watching && <span className="font-sans text-2xs text-white/55">You watch</span>}
                <SeatPips seated={seatedCount} pending={requests.length} total={totalSeats} />
              </div>
            </div>
            <ul className="space-y-2">
              {requestRows.map(({ key, item: r, motion }) => (
                <Request
                  key={key}
                  request={r}
                  busy={props.busy}
                  motion={motion}
                  onAnswer={(approve, note) => props.onAnswer(r.userId, approve, note, r.characterId)}
                  onSheet={props.onSheet}
                />
              ))}
              {unchosen?.length
                ? unchosenRows.map(({ key, item: h, motion }) => (
                    <li key={key} {...motion} className={cn(rowClass, "flex items-center gap-2.5", motion.className)}>
                      <span className={cn("min-w-0 flex-1 truncate font-display text-base", playsOf(h.id) === "ai" && "text-white/60")}>{h.name}</span>
                      <fieldset className="flex" aria-label={`Who plays ${h.name}`}>
                        <Option size="xs" active={playsOf(h.id) === "you"} aria-pressed={playsOf(h.id) === "you"} className="rounded-r-none" onClick={() => setPlays((p) => ({ ...p, [h.id]: "you" }))}>
                          You
                        </Option>
                        <Option size="xs" active={playsOf(h.id) === "ai"} aria-pressed={playsOf(h.id) === "ai"} className="-ml-0.5 rounded-l-none" onClick={() => setPlays((p) => ({ ...p, [h.id]: "ai" }))}>
                          AI
                        </Option>
                      </fieldset>
                    </li>
                  ))
                : left.length > 0 && (
                    <li className={cn(rowClass, "font-display text-base", left.length > 1 && "text-white/60")}>
                      {left.length > 1 ? "You play the hero left" : left[0]}
                    </li>
                  )}
              {hostSeatRows.map(({ key, item: seat, motion }) => (
                <HostHeroRow
                  key={key}
                  seat={seat}
                  busy={props.busy}
                  motion={motion}
                  jobs={props.jobs}
                  capabilities={props.capabilities}
                  localFigures={props.localFigures}
                  onAssignFigure={props.onAssignFigure}
                  onQueueFigure={props.onQueueFigure}
                />
              ))}
              {hostRows.map(({ key, item: name, motion }) => (
                <li key={key} {...motion} className={cn(rowClass, "flex items-center justify-between gap-2.5", motion.className)}>
                  <span className="min-w-0 truncate font-display text-base">{name}</span>
                  <span className="shrink-0 rounded-full border border-accent-300/25 bg-accent-300/10 px-2.5 py-0.5 font-sans text-3xs font-medium text-accent-200">Host</span>
                </li>
              ))}
              {guestRows.map(({ key, item: guest, motion }) => (
                <Guest
                  key={key}
                  guest={guest}
                  busy={props.busy}
                  motion={motion}
                  jobs={props.jobs}
                  capabilities={props.capabilities}
                  localFigures={props.localFigures}
                  onSheet={props.onSheet}
                  onRemove={(note) => props.onRemove(guest.userId, note)}
                  onAssignFigure={props.onAssignFigure}
                  onQueueFigure={props.onQueueFigure}
                />
              ))}
              {tableEmpty && (
                <li className="flex items-center gap-2.5 rounded-lg border border-dashed border-white/15 bg-white/[0.015] px-3 py-2.5 font-sans text-xs text-white/45">
                  <span aria-hidden="true">◇</span>
                  <span>No heroes seated yet — share your invite link to open the road.</span>
                </li>
              )}
            </ul>
          </div>

          {props.chat && <TableChat chat={props.chat} onSend={props.onChat} />}

          <div
            className={cn(
              "flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 font-sans text-xs",
              waitsFor ? "border-white/10 bg-white/[0.04] text-white/75" : "border-roll-success/30 bg-roll-success/10 text-[#d9ebb9]"
            )}
          >
            <span className="inline-flex items-center gap-2">
              <span
                aria-hidden="true"
                className={cn(
                  "size-2 shrink-0 rounded-full",
                  waitsFor ? "bg-accent-400 shadow-[0_0_0_3px_rgba(251,191,36,0.2)]" : "bg-roll-success shadow-[0_0_0_3px_rgba(183,211,138,0.18)]"
                )}
              />
              <span>{waitsFor ?? "All clear — ready to begin."}</span>
            </span>
            {totalSeats > 0 && (
              <span className="shrink-0 font-mono text-3xs tracking-label opacity-75">
                {seatedCount}/{totalSeats} SEATED
              </span>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 pt-0.5">
            <Button variant="caps" onClick={props.onHome}>
              Home
            </Button>
            <Button
              variant="epic"
              size="default"
              className="scale-100 hover:scale-[1.02]"
              disabled={props.busy || Boolean(waitsFor)}
              onClick={() => props.onStart(ais)}
            >
              Start Adventure
            </Button>
          </div>
        </div>
      </section>
      {showHandleModal && props.onSaveHostProfile && (
        <FirstHostHandleModal
          accountLabel={props.accountLabel}
          adventureTitle={props.summary.title}
          openSeatCount={openCount}
          onSave={async (input) => {
            const err = await props.onSaveHostProfile!(input)
            if (!err) setManualHandleSetup(false)
            return err
          }}
          onSkip={() => {
            setSkippedHandleSetup(true)
            setManualHandleSetup(false)
          }}
        />
      )}
    </div>
  )
}
