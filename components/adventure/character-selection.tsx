"use client"

import { useClerk, useUser } from "@clerk/nextjs"
import { Button } from "@d20/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@d20/ui/dialog"
import { HeroSelect, type SelectHero } from "@d20/ui/stage/hero-select"
import Link from "next/link"
import { useEffect, useState } from "react"
import { startSignIn } from "@/components/nav/sign-in"
import { pictureAt } from "@/lib/images"
import type { AdventurePlan } from "@/types/adventure-plan"
import type { PCTemplate } from "@/types/character"
import { CharacterSheetModal } from "./character-sheet-modal"
import PartyConfiguration from "./PartyConfiguration"

interface CharacterSelectionProps {
  adventurePlan: AdventurePlan
  /** The adventure's premade heroes, from lib/hero-select.ts. */
  heroes: SelectHero[]
  settingId: string
  adventurePlanId: string
}

export type CharacterChoiceMode = {
  characterId: string
  mode: "player" | "invite" | "ai"
}

// The hero a signed-out player picked rides through sign-in in the address, so they never pick twice.
const HERO_PARAM = "hero"

// A hero shown before play is at full health. Its hit points come from its sheet in the modal.
function convertToTurnCharacter(pcTemplate: PCTemplate): PCTemplate & { userId: string; initiative: number; hasReplied: boolean; isComplete: boolean } {
  return {
    ...pcTemplate,
    healthPercent: 100,
    type: "pc" as const,
    userId: "", // Empty for template
    initiative: 0, // Default value
    hasReplied: false,
    isComplete: false,
  }
}

export default function CharacterSelection({ adventurePlan, heroes, settingId, adventurePlanId }: CharacterSelectionProps) {
  const { isLoaded, isSignedIn } = useUser()
  const clerk = useClerk()
  const premades = adventurePlan.premadePlayerCharacters
  // Who stands on the pedestal. Looking at a hero commits to nothing: only the button does.
  const [shownId, setShownId] = useState(heroes[0]?.id ?? "")
  const [selectedCharacterId, setSelectedCharacterId] = useState<string | null>(null)
  const [characterChoices, setCharacterChoices] = useState<CharacterChoiceMode[]>([])
  const [sheetCharacter, setSheetCharacter] = useState<PCTemplate | null>(null)
  const [isSheetOpen, setIsSheetOpen] = useState(false)

  const solo = premades.length === 1
  const characterNames = Object.fromEntries(premades.map((char) => [char.id, char.name]))

  const choose = (characterId: string) => {
    setSelectedCharacterId(characterId)
    // The selected character is the player, others start as open (invite) slots. AI companions are opt-in per slot.
    setCharacterChoices(
      premades.map((char) => ({
        characterId: char.id,
        mode: char.id === characterId ? "player" : "invite",
      }))
    )
  }

  // A hero named in the address stands on the pedestal. Back from sign-in with that hero already picked: take them, and
  // a solo adventure starts on its own.
  useEffect(() => {
    if (!isLoaded || selectedCharacterId) return
    const url = new URL(window.location.href)
    const hero = url.searchParams.get(HERO_PARAM)
    if (!hero) return
    const known = premades.some((char) => char.id === hero)
    if (known) setShownId(hero)
    if (!isSignedIn) return
    url.searchParams.delete(HERO_PARAM)
    window.history.replaceState(null, "", url.pathname + url.search)
    if (known) choose(hero)
  }, [isLoaded, isSignedIn])

  const setOut = (characterId: string) => {
    if (!isLoaded) return
    if (!isSignedIn) {
      startSignIn(clerk, `${window.location.pathname}?${HERO_PARAM}=${encodeURIComponent(characterId)}`)
      return
    }
    choose(characterId)
  }

  const openSheet = (characterId: string) => {
    const character = premades.find((char) => char.id === characterId)
    if (!character) return
    setSheetCharacter(convertToTurnCharacter(character))
    setIsSheetOpen(true)
  }

  const party = characterChoices.length > 0 && (
    <PartyConfiguration
      characterChoices={characterChoices}
      onModeChange={(characterId, mode) => {
        setCharacterChoices((prev) => prev.map((choice) => (choice.characterId === characterId ? { ...choice, mode } : choice)))
      }}
      characterNames={characterNames}
      party={adventurePlan.party}
    />
  )

  return (
    <>
      <HeroSelect
        title={adventurePlan.title}
        heroes={heroes}
        chosen={shownId}
        onChoose={setShownId}
        onConfirm={setOut}
        onSheet={openSheet}
        backdrop={adventurePlan.image ? pictureAt(adventurePlan.image, 480) : undefined}
        note={isLoaded && !isSignedIn ? (solo ? "Sign in free to play. You’ll start right away." : "Sign in free to play.") : undefined}
        back={
          <Button variant="caps" size="sm" render={<Link href={`/settings/${settingId}/${adventurePlanId}`} />}>
            Not Yet
          </Button>
        }
      />

      {/* A lone hero sets out at once, and its own overlay says so. A party is made up first. */}
      {solo ? (
        selectedCharacterId && party
      ) : (
        <Dialog open={Boolean(selectedCharacterId)} onOpenChange={(open) => !open && setSelectedCharacterId(null)}>
          <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle>Who Goes With You</DialogTitle>
            </DialogHeader>
            {party}
          </DialogContent>
        </Dialog>
      )}

      <CharacterSheetModal character={sheetCharacter} open={isSheetOpen} onOpenChange={setIsSheetOpen} />
    </>
  )
}
