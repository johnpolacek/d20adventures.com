"use client"

import { Heading } from "@d20/ui/typography/heading"
import { SignInButton, SignUpButton, useUser } from "@clerk/nextjs"
import { Eye } from "@d20/ui/pen-icons"
import Link from "next/link"
import React, { useState } from "react"
import { textShadow, textShadowSpreadLight } from "@d20/ui/typography/styles"
import { Button } from "@d20/ui/button"
import { Card, CardContent } from "@d20/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@d20/ui/dialog"
import Image from "@d20/ui/native-image"
import { Presence } from "@d20/ui/presence"
import { picture } from "@/lib/images"
import { cn } from "@/lib/utils"
import type { AdventurePlan } from "@/types/adventure-plan"
import type { PCTemplate } from "@/types/character"
import { CharacterSheetModal } from "./character-sheet-modal"
import PartyConfiguration from "./PartyConfiguration"

interface CharacterSelectionProps {
  adventurePlan: AdventurePlan
  settingId: string
  adventurePlanId: string
}

export type CharacterChoiceMode = {
  characterId: string
  mode: "player" | "invite" | "ai"
}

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

export default function CharacterSelection({ adventurePlan }: CharacterSelectionProps) {
  const { isLoaded, isSignedIn } = useUser()
  const [selectedCharacterId, setSelectedCharacterId] = useState<string | null>(null)
  const [characterChoices, setCharacterChoices] = useState<CharacterChoiceMode[]>([])
  const [modalCharacter, setModalCharacter] = useState<PCTemplate | null>(null)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [isSelecting, setIsSelecting] = useState(false)
  const [showSignInPrompt, setShowSignInPrompt] = useState(false)

  const characterNames = Object.fromEntries(adventurePlan.premadePlayerCharacters.map((char) => [char.id, char.name]))

  // Initialize character choices when a character is selected
  React.useEffect(() => {
    if (selectedCharacterId && characterChoices.length === 0) {
      const choices: CharacterChoiceMode[] = adventurePlan.premadePlayerCharacters.map((char, index) => ({
        characterId: char.id,
        mode: index === 0 && char.id === selectedCharacterId ? "player" : "invite",
      }))
      setCharacterChoices(choices)
    }
  }, [selectedCharacterId, characterChoices.length, adventurePlan.premadePlayerCharacters])

  const handleCharacterSelect = (characterId: string) => {
    setIsSelecting(true)
    setSelectedCharacterId(characterId)
    // Reset choices: the selected character is the player, others start as
    // open (invite) slots — AI companions are opt-in per slot.
    const choices: CharacterChoiceMode[] = adventurePlan.premadePlayerCharacters.map((char) => ({
      characterId: char.id,
      mode: char.id === characterId ? "player" : "invite",
    }))
    setCharacterChoices(choices)
    // Simulate async feedback, reset after short delay
    setTimeout(() => {
      setIsSelecting(false)
      if (isLoaded && !isSignedIn) {
        setShowSignInPrompt(true)
      }
    }, 600)
  }

  const handleViewCharacterSheet = (character: PCTemplate, e: React.MouseEvent) => {
    e.stopPropagation() // Prevent character selection when clicking view details
    setModalCharacter(convertToTurnCharacter(character))
    setIsModalOpen(true)
  }

  return (
    <div
      className="min-h-screen relative"
      style={{
        backgroundImage: `url(${picture(adventurePlan.image).src})`,
        backgroundSize: "cover",
        backgroundPosition: "center",
        backgroundRepeat: "no-repeat",
      }}
    >
      {/* Background overlay for better readability */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/60 to-black/30" />

      <div className="container max-w-5xl mx-auto px-6 sm:px-8 pt-24 sm:pt-28 pb-8 relative z-10">
        <div className="text-center mb-3 rounded border border-white/15 bg-black/35 px-4 py-3 shadow-2xl shadow-black/30 backdrop-blur-sm">
          <Heading variant="h2" as="h1" className="mb-1" style={textShadowSpreadLight}>
            {adventurePlan.title}
          </Heading>
          <p style={textShadow} className="max-w-3xl mx-auto relative z-10 text-primary-50 text-sm md:text-base !text-balance">
            {adventurePlan.teaser}
          </p>
        </div>
        {adventurePlan.availableCharacterOptions && (
          <div className="flex flex-col items-center justify-center gap-4">
            {adventurePlan.premadePlayerCharacters && adventurePlan.premadePlayerCharacters.length > 0 && (
              <p className="font-display w-full text-center text-xl text-accent-300 font-bold mb-6" style={textShadow}>
                CreatE a CharacteR
              </p>
            )}

            <Button variant="epic" size="lg" className={cn(!adventurePlan.premadePlayerCharacters || (adventurePlan.premadePlayerCharacters.length === 0 && "text-xl px-12 py-4"))} render={<Link href={`/settings/${adventurePlan.settingId}/${adventurePlan.id}/character-create`} />}>Create Character</Button>
          </div>
        )}
        {adventurePlan.premadePlayerCharacters && adventurePlan.premadePlayerCharacters.length > 0 && (
          <div>
            <h2 aria-label="Choose Your Character" className="font-display w-full text-center text-lg sm:text-xl text-accent-300 font-bold mb-4 sm:mb-6" style={textShadow}>
              ChoosE Your characteR
            </h2>
            <div className={cn("grid gap-6 mb-8 max-w-4xl mx-auto", adventurePlan.premadePlayerCharacters.length === 1 ? "grid-cols-1 justify-items-center" : "grid-cols-1 md:flex md:flex-wrap md:justify-center")}>
              {adventurePlan.premadePlayerCharacters.map((character, index) => (
                <Card
                  key={character.id}
                  variant="pick"
                  selected={selectedCharacterId === character.id}
                  className={cn(
                    "enter-rise w-full ring-4 transition-[scale,box-shadow,background-color,opacity,filter] duration-200",
                    adventurePlan.premadePlayerCharacters.length === 1 ? "max-w-md" : "md:w-[calc(50%-0.75rem)]",
                    isSelecting && "pointer-events-none opacity-60 grayscale"
                  )}
                  style={{ "--i": Math.min(index, 8) } as React.CSSProperties}
                  onClick={() => !isSelecting && handleCharacterSelect(character.id)}
                  aria-disabled={isSelecting}
                >
                  <div className="pb-2 relative aspect-[1.25] w-full">
                    {/* View Details Button */}
                    <Button variant="outline" size="sm" className="absolute top-2 right-2 z-20 font-display text-sm" onClick={(e) => handleViewCharacterSheet(character, e)} disabled={isSelecting}>
                      <Eye className="w-4 h-4 mr-1" />
                      Details
                    </Button>
                    {/* Overlay spinner/feedback if selecting this card */}
                    <Presence show={isSelecting && selectedCharacterId === character.id} motion="fade" asChild>
                      <div className="absolute inset-0 bg-black/60 flex items-center justify-center z-raised">
                        <svg className="animate-spin h-8 w-8 text-accent-300 mr-2" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                        </svg>
                        <span className="text-accent-300 font-bold text-lg">Selecting...</span>
                      </div>
                    </Presence>

                    <div style={textShadow} className="absolute bottom-2 left-0 right-0 text-white w-full text-center font-display text-2xl z-10">
                      <div className="font-bold text-accent-300 pb-1">{character.name}</div>
                      <div className="text-base">
                        {character.gender} {character.race} {character.archetype}
                      </div>
                    </div>
                    <div className="absolute bottom-0 left-0 right-0 h-1/2 bg-gradient-to-t from-black to-transparent z-[9]" />
                    {character.image && <Image {...picture(character.image, "(min-width: 768px) 33vw, 100vw")} alt={character.name} fill className="object-cover" />}
                  </div>
                  <CardContent className="flex-1 flex flex-col">
                    <div className="relative z-10 flex-1 flex flex-col">
                      {character.background && <div className="text-zinc-300 text-sm -mt-2 mb-3 whitespace-pre-line">{character.background}</div>}
                      <div className="w-full flex justify-center pt-2 pb-8 mt-auto">
                        <Button variant="epic" size="lg" className="min-w-36" disabled={isSelecting}>
                          {isSelecting && selectedCharacterId === character.id ? <span>Selecting...</span> : selectedCharacterId === character.id ? "Selected" : "Select"}
                        </Button>
                      </div>
                    </div>
                    <div className="absolute bottom-0 left-0 right-0 h-1/4 bg-gradient-to-tl from-black/50 to-transparent" />
                  </CardContent>
                </Card>
              ))}
            </div>

            <Presence show={!selectedCharacterId} motion="fade" initial={false} asChild>
              <p className="text-center text-base sm:text-lg text-primary-50 pb-8 text-balance" style={textShadow}>
                {adventurePlan.premadePlayerCharacters.length === 1
                  ? "This intro adventure uses a premade character. Press Select to begin."
                  : "This adventure uses premade characters. Choose yours to begin."}
              </p>
            </Presence>

            {selectedCharacterId && characterChoices.length > 0 && (
              <PartyConfiguration
                characterChoices={characterChoices}
                onModeChange={(characterId, mode) => {
                  setCharacterChoices((prev) => prev.map((choice) => (choice.characterId === characterId ? { ...choice, mode } : choice)))
                }}
                characterNames={characterNames}
                party={adventurePlan.party}
              />
            )}
          </div>
        )}

        <CharacterSheetModal character={modalCharacter} open={isModalOpen} onOpenChange={setIsModalOpen} />

        <Dialog open={showSignInPrompt && !isSignedIn} onOpenChange={setShowSignInPrompt}>
          <DialogContent className="bg-gradient-to-br from-primary-900/95 via-primary-800/95 to-primary-900/95 border-primary-600 text-white">
            <DialogHeader className="sm:text-center">
              <DialogTitle style={textShadow} className="px-6 text-xl sm:text-2xl text-balance">
                Sign In to Start Your Adventure
              </DialogTitle>
              <DialogDescription className="text-primary-50 text-base text-balance">
                {selectedCharacterId && characterNames[selectedCharacterId]
                  ? `Create a free account or sign in to play as ${characterNames[selectedCharacterId]}.`
                  : "Create a free account or sign in to play this adventure."}
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-2 pb-2">
              <SignUpButton mode="modal">
                <Button variant="epic" size="lg" className="text-lg whitespace-nowrap" onClick={() => setShowSignInPrompt(false)}>
                  Sign Up
                </Button>
              </SignUpButton>
              <SignInButton mode="modal">
                <Button variant="ring" onClick={() => setShowSignInPrompt(false)}>
                  Sign In
                </Button>
              </SignInButton>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  )
}
