"use client"

import { useUser } from "@clerk/nextjs"
import { SignInButton } from "@/components/nav/sign-in-button"
import { useParams } from "next/navigation"
import type React from "react"
import { useEffect, useRef, useState } from "react"
import { createAdventure } from "@/app/_actions/create-adventure"
import { Button } from "@d20/ui/button"
import { Presence } from "@d20/ui/presence"
import { scrollToBottom } from "@d20/ui/scroll"
import { cn } from "@/lib/utils"
import type { CharacterChoiceMode } from "./character-selection"

interface PartyConfigurationProps {
  characterChoices: CharacterChoiceMode[]
  onModeChange: (characterId: string, mode: "player" | "invite" | "ai") => void
  characterNames: Record<string, string>
  party?: [number, number]
}

// Helper to check if this is a solo adventure (only one character total)
function isSoloAdventure(characterChoices: CharacterChoiceMode[]) {
  return characterChoices.length === 1
}

// Fixed, centered overlay so solo-adventure status is impossible to miss
// (the previous inline message sat at the bottom of the page and was easy to scroll past)
function StatusOverlay({ children }: { children: React.ReactNode }) {
  return (
    <div className="enter-fade fixed inset-0 z-overlay flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="enter-pop w-full max-w-md rounded-lg border border-primary-600 bg-gradient-to-br from-primary-900/95 via-primary-800/95 to-primary-900/95 p-8 text-center text-white shadow-2xl shadow-black/50 ring-4 ring-black/40">
        {children}
      </div>
    </div>
  )
}

const modeButton = "px-6 py-1 border rounded font-mono transition-[color,background-color,border-color,scale] duration-150 ease-snap active:scale-95"

function Spinner() {
  return (
    <svg className="mx-auto mb-4 h-10 w-10 animate-spin text-accent-300" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" aria-hidden="true">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
    </svg>
  )
}

const PartyConfiguration: React.FC<PartyConfigurationProps> = ({ characterChoices, onModeChange, characterNames, party }) => {
  const { settingId, adventurePlanId } = useParams()
  const { isLoaded, isSignedIn } = useUser()
  const [isCreating, setIsCreating] = useState(false)
  const [startError, setStartError] = useState<string | null>(null)
  const hasAutoStartedRef = useRef(false)

  const minParty = party?.[0] ?? 1
  const aiCount = characterChoices.filter((choice) => choice.mode === "ai").length
  const partySize = 1 + aiCount // the player plus AI companions
  const canStartNow = partySize >= minParty

  // If only one character, auto-create and start adventure
  useEffect(() => {
    if (!isLoaded || !isSignedIn || !isSoloAdventure(characterChoices)) return
    if (hasAutoStartedRef.current || isCreating) return

    hasAutoStartedRef.current = true
    void startSelectedAdventure(false)
  }, [isLoaded, isSignedIn, characterChoices, isCreating])

  async function startSelectedAdventure(startImmediately: boolean) {
    if (isCreating) return
    setIsCreating(true)
    setStartError(null)

    try {
      await createAdventure({
        settingId: settingId as string,
        adventurePlanId: adventurePlanId as string,
        characterChoices,
        startImmediately,
      })
      // The redirect happens in the server action.
    } catch (error) {
      const isRedirectError = error && typeof error === "object" && "digest" in error && String((error as { digest?: string }).digest).includes("NEXT_REDIRECT")

      // A redirect is the success path: re-throw so Next performs the navigation.
      if (isRedirectError) throw error

      console.error("Failed to create adventure:", error)
      setStartError(error instanceof Error ? error.message : "Failed to start adventure.")
      setIsCreating(false)
    }
  }

  const handleStartAdventure = async () => {
    await startSelectedAdventure(false)
  }

  // Scroll to reveal the start controls for the multi-character button, but not
  // for solo adventures (status shows in a centered overlay) and not when signed
  // out (the sign-in prompt is a dialog) — scrolling would tuck the title under the fixed header
  useEffect(() => {
    if (isSignedIn && !isSoloAdventure(characterChoices)) {
      scrollToBottom()
    }
  }, [isSignedIn, characterChoices])

  // If only one character, show status in a centered overlay
  if (isSoloAdventure(characterChoices)) {
    if (!isLoaded) {
      return (
        <StatusOverlay>
          <Spinner />
          <div className="text-2xl font-display">Preparing your adventure...</div>
        </StatusOverlay>
      )
    }

    // Signed-out is handled by the sign-in dialog in character-selection.tsx;
    // rendering here too would stack a second overlay behind it.
    if (!isSignedIn) {
      return null
    }

    if (startError) {
      return (
        <StatusOverlay>
          <div className="text-2xl font-display mb-4 text-accent-300">Could not start your adventure</div>
          <div className="text-red-200 mb-6">{startError}</div>
          <Button variant="epic" size="lg" className="text-lg w-36" onClick={handleStartAdventure} disabled={isCreating}>
            Try Again
          </Button>
        </StatusOverlay>
      )
    }

    return (
      <StatusOverlay>
        <Spinner />
        <div className="text-2xl font-display mb-2">Starting your adventure...</div>
        <div className="text-white/80">Setting up your solo adventure. Please wait.</div>
      </StatusOverlay>
    )
  }

  return (
    <div className="enter-rise p-4 sm:p-8 space-y-4 divide-y divide-white/20">
      {characterChoices.length > 1 &&
        characterChoices.map((choice) => (
          <div key={choice.characterId} className="character-choice flex justify-between items-center w-full pb-4">
            <span className="font-display text-xl font-semibold relative top-1">{characterNames[choice.characterId]}</span>
            <div className="mode-buttons flex items-center space-x-2">
              {choice.mode === "player" ? (
                <Button variant="epic">Player</Button>
              ) : (
                <>
                  <Button
                    variant="plain"
                    type="button"
                    onClick={() => onModeChange(choice.characterId, "invite")}
                    className={cn(
                      modeButton,
                      choice.mode === "invite" ? "text-green-300 bg-green-200/10 border-green-300" : "text-white/50 border-white/20 hover:border-green-300/60 hover:text-green-200"
                    )}
                  >
                    Open
                  </Button>
                  <Button
                    variant="plain"
                    type="button"
                    onClick={() => onModeChange(choice.characterId, "ai")}
                    className={cn(
                      modeButton,
                      choice.mode === "ai" ? "text-sky-300 bg-sky-200/10 border-sky-300" : "text-white/50 border-white/20 hover:border-sky-300/60 hover:text-sky-200"
                    )}
                  >
                    AI Companion
                  </Button>
                </>
              )}
            </div>
          </div>
        ))}

      <div className="text-center py-4 space-y-4">
        {isSignedIn ? (
          <>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <Button loading={isCreating} loadingLabel="Creating…" variant="epic" size="lg" className="text-xl py-6 px-10" onClick={() => startSelectedAdventure(true)} disabled={isCreating || !canStartNow}>
                Start Adventure
              </Button>
              <Button variant="ring" size="lg" onClick={() => startSelectedAdventure(false)} disabled={isCreating}>
                Create Lobby &amp; Invite Friends
              </Button>
            </div>
            <p className="text-sm text-white/70">
              {canStartNow
                ? `Party of ${partySize}: you${aiCount > 0 ? ` and ${aiCount} AI companion${aiCount === 1 ? "" : "s"}` : ""}. Open slots stay available for friends in the lobby.`
                : `This adventure needs at least ${minParty} party members. Add ${minParty - partySize} more AI companion${minParty - partySize === 1 ? "" : "s"} to start now, or create a lobby and invite friends.`}
            </p>
            <Presence show={Boolean(startError)} motion="drop" asChild>
              <p className="text-red-300">{startError}</p>
            </Presence>
          </>
        ) : (
          <SignInButton>
            <Button variant="epic" size="lg" className="text-2xl py-6 px-12">
              Sign In
            </Button>
          </SignInButton>
        )}
      </div>
    </div>
  )
}

export default PartyConfiguration
