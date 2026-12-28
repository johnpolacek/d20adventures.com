"use client"

import { Button } from "@d20/ui/button"
import { useClerk, useUser } from "@clerk/nextjs"
import Link from "next/link"
import { type ComponentProps, createContext, type ReactNode, useContext, useRef } from "react"
import { startSignIn } from "@/components/nav/sign-in"
import { GameplayVideo, YOUTUBE_ORIGIN } from "@/components/views/gameplay-video"

type Gameplay = { play: () => void; onLoad: () => void; frame: React.RefObject<HTMLIFrameElement | null> }
const GameplayContext = createContext<Gameplay | null>(null)

/** Watch Gameplay starts or resumes the same player the visitor can control directly. */
export function GameplayProvider({ children }: { children: ReactNode }) {
  const frame = useRef<HTMLIFrameElement | null>(null)
  const requested = useRef(false)
  const start = () => frame.current?.contentWindow?.postMessage(JSON.stringify({ event: "command", func: "playVideo", args: [] }), YOUTUBE_ORIGIN)
  const play = () => {
    frame.current?.scrollIntoView({ block: "nearest", behavior: "smooth" })
    requested.current = true
    start()
  }
  const onLoad = () => {
    // A click can arrive before the lazy iframe is ready to receive it.
    if (requested.current) start()
    requested.current = false
  }
  return <GameplayContext.Provider value={{ play, onLoad, frame }}>{children}</GameplayContext.Provider>
}

export function GameFrame({ id, title, caption, className }: { id: string; title: string; caption?: string; className?: string }) {
  const gameplay = useContext(GameplayContext)
  return (
    <figure className={className}>
      <div className="rounded-hud shadow-[0_0_0_6px_rgba(0,0,0,.55),0_30px_80px_rgba(0,0,0,.85),0_0_90px_color-mix(in_srgb,var(--color-primary-400)_35%,transparent)] [&>div]:rounded-hud [&>div]:border-accent-200/45">
        <GameplayVideo id={id} title={title} playerRef={gameplay?.frame} onLoad={gameplay?.onLoad} />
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
 * A link into a demo. A signed-out visitor is signed in where they stand and comes back to `href`, which carries the
 * adventure's one hero, so the game starts with no page between. Before the page wakes, or signed in, it is a plain link.
 */
export function PlayLink({ href, onClick, ...props }: Omit<ComponentProps<typeof Link>, "href"> & { href: string }) {
  const { isLoaded, isSignedIn } = useUser()
  const clerk = useClerk()
  return (
    <Link
      {...props}
      href={href}
      onClick={(event) => {
        onClick?.(event)
        if (!isLoaded || isSignedIn) return
        event.preventDefault()
        startSignIn(clerk, href)
      }}
    />
  )
}

export function PlayDemo({ href, className }: { href: string; className?: string }) {
  return (
    <Button variant="epic" size="lg" className={className} render={<PlayLink href={href} />}>
      Play
    </Button>
  )
}
