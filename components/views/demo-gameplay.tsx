"use client"

import { Button } from "@d20/ui/button"
import { useClerk, useUser } from "@clerk/nextjs"
import Link from "next/link"
import { createContext, type ReactNode, useContext, useRef, useState } from "react"
import { startSignIn } from "@/components/nav/sign-in"
import { type GameplaySource, GameplayVideo } from "@/components/views/gameplay-video"

// The parts of the demo's landing page that a press changes: the picture of the game, which plays its video where it
// stands, the Watch Gameplay button beside Play that starts that same video, and Play itself.

type Gameplay = { playing: boolean; play: () => void; frame: React.RefObject<HTMLElement | null> }
const GameplayContext = createContext<Gameplay | null>(null)

/** Holds whether the video is playing, for the frame and the button that share it. */
export function GameplayProvider({ children }: { children: ReactNode }) {
  const [playing, setPlaying] = useState(false)
  const frame = useRef<HTMLElement | null>(null)
  const play = () => {
    const video = frame.current?.querySelector("video")
    if (video?.paused) void video.play().catch(() => {})
    setPlaying(true)
    // On a phone the frame may be off screen above the button.
    frame.current?.scrollIntoView({ block: "nearest", behavior: "smooth" })
  }
  return <GameplayContext.Provider value={{ playing, play, frame }}>{children}</GameplayContext.Provider>
}

/** The picture of the game, in a frame with the stage's crisp corners. A press plays the video in place. */
export function GameFrame({ source, title, caption, className }: { source: GameplaySource; title: string; caption?: string; className?: string }) {
  const gameplay = useContext(GameplayContext)
  return (
    <figure ref={gameplay?.frame} className={className}>
      <div className="relative rounded-hud shadow-[0_0_0_6px_rgba(0,0,0,.55),0_30px_80px_rgba(0,0,0,.85),0_0_90px_color-mix(in_srgb,var(--color-primary-400)_35%,transparent)] [&>div]:rounded-hud [&>div]:border-accent-200/45">
        <GameplayVideo source={source} title={title} playing={gameplay?.playing} onPlay={gameplay?.play} />
        {!gameplay?.playing && <span className="absolute -top-3 left-4 rounded-hud border border-accent-300 bg-black px-2.5 py-1 font-sans text-3xs font-semibold tracking-label text-accent-300 uppercase">The Real Game</span>}
      </div>
      {caption && <figcaption className="mt-4 font-sans text-sm text-white/60 max-lg:hidden">{caption}</figcaption>}
    </figure>
  )
}

/** The second choice beside Play: it starts the video in the frame. */
export function WatchGameplay({ className }: { className?: string }) {
  const gameplay = useContext(GameplayContext)
  if (!gameplay) return null
  return (
    <Button variant="ring" className={className} onClick={gameplay.play}>
      Watch Gameplay
    </Button>
  )
}

/**
 * Play. A signed-out visitor is signed in where they stand and comes back to `href`, which carries the adventure's one
 * hero, so the game starts with no page between. Before the page wakes, or signed in, it is a plain link there.
 */
export function PlayDemo({ href, className }: { href: string; className?: string }) {
  const { isLoaded, isSignedIn } = useUser()
  const clerk = useClerk()
  return (
    <Button
      variant="epic"
      size="lg"
      className={className}
      render={
        <Link
          href={href}
          onClick={(event) => {
            if (!isLoaded || isSignedIn) return
            event.preventDefault()
            startSignIn(clerk, href)
          }}
        />
      }
    >
      Play
    </Button>
  )
}
