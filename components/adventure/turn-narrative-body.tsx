"use client"

import { Heading } from "@d20/ui/typography/heading"
// The reusable core of the turn UI: narrative history, NPC processing state,
// reply form, waiting/game-over/final-encounter blocks, and turn advance.
// Rendered by the turn page (variant="page"). The "drawer" variant (a self-scrolling
// container) has no host since the 3D encounter view was removed; it is kept for the
// planned Stageview overlay. Render-only plus action handlers — the singleton page
// effects (NPC trigger, auto-navigate) stay in TurnNarrative.

import { useUser } from "@clerk/nextjs"
import { storyParagraphs } from "@d20/gm-core/story/render"
import { AlertTriangle } from "lucide-react"
import Link from "next/link"
import React from "react"
import TurnAdvanceButton from "@/components/adventure/turn-advance-button"
import { LimitText } from "@/components/sponsors/limit-text"
import { RollLine } from "@d20/ui/stage/journal"
import { FeatureEntry } from "@d20/ui/stage/roll-parts"
import { featureView, rollView } from "@d20/ui/stage/roll-view"
import { passedOver, passedWords } from "@d20/ui/stage/standing"
import { Alert, AlertDescription, AlertTitle } from "@d20/ui/alert"
import { useAdventure } from "@/lib/context/AdventureContext"
import { cn } from "@/lib/utils"
import { buttonClassName, buttonStyle } from "@d20/ui/button"
import LoadingAnimation from "@d20/ui/loading-animation"
import { Presence, Swap } from "@d20/ui/presence"
import { dropCap } from "@d20/ui/typography/styles"
import FinalEncounterCompleteMessage from "./final-encounter-complete-message"
import { TurnLevelUp, useOwedLevels } from "./turn-level-up"
import TurnNarrativeReply from "./turn-narrative-reply"
import { TurnReaction, useStandingOffer } from "./turn-reaction"
import { useTurnActions } from "./use-turn-actions"
import { useTurnActor } from "./use-turn-actor"

export default function TurnNarrativeBody({ variant, showOriginalReplies = false, nextAdventure }: { variant: "page" | "drawer"; showOriginalReplies?: boolean; nextAdventure?: string }) {
  const { currentTurn, disableSSE, currentCharacter, isTurnComplete, isNpcProcessing, shouldShowReply, isPlayerTurnComplete, allPCsDead } = useTurnActor()
  const { advancing, tokenError, handleAdvanceOrNavigate, submitReply } = useTurnActions()
  const { settingId, adventurePlanId } = useAdventure()
  const { isSignedIn } = useUser()
  // A reaction offered to a hero stops the NPC's turn until it is answered or runs out. It shows in place of the roll.
  const offer = useStandingOffer()
  // Levels owed come between rounds: once nothing is being rolled or sent, in the reply form's place.
  const owed = useOwedLevels()
  const [levelLater, setLevelLater] = React.useState<string | null>(null)

  // Drawer variant scrolls its own container (the page variant's window scroll
  // lives in TurnNarrative): jump to the latest content + reply form on open,
  // follow along as new narrative streams in.
  const bottomRef = React.useRef<HTMLDivElement>(null)
  const hasScrolledRef = React.useRef(false)
  React.useEffect(() => {
    if (variant !== "drawer" || !currentTurn?.story.length) return
    bottomRef.current?.scrollIntoView({ block: "end", behavior: hasScrolledRef.current ? "smooth" : "instant" })
    hasScrolledRef.current = true
  }, [variant, currentTurn?.story.length])

  if (!currentTurn) {
    return null
  }

  // The turn's story as paragraphs.
  const paragraphs = storyParagraphs(currentTurn.story)
  // The turn's first narration opens with a drop cap.
  const opening = paragraphs.findIndex(({ beats }) => beats[0].kind !== "reply" && beats[0].kind !== "feature" && beats[0].kind !== "roll")
  // Who the turn passed over to reach whose turn it is, because they cannot act, and why.
  const passed = passedWords(passedOver(currentTurn.characters, currentCharacter))
  // What closes the turn's story: the reply box, the game over notice, or whose turn it is.
  const levelStep = owed.length > 0 && !currentTurn.isFinalEncounter && !isNpcProcessing && !advancing && !offer && levelLater !== currentTurn.id
  const ending = levelStep ? "level" : shouldShowReply && currentCharacter ? "reply" : allPCsDead ? "over" : !currentTurn.isFinalEncounter ? "waiting" : "none"

  return (
    <div className="w-full grow max-w-3xl mx-auto fade-in">
      <Presence show={Boolean(tokenError)} motion="drop" asChild>
        <Alert variant="destructive" className="mb-8">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Action Failed</AlertTitle>
          <AlertDescription>
            <LimitText text={tokenError} />
          </AlertDescription>
        </Alert>
      </Presence>
      {paragraphs.map(({ beats, text }, idx) => {
        const part = beats[0]
        if (part.kind === "reply") {
          return (
            <Presence key={`original-${idx}`} show={showOriginalReplies} motion="fade" asChild>
              <div className="text-base italic text-primary-200 mb-6 whitespace-pre-line">Player Reply: {part.text}</div>
            </Presence>
          )
        }
        if (part.kind === "feature") return <FeatureEntry key={idx} feature={featureView(part, currentTurn.characters)} className="mb-6 max-w-xl" />
        if (part.kind !== "roll") {
          return (
            <p key={idx} className={cn("enter-fade text-sm sm:text-base md:text-lg whitespace-pre-line mb-4", idx === opening && dropCap)}>
              {text}
            </p>
          )
        }
        return <RollLine key={`${part.character}-${part.check}-${part.total}-${part.dc}-${idx}`} roll={rollView(part, currentTurn.characters)} className="mt-0 mb-6 max-w-xl" />
      })}

      <TurnReaction show={!currentTurn.isFinalEncounter} className="mx-auto my-6 w-full max-w-xl" />

      {/* Show loading animation if an NPC is processing their turn */}
      <Presence show={Boolean(isNpcProcessing && !offer && !currentTurn?.isFinalEncounter && !disableSSE)} motion="fade" asChild>
        <div className="flex flex-col items-center gap-4 py-8">
          <LoadingAnimation />
          <p className="text-primary-100 font-display">{currentCharacter?.name} is rolling…</p>
        </div>
      </Presence>

      {/* Show reply form only if current character is a PC and not in historical mode */}
      <Swap id={ending}>
        {levelStep ? (
          <TurnLevelUp className="mt-6" onLater={() => setLevelLater(currentTurn.id)} />
        ) : shouldShowReply && currentCharacter ? (
          <TurnNarrativeReply character={currentCharacter} submitReply={submitReply} />
        ) : allPCsDead ? (
          <div id="turn-indicator" className="flex flex-col gap-2 justify-center border mt-6 border-red-800/50 items-center p-8 rounded-lg bg-red-900/20">
            <Heading variant="h3" as="h4" className="text-red-400">Game Over</Heading>
            <p className="italic text-red-300">All player characters have fallen</p>
            <Link href={`/settings/${settingId}/play`} className={buttonClassName("epic", "sm", "mt-4 text-sm")} style={buttonStyle("epic", "sm")}>
              Return to Setting
            </Link>
          </div>
        ) : !currentTurn?.isFinalEncounter ? (
          <div
            id="turn-indicator"
            className={cn(
              "flex flex-col gap-2 justify-center border mt-4 border-white/20 items-center p-8 rounded-lg transition-colors duration-150",
              isPlayerTurnComplete ? "bg-zinc-900" : "bg-primary-800/70 border-dashed",
              isTurnComplete && "hidden"
            )}
          >
            <h4 className={cn("text-xl font-display", isPlayerTurnComplete ? "text-green-300/70" : "text-primary-200")}>{isPlayerTurnComplete ? "Your Turn is Complete" : "Waiting for Your Turn"}</h4>
            <div className="flex gap-3 mt-3 mb-4 scale-75">
              <span className={cn("w-2 h-2 rounded-full animate-pulse", isPlayerTurnComplete ? "bg-zinc-600" : "bg-primary-200")} style={{ animationDelay: "0ms", animationDuration: "2s" }} />
              <span className={cn("w-2 h-2 rounded-full animate-pulse", isPlayerTurnComplete ? "bg-zinc-600" : "bg-primary-200")} style={{ animationDelay: "200ms", animationDuration: "2s" }} />
              <span className={cn("w-2 h-2 rounded-full animate-pulse", isPlayerTurnComplete ? "bg-zinc-600" : "bg-primary-200")} style={{ animationDelay: "400ms", animationDuration: "2s" }} />
            </div>
            <p className="italic text-white/70">It is currently {currentCharacter?.name}&apos;s turn</p>
            {passed && <p className="text-sm text-red-300/80">Passed Over · {passed}</p>}
          </div>
        ) : null}
      </Swap>

      <TurnLevelUp show={Boolean(currentTurn.isFinalEncounter)} className="mt-8" />
      <Presence show={Boolean(currentTurn?.isFinalEncounter)} motion="fade" asChild>
        <div className="flex flex-col items-center justify-center mt-8 md:mt-16 text-center px-2 py-4 md:py-6 border-double border-8 border-primary-800 rounded-lg">
          <FinalEncounterCompleteMessage isSignedIn={Boolean(isSignedIn)} settingId={settingId} adventurePlanId={adventurePlanId} nextAdventure={nextAdventure} />
        </div>
      </Presence>
      <Presence show={Boolean(isTurnComplete && !currentTurn?.isFinalEncounter)} asChild>
        <div className="flex justify-center mt-8">
          <TurnAdvanceButton advancing={advancing} navigationMode={disableSSE} navigationLabel={disableSSE ? "Go to Next Turn" : undefined} onAdvance={handleAdvanceOrNavigate} />
        </div>
      </Presence>
      {variant === "drawer" && <div ref={bottomRef} />}
    </div>
  )
}
