"use client"

import { Button } from "@d20/ui/button"
import { Play } from "@d20/ui/pen-icons"
import { useState } from "react"

// A gameplay video that costs nothing until it is asked for: its poster and a play button, which give way to
// YouTube's player on a press. The player is some hundreds of kilobytes, and most visitors scroll past.
//
// It keeps its own state unless `playing` is given, where a button elsewhere on the page starts it too. `aspect` is
// the picture's width over its height where a recording is not 16 by 9, so the poster fills its frame.
export function GameplayVideo({ id, title, aspect, playing: given, onPlay }: { id: string; title: string; aspect?: string; playing?: boolean; onPlay?: () => void }) {
  const [own, setOwn] = useState(false)
  const playing = given ?? own
  // Not every video has the large poster, so a missing one falls back to the size every video has.
  const [poster, setPoster] = useState(`https://i.ytimg.com/vi/${id}/maxresdefault.jpg`)

  return (
    <div className="relative aspect-video overflow-hidden rounded-lg border border-accent-200/25 bg-black shadow-float" style={aspect ? { aspectRatio: aspect } : undefined}>
      {playing ? (
        <iframe
          className="h-full w-full"
          src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1`}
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
          <img src={poster} alt="" loading="lazy" decoding="async" onError={() => setPoster(`https://i.ytimg.com/vi/${id}/hqdefault.jpg`)} className="h-full w-full object-cover transition-[scale,filter] duration-500 ease-out group-hover:scale-[1.02] group-hover:brightness-110" />
          <span aria-hidden className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(0,0,0,.45)_0%,rgba(0,0,0,.1)_45%,rgba(0,0,0,.55)_100%)]" />
          <span
            aria-hidden
            className="absolute top-1/2 left-1/2 flex size-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-accent-200/70 bg-black/60 text-accent-200 shadow-[0_0_0_4px_rgba(0,0,0,.45)] transition-[scale,background-color,border-color,color] duration-200 ease-out group-hover:scale-110 group-hover:border-accent-200 group-hover:bg-black/75 group-hover:text-white group-focus-visible:ring-2 group-focus-visible:ring-primary-400 group-active:scale-95 sm:size-20"
          >
            <Play className="ml-1 size-7 sm:size-9" />
          </span>
        </Button>
      )}
    </div>
  )
}
