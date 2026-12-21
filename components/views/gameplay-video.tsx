"use client"

import { Button } from "@d20/ui/button"
import { Play } from "@d20/ui/pen-icons"
import { useState } from "react"

// A YouTube id or the base path of a local MP4, JPG and WebVTT file.
export type GameplaySource = string | { file: string }

// Only load the player after a press on the poster or the landing page's Watch Gameplay button.
export function GameplayVideo({ source, title, playing: given, onPlay }: { source: GameplaySource; title: string; playing?: boolean; onPlay?: () => void }) {
  const [own, setOwn] = useState(false)
  const playing = given ?? own
  const [fallback, setFallback] = useState(false)
  const youtube = typeof source === "string"
  const poster = youtube ? `https://i.ytimg.com/vi/${source}/${fallback ? "hqdefault" : "maxresdefault"}.jpg` : `${source.file}.jpg`

  return (
    <div className="relative aspect-video overflow-hidden rounded-lg border border-accent-200/25 bg-black shadow-float">
      {playing && !youtube ? (
        <video className="block h-full w-full" aria-label={title} controls playsInline autoPlay poster={poster} src={`${source.file}.mp4`}>
          <track kind="captions" src={`${source.file}.vtt`} srcLang="en" label="English" default />
        </video>
      ) : playing ? (
        <iframe
          className="h-full w-full"
          src={`https://www.youtube-nocookie.com/embed/${source}?autoplay=1`}
          title={title}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      ) : (
        <Button
          variant="plain"
          onClick={() => {
            setOwn(true)
            onPlay?.()
          }}
          aria-label={`Play ${title}`}
          className="group absolute inset-0 block h-full w-full cursor-pointer focus-visible:outline-none"
        >
          <img src={poster} alt="" loading="lazy" decoding="async" onError={() => setFallback(true)} className="h-full w-full object-cover transition-[scale,filter] duration-500 ease-out group-hover:scale-[1.02] group-hover:brightness-110" />
          {youtube && <span aria-hidden className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(0,0,0,.45)_0%,rgba(0,0,0,.1)_45%,rgba(0,0,0,.55)_100%)]" />}
          <span
            aria-hidden
            className={`absolute ${youtube ? "top-1/2 left-1/2 size-16 -translate-x-1/2 -translate-y-1/2" : "right-3 bottom-3 size-12"} flex items-center justify-center rounded-full border-2 border-accent-200/70 bg-black/60 text-accent-200 shadow-[0_0_0_4px_rgba(0,0,0,.45)] transition-[scale,background-color,border-color,color] duration-200 ease-out group-hover:scale-110 group-hover:border-accent-200 group-hover:bg-black/75 group-hover:text-white group-focus-visible:ring-2 group-focus-visible:ring-primary-400 group-active:scale-95 sm:size-20`}
          >
            <Play className="ml-1 size-7 sm:size-9" />
          </span>
        </Button>
      )}
    </div>
  )
}
