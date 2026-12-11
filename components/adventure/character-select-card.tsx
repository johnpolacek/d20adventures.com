"use client"

import { UserRoundX } from "@d20/ui/pen-icons"
import Link from "next/link"
import { useState } from "react"
import { Button, buttonClassName, buttonStyle } from "@d20/ui/button"
import { Card } from "@d20/ui/card"
import Image from "@d20/ui/native-image"
import { Tip } from "@d20/ui/tooltip"
import { initials, onBrokenImage } from "@d20/ui/utils"
import { picture } from "@/lib/images"
import { cn } from "@/lib/utils"
import type { PCTemplate } from "@/types/character"

interface CharacterSelectCardProps {
  character: PCTemplate
  buttonLabel: string
  onButtonClick?: () => void
  href?: string
  className?: string
  disabled?: boolean
  clickable?: boolean
  onDelete?: () => void
}

export function CharacterSelectCard({ character, buttonLabel, onButtonClick, href, className, disabled = false, clickable = false, onDelete }: CharacterSelectCardProps) {
  const [imgFailed, setImgFailed] = useState(false)
  const showImage = Boolean(character.image && !imgFailed)
  const subtitle = [character.gender, character.race, character.archetype].map((s) => s?.trim()).filter(Boolean).join(" ")

  return (
    <Card
      variant="portrait"
      interactive={!!onButtonClick || clickable}
      className={cn("w-full h-full min-w-0 transition-[scale,box-shadow,border-color] duration-150 hover:scale-[1.01]", (onButtonClick || clickable) && "hover:scale-105 active:scale-100", className)}
      onClick={onButtonClick}
    >
      <div className="relative grid aspect-video w-full place-items-center bg-zinc-950">
        {showImage ? (
          <Image
            ref={onBrokenImage(() => setImgFailed(true))}
            {...picture(character.image, "(min-width: 768px) 400px, 100vw")}
            alt={character.name}
            fill={true}
            className="object-cover w-full h-full"
            onError={() => setImgFailed(true)}
          />
        ) : (
          <span aria-hidden="true" className="font-display text-3xl text-accent-300/45">
            {initials(character.name)}
          </span>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black via-transparent to-transparent pointer-events-none" />
      </div>
      <div className={cn("relative z-10 -mt-10 flex w-full min-w-0 flex-col items-center justify-center px-4 pb-6", onDelete && "pb-11")}>
        <Tip label={character.name}>
          <div dir="auto" className="mb-1 w-full truncate text-center text-3xl font-bold text-accent-400">
            {character.name}
          </div>
        </Tip>
        {subtitle && <div className="mb-4 max-w-full text-center text-base [overflow-wrap:anywhere]">{subtitle}</div>}
        {href ? (
          <div className="flex w-full justify-center">
            <Link
              href={href}
              className={buttonClassName("epic", "sm", cn("max-w-full scale-100 text-center text-sm hover:scale-[1.03]", disabled && "pointer-events-none opacity-60 saturate-[.7]"))}
              style={buttonStyle("epic", "sm")}
              aria-disabled={disabled || undefined}
              tabIndex={disabled ? -1 : undefined}
            >
              <span className="truncate">{buttonLabel}</span>
            </Link>
          </div>
        ) : (
          <Button variant="epic" className="max-w-full scale-100 text-sm hover:scale-[1.03]" size="sm" disabled={disabled}>
            <span className="truncate">{buttonLabel}</span>
          </Button>
        )}
        {onDelete && (
          <Button
            type="button"
            variant="destructive"
            size="icon"
            className="absolute bottom-2 right-2 z-20 size-7"
            onClick={(e) => {
              e.stopPropagation()
              onDelete()
            }}
            aria-label="Delete character"
          >
            <UserRoundX className="h-4 w-4" />
          </Button>
        )}
      </div>
    </Card>
  )
}

export default CharacterSelectCard
