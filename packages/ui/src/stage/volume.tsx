"use client"

import { Slider, SliderControl, SliderIndicator, SliderThumb, SliderTrack } from "@ui-sdk/react/slider"
import { useEffect, useState } from "react"
import { onVolume, setVolume, volume, type VolumeKind } from "../sound/settings"
import { cn } from "../utils"

const LABELS: Record<VolumeKind, string> = { voice: "Voice", effects: "Effects", background: "Background", music: "Music" }

// One of the player's sound levels, 0 to 100, on the stage's settings panel. It sets the level as it is dragged, so the
// sound is heard changing, and it follows the same level moved anywhere else.
export function VolumeSlider({ kind, disabled, className }: { kind: VolumeKind; disabled?: boolean; className?: string }) {
  const [value, setValue] = useState(() => volume(kind))
  useEffect(() => onVolume((k, v) => void (k === kind && setValue(v))), [kind])
  return (
    <Slider
      value={value}
      min={0}
      max={100}
      step={5}
      disabled={disabled}
      onValueChange={(v) => setVolume(kind, v)}
      className={cn("flex items-center gap-3 text-xs data-[disabled]:opacity-50", className)}
    >
      <span className="w-20 shrink-0 text-muted-foreground">{LABELS[kind]}</span>
      <SliderControl className="relative flex h-5 flex-1 cursor-pointer items-center">
        <SliderTrack className="relative h-1 w-full rounded-full bg-foreground/20">
          <SliderIndicator className="rounded-full bg-foreground/70" />
          <SliderThumb
            aria-label={`${LABELS[kind]} volume`}
            className="size-3.5 rounded-full border border-foreground/40 bg-foreground shadow has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-foreground"
          />
        </SliderTrack>
      </SliderControl>
    </Slider>
  )
}
