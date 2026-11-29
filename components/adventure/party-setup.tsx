"use client"

import { Heading } from "@d20/ui/typography/heading"
import { type CSSProperties, useState } from "react"
import { createAdventure } from "@/app/_actions/create-adventure"
import { textShadow } from "@d20/ui/typography/styles"
import { Button } from "@d20/ui/button"
import { Tip } from "@d20/ui/tooltip"
import { Card } from "@d20/ui/card"
import { CharacterSelectCard } from "@/components/adventure/character-select-card"
import Image from "@d20/ui/native-image"
import { Presence } from "@d20/ui/presence"
import { pictureAt } from "@/lib/images"
import { cn } from "@/lib/utils"
import type { PCTemplate } from "@/types/character"

interface PartySetupProps {
  settingId: string
  adventurePlanId: string
  selectedCharacterId: string
  selectedCharacterName: string
  selectedCharacterImage?: string
  companions: PCTemplate[]
  party: [number, number]
  onBack?: () => void
}

function PartySlotAvatar({
  image,
  name,
  label,
  labelClass,
  ringClass,
  onClick,
  title,
  className,
}: {
  image?: string
  name?: string
  label: string
  labelClass: string
  ringClass: string
  onClick?: () => void
  title?: string
  className?: string
}) {
  const body = (
    <>
      <div className={cn("relative w-14 h-14 sm:w-16 sm:h-16 rounded-full overflow-hidden bg-black/60 ring-2", ringClass)}>
        {image ? (
          <Image src={pictureAt(image, 64)} alt={name || label} fill className="object-cover" />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center text-white/60 text-2xl font-display">?</div>
        )}
        <div className="absolute inset-0 rounded-full ring-1 ring-inset ring-white/10" />
      </div>
      <span className={cn("text-4xs font-mono tracking-wide uppercase", labelClass)}>{label}</span>
      <span className="text-xs text-white/80 max-w-20 truncate">{name ? name.split(" ")[0] : null}</span>
    </>
  )
  if (onClick) {
    return (
      <Tip label={title}>
        <Button variant="plain" type="button" onClick={onClick} className={cn("flex flex-col items-center gap-1 cursor-pointer transition-transform duration-150 ease-snap active:scale-[0.96] hover:-translate-y-0.5", className)}>
          {body}
        </Button>
      </Tip>
    )
  }
  return (
    <Tip label={title}>
      <div className={cn("flex flex-col items-center gap-1", className)}>{body}</div>
    </Tip>
  )
}

// Step two of adventure setup: the player has picked their character and now
// starts right away, opens a lobby for friends, or (secondary, collapsed by
// default) adds AI-played companions to fill the party.
export default function PartySetup({ settingId, adventurePlanId, selectedCharacterId, selectedCharacterName, selectedCharacterImage, companions, party, onBack }: PartySetupProps) {
  const [companionIds, setCompanionIds] = useState<Set<string>>(new Set())
  const [showCompanions, setShowCompanions] = useState(false)
  const [isCreating, setIsCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [minParty, maxParty] = party
  const partySize = 1 + companionIds.size
  const canStartNow = partySize >= minParty
  const partyFull = partySize >= maxParty
  const addedCompanions = companions.filter((companion) => companionIds.has(companion.id))
  const openSlots = Math.max(0, maxParty - partySize)

  function toggleCompanion(id: string) {
    setCompanionIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) {
        next.delete(id)
      } else if (partySize < maxParty) {
        next.add(id)
      }
      return next
    })
  }

  async function submit(startImmediately: boolean) {
    if (isCreating) return
    setIsCreating(true)
    setError(null)
    try {
      await createAdventure({
        settingId,
        adventurePlanId,
        characterChoices: [
          { characterId: selectedCharacterId, mode: "player" },
          ...Array.from(companionIds).map((characterId) => ({ characterId, mode: "ai" as const })),
        ],
        startImmediately,
      })
      // The redirect happens in the server action.
    } catch (err) {
      const isRedirectError = err && typeof err === "object" && "digest" in err && String((err as { digest?: string }).digest).includes("NEXT_REDIRECT")
      if (isRedirectError) throw err
      console.error("Failed to create adventure:", err)
      setError(err instanceof Error ? err.message : "Failed to start adventure.")
      setIsCreating(false)
    }
  }

  return (
    <div className="flex flex-col items-center w-full max-w-6xl px-4">
      <Card variant="feature" className="w-full max-w-2xl">
        <Heading variant="h2" className="text-balance mb-2" style={textShadow}>
          Choose Your Party
        </Heading>
        <p className="text-sm text-white/60 tabular-nums mb-3">
          {partySize} of {minParty}–{maxParty} party members
        </p>
        <div className="flex flex-col items-center mb-6">
          <p className="text-primary-50 text-pretty">
            Playing as <span className="text-accent-300 font-bold">{selectedCharacterName}</span>
          </p>
          {onBack && (
            <Button
              variant="plain"
              type="button"
              onClick={onBack}
              disabled={isCreating}
              className="mt-1 text-sm underline underline-offset-4 decoration-primary-100/50 text-primary-50 hover:text-white active:opacity-70 transition-[color,opacity] duration-150"
            >
              change
            </Button>
          )}
        </div>

        {/* Party at a glance: you, any AI companions, and open slots for friends */}
        <div className="flex items-start justify-center gap-4 sm:gap-6 mb-6">
          <PartySlotAvatar image={selectedCharacterImage} name={selectedCharacterName} label="You" labelClass="text-accent-300" ringClass="ring-accent-400/90" />
          {addedCompanions.map((companion) => (
            <PartySlotAvatar
              key={companion.id}
              image={companion.image}
              name={companion.name}
              label="AI"
              labelClass="text-sky-300"
              ringClass="ring-sky-400/90"
              title={`${companion.name} — AI companion (click to manage)`}
              onClick={() => setShowCompanions(true)}
              className="enter-pop"
            />
          ))}
          {Array.from({ length: openSlots }).map((_, index) => (
            <Tip key={`open-${index}`} label="Open slot — invite a friend or add an AI companion">
              <Button
                variant="plain"
                type="button"
                onClick={() => setShowCompanions(true)}
                className="enter-pop flex flex-col items-center gap-1 cursor-pointer transition-transform duration-150 ease-snap active:scale-[0.96] hover:-translate-y-0.5"
              >
                <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full border-2 border-dashed border-white/25 flex items-center justify-center text-white/60 text-2xl font-light hover:border-sky-300/60 hover:text-sky-200 transition-colors duration-150">
                  +
                </div>
                <span className="text-4xs font-mono tracking-wide uppercase text-white/60">Open</span>
                <span className="text-xs text-transparent select-none">&nbsp;</span>
              </Button>
            </Tip>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-5 sm:gap-8 mb-6">
          <Button
            loading={isCreating} loadingLabel="Creating…"
            variant="epic"
            size="lg"
            className="text-lg py-6 px-8 w-full sm:w-auto whitespace-nowrap transition-transform active:scale-[0.96] disabled:opacity-40 disabled:saturate-50"
            onClick={() => submit(true)}
            disabled={isCreating || !canStartNow}
          >
            Start Adventure
          </Button>
          <Button
            variant="epic"
            size="lg"
            className="text-lg py-6 px-8 w-full sm:w-auto whitespace-nowrap bg-primary-400 transition-transform active:scale-[0.96]"
            onClick={() => submit(false)}
            disabled={isCreating}
          >
            Go To Lobby
          </Button>
        </div>

        <p className="text-sm text-white/60 text-pretty max-w-md mx-auto">
          {canStartNow
            ? addedCompanions.length > 0
              ? "Start now with your AI companions, or go to the lobby so friends can take the open slots."
              : "Start now, or go to the lobby so friends can join you."
            : `This adventure needs at least ${minParty} party members. Go to the lobby to invite friends, or add ${minParty - partySize} AI companion${minParty - partySize === 1 ? "" : "s"} to start right away.`}
        </p>

        <Presence show={!showCompanions} motion="fade" initial={false} asChild>
          <Button
            variant="outline"
            size="sm"
            className="self-center mt-5 text-sm text-sky-200 border-sky-400/30 hover:text-white"
            onClick={() => setShowCompanions(true)}
            disabled={isCreating}
          >
            {addedCompanions.length > 0 ? "Manage AI Companions" : "Add AI Companions"}
          </Button>
        </Presence>
        <Presence show={Boolean(error)} motion="drop" asChild>
          <p className="text-red-300 mt-4">{error}</p>
        </Presence>
      </Card>

      <Presence show={showCompanions} motion="fade" asChild>
        <div className="w-full flex flex-col items-center mt-10">
          <Heading variant="h2" as="h3" className="text-balance mb-1" style={textShadow}>
            AI Companions
          </Heading>
          <p className="text-sm text-white/70 text-pretty text-center max-w-2xl mb-2">Companions are played by the game, taking their own turns in character alongside you.</p>
          <Button variant="ghost" size="sm" className="mb-6 text-sm text-sky-300/80 hover:text-sky-200" onClick={() => setShowCompanions(false)} disabled={isCreating}>
            Hide
          </Button>
          <div className="flex flex-wrap gap-8 justify-center w-full">
            {companions.map((companion, index) => {
              const added = companionIds.has(companion.id)
              return (
                <div
                  key={companion.id}
                  className={cn("enter-rise w-full sm:w-1/2 md:w-1/3 lg:w-1/4 relative transition-transform duration-150 ease-snap", added && "scale-[1.02]")}
                  style={{ "--i": Math.min(index, 8) } as CSSProperties}
                >
                  <Presence show={added} motion="pop" asChild>
                    <div className="absolute top-2 left-2 z-20 text-xs font-mono text-sky-300 bg-sky-900/80 border border-sky-300 rounded px-2 py-1">AI COMPANION</div>
                  </Presence>
                  <CharacterSelectCard
                    character={companion}
                    buttonLabel={added ? "Remove" : "Add to Party"}
                    onButtonClick={() => !isCreating && toggleCompanion(companion.id)}
                    disabled={isCreating || (!added && partyFull)}
                    className={added ? "ring-sky-400/60 border-sky-400/60" : ""}
                  />
                </div>
              )
            })}
          </div>
        </div>
      </Presence>
    </div>
  )
}
