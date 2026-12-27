"use client"

import { Heading } from "@d20/ui/typography/heading"
import { useUser } from "@clerk/nextjs"
import { useQuery } from "convex/react"
import { Maximize2, MessageSquare } from "@d20/ui/pen-icons"
import { useParams } from "next/navigation"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { fetchMessagesBefore, fetchRecentMessages, sendChatMessage } from "@/app/_actions/chat"
import { Badge } from "@d20/ui/badge"
import { Button, buttonClassName } from "@d20/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@d20/ui/dialog"
import { Input } from "@d20/ui/input"
import { Presence } from "@d20/ui/presence"
import { SpeechButton } from "@d20/ui/speech-button"
import { api } from "@/convex/_generated/api"
import type { Id } from "@/convex/_generated/dataModel"
import { useTurnContext } from "@/lib/context/TurnContext"
import { useWatch } from "@/lib/context/use-watch"
import { cn } from "@/lib/utils"
import { getLastSeenTimestamp, setLastSeenTimestamp } from "@/lib/utils/chat-storage"

type GameChatProps = {
  adventureId?: string
  characterName?: string
  // "floating" is the dialog-behind-a-button used on mobile and in the lobby;
  // "rail" docks the chat inline (turn page right rail) with an expand affordance.
  variant?: "floating" | "rail"
  className?: string
}

type ChatMessage = {
  _id: string
  adventureId: string
  username: string
  characterName?: string
  content: string
  createdAt: number
}

type ChatHistoryState =
  | { kind: "idle"; hasOlder: boolean }
  | { kind: "loading_initial"; hasOlder: boolean }
  | { kind: "loading_older"; hasOlder: boolean }
  | { kind: "error"; message: string; hasOlder: boolean }

type ChatSendState =
  | { kind: "idle" }
  | { kind: "sending" }
  | { kind: "error"; message: string }

const CHAT_PAGE_SIZE = 50

function ChatMessageList({
  messages,
  currentUsername,
  hasOlderMessages,
  isLoadingOlder,
  isLoadingHistory,
  historyError,
  onLoadOlder,
  compact = false,
  hideLoadOlder = false,
  className,
}: {
  messages: ChatMessage[]
  currentUsername?: string
  hasOlderMessages: boolean
  isLoadingOlder: boolean
  isLoadingHistory: boolean
  historyError: string | null
  onLoadOlder: () => Promise<number>
  compact?: boolean
  hideLoadOlder?: boolean
  className?: string
}) {
  const viewportRef = useRef<HTMLDivElement | null>(null)
  const listEndRef = useRef<HTMLDivElement | null>(null)
  const skipNextAutoScroll = useRef(false)

  useEffect(() => {
    if (skipNextAutoScroll.current) {
      skipNextAutoScroll.current = false
      return
    }
    listEndRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [messages.length])

  const handleLoadOlder = async () => {
    const viewport = viewportRef.current
    const previousScrollHeight = viewport?.scrollHeight ?? 0
    const previousScrollTop = viewport?.scrollTop ?? 0
    skipNextAutoScroll.current = true
    const addedCount = await onLoadOlder()
    if (addedCount > 0 && viewport) {
      requestAnimationFrame(() => {
        viewport.scrollTop = viewport.scrollHeight - previousScrollHeight + previousScrollTop
      })
    }
  }

  return (
    <div ref={viewportRef} className={cn("overflow-y-auto rounded-md p-3 bg-black/30", className)}>
      <div className="space-y-3">
        <Presence show={hasOlderMessages && !hideLoadOlder} motion="fade" asChild>
          <div className="flex justify-center">
            <Button loading={isLoadingOlder} loadingLabel="Loading…" variant="outline" size="sm" onClick={handleLoadOlder} disabled={isLoadingOlder || isLoadingHistory}>
              Load Older
            </Button>
          </div>
        </Presence>
        <Presence show={Boolean(historyError)} motion="drop" asChild>
          <div className="text-sm text-red-300 bg-red-950/50 border border-red-900 rounded-md px-3 py-2">{historyError}</div>
        </Presence>
        {isLoadingHistory && messages.length === 0 && <div className="enter-fade text-sm text-white/60 text-center py-8">Loading chat history...</div>}
        {!isLoadingHistory && messages.length === 0 && <div className="enter-fade text-sm text-white/60 text-center py-8">No messages yet.</div>}
        {messages.map((m) => {
          const isMine = currentUsername && m.username === currentUsername
          return (
            <div key={m._id} className={`enter-rise text-sm flex ${isMine ? "justify-end" : "justify-start"}`}>
              <div className="w-[90%]">
                <div className={cn("whitespace-pre-wrap text-white px-3 py-2 rounded-lg", compact ? "text-sm" : "text-sm md:text-lg", isMine ? "bg-primary-700" : "bg-black/70")}>{m.content}</div>
                <div className={`mt-1 text-xs text-white/60 ${isMine ? "text-right" : "text-left"}`}>
                  <span className="text-primary-300">{m.username}</span>
                  {m.characterName && <span className="ml-2 italic opacity-80">{m.characterName}</span>}
                  <span className="ml-2 opacity-80 text-xs font-mono tracking-tight">{new Date(m.createdAt).toLocaleTimeString()}</span>
                </div>
              </div>
            </div>
          )
        })}
        <div ref={listEndRef} />
      </div>
    </div>
  )
}

export default function GameChat({ adventureId, characterName, variant = "floating", className }: GameChatProps) {
  const [open, setOpen] = useState(false)
  const params = useParams<{ adventureId?: string }>()
  const routeAdventureId = params?.adventureId
  const effectiveAdventureId = adventureId ?? routeAdventureId
  const { user, isSignedIn, isLoaded } = useUser()
  const { currentTurn } = useTurnContext()

  const isRail = variant === "rail"
  // The rail chat is always visible; the floating chat is active while its dialog is open.
  const isActive = isRail || open

  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState("")
  const [history, setHistory] = useState<ChatHistoryState>({ kind: "idle", hasOlder: false })
  const [sendState, setSendState] = useState<ChatSendState>({ kind: "idle" })
  const [unseenCount, setUnseenCount] = useState(0)
  const ids = useRef<Set<string>>(new Set())
  const unseenIds = useRef<Set<string>>(new Set())
  const initializedOlderRef = useRef(false)
  const isActiveRef = useRef(isActive)
  const railField = useRef<HTMLInputElement>(null)
  const dialogField = useRef<HTMLInputElement>(null)
  isActiveRef.current = isActive

  const follows = isLoaded && Boolean(isSignedIn) && Boolean(effectiveAdventureId) && effectiveAdventureId !== "demo-adventure"
  const { watch, renew } = useWatch(effectiveAdventureId ?? "", follows)
  const live = useQuery(api.watch.chat, follows && watch ? { watch, limit: CHAT_PAGE_SIZE } : "skip")
  const liveOkRef = useRef(false)
  liveOkRef.current = live?.status === "ok"

  const isLoadingHistory = history.kind === "loading_initial"
  const isLoadingOlder = history.kind === "loading_older"
  const hasOlderMessages = history.hasOlder
  const historyError = history.kind === "error" ? history.message : null

  // Determine default character name for this user from latest messages as fallback
  type Character = { type?: string; userId?: string; name?: string; controlledBy?: string }
  const currentPlayerCharacterName = useMemo(() => {
    const list: Character[] = (currentTurn?.characters as Character[]) || []
    // AI companions carry the owner's userId; they are not "mine" for chat.
    const mine = list.find((c) => c?.type === "pc" && c?.userId === user?.id && c?.controlledBy !== "ai")
    return mine?.name
  }, [currentTurn?.characters, user?.id])

  const defaultCharacterName = useMemo(() => {
    if (characterName) return characterName
    if (currentPlayerCharacterName) return currentPlayerCharacterName
    const lastMine = [...messages].reverse().find((m) => m.characterName)
    return lastMine?.characterName
  }, [characterName, currentPlayerCharacterName, messages])

  const mergeMessages = useCallback((incoming: ChatMessage[], mode: "append" | "prepend" | "replace") => {
    if (mode === "replace") {
      let added = 0
      setMessages((prev) => {
        const byId = new Map(prev.map((message) => [message._id, message]))
        for (const message of incoming) {
          if (!byId.has(message._id)) added += 1
          byId.set(message._id, message)
        }
        const next = Array.from(byId.values()).sort((a, b) => a.createdAt - b.createdAt || a._id.localeCompare(b._id))
        ids.current = new Set(next.map((message) => message._id))
        return next
      })
      return added
    }

    const newMessages = incoming.filter((message) => !ids.current.has(message._id))
    if (newMessages.length === 0) return 0

    for (const message of newMessages) {
      ids.current.add(message._id)
    }
    setMessages((prev) => {
      return mode === "prepend" ? [...newMessages, ...prev] : [...prev, ...newMessages]
    })
    return newMessages.length
  }, [])

  const loadLatestHistory = useCallback(async () => {
    if (!effectiveAdventureId) return
    setHistory((prev) => ({ kind: "loading_initial", hasOlder: prev.hasOlder }))

    try {
      const latest = await fetchRecentMessages(effectiveAdventureId as Id<"adventures">, CHAT_PAGE_SIZE)
      mergeMessages(latest as ChatMessage[], "replace")
      setHistory({ kind: "idle", hasOlder: latest.length === CHAT_PAGE_SIZE })

      if (latest.length > 0) {
        setLastSeenTimestamp(effectiveAdventureId, latest[latest.length - 1].createdAt)
      }
    } catch (error) {
      setHistory((prev) => ({
        kind: "error",
        message: error instanceof Error ? error.message : "Unable to load chat history",
        hasOlder: prev.hasOlder,
      }))
    }
  }, [effectiveAdventureId, mergeMessages])

  const loadOlderMessages = useCallback(async (): Promise<number> => {
    if (!effectiveAdventureId || messages.length === 0 || history.kind === "loading_older" || history.kind === "loading_initial") return 0

    const oldestMessage = messages[0]
    setHistory((prev) => ({ kind: "loading_older", hasOlder: prev.hasOlder }))

    try {
      const older = await fetchMessagesBefore(effectiveAdventureId as Id<"adventures">, oldestMessage.createdAt, CHAT_PAGE_SIZE)
      const addedCount = mergeMessages(older as ChatMessage[], "prepend")
      setHistory({ kind: "idle", hasOlder: older.length === CHAT_PAGE_SIZE })
      return addedCount
    } catch (error) {
      setHistory((prev) => ({
        kind: "error",
        message: error instanceof Error ? error.message : "Unable to load older chat messages",
        hasOlder: prev.hasOlder,
      }))
      return 0
    }
  }, [effectiveAdventureId, history.kind, mergeMessages, messages])

  useEffect(() => {
    initializedOlderRef.current = false
    ids.current = new Set()
    unseenIds.current = new Set()
    setUnseenCount(0)
    setMessages([])
    setHistory({ kind: "idle", hasOlder: false })
  }, [effectiveAdventureId])

  useEffect(() => {
    if (!isActive || !effectiveAdventureId) return
    unseenIds.current = new Set()
    setUnseenCount(0)
    if (liveOkRef.current) return
    void loadLatestHistory()
  }, [effectiveAdventureId, isActive, loadLatestHistory])

  // Live Convex subscription (convex/watch.ts chat): pushes only when new messages land, zero Vercel CPU while idle.
  useEffect(() => {
    if (!effectiveAdventureId || !live) return
    if (live.status === "expired") {
      renew()
      return
    }
    if (live.status !== "ok") return

    const batch = live.messages as ChatMessage[]
    if (!initializedOlderRef.current) {
      initializedOlderRef.current = true
      setHistory((prev) => (prev.kind === "idle" ? { kind: "idle", hasOlder: batch.length === CHAT_PAGE_SIZE } : prev))
    }
    if (batch.length === 0) return

    const addedCount = mergeMessages(batch, "replace")
    if (isActiveRef.current) {
      if (addedCount > 0) {
        const newestTimestamp = Math.max(...batch.map((m) => m.createdAt))
        setLastSeenTimestamp(effectiveAdventureId, newestTimestamp)
      }
    } else {
      const lastSeen = getLastSeenTimestamp(effectiveAdventureId)
      let addedUnseen = 0
      for (const m of batch) {
        if (m.createdAt > lastSeen && !unseenIds.current.has(m._id)) {
          unseenIds.current.add(m._id)
          addedUnseen += 1
        }
      }
      if (addedUnseen > 0) setUnseenCount((prev) => prev + addedUnseen)
    }
  }, [effectiveAdventureId, live, mergeMessages, renew])

  // Handle dialog state changes
  const handleOpenChange = (newOpen: boolean) => {
    setOpen(newOpen)

    if (newOpen && effectiveAdventureId) {
      // Mark all messages as seen when opening
      unseenIds.current = new Set()
      setUnseenCount(0)
      setLastSeenTimestamp(effectiveAdventureId, Date.now())
    }
  }

  async function handleSend() {
    const content = input.trim()
    if (!content || !effectiveAdventureId || sendState.kind === "sending") return
    setInput("")
    setSendState({ kind: "sending" })
    try {
      await sendChatMessage({ adventureId: effectiveAdventureId as Id<"adventures">, content, characterName: defaultCharacterName })
      setSendState({ kind: "idle" })
    } catch (error) {
      setInput(content)
      setSendState({ kind: "error", message: error instanceof Error ? error.message : "Could not send message" })
    }
    // Convex watch subscription delivers the message back; no optimistic append needed
  }

  const currentUsername = user?.username || user?.primaryEmailAddress?.emailAddress?.split("@")[0] || undefined

  const chatInput = (compact: boolean) => (
    <div className={cn("flex flex-col gap-1", compact && "p-2")}>
      {sendState.kind === "error" && <div className="text-xs text-red-300 px-1">{sendState.message}</div>}
      <div className="flex gap-2 items-center">
        <Input
          ref={compact ? railField : dialogField}
          value={input}
          onChange={(e) => {
            setInput(e.target.value)
            if (sendState.kind === "error") setSendState({ kind: "idle" })
          }}
          placeholder="Send a message…"
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault()
              void handleSend()
            }
          }}
        />
        <SpeechButton field={compact ? railField : dialogField} value={input} onChange={setInput} disabled={sendState.kind === "sending"} />
        <Button loading={sendState.kind === "sending"} loadingLabel="Sending…" variant="outline" size={compact ? "sm" : "default"} onClick={() => void handleSend()} disabled={!input.trim() || !effectiveAdventureId || sendState.kind === "sending"}>
          Send
        </Button>
      </div>
    </div>
  )

  const expandedDialogContent = (
    <DialogContent className="w-full max-w-4xl bg-primary-800 text-white border-4 border-primary-600">
      <DialogHeader>
        <DialogTitle>Game Chat</DialogTitle>
      </DialogHeader>
      <div className="flex flex-col gap-3">
        <ChatMessageList
          messages={messages}
          currentUsername={currentUsername}
          hasOlderMessages={hasOlderMessages}
          isLoadingOlder={isLoadingOlder}
          isLoadingHistory={isLoadingHistory}
          historyError={historyError}
          onLoadOlder={loadOlderMessages}
          className="h-80"
        />
        {chatInput(false)}
      </div>
    </DialogContent>
  )

  if (isRail) {
    return (
      <>
        <div className={cn("flex flex-col overflow-hidden rounded-xl bg-primary-800/60 ring ring-primary-700", className)}>
          {/* The whole preview (header + messages) opens the large view; the input row
              below stays interactive. Load-older is hidden here so this region has no
              nested controls — expand to page through history. */}
          <Button variant="plain" type="button" onClick={() => handleOpenChange(true)} className="group flex min-h-0 flex-1 cursor-pointer flex-col text-left transition-opacity duration-100 active:opacity-80" aria-label="Expand chat">
            <div className="flex flex-none items-center justify-between gap-2 px-3 py-2">
              <Heading variant="h5" as="h3">Game Chat</Heading>
              <Maximize2 className="h-4 w-4 text-zinc-300 transition-colors duration-150 group-hover:text-accent-200" aria-hidden />
            </div>
            <ChatMessageList
              messages={messages}
              currentUsername={currentUsername}
              hasOlderMessages={hasOlderMessages}
              isLoadingOlder={isLoadingOlder}
              isLoadingHistory={isLoadingHistory}
              historyError={historyError}
              onLoadOlder={loadOlderMessages}
              compact
              hideLoadOlder
              className="mx-2 min-h-0 flex-1"
            />
          </Button>
          {chatInput(true)}
        </div>
        <Dialog open={open} onOpenChange={handleOpenChange}>
          {expandedDialogContent}
        </Dialog>
      </>
    )
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <div className="relative">
        <DialogTrigger className={buttonClassName(undefined, "sm", "bg-primary-700 ring-4 ring-primary-600 hover:bg-primary-700")}>
            <MessageSquare className="mr-1 h-4 w-4" />
            Chat
          </DialogTrigger>
          <Presence show={unseenCount > 0} motion="pop" asChild>
            <Badge className="bg-primary-400 ring-2 ring-primary-500 absolute -top-2.5 -right-2.5 h-5 w-5 p-0 flex items-center justify-center text-xs font-mono font-bold rounded-full">
              {unseenCount > 99 ? "99+" : unseenCount}
            </Badge>
          </Presence>
        </div>
      {expandedDialogContent}
    </Dialog>
  )
}
