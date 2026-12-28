"use client"

import { Button } from "@d20/ui/button"
import Image from "@d20/ui/native-image"
import { Play } from "@d20/ui/pen-icons"
import { useState } from "react"
import { YOUTUBE_ORIGIN } from "@/components/views/gameplay-video"

type VideoPosterProps = {
  /** The YouTube id. */
  id: string
  /** What the video is, for the player's title and the button's name. */
  title: string
  /** A picture of the game, as lib/images.ts or a list of sizes gives it. */
  poster: { src: string; srcSet?: string; sizes?: string }
}

/** A video that shows a picture of the game until it is pressed, so nothing of YouTube's loads with the page. */
export function VideoPoster({ id, title, poster }: VideoPosterProps) {
  const [playing, setPlaying] = useState(false)
  return (
    <div className="relative aspect-video overflow-hidden rounded-hud border border-brass/55 bg-black shadow-[0_0_0_6px_rgba(28,20,16,.75),0_30px_80px_rgba(0,0,0,.8)]">
      {playing ? (
        <iframe
          // The button that had focus is gone, so the player takes it.
          ref={(frame) => frame?.focus()}
          className="block size-full"
          src={`${YOUTUBE_ORIGIN}/embed/${id}?autoplay=1`}
          title={title}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      ) : (
        <Button variant="plain" aria-label={`Watch ${title}`} onClick={() => setPlaying(true)} className="group block size-full cursor-pointer focus-visible:ring-inset">
          <Image {...poster} alt="" loading="lazy" className="size-full object-cover brightness-[.86] transition-[filter] duration-300 group-hover:brightness-100" />
          <span
            aria-hidden
            className="absolute top-1/2 left-1/2 flex size-16 -translate-1/2 items-center justify-center rounded-full border-2 border-brass-pale bg-black/70 text-accent-200 shadow-[0_0_0_6px_rgba(0,0,0,.35),0_10px_40px_#000] transition-[scale,background-color] duration-200 ease-snap group-hover:scale-108 group-hover:bg-black sm:size-22"
          >
            <Play className="size-7 translate-x-0.5 fill-current sm:size-9" />
          </span>
        </Button>
      )}
    </div>
  )
}
