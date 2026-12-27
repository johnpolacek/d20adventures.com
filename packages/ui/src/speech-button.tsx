"use client"

import type { RefObject } from "react"
import { Button } from "./button"
import { Mic } from "./pen-icons"
import { type SpeechField, useSpeechInput } from "./sound/speech-input"
import { toast } from "./toast"
import { Tip } from "./tooltip"
import { cn } from "./utils"

/** A microphone that types what the player says into a field. Draws nothing where the browser cannot hear speech. */
export function SpeechButton({ field, value, onChange, disabled, className }: {
  field: RefObject<SpeechField | null>
  value: string
  onChange: (text: string) => void
  disabled?: boolean
  className?: string
}) {
  const { supported, listening, toggle } = useSpeechInput({ field, value, onChange, disabled, onProblem: (message) => toast.error(message) })
  if (!supported) return null
  return (
    <Tip label={listening ? "Stop Listening" : "Speak"}>
      <Button
        variant="plain"
        type="button"
        disabled={disabled}
        aria-label="Speak instead of typing"
        aria-pressed={listening}
        onClick={() => {
          toggle()
          field.current?.focus({ preventScroll: true })
        }}
        className={cn(
          "grid size-7 shrink-0 place-items-center rounded-hud border border-transparent text-soft-foreground transition-[color,background-color,border-color,scale] duration-150 ease-snap hover:text-accent focus-visible:outline-2 focus-visible:outline-accent active:scale-95 disabled:opacity-50",
          listening && "border-accent bg-accent/20 text-accent",
          className
        )}
      >
        <Mic aria-hidden="true" className={cn("size-4", listening && "motion-safe:animate-pulse")} />
      </Button>
    </Tip>
  )
}
