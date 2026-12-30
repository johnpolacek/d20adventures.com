"use client"

import { Heading } from "@d20/ui/typography/heading"
import { Button } from "@d20/ui/button"
import { hostWatches, type SeatedAdventure } from "@d20/gm-core/host/seating"
import { hostSeenOnline } from "@d20/gm-core/host/table"
import { useQuery } from "convex/react"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { leaveHostedSeatAction, queueHostedAction, sendHostedChat } from "@/app/_actions/hosted"
import { hostedArt, hostedSave, hostedWork, myHeroIds, useHostedAsk, useHostedSuggest } from "@/apps/desktop/src/hosted"
import { useScenes } from "@/apps/desktop/src/stage-data"
import { StagePlay } from "@/apps/desktop/src/stage-play"
import { Presence } from "@d20/ui/presence"
import { holdNarratorEngine, setHostVoice } from "@d20/ui/sound/narrator"
import { hostedNarrator } from "@d20/ui/sound/narrator-hosted"
import { eyebrow, Pill, panel } from "@d20/ui/stage/hud"
import type { ChatLine } from "@d20/ui/stage/journal"
import { RotatePrompt, requestLandscape, usePhonePortrait } from "@d20/ui/stage/rotate-gate"
import { api } from "@/convex/_generated/api"
import type { Id } from "@/convex/_generated/dataModel"
import { useJournal } from "@/lib/context/use-journal"
import { useWatch } from "@/lib/context/use-watch"
import { useWholeTable } from "@/lib/context/use-whole-table"
import { sendFeedback } from "@/lib/feedback/client"
import type { HazardRuntimeState } from "@d20/gm-core/sheet/hazards-state"
import { FloorPlanOverlay } from "@/components/floorplan/floor-plan-panel"
import { useLiveFloor } from "@/components/floorplan/use-live-floor"
import { type FloorToken, floorFromView } from "@/components/floorplan/view"
import { cn } from "@/lib/utils"

// The narrator is the host's: their app says each sentence in the voice they chose and sends it to the website, and
// the guest plays it (narrator-hosted.ts). The guest only turns it on or off. The engine is this game's while the page
// is up, and the one before comes back when it is left, with whatever it was still fetching aborted.
function useHostsNarrator(adventureId: string, voice: string | null | undefined) {
  useEffect(() => {
    setHostVoice(voice ?? null)
    return () => setHostVoice(undefined)
  }, [voice])
  useEffect(() => holdNarratorEngine(hostedNarrator((key, relayed) => `/api/hosted/${adventureId}/voice/${key}${relayed ? "?relay=1" : ""}`)), [adventureId])
}

type State = Parameters<typeof hostedSave>[0] & { hostOnline: boolean; userId: string; chat: ChatLine[] }
type HostedMutation = { kind: "idle" } | { kind: "acting" } | { kind: "chatting" }

// Whether the host is online turns on time passing, so the page looks again this often.
const ONLINE_CHECK_MS = 10_000

/** The time now, moving on every `ms`. */
function useNow(ms: number) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), ms)
    return () => clearInterval(timer)
  }, [ms])
  return now
}

// A guest's view of a hosted game, followed live through Convex (convex/watch.ts): the table comes again each time
// the turn, the GM's work or the chat changes. Actions queue for the host's app, which runs the GM.
export function HostedPlay({ adventureId, readOnly = false }: { adventureId: string; readOnly?: boolean }) {
  const { watch, refused, renew, clockOffset } = useWatch(adventureId, true)
  const live = useQuery(api.watch.hostedTable, watch ? { watch, recent: true } : "skip")
  const presence = useQuery(api.watch.hostPresence, watch ? { watch } : "skip")
  // A chat line just sent shows at once, until the table comes again with it.
  const [sentChat, setSentChat] = useState<ChatLine[] | null>(null)
  const [mutation, setMutation] = useState<HostedMutation>({ kind: "idle" })
  const [confirmLeaveSeat, setConfirmLeaveSeat] = useState(false)
  const [leavingSeat, setLeavingSeat] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const shownFailure = useRef<string | null>(null)
  const now = useNow(ONLINE_CHECK_MS)
  const table = useWholeTable(live?.status === "ok" ? live : null, watch)
  const seenAt = presence?.status === "ok" ? presence.seenAt : (table?.adventure.host as { seenAt?: number } | undefined)?.seenAt ?? null
  const online = table ? hostSeenOnline(seenAt, now + clockOffset) : false
  const state = useMemo<State | null>(
    () =>
      table
        ? {
            adventure: table.adventure as State["adventure"],
            turn: table.turn as State["turn"],
            turns: table.turns as State["turns"],
            answers: table.answers,
            jobs: table.jobs as State["jobs"],
            chat: table.chat,
            userId: table.userId,
            hostOnline: online,
          }
        : null,
    [table, online]
  )
  const portrait = usePhonePortrait()
  useHostsNarrator(adventureId, (state?.adventure.host as { voice?: string | null } | undefined)?.voice)
  // The scenes come from the repo's stage, loaded before the stage shows.
  const scenes = useScenes("repo")
  // Phones play in landscape. Android locks it from the player's first tap, iOS keeps the rotate prompt.
  useEffect(() => {
    const lock = () => void requestLandscape()
    window.addEventListener("pointerdown", lock, { once: true })
    return () => window.removeEventListener("pointerdown", lock)
  }, [])
  useEffect(() => {
    if (live?.status === "expired") renew()
    else if (live?.status === "denied") setError("You are not at this table.")
  }, [live?.status, renew])
  useEffect(() => {
    if (refused) setError(refused === 401 ? "Sign in to join this game." : "Could not load the game.")
  }, [refused])
  useEffect(() => setSentChat(null), [table?.chat])
  // In parallel exploration only this player's own heroes' actions hold up their box.
  const mine = useMemo(() => myHeroIds(state?.turn, state?.userId), [state?.turn, state?.userId])
  const work = state ? hostedWork(state, mine) : null
  useEffect(() => {
    if (work?.failed && shownFailure.current !== work.failed.id) {
      shownFailure.current = work.failed.id
      setError(work.failed.error)
    }
  }, [work?.failed])
  const act = async (action: Parameters<typeof queueHostedAction>[0]) => {
    const immediate = action.kind === "nameParty" || action.kind === "inventory" || action.kind === "step"
    if (!immediate) setMutation({ kind: "acting" })
    setError(null)
    try {
      await queueHostedAction(action)
      return true
    } catch (e) {
      setError(e instanceof Error ? e.message : "The action was not sent.")
      return false
    } finally {
      if (!immediate) setMutation({ kind: "idle" })
    }
  }
  // A line in the table chat. The answer is the chat with the line in it, shown without waiting for the table.
  const say = async (text: string) => {
    setMutation({ kind: "chatting" })
    try {
      setSentChat(await sendHostedChat({ adventureId, text }))
      return true
    } catch (e) {
      setError(e instanceof Error ? e.message : "The message was not sent.")
      return false
    } finally {
      setMutation({ kind: "idle" })
    }
  }
  // The replies come with the table, once the host's GM has written them.
  const ask = useHostedAsk(state, (turnId, characterId, request) => queueHostedAction({ turnId, kind: "ask", characterId, request }))
  const suggest = useHostedSuggest(state, (turnId, characterId) => queueHostedAction({ turnId, kind: "suggest", characterId }))
  const onError = useCallback((message: string) => setError(message), [])
  const save = state ? hostedSave(state) : null
  const observing = Boolean(
    readOnly ||
      (state &&
        state.userId === (state.adventure.host as { userId?: string } | undefined)?.userId &&
        hostWatches(state.adventure as SeatedAdventure))
  )
  const canLeaveSeat = Boolean(
    !readOnly &&
      state &&
      save &&
      state.userId !== state.adventure.ownerId &&
      state.adventure.status !== "completed" &&
      mine.size > 0
  )
  const handleLeaveSeat = async () => {
    if (!state || leavingSeat) return
    setLeavingSeat(true)
    setError(null)
    try {
      await leaveHostedSeatAction({ adventureId })
      window.location.assign(`/settings/${state.adventure.settingId}/${state.adventure.planId}/${adventureId}`)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not hand your seat to AI.")
      setConfirmLeaveSeat(false)
      setLeavingSeat(false)
    }
  }
  const journal = useJournal(adventureId, state ? { turnId: state.turn?._id, worldState: state.adventure.worldState } : null)
  const [shownEncounterId, setShownEncounterId] = useState<string | undefined>()
  const liveFloor = useLiveFloor(null, shownEncounterId ?? save?.turns.at(-1)?.encounterId)
  // The same floor in the rules' own shape, for the Tactics Lens of a fight.
  const tacticsFloor = useMemo(() => (liveFloor ? { ...floorFromView(liveFloor), places: liveFloor.places } : null), [liveFloor])
  const liveHazards = (state?.adventure as { hazards?: Partial<HazardRuntimeState> } | undefined)?.hazards
  const nextHosted = state?.adventure.host as { nextAdventureId?: string; nextPlanTitle?: string } | undefined
  if (!scenes) return null
  return (
    <StagePlay
      save={save}
      journal={journal}
      busy={mutation.kind === "acting" || Boolean(work?.busy)}
      problem={error}
      art={state ? hostedArt(state) : {}}
      clockOffset={clockOffset}
      controls={(c) => !readOnly && (c as { userId?: string }).userId === state?.userId && (c as { controlledBy?: string }).controlledBy !== "ai"}
      observing={observing}
      watchFromStart={readOnly ? 1 : undefined}
      status={
        readOnly
          ? state
            ? state.hostOnline
              ? "Admin · Read-only · GM online"
              : "Admin · Read-only · GM offline"
            : "Admin · Read-only"
          : state
            ? work?.queuedBehind
              ? `Waiting for ${work.queuedBehind.targetLabel}…`
              : state.hostOnline
                ? "Hosted · GM online"
                : "Hosted · GM offline"
            : ""
      }
      overlay={!save || confirmLeaveSeat}
      home={{ href: readOnly ? "/admin/adventures" : "/", label: readOnly ? "Back to Admin" : "Home" }}
      actions={canLeaveSeat && <Pill onClick={() => setConfirmLeaveSeat(true)}>Leave Seat (Hand to AI)</Pill>}
      endActions={
        nextHosted?.nextAdventureId ? (
          <a href={`/play/${nextHosted.nextAdventureId}`}>
            <Pill variant="primary">Continue to {nextHosted.nextPlanTitle ?? "Next Adventure"}</Pill>
          </a>
        ) : (
          <a href={readOnly ? "/admin/adventures" : "/"}>
            <Pill>{readOnly ? "Back to Admin" : "Back to Adventures"}</Pill>
          </a>
        )
      }
      onReply={readOnly ? async () => false : (turnId, characterId, text, target) => act({ turnId: turnId as Id<"turns">, kind: "reply", characterId, text, ...(target ? { target } : {}) })}
      onSkip={readOnly ? undefined : (turnId, characterId) => act({ turnId: turnId as Id<"turns">, kind: "skip", characterId })}
      onAsk={observing ? undefined : ask}
      onSuggest={readOnly ? undefined : suggest}
      onRoll={readOnly ? async () => false : (turnId, characterId, result, second, rerolled) => act({ turnId: turnId as Id<"turns">, kind: "roll", characterId, result, second, rerolled })}
      onContinue={readOnly ? undefined : (turnId) => void act({ turnId: turnId as Id<"turns">, kind: "continue" })}
      onReact={readOnly ? undefined : (turnId, characterId, take) => act({ turnId: turnId as Id<"turns">, kind: "react", characterId, take })}
      // Kept on the website at once: it queues nothing for the host's GM, so it does not mark the table busy.
      onNameParty={readOnly ? undefined : (turnId, name) => act({ turnId: turnId as Id<"turns">, kind: "nameParty", name })}
      onStep={readOnly ? undefined : (turnId, characterId, command) => act({ turnId: turnId as Id<"turns">, kind: "step", characterId, command })}
      onInventory={readOnly ? undefined : (turnId, characterId, action) => act({ turnId: turnId as Id<"turns">, kind: "inventory", characterId, action })}
      onOrders={
        readOnly
          ? undefined
          : async (turnId, characterId, orders) => {
              try {
                await queueHostedAction({ turnId: turnId as Id<"turns">, kind: "orders", characterId, orders })
                return true
              } catch (e) {
                setError(e instanceof Error ? e.message : "The orders were not kept.")
                return false
              }
            }
      }
      // Rolled on the website at once, with no job for the host's GM.
      onHitDice={
        readOnly
          ? undefined
          : async (turnId, characterId, count) => {
              try {
                await queueHostedAction({ turnId: turnId as Id<"turns">, kind: "hitDice", characterId, ...(count === undefined ? {} : { count }) })
                return true
              } catch (e) {
                setError(e instanceof Error ? e.message : "The Hit Point Dice were not rolled.")
                return false
              }
            }
      }
      onPrepareSpells={
        readOnly
          ? undefined
          : async (turnId, characterId, spells, classId) => {
              try {
                await queueHostedAction({ turnId: turnId as Id<"turns">, kind: "prepareSpells", characterId, spells, ...(classId ? { classId } : {}) })
                return true
              } catch (e) {
                setError(e instanceof Error ? e.message : "The prepared spells were not saved.")
                return false
              }
            }
      }
      viewerUserId={state?.userId}
      votes={table?.votes}
      publicSuggestions={table?.publicSuggestions}
      hostedJobs={state?.jobs}
      onVote={
        readOnly
          ? undefined
          : async (turnId, vote) => {
              try {
                await queueHostedAction({ turnId: turnId as Id<"turns">, kind: "vote", ...vote })
                return true
              } catch (e) {
                setError(e instanceof Error ? e.message : "The vote was not saved.")
                return false
              }
            }
      }
      onClearVote={
        readOnly
          ? undefined
          : async (turnId, speakerId) => {
              try {
                await queueHostedAction({ turnId: turnId as Id<"turns">, kind: "clearVote", speakerId })
                return true
              } catch (e) {
                setError(e instanceof Error ? e.message : "The vote was not cleared.")
                return false
              }
            }
      }
      chat={sentChat ?? state?.chat}
      onChat={readOnly ? undefined : say}
      onFeedback={readOnly ? undefined : (draft) => sendFeedback({ ...draft, context: { ...draft.context, hosted: "guest", host: state?.adventure.ownerId ?? "" } })}
      onError={onError}
      onEncounterChange={setShownEncounterId}
      floor={tacticsFloor}
      renderFloorPlan={
        liveFloor
          ? ({ drift, characters, activeId, canMove, fight, onMove, onStageMove, onCastSpell, onStageSpell, onClose }) => (
              <FloorPlanOverlay
                portal={false}
                floor={liveFloor}
                drift={drift}
                characters={characters as readonly FloorToken[]}
                activeId={activeId}
                fight={fight}
                hazards={liveHazards}
                defaultMoveMode={canMove}
                onMove={canMove ? onMove : undefined}
                onStageMove={canMove ? onStageMove : undefined}
                onCastSpell={canMove ? onCastSpell : undefined}
                onStageSpell={canMove ? onStageSpell : undefined}
                onClose={onClose}
              />
            )
          : undefined
      }
    >
      <Presence show={confirmLeaveSeat} motion="fade" asChild>
        {confirmLeaveSeat && (
          <div className="absolute inset-0 z-panel grid place-items-center bg-background/75 p-4">
            <section className={cn(panel, "enter-pop w-[min(460px,92vw)] p-6 text-left")}>
              <div className={eyebrow}>Drop Out</div>
              <Heading variant="h2" className="mt-1.5 text-2xl">Leave Seat &amp; Hand to AI?</Heading>
              <p className="mt-2.5 font-sans text-sm text-white/75">
                Your hero stays in the party and is played by the AI so combat and exploration never stall. You can reclaim your seat anytime from the invite link.
              </p>
              <div className="mt-5 flex items-center justify-end gap-2.5">
                <Button variant="outline" size="sm" disabled={leavingSeat} onClick={() => setConfirmLeaveSeat(false)}>
                  Stay in Seat
                </Button>
                <Button variant="primary" size="sm" loading={leavingSeat} loadingLabel="Handing off…" onClick={() => void handleLeaveSeat()}>
                  Hand to AI
                </Button>
              </div>
            </section>
          </div>
        )}
      </Presence>
      <Presence show={Boolean(state && !save)} motion="fade" asChild>
        {state && !save && (
          <div className="absolute inset-0 z-panel grid place-items-center bg-background/70">
            <section className={cn(panel, "enter-pop w-[min(480px,92vw)] p-8 text-center")}>
              <div className={eyebrow}>{state.hostOnline ? "Waiting for the host to start" : "The host is offline"}</div>
              <Heading variant="h1" className="mt-3">{state.adventure.title}</Heading>
            </section>
          </div>
        )}
      </Presence>
      <Presence show={Boolean(state && save && !state.hostOnline)} motion="drop" asChild>
        <div className={cn(panel, "absolute left-1/2 top-28 z-alert -translate-x-1/2 px-5 py-3 text-sm")}>The host's app is offline. Actions wait until it returns.</div>
      </Presence>
      <Presence show={Boolean(error)} motion="drop" asChild>
        <div role="alert" className={cn(panel, "absolute left-1/2 top-28 z-alert w-[min(600px,90vw)] -translate-x-1/2 p-4 text-sm")}>
          <p>{error}</p>
          <Pill className="mt-3" onClick={() => setError(null)}>
            Dismiss
          </Pill>
        </div>
      </Presence>
      {portrait && <RotatePrompt />}
    </StagePlay>
  )
}
