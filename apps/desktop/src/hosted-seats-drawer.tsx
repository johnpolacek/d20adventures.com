import type { SeatController } from "@d20/gm-core/host/seating"
import { Button, buttonClassName, Option } from "@d20/ui/button"
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@d20/ui/collapsible"
import { Drawer, DrawerClose, DrawerContent, DrawerDescription, DrawerTitle, DrawerTrigger } from "@d20/ui/drawer"
import { Input } from "@d20/ui/input"
import { Presence, Swap } from "@d20/ui/presence"
import { siteLabel } from "@d20/ui/site"
import { Pill } from "@d20/ui/stage/hud"
import { useState } from "react"
import { cn } from "@/lib/utils"
import type { GuestHero, GuestSeat, HostedSummary } from "../../../lib/host/server"

const wellClass = "rounded-xl border border-white/10 bg-black/45 p-4 shadow-[inset_0_2px_8px_rgba(0,0,0,0.5)]"
const barClass = "flex items-center gap-2 rounded-lg border border-white/15 bg-black/45 py-1 pr-1 pl-3 transition-colors focus-within:border-primary-400/70"
const rowClass = "rounded-lg border border-white/10 bg-white/[0.035] px-3 py-2.5"

type ReadSheet = (userId: string, characterId?: string) => Promise<GuestHero | null>
type SeatRequest = NonNullable<HostedSummary["requests"]>[number]

type TableSeatItem = {
  characterId: string
  heroId: string
  name: string
  race?: string
  archetype?: string
  controller: SeatController
  controllerLabel: string
  previousUserId?: string
}

function CopyLinkBar({ label, url }: { label: string; url: string }) {
  const [copied, setCopied] = useState(false)
  const copy = () =>
    void navigator.clipboard.writeText(url).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    })
  return (
    <div className={barClass}>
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

function RequestRow({
  request,
  busy,
  onAnswer,
  onSheet,
}: {
  request: SeatRequest
  busy: boolean
  onAnswer: (approve: boolean, note?: string) => void
  onSheet: ReadSheet
}) {
  const [hero, setHero] = useState<GuestHero | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [reading, setReading] = useState(false)
  const [rejectNote, setRejectNote] = useState<string | null>(null)

  const toggleSheet = async (next: boolean) => {
    if (!next) return setSheetOpen(false)
    setSheetOpen(true)
    if (hero) return
    setReading(true)
    setHero(await onSheet(request.userId, request.characterId).catch(() => null))
    setReading(false)
  }

  const isClaim = request.kind === "claim"

  return (
    <Collapsible
      render={<li className="rounded-lg border border-accent-300/30 bg-accent-300/[0.06] px-3 py-2.5" />}
      open={sheetOpen && Boolean(hero)}
      onOpenChange={(next) => void toggleSheet(next)}
    >
      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate font-display text-base text-accent-200">{request.name}</span>
            <span className="shrink-0 font-mono text-4xs uppercase tracking-label text-accent-300">
              {isClaim ? "Claim AI Seat" : "Join Request"}
            </span>
          </div>
          <div className="truncate font-sans text-2xs text-white/60">
            {[request.race, request.archetype].filter(Boolean).join(" ")} · {request.player}
          </div>
        </div>
        <Presence show={rejectNote === null} motion="fade" initial={false} className="flex shrink-0 items-center gap-1.5">
          {!isClaim && (
            <CollapsibleTrigger className={buttonClassName("outline", "xs")} disabled={reading}>
              Sheet
            </CollapsibleTrigger>
          )}
          <Button variant="outline" size="xs" disabled={busy} onClick={() => setRejectNote("")}>
            Reject
          </Button>
          <Button variant="primary" size="xs" disabled={busy} onClick={() => onAnswer(true)}>
            Approve
          </Button>
        </Presence>
      </div>
      <Presence show={rejectNote !== null} motion="drop" asChild>
        {rejectNote !== null && (
          <form
            className="mt-2.5 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              onAnswer(false, rejectNote.trim() || undefined)
              setRejectNote(null)
            }}
          >
            <Input
              value={rejectNote}
              maxLength={300}
              onChange={(e) => setRejectNote(e.target.value)}
              placeholder="Optional note for the guest"
              aria-label={`Note for ${request.player}`}
              className="h-8 flex-1 text-xs"
            />
            <Button variant="outline" size="xs" onClick={() => setRejectNote(null)}>
              Cancel
            </Button>
            <Button variant="destructive" size="xs" type="submit" disabled={busy}>
              Reject
            </Button>
          </form>
        )}
      </Presence>
      <CollapsiblePanel>
        {hero && (
          <div className="mt-2.5 space-y-1.5 border-t border-white/10 pt-2.5 font-sans text-xs text-white/75">
            {hero.appearance && <p>{hero.appearance}</p>}
            {hero.background && <p className="text-white/60">{hero.background}</p>}
          </div>
        )}
      </CollapsiblePanel>
    </Collapsible>
  )
}

/**
 * Host seat-management drawer shown during active hosted play:
 * lets the host reassign any seat between Host, active Guests, and AI, hand a disconnected
 * player's hero straight to AI, share the drop-in invite link, and approve mid-game join requests.
 */
export function HostedSeatsDrawer(props: {
  summary: HostedSummary
  busy: boolean
  onReassignSeat: (characterId: string, target: SeatController) => void
  onPassSeatToAi: (characterId: string) => void
  onAnswer: (userId: string, approve: boolean, note?: string, characterId?: string) => void
  onSheet: ReadSheet
}) {
  const [open, setOpen] = useState(false)
  const requests = props.summary.requests ?? []
  const guests = props.summary.guests ?? []
  const hostSeats = props.summary.hostSeats ?? []

  // Build unified party seat list from host-owned (human + AI) seats and guest-controlled seats.
  const seats: TableSeatItem[] = [
    ...hostSeats.map((s: GuestSeat & { userId: string }): TableSeatItem => ({
      characterId: s.characterId,
      heroId: s.heroId,
      name: s.name,
      race: s.race,
      archetype: s.archetype,
      controller: s.ai ? { kind: "ai" } : { kind: "host" },
      controllerLabel: s.ai ? (s.previousUserId ? "AI · Reclaimable" : "AI") : "Host",
      previousUserId: s.previousUserId,
    })),
    ...guests.flatMap((g) =>
      g.seats.map((s): TableSeatItem => ({
        characterId: s.characterId,
        heroId: s.heroId,
        name: s.name,
        race: s.race,
        archetype: s.archetype,
        controller: { kind: "guest", userId: g.userId },
        controllerLabel: "Guest",
      }))
    ),
  ]

  // Active guests available as reassignment targets.
  const guestTargets = guests.map((g) => ({ userId: g.userId, label: g.name }))
  const dropInUrl = props.summary.open > 0 ? props.summary.openInvite : props.summary.invite

  return (
    <Drawer open={open} onOpenChange={setOpen} side="right">
      <DrawerTrigger
        render={
          <Pill className={cn("gap-1.5", requests.length > 0 && "border-accent-300/70 text-accent-200")}>
            <span>Seats</span>
            {requests.length > 0 && (
              <span className="inline-flex size-4 items-center justify-center rounded-full bg-accent-300 font-mono text-4xs font-semibold text-black">
                {requests.length}
              </span>
            )}
          </Pill>
        }
      />
      <DrawerContent className="w-[min(27rem,94vw)] border-l border-white/15 bg-[#0b0b10] p-0 font-serif text-white">
        <div className="flex items-start justify-between gap-3 border-b border-white/10 px-5 py-4">
          <div>
            <div className={siteLabel}>Hosted Table</div>
            <DrawerTitle className="mt-0.5 font-display text-xl text-white">Manage Seats</DrawerTitle>
            <DrawerDescription className="mt-1 font-sans text-xs text-white/60">
              Transfer any hero between Host, Guest, or AI without losing HP, gear, or turn progress.
            </DrawerDescription>
          </div>
          <DrawerClose render={<Button variant="outline" size="xs">Close</Button>} />
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {requests.length > 0 && (
            <section className={wellClass}>
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <div className={siteLabel}>Pending Requests</div>
                <span className="font-mono text-4xs uppercase tracking-label text-accent-300">
                  {requests.length} waiting
                </span>
              </div>
              <ul className="space-y-2">
                {requests.map((r) => (
                  <RequestRow
                    key={`${r.userId}:${r.characterId}:${r.kind ?? "open"}`}
                    request={r}
                    busy={props.busy}
                    onAnswer={(approve, note) => props.onAnswer(r.userId, approve, note, r.characterId)}
                    onSheet={props.onSheet}
                  />
                ))}
              </ul>
            </section>
          )}

          <section className={wellClass}>
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <div className={siteLabel}>Party Seats · {seats.length}</div>
              {props.summary.open > 0 && (
                <span className="font-sans text-2xs text-white/55">
                  {props.summary.open} open {props.summary.open === 1 ? "slot" : "slots"}
                </span>
              )}
            </div>
            <ul className="space-y-2.5">
              {seats.map((seat) => {
                const isHost = seat.controller.kind === "host"
                const isAi = seat.controller.kind === "ai"
                const currentGuestId = seat.controller.kind === "guest" ? seat.controller.userId : null
                const previousOutside =
                  seat.previousUserId && !guestTargets.some((g) => g.userId === seat.previousUserId)
                    ? seat.previousUserId
                    : null

                return (
                  <li key={seat.characterId} className={cn(rowClass, "space-y-2")}>
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate font-display text-base text-white">{seat.name}</div>
                        {(seat.race || seat.archetype) && (
                          <div className="truncate font-sans text-2xs text-white/55">
                            {[seat.race, seat.archetype].filter(Boolean).join(" ")}
                          </div>
                        )}
                      </div>
                      <span
                        className={cn(
                          "shrink-0 rounded-full border px-2.5 py-0.5 font-sans text-3xs font-medium",
                          isAi
                            ? "border-sky-400/30 bg-sky-400/10 text-sky-200"
                            : isHost
                              ? "border-accent-300/30 bg-accent-300/10 text-accent-200"
                              : "border-primary-300/35 bg-primary-400/15 text-primary-100"
                        )}
                      >
                        {seat.controllerLabel}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <fieldset className="flex" aria-label={`Who plays ${seat.name}`}>
                        <Option
                          size="xs"
                          active={isHost}
                          aria-pressed={isHost}
                          disabled={props.busy || isHost}
                          className="rounded-r-none"
                          onClick={() => props.onReassignSeat(seat.characterId, { kind: "host" })}
                        >
                          Host
                        </Option>
                        <Option
                          size="xs"
                          active={isAi}
                          aria-pressed={isAi}
                          disabled={props.busy || isAi}
                          className="-ml-0.5 rounded-l-none"
                          onClick={() => props.onPassSeatToAi(seat.characterId)}
                        >
                          AI
                        </Option>
                      </fieldset>

                      {guestTargets.map((g) => {
                        const active = currentGuestId === g.userId
                        return (
                          <Option
                            key={g.userId}
                            size="xs"
                            active={active}
                            aria-pressed={active}
                            disabled={props.busy || active}
                            onClick={() => props.onReassignSeat(seat.characterId, { kind: "guest", userId: g.userId })}
                          >
                            {g.label}
                          </Option>
                        )
                      })}

                      {previousOutside && (
                        <Button
                          variant="outline"
                          size="xs"
                          disabled={props.busy}
                          onClick={() => props.onReassignSeat(seat.characterId, { kind: "guest", userId: previousOutside })}
                        >
                          Return to guest
                        </Button>
                      )}

                      {currentGuestId && (
                        <Button
                          variant="outline"
                          size="xs"
                          disabled={props.busy}
                          className="ml-auto border-sky-400/35 text-sky-200 hover:bg-sky-400/10"
                          onClick={() => props.onPassSeatToAi(seat.characterId)}
                        >
                          Hand to AI
                        </Button>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          </section>

          <section className={wellClass}>
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className={siteLabel}>Drop-In Invite Link</div>
              <span className="font-sans text-2xs text-white/50">
                {props.summary.approval ? "Host approves" : "Auto-join"}
              </span>
            </div>
            <p className="mb-2.5 font-sans text-xs text-white/60">
              Share this link so friends can claim an AI-held seat or join mid-adventure.
            </p>
            <CopyLinkBar label="Mid-game invite link" url={dropInUrl} />
          </section>
        </div>
      </DrawerContent>
    </Drawer>
  )
}
