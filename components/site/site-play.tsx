"use client"

import { useQuery } from "convex/react"
import { useCallback, useEffect, useMemo, useState } from "react"
import { answerReaction, applyInventoryAction, applyTradeAction, levelUpHero, nameParty, prepareRestSpells, processPlayerReply, resolvePlayerRollResult, setStandingOrders, spendHitPointDice, stepHero, toggleRollAssist } from "@/app/_actions/adventure"
import { askSiteGM, continueSiteTurn, suggestSiteReplies } from "@/app/_actions/site-play"
import { skipTurn } from "@/app/_actions/skip-turn"
import { hostedSave } from "@/apps/desktop/src/hosted"
import { useScenes } from "@/apps/desktop/src/stage-data"
import { StagePlay } from "@/apps/desktop/src/stage-play"
import { holdNarratorEngine, setNarratorDefault } from "@d20/ui/sound/narrator"
import { browserNarrator } from "@d20/ui/sound/narrator-web"
import { Presence } from "@d20/ui/presence"
import { Pill, panel } from "@d20/ui/stage/hud"
import { RotatePrompt, requestLandscape, usePhonePortrait } from "@d20/ui/stage/rotate-gate"
import { api } from "@/convex/_generated/api"
import type { Id } from "@/convex/_generated/dataModel"
import { useJournal } from "@/lib/context/use-journal"
import { useWatch } from "@/lib/context/use-watch"
import { useWholeTable } from "@/lib/context/use-whole-table"
import { DEMO_LIMIT_MESSAGE, demoLimitReached } from "@/lib/demo-limit"
import { sendFeedback } from "@/lib/feedback/client"
import type { HazardRuntimeState } from "@d20/gm-core/sheet/hazards-state"
import { FloorPlanOverlay } from "@/components/floorplan/floor-plan-panel"
import { useLiveFloor } from "@/components/floorplan/use-live-floor"
import { type FloorToken, floorFromView } from "@/components/floorplan/view"
import { type NextAdventure, NextAdventureCard } from "@/components/site/next-adventure"
import { cn } from "@/lib/utils"

// The voice is Kokoro on the player's graphics card (narrator-web.ts), a large download, so none is chosen until the
// player turns it on. The engine is made once and held while the stage is up.
const browserEngine = typeof window !== "undefined" ? browserNarrator() : null
if (typeof window !== "undefined") setNarratorDefault(null)

type Save = NonNullable<ReturnType<typeof hostedSave>>
// How many calls of each kind are out. A reaction may be answered while Continue is still writing, and the first to come
// back must not end the wait for the other.
type Activity = { acting: number; writing: number }

// A game the site's own GM runs, played on the stage as the desktop app plays it. The table is followed live through
// Convex (convex/watch.ts), and each action runs the GM on the server before it resolves.
export function SitePlay({
  adventureId,
  leaveHref,
  fallbackEncounter,
  nextAdventure,
  readOnly = false,
}: {
  adventureId: string
  leaveHref: string
  fallbackEncounter?: string
  nextAdventure?: NextAdventure
  readOnly?: boolean
}) {
  const { watch, refused, renew } = useWatch(adventureId, true)
  const live = useQuery(api.watch.siteTable, watch ? { watch, recent: true } : "skip")
  const [activity, setActivity] = useState<Activity>({ acting: 0, writing: 0 })
  const [error, setError] = useState<string | null>(null)
  const table = useWholeTable(live?.status === "ok" ? live : null, watch)
  const userId = table?.userId
  const save = useMemo<Save | null>(
    () =>
      table
        ? hostedSave({
            adventure: table.adventure as unknown as Parameters<typeof hostedSave>[0]["adventure"],
            turn: table.turn as unknown as Save["turns"][number] | null,
            turns: table.turns as unknown as Save["turns"],
            jobs: [],
          })
        : null,
    [table]
  )
  const journal = useJournal(adventureId, table ? { turnId: (table.turn as { _id?: string } | null)?._id, worldState: (table.adventure as { worldState?: unknown }).worldState } : null)
  const [shownEncounterId, setShownEncounterId] = useState<string | undefined>()
  const liveFloor = useLiveFloor(null, shownEncounterId ?? save?.turns.at(-1)?.encounterId)
  // The same floor in the rules' own shape, for the Tactics Lens of a fight.
  const tacticsFloor = useMemo(() => (liveFloor ? { ...floorFromView(liveFloor), places: liveFloor.places } : null), [liveFloor])
  const liveHazards = (table?.adventure as { hazards?: Partial<HazardRuntimeState> } | undefined)?.hazards
  const portrait = usePhonePortrait()
  const scenes = useScenes("repo")
  useEffect(() => (browserEngine ? holdNarratorEngine(browserEngine) : undefined), [])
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
    if (refused) setError(refused === 401 ? "Sign in to play this game." : "Could not load the game.")
  }, [refused])

  // The server hides its own words in production, so a spent day is asked after.
  const fail = useCallback(async (e: unknown, fallback: string) => {
    const told = e instanceof Error && !("digest" in e) ? e.message : ""
    setError((await demoLimitReached()) ? DEMO_LIMIT_MESSAGE : told || fallback)
  }, [])
  const run = async (kind: keyof Activity, work: () => Promise<unknown>, fallback: string) => {
    setActivity((a) => ({ ...a, [kind]: a[kind] + 1 }))
    setError(null)
    try {
      await work()
      return true
    } catch (e) {
      await fail(e, fallback)
      return false
    } finally {
      setActivity((a) => ({ ...a, [kind]: a[kind] - 1 }))
    }
  }
  const act = (work: () => Promise<unknown>) => run("acting", work, "The action was not taken. Try again.")
  const quiet = async (work: () => Promise<{ ok: boolean; reason?: string }>) => {
    try {
      const res = await work()
      if (!res.ok) setError(res.reason ?? "That could not be done.")
      return res.ok
    } catch (e) {
      await fail(e, "That could not be done.")
      return false
    }
  }
  const onError = useCallback((message: string) => setError(message), [])
  const turn = (id: string) => id as Id<"turns">

  if (!scenes) return null
  return (
    <StagePlay
      save={save}
      journal={journal}
      busy={activity.acting > 0}
      problem={error}
      writing={activity.writing > 0}
      art={{}}
      fallbackEncounter={fallbackEncounter}
      controls={(c) => !readOnly && (c as { userId?: string }).userId === userId && (c as { controlledBy?: string }).controlledBy !== "ai"}
      observing={readOnly}
      watchFromStart={readOnly ? 1 : undefined}
      status={readOnly ? "Admin · Read-only" : undefined}
      overlay={!save}
      home={{ href: leaveHref, label: readOnly ? "Back to Admin" : "Back to Adventures" }}
      endNext={nextAdventure?.card ? (endingId) => <NextAdventureCard next={{ ...nextAdventure, card: nextAdventure.card! }} endingId={endingId} /> : undefined}
      endActions={
        nextAdventure?.card ? null : nextAdventure ? (
          <a href={nextAdventure.href}>
            <Pill variant="primary">Continue to {nextAdventure.title}</Pill>
          </a>
        ) : (
          <a href={leaveHref}>
            <Pill variant="primary">{readOnly ? "Back to Admin" : "Back to Adventures"}</Pill>
          </a>
        )
      }
      onReply={
        readOnly
          ? async () => false
          : (turnId, characterId, text, target) => act(() => processPlayerReply({ turnId: turn(turnId), characterId, playerInput: text, ...(target ? { target } : {}) }))
      }
      onSkip={readOnly ? undefined : (turnId, characterId) => act(() => skipTurn({ turnId: turn(turnId), characterId }))}
      onAsk={readOnly ? undefined : (turnId, characterId, request) =>
        askSiteGM(turn(turnId), characterId, request).catch(async (e) => {
          // The dock says only that the question failed, so a spent day is told on the page.
          if (await demoLimitReached()) setError(DEMO_LIMIT_MESSAGE)
          throw e
        })
      }
      onSuggest={
        readOnly
          ? undefined
          : async (turnId, characterId) => {
              try {
                return await suggestSiteReplies(turn(turnId), characterId)
              } catch (e) {
                await fail(e, "No replies could be suggested.")
                return []
              }
            }
      }
      onRoll={
        readOnly
          ? async () => false
          : (turnId, characterId, result, second, rerolled, extra) =>
              act(() =>
                resolvePlayerRollResult({
                  turnId: turn(turnId),
                  characterId,
                  result,
                  second,
                  rerolled,
                  ...(extra?.bardicAssist ? { bardicAssist: extra.bardicAssist } : {}),
                  ...(extra?.keepInspiration ? { keepInspiration: true } : {}),
                })
              )
      }
      onAssist={readOnly ? undefined : (turnId, characterId, assistId, remove) => quiet(() => toggleRollAssist({ turnId: turn(turnId), characterId, assistId, ...(remove === undefined ? {} : { remove }) }))}
      autoContinue={!readOnly}
      onContinue={readOnly ? undefined : (turnId) => void run("writing", () => continueSiteTurn(turn(turnId)), "The story did not go on. Press Continue to try again.")}
      onReact={readOnly ? undefined : (turnId, characterId, take) => act(() => answerReaction({ turnId: turn(turnId), characterId, take }))}
      onOrders={readOnly ? undefined : (turnId, characterId, orders) => quiet(async () => (await setStandingOrders({ turnId: turn(turnId), characterId, orders: orders as Record<string, string> }), { ok: true }))}
      onHitDice={readOnly ? undefined : (turnId, characterId, count) => quiet(() => spendHitPointDice({ turnId: turn(turnId), characterId, count }))}
      onPrepareSpells={readOnly ? undefined : (turnId, characterId, spells, classId) => quiet(() => prepareRestSpells({ turnId: turn(turnId), characterId, spells, classId }))}
      onLevel={
        readOnly
          ? undefined
          : async (turnId, characterId, choices) => {
              try {
                const taken = await levelUpHero({ turnId: turn(turnId), characterId, choices })
                return "problems" in taken && taken.problems ? `${taken.problems.join(". ")}.` : undefined
              } catch {
                return "The level could not be taken."
              }
            }
      }
      onNameParty={readOnly ? undefined : (turnId, name) => quiet(() => nameParty(turn(turnId), name))}
      onStep={readOnly ? undefined : (turnId, characterId, command) => quiet(() => stepHero({ turnId: turn(turnId), characterId, command }))}
      onInventory={readOnly ? undefined : (turnId, characterId, action) => quiet(() => applyInventoryAction({ turnId: turn(turnId), characterId, action }))}
      onTrade={readOnly ? undefined : (turnId, characterId, action) => quiet(() => applyTradeAction({ turnId: turn(turnId), characterId, action }))}
      onFeedback={readOnly ? undefined : (draft) => sendFeedback({ ...draft, context: { ...draft.context, site: "demo" } })}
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
