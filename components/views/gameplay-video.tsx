import type { Ref } from "react"

export const YOUTUBE_ORIGIN = "https://www.youtube-nocookie.com"

type GameplayVideoProps = {
  id: string
  title: string
  playerRef?: Ref<HTMLIFrameElement>
  onLoad?: () => void
}

export function GameplayVideo({ id, title, playerRef, onLoad }: GameplayVideoProps) {
  return (
    <div className="aspect-video overflow-hidden rounded-lg border border-accent-200/25 bg-black shadow-float">
      <iframe
        ref={playerRef}
        className="block h-full w-full"
        src={`${YOUTUBE_ORIGIN}/embed/${id}${playerRef ? "?enablejsapi=1" : ""}`}
        title={title}
        loading="lazy"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        referrerPolicy="strict-origin-when-cross-origin"
        allowFullScreen
        onLoad={onLoad}
      />
    </div>
  )
}
