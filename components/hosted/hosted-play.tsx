"use client"

import { Heading } from "@d20/ui/typography/heading"
import { useCallback, useEffect, useRef, useState } from "react"
import { queueHostedAction, sendHostedChat } from "@/app/_actions/hosted"
import { hostedArt, hostedPending, hostedSave, hostedWork, useHostedSuggest } from "@/apps/desktop/src/hosted"
import { PollPace } from "@/apps/desktop/src/poll-pace"
import { useScenes } from "@/apps/desktop/src/stage-data"
import { StagePlay } from "@/apps/desktop/src/stage-play"
import { Presence } from "@d20/ui/presence"
import { setHostVoice, setNarratorEngine } from "@d20/ui/sound/narrator"
import { hostedNarrator } from "@d20/ui/sound/narrator-hosted"
import { eyebrow, Pill, panel } from "@d20/ui/stage/hud"
import type { ChatLine } from "@d20/ui/stage/journal"
import { RotatePrompt, requestLandscape, usePhonePortrait } from "@d20/ui/stage/rotate-gate"
import type { Id } from "@/convex/_generated/dataModel"
import { sendFeedback } from "@/lib/feedback/client"
import { cn } from "@/lib/utils"

// The narrator is the host's: their app says each sentence in the voice they chose and sends it to the website, and
// the guest plays it (narrator-hosted.ts). The guest only turns it on or off.
let narratorFor: string | null = null
function useHostsNarrator(adventureId: string, voice: string | null | undefined) {
  if (typeof window !== "undefined" && narratorFor !== adventureId) {
    narratorFor = adventureId
    setNarratorEngine(hostedNarrator((key, relayed) => `/api/hosted/${adventureId}/voice/${key}${relayed ? "?relay=1" : ""}`))
  }
  useEffect(() => {
    setHostVoice(voice ?? null)
    return () => setHostVoice(undefined)
  }, [voice])
}

type State = Parameters<typeof hostedSave>[0] & { hostOnline: boolean; userId: string; chat: ChatLine[] }
type HostedMutation = { kind: "idle" } | { kind: "acting" } | { kind: "chatting" }

// A guest's view of a hosted game, polled sequentially from the website. Actions queue for the host's app, which runs the GM.
export function HostedPlay({ adventureId }: { adventureId: string }) {
  const [state, setState] = useState<State | null>(null)
  const [mutation, setMutation] = useState<HostedMutation>({ kind: "idle" })
  const [error, setError] = useState<string | null>(null)
  const shownFailure = useRef<string | null>(null)
  const mutationSeqRef = useRef(0)
  // Polls every 3s while the game moves or the GM works, slowing to 15s while it waits, and not at all while hidden.
  const paceRef = useRef<PollPace | null>(null)
  if (!paceRef.current) paceRef.current = new PollPace(3000, 15000)
  const portrait = usePhonePortrait()
  useHostsNarrator(adventureId, (state?.adventure.host as { voice?: string | null } | undefined)?.voice)
  // The scenes come from the repo's stage, loaded before the stage shows.
  const scenes = useScenes("repo")
  // Phones play in landscape. Android locks it from the player's first tap, iOS keeps the rotate prompt.
  useEffect(() => {
    const lock = () => void requestLandscape()
    window.addEventListener("pointerdown", lock, { once: true })
    return () => window.removeEventListener("pointerdown", lock)
  }, [])
  useEffect(() => {
    const controller = new AbortController()
    const pace = paceRef.current!
    void (async () => {
      let last = ""
      while (!controller.signal.aborted) {
        const seqAtStart = mutationSeqRef.current
        let busy = false
        const res = await fetch(`/api/hosted/${adventureId}`, { cache: "no-store", signal: controller.signal }).catch(() => null)
        if (controller.signal.aborted) return
        const text = res ? await res.text().catch(() => "") : ""
        if (controller.signal.aborted) return
        const body = (() => {
          try {
            return text ? JSON.parse(text) : null
          } catch {
            return null
          }
        })()
        if (res && !res.ok) setError(body?.error ?? "Could not load the game.")
        else if (res && body) {
          busy = text !== last || hostedPending(body)
          // Drop poll responses that started before an optimistic local mutation (e.g. sent chat). Only a changed
          // state is applied, and it counts as seen only once applied.
          if (text !== last && seqAtStart === mutationSeqRef.current) {
            last = text
            setState(body)
          }
        }
        if (!(await pace.after(busy, controller.signal))) return
      }
    })()
    return () => controller.abort()
  }, [adventureId])
  const work = state ? hostedWork(state) : null
  useEffect(() => {
    if (work?.failed && shownFailure.current !== work.failed.id) {
      shownFailure.current = work.failed.id
      setError(work.failed.error)
    }
  }, [work?.failed])
  const act = async (action: Parameters<typeof queueHostedAction>[0]) => {
    mutationSeqRef.current++
    setMutation({ kind: "acting" })
    setError(null)
    try {
      await queueHostedAction(action)
      paceRef.current?.wake()
      return true
    } catch (e) {
      setError(e instanceof Error ? e.message : "The action was not sent.")
      return false
    } finally {
      setMutation({ kind: "idle" })
    }
  }
  // A line in the table chat. The answer is the chat with the line in it, shown without waiting for the next poll.
  const say = async (text: string) => {
    mutationSeqRef.current++
    setMutation({ kind: "chatting" })
    try {
      const chat = await sendHostedChat({ adventureId, text })
      mutationSeqRef.current++
      setState((s) => s && { ...s, chat })
      return true
    } catch (e) {
      setError(e instanceof Error ? e.message : "The message was not sent.")
      return false
    } finally {
      setMutation({ kind: "idle" })
    }
  }
  // The replies come with a poll, so it runs once the job is queued rather than at an idle pace.
  const suggest = useHostedSuggest(state, async (turnId, characterId) => {
    const jobId = await queueHostedAction({ turnId, kind: "suggest", characterId })
    paceRef.current?.wake()
    return jobId
  })
  const onError = useCallback((message: string) => setError(message), [])
  const save = state ? hostedSave(state) : null
  if (!scenes) return null
  return (
    <StagePlay
      save={save}
      busy={mutation.kind === "acting" || Boolean(work?.busy)}
      art={state ? hostedArt(state) : {}}
      controls={(c) => (c as { userId?: string }).userId === state?.userId && (c as { controlledBy?: string }).controlledBy !== "ai"}
      status={state ? (state.hostOnline ? "Hosted · GM online" : "Hosted · GM offline") : ""}
      overlay={!save}
      actions={
        <a href="/">
          <Pill>Leave</Pill>
        </a>
      }
      onReply={(turnId, characterId, text, target) => act({ turnId: turnId as Id<"turns">, kind: "reply", characterId, text, ...(target ? { target } : {}) })}
      onSkip={(turnId, characterId) => act({ turnId: turnId as Id<"turns">, kind: "skip", characterId })}
      onSuggest={suggest}
      onRoll={(turnId, characterId, result, second) => act({ turnId: turnId as Id<"turns">, kind: "roll", characterId, result, second })}
      onContinue={(turnId) => void act({ turnId: turnId as Id<"turns">, kind: "continue" })}
      onReact={(turnId, characterId, take) => act({ turnId: turnId as Id<"turns">, kind: "react", characterId, take })}
      chat={state?.chat}
      onChat={say}
      onFeedback={(draft) => sendFeedback({ ...draft, context: { ...draft.context, hosted: "guest", host: state?.adventure.ownerId ?? "" } })}
      onError={onError}
    >
      <Presence show={Boolean(state && !save)} motion="fade" asChild>
        {state && !save && (
          <div className="absolute inset-0 z-panel grid place-items-center bg-background/70">
            <section className={cn(panel, "enter-pop w-[min(480px,92vw)] p-8 text-center")}>
              <div className={eyebrow}>{state.hostOnline ? "Waiting for the host to start" : "The host is offline"}</div>
              <Heading variant="h1" className="mt-3">{state.adventure.title}</Heading>
            </section>
          </div>
        )}
      </Presence>
      <Presence show={Boolean(state && save && !state.hostOnline)} motion="drop" asChild>
        <div className={cn(panel, "absolute left-1/2 top-28 z-alert -translate-x-1/2 px-5 py-3 text-sm")}>The host's app is offline. Actions wait until it returns.</div>
      </Presence>
      <Presence show={Boolean(error)} motion="drop" asChild>
        <div role="alert" className={cn(panel, "absolute left-1/2 top-28 z-alert w-[min(600px,90vw)] -translate-x-1/2 p-4 text-sm")}>
          <p>{error}</p>
          <Pill className="mt-3" onClick={() => setError(null)}>
            Dismiss
          </Pill>
        </div>
      </Presence>
      {portrait && <RotatePrompt />}
    </StagePlay>
  )
}
