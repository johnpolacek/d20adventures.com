"use client"

import { Heading } from "@d20/ui/typography/heading"
import { ChevronsRight } from "@d20/ui/pen-icons"
import Link from "next/link"
import { useState } from "react"
import { Button } from "@d20/ui/button"
import { Card, CardContent } from "@d20/ui/card"
import Image from "@d20/ui/native-image"
import { initials, onBrokenImage } from "@d20/ui/utils"
import { pictureAt } from "@/lib/images"
import type { Adventure } from "@/types/adventure"
import { textShadow, textShadowSpread } from "@d20/ui/typography/styles"

interface ActiveAdventureCardProps {
  adventure: Adventure
  userId: string | null
}

export default function ActiveAdventureCard({ adventure, userId }: ActiveAdventureCardProps) {
  // Find the current user's character in the adventure (AI companions carry the owner's userId)
  const userCharacter = adventure.party.find((pc) => pc.userId === userId && pc.controlledBy !== "ai")
  const [imgFailed, setImgFailed] = useState(false)
  const showImage = Boolean(userCharacter?.image && !imgFailed)

  return (
    <Card
      id="active-adventure-card"
      variant="feature"
      className="relative z-10 mx-auto w-full max-w-xl min-w-0 overflow-hidden border border-white/20 bg-gradient-to-tl from-transparent via-black/50 to-transparent p-0 py-6 ring-4 sm:w-[90%] sm:p-0"
    >
      <CardContent className="flex min-w-0 flex-col items-center gap-4 sm:py-4">
        <div className="w-full min-w-0 space-y-2 text-center">
          <div className="flex justify-center">
            <div className="text-3xs text-primary-100 bg-primary-800/80 rounded-lg px-3 py-1 font-display font-bold -mt-2">
              Current {(adventure.runType ?? "campaign") === "practice" ? "Practice Run" : "Campaign"}
            </div>
          </div>
          <Heading variant="h2" as="h3" className="[overflow-wrap:anywhere]" style={textShadowSpread}>
            {adventure.title}
          </Heading>
          {userCharacter && (
            <div className="flex min-w-0 items-center justify-center gap-4">
              <div className="relative grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-full border-2 border-primary-300 bg-zinc-900">
                {showImage ? (
                  <Image
                    ref={onBrokenImage(() => setImgFailed(true))}
                    className="object-cover"
                    fill
                    src={pictureAt(userCharacter.image, 64)}
                    alt={userCharacter.name}
                    onError={() => setImgFailed(true)}
                  />
                ) : (
                  <span aria-hidden="true" className="font-display text-lg text-accent-300">
                    {initials(userCharacter.name)}
                  </span>
                )}
              </div>
              <div className="min-w-0 text-left">
                <p dir="auto" className="font-display [overflow-wrap:anywhere] sm:text-lg">{userCharacter.name}</p>
              </div>
            </div>
          )}
        </div>
        <div className="flex gap-3">
          <Button variant="epic" size="lg" className="flex items-center text-center gap-2" render={<Link href={`/settings/${adventure.settingId}/${adventure.adventurePlanId}/${adventure.id}`} />}>
              Continue <ChevronsRight style={textShadow} className="w-5 h-5 scale-y-125 text-primary-100 -ml-1 -mr-2 relative -top-px" />
            </Button>
        </div>
      </CardContent>
    </Card>
  )
}
