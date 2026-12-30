"use client"

import { useUser } from "@clerk/nextjs"
import { playableHero } from "@d20/gm-core/character/hero-draft"
import type { LobbyFiguresState } from "@d20/gm-core/host/figures"
import { ArrowLeft, ChevronDown, Sparkles } from "@d20/ui/pen-icons"
import { useParams } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import slugify from "slugify"
import { claimSeat, joinAdventure, requestSeat } from "@/app/_actions/join-adventure"
import { Button } from "@d20/ui/button"
import Image from "@d20/ui/native-image"
import { Presence, Swap } from "@d20/ui/presence"
import { scrollToTop } from "@d20/ui/scroll"
import { siteLabel } from "@d20/ui/site"
import { NewHero } from "@/components/heroes/new-hero"
import type { Id } from "@/convex/_generated/dataModel"
import type { HeroCreation } from "@/lib/heroes/creation"
import { pictureAt } from "@/lib/images"
import { cn } from "@/lib/utils"
import type { Adventure } from "@/types/adventure"
import type { AdventurePlan } from "@/types/adventure-plan"
import type { PC, PCTemplate } from "@/types/character"
import { CharacterSheetModal } from "./character-sheet-modal"
import GameChat from "./game-chat"
import { CreateHeroCard, HeroCard, HeroRow, HeroRows, HeroTag } from "./hero-row"
import { PollPace } from "@/apps/desktop/src/poll-pace"
import { InviteLink } from "./invite-link"
import { LobbyIntro } from "./invite-sign-in"
import { HeroArtWizard } from "./hero-art-wizard"
import { LobbyFigurePicker } from "./lobby-figure-picker"
import { StartAdventureButton } from "./start-adventure-button"

// A hosted game's seats for guests when the page loaded: the held heroes still open, the seat this guest's link
// names ("any" for a hero of their own), how many seats take a guest's own hero, whether the host approves this
// guest's hero, whether the host removed this guest, how many held seats are kept for a host who plays the hero
// their guests leave, how many more of their own heroes this guest may bring, their heroes waiting on the host, and
// their latest request with the host's answer.
type SeatRequest = { name: string; status: "pending" | "rejected" | "removed"; note?: string; kind?: "open" | "claim" }
type ClaimableSeat = { characterId: string; heroId: string; reclaim: boolean }
type OpenSeats = { open: number; flex?: boolean; approve: boolean; removed: boolean; keep?: number; more?: number; bring?: number; pending?: string[]; request?: SeatRequest; claimable?: ClaimableSeat[] }
export type LobbyInvite = OpenSeats & { seats: PCTemplate[]; as?: string }

type LobbyMutation =
  | { kind: "idle" }
  | { kind: "joining"; characterId: string }
  | { kind: "asking"; characterId: string }
  | { kind: "claiming"; characterId: string }
  | { kind: "adding_ai"; characterId: string }
  | { kind: "removing_ai"; characterId: string }

type GuestView =
  | { kind: "signed_out" }
  | { kind: "seated_only" }
  | { kind: "table_full" }
  | { kind: "waiting_approval"; pendingNames: string[] }
  | { kind: "choosing" }

interface AdventureLobbyProps {
  adventure: Adventure
  adventurePlan?: AdventurePlan
  invite?: LobbyInvite
  // The GM runs in the host's app, so only the host starts the game.
  hosted?: boolean
  // Whether the host's app is open, so a guest knows if the game can start soon.
  hostOnline?: boolean
  // Hosted table's 3D figure policy, assigned figures, A-pose previews, and live build jobs.
  lobbyFigures?: LobbyFiguresState
  // Adventure races, classes, and hooks for building a custom hero inline on this page.
  creation?: HeroCreation
}

const wellClass = "rounded-xl border border-white/10 bg-[#0d0d13]/90 p-4 shadow-[inset_0_2px_8px_rgba(0,0,0,0.45)] sm:p-5"

// First name for a compact CTA ("Join as Thalbern") when it stays short enough for a 4-column card.
// `busyLabel` is the short one the button shows, at the same width, while it works.
function joinButton(name: string, busy: boolean, ask?: boolean): { label: string; busy: boolean; busyLabel: string } {
  if (ask) return { label: "Ask to Join", busy, busyLabel: "Asking…" }
  const first = name.trim().split(/\s+/)[0] ?? ""
  return { label: first && first.length <= 10 ? `Join as ${first}` : "Join", busy, busyLabel: "Joining…" }
}

// Circular party seat medallions shown on the right side of the stage banner.
function PartyMedallions(props: {
  seated: PC[]
  hostHero?: PCTemplate
  totalSeats: number
  pendingCount: number
  isMine: (pc: PC) => boolean
  onOpen: (character: PC | PCTemplate) => void
  // Smaller seats without names, for the folded banner.
  compact?: boolean
}) {
  const ring = cn("transition-[width,height,box-shadow] duration-500 ease-out", props.compact ? "size-9" : "size-12 sm:size-[3.25rem]")
  const name = cn("w-full truncate font-sans text-2xs transition-[max-height,opacity] duration-500 ease-out", props.compact ? "max-h-0 opacity-0" : "max-h-5 opacity-100")
  const seat = cn("group flex flex-col items-center text-center transition-[width,gap,transform] duration-500 ease-out", props.compact ? "w-10 gap-0" : "w-14 gap-1.5")
  const filledCount = props.seated.length + (props.hostHero ? 1 : 0)
  const shownTotal = Math.max(filledCount + props.pendingCount, Math.min(props.totalSeats, 6))
  const openCount = Math.max(0, shownTotal - filledCount - props.pendingCount)

  return (
    <div className="flex flex-col items-start gap-2.5 lg:items-end">
      <div className={siteLabel}>
        Party · {props.seated.length} of {props.totalSeats}
      </div>
      <div className={cn("flex flex-wrap items-start transition-[gap] duration-500 ease-out", props.compact ? "gap-2" : "gap-3")}>
        {props.seated.map((pc) => {
          const mine = props.isMine(pc)
          const ai = pc.controlledBy === "ai"
          return (
            <Button
              key={pc.id}
              variant="plain"
              type="button"
              onClick={() => props.onOpen(pc)}
              className={cn(seat, "hover:-translate-y-0.5 active:scale-95")}
            >
              <span
                className={cn(
                  "relative overflow-hidden rounded-full bg-black/75 ring-2",
                  ring,
                  mine
                    ? "ring-accent-300 shadow-[0_0_18px_rgba(252,211,77,0.3)]"
                    : ai
                      ? "ring-sky-400/80 shadow-[0_0_14px_rgba(56,189,248,0.2)]"
                      : "ring-primary-300/80"
                )}
              >
                {pc.image && (
                  <Image
                    src={pictureAt(pc.image, 96)}
                    alt={pc.name}
                    fill
                    className="object-cover object-[50%_15%]"
                    onError={(e) => (e.currentTarget.style.display = "none")}
                  />
                )}
              </span>
              <span className={cn(name, "font-medium", mine ? "text-accent-200" : "text-white/85")}>
                {pc.name.split(" ")[0]}
              </span>
            </Button>
          )
        })}

        {props.hostHero && (
          <Button
            variant="plain"
            type="button"
            onClick={() => props.onOpen(props.hostHero!)}
            className={cn(seat, "hover:-translate-y-0.5 active:scale-95")}
          >
            <span className={cn("relative overflow-hidden rounded-full bg-black/75 ring-2 ring-accent-300/60", ring)}>
              {props.hostHero.image && (
                <Image
                  src={pictureAt(props.hostHero.image, 96)}
                  alt={props.hostHero.name}
                  fill
                  className="object-cover object-[50%_15%]"
                  onError={(e) => (e.currentTarget.style.display = "none")}
                />
              )}
            </span>
            <span className={cn(name, "font-medium text-accent-200/85")}>Host</span>
          </Button>
        )}

        {Array.from({ length: props.pendingCount }).map((_, idx) => (
          <div key={`pending-${idx}`} className={seat}>
            <span className={cn("grid place-items-center rounded-full border border-dashed border-accent-300/60 bg-accent-300/10 font-display text-sm text-accent-200", ring)}>
              ◇
            </span>
            <span className={cn(name, "text-accent-200/80")}>Pending</span>
          </div>
        ))}

        {Array.from({ length: openCount }).map((_, idx) => (
          <div key={`open-${idx}`} className={seat}>
            <span className={cn("grid place-items-center rounded-full border border-dashed border-white/25 bg-black/55 font-display text-sm text-white/35", ring)}>
              ◇
            </span>
            <span className={cn(name, "text-white/45")}>Open</span>
          </div>
        ))}
      </div>
    </div>
  )
}

// Waiting room of an existing adventure, before it begins
export default function AdventureLobby({ adventure: initialAdventure, adventurePlan, invite, hosted, hostOnline, lobbyFigures: initialLobbyFigures, creation }: AdventureLobbyProps) {
  const { user, isSignedIn, isLoaded } = useUser()
  const params = useParams()
  const [mutation, setMutation] = useState<LobbyMutation>({ kind: "idle" })
  const mutationSeqRef = useRef(0)
  const [modalCharacter, setModalCharacter] = useState<PC | PCTemplate | null>(null)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [creatingHero, setCreatingHero] = useState(false)
  const [adventure, setAdventure] = useState(initialAdventure)
  const [userCharacters, setUserCharacters] = useState<PCTemplate[]>([])
  const [isLoadingUserChars, setIsLoadingUserChars] = useState(false)
  const [joinError, setJoinError] = useState<string | null>(null)
  const [playerNames, setPlayerNames] = useState<Record<string, string>>({})
  const hasFetchedUserChars = useRef(false)
  // The open seats and this guest's request, kept current by the poll below.
  const [seat, setSeat] = useState<OpenSeats>({
    open: invite?.open ?? 0,
    flex: invite?.flex,
    approve: invite?.approve ?? false,
    removed: invite?.removed ?? false,
    keep: invite?.keep,
    more: invite?.more,
    bring: invite?.bring,
    pending: invite?.pending,
    request: invite?.request,
    claimable: invite?.claimable,
  })
  const [changingHero, setChangingHero] = useState(false)
  // Whether the host's app is open, kept current by the poll below.
  const [online, setOnline] = useState(hostOnline)
  const [figuresState, setFiguresState] = useState<LobbyFiguresState | undefined>(initialLobbyFigures)
  const activeFigureJobRef = useRef(false)
  activeFigureJobRef.current = Boolean([...(figuresState?.jobs ?? []), ...(figuresState?.paints ?? [])].some((j) => j.status === "queued" || j.status === "running"))

  const paceRef = useRef<PollPace | null>(null)
  // Art just asked for or chosen. A poll already on its way read the table before it, and the next comes at once.
  const updateFigures = (next: LobbyFiguresState) => {
    mutationSeqRef.current++
    setFiguresState(next)
    paceRef.current?.wake()
  }

  // Sequential AbortController poller for adventure updates (only when signed in). Every 6s while the lobby changes,
  // slowing to 30s while it waits, and not at all while hidden.
  useEffect(() => {
    if (!isSignedIn) return

    const controller = new AbortController()
    const pace = new PollPace(6000, 30000)
    paceRef.current = pace

    void (async () => {
      let last = ""
      if (!(await pace.wait(pace.baseMs, controller.signal))) return
      for (;;) {
        const seq = mutationSeqRef.current
        let changed = false
        try {
          const response = await fetch(`/api/adventure/${params.adventureId}`, {
            cache: "no-store",
            signal: controller.signal,
          })
          if (response.ok && !controller.signal.aborted) {
            const text = await response.text()
            changed = text !== last
            if (changed && !controller.signal.aborted && seq === mutationSeqRef.current) {
              last = text
              const updatedAdventure = JSON.parse(text)
              setAdventure(updatedAdventure)
              if (updatedAdventure.seat) setSeat(updatedAdventure.seat)
              if (typeof updatedAdventure.hostOnline === "boolean") setOnline(updatedAdventure.hostOnline)
              if (updatedAdventure.lobbyFigures) setFiguresState(updatedAdventure.lobbyFigures)
            }
          }
        } catch (error) {
          if (controller.signal.aborted) return
          console.error("Failed to poll adventure updates:", error)
        }
        if (!(await pace.after(changed || activeFigureJobRef.current, controller.signal))) return
      }
    })()

    return () => controller.abort()
  }, [params.adventureId, isSignedIn])

  useEffect(() => {
    if (isLoaded) {
      scrollToTop()
    }
  }, [isLoaded])

  useEffect(() => {
    const party = adventure.party
    const userCharacter = party?.find((pc) => pc.userId === user?.id && pc.controlledBy !== "ai")

    // A seated guest may still bring more of their own heroes to open seats.
    if (isSignedIn && (!userCharacter || seat.open > 0) && !hasFetchedUserChars.current) {
      hasFetchedUserChars.current = true
      setIsLoadingUserChars(true)
      fetch(`/api/user-characters?userId=${user?.id}`)
        .then(async (res) => {
          const heroes = res.ok ? await res.json() : null
          if (!Array.isArray(heroes)) throw new Error(`Could not load your heroes (${res.status}).`)
          setUserCharacters(heroes)
        })
        .catch((error) => {
          // Asked for again the next time a seat opens.
          hasFetchedUserChars.current = false
          console.error(error)
        })
        .finally(() => setIsLoadingUserChars(false))
    }
  }, [isSignedIn, user?.id, seat.open > 0])

  // Fetch player names for characters in the party, once per change in who is at the table.
  const partyUserIds = [...new Set((adventure.party || []).map((pc) => pc.userId).filter(Boolean))].sort().join(",")
  useEffect(() => {
    if (!isSignedIn || !partyUserIds) return
    fetch("/api/users/lookup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids: partyUserIds.split(",") }),
    })
      .then((res) => res.json())
      .then((data) => setPlayerNames(data.users || {}))
      .catch((err) => console.error("Failed to fetch player names:", err))
  }, [partyUserIds, isSignedIn])

  const handleJoinAdventure = async (characterId: string) => {
    if (mutation.kind !== "idle") return

    mutationSeqRef.current++
    setMutation({ kind: "joining", characterId })
    setJoinError(null)

    try {
      await joinAdventure({
        settingId: params.settingId as string,
        adventurePlanId: params.adventurePlanId as string,
        adventureId: adventure.id,
        characterId,
      })
      // The redirect happens in the server action
      // Note: redirect() throws NEXT_REDIRECT which is expected behavior, not an error
    } catch (error) {
      // Don't reset state for redirect errors - let the redirect complete
      const isRedirectError = error && typeof error === "object" && "digest" in error && String((error as { digest?: string }).digest).includes("NEXT_REDIRECT")
      if (isRedirectError) return

      console.error("Failed to join adventure:", error)
      setJoinError(error instanceof Error ? error.message : "Failed to join adventure")
      setMutation({ kind: "idle" })
    }
  }

  // Takes an open seat with one of the guest's own heroes, or asks the host for it where the host approves heroes.
  const handleAskForSeat = async (characterId: string, name: string) => {
    if (mutation.kind !== "idle") return
    mutationSeqRef.current++
    setMutation({ kind: "asking", characterId })
    setJoinError(null)
    const { seated, error }: { seated?: boolean; error?: string } = await requestSeat({ adventureId: adventure.id, characterId }).catch(() => ({ error: "That seat could not be taken." }))
    // Seated at once: enter play directly if the game is already in progress, else reload as a seated player.
    if (seated) {
      return window.location.replace(
        adventure.status === "active" ? `/play/${adventure.id}` : window.location.pathname + window.location.search
      )
    }
    if (error) setJoinError(error)
    else {
      mutationSeqRef.current++
      setSeat((s) => ({ ...s, bring: Math.max(0, (s.bring ?? 1) - 1), pending: [...(s.pending ?? []), name], request: { name, status: "pending", kind: "open" } }))
      setChangingHero(false)
    }
    setMutation({ kind: "idle" })
  }

  // Claims (or reclaims) an existing AI-held party seat mid-game.
  const handleClaimSeat = async (characterId: string, name: string) => {
    if (mutation.kind !== "idle") return
    mutationSeqRef.current++
    setMutation({ kind: "claiming", characterId })
    setJoinError(null)
    const { seated, error } = await claimSeat({ adventureId: adventure.id, characterId }).catch(() => ({ seated: false, error: "That seat could not be claimed." }))
    if (seated) {
      return window.location.replace(`/play/${adventure.id}`)
    }
    if (error) setJoinError(error)
    else {
      mutationSeqRef.current++
      setSeat((s) => ({ ...s, pending: [...(s.pending ?? []), name], request: { name, status: "pending", kind: "claim" } }))
      setChangingHero(false)
    }
    setMutation({ kind: "idle" })
  }

  // Seated by the host's approval while this page was open. It loaded for a guest, without the turn stream, so it
  // loads again as a player (or enters active play directly when approved mid-game).
  const mine = (pc: PC) => pc.userId === user?.id && pc.controlledBy !== "ai"
  const seatedSinceLoad = Boolean(user?.id && adventure.party?.some(mine) && !initialAdventure.party?.some(mine))
  // Removed by the host while this page was open: it loads again as a guest.
  const removedSinceLoad = Boolean(user?.id && seat.request?.status === "removed" && initialAdventure.party?.some(mine) && !adventure.party?.some(mine))
  useEffect(() => {
    if (invite && seatedSinceLoad) {
      window.location.replace(adventure.status === "active" ? `/play/${adventure.id}` : window.location.pathname)
    } else if (invite && removedSinceLoad) {
      window.location.replace(window.location.pathname)
    }
  }, [invite, seatedSinceLoad, removedSinceLoad, adventure.status, adventure.id])

  // Add a handler for clicking a character slot to open the modal
  const handlePartySlotClick = (character: PC | PCTemplate) => {
    setModalCharacter(character)
    setIsModalOpen(true)
  }

  const [showAiCompanions, setShowAiCompanions] = useState(false)

  const handleAddAiCompanion = async (characterId: string) => {
    if (mutation.kind !== "idle") return
    mutationSeqRef.current++
    setMutation({ kind: "adding_ai", characterId })
    setJoinError(null)
    try {
      const { addAiCompanionAction } = await import("@/app/_actions/manage-ai-companions")
      await addAiCompanionAction({ adventureId: adventure.id as Id<"adventures">, characterId })
      const response = await fetch(`/api/adventure/${params.adventureId}`, { cache: "no-store" })
      if (response.ok) {
        mutationSeqRef.current++
        setAdventure(await response.json())
      }
    } catch (error) {
      console.error("Failed to add AI companion:", error)
      setJoinError(error instanceof Error ? error.message : "Failed to add AI companion")
    } finally {
      setMutation({ kind: "idle" })
    }
  }

  const handleRemoveAiCompanion = async (characterId: string) => {
    if (mutation.kind !== "idle") return
    mutationSeqRef.current++
    setMutation({ kind: "removing_ai", characterId })
    setJoinError(null)
    try {
      const { removeAiCompanionAction } = await import("@/app/_actions/manage-ai-companions")
      await removeAiCompanionAction({ adventureId: adventure.id as Id<"adventures">, characterId })
      const response = await fetch(`/api/adventure/${params.adventureId}`, { cache: "no-store" })
      if (response.ok) {
        mutationSeqRef.current++
        setAdventure(await response.json())
      }
    } catch (error) {
      console.error("Failed to remove AI companion:", error)
      setJoinError(error instanceof Error ? error.message : "Failed to remove AI companion")
    } finally {
      setMutation({ kind: "idle" })
    }
  }

  if (!isLoaded) {
    return null
  }

  const party = adventure.party
  const userCharacter = party?.find((pc) => pc.userId === user?.id && pc.controlledBy !== "ai")
  const notSeated = (pc: PCTemplate) => !party?.some((partyMember) => partyMember.id === pc.id)
  // In a game with seats for guests, a guest takes a held hero (the one their link names, or any still open) or
  // asks the host for an open seat with a hero of their own.
  const unseated = invite?.seats.filter(notSeated) ?? []
  const openSeats = unseated.length > (seat.keep ?? 0) ? unseated : []
  const hostSeat = seat.keep ? { hero: unseated.length === 1 ? unseated[0] : undefined } : undefined
  const namedSeat = openSeats.find((pc) => pc.id === invite?.as)
  // A guest the host removed takes no held seat. They may ask for an open one.
  const heldSeats = seat.removed || (invite?.as === "any" && seat.open > 0) ? [] : namedSeat ? [namedSeat] : openSeats
  // A seated guest whose link names another open hero may take that one too, as may one with heroes left to choose.
  const another = Boolean(invite && userCharacter && (namedSeat || (seat.more ?? 0) > 0) && !seat.removed)
  const availableCharacters = userCharacter && !another ? [] : invite ? heldSeats : adventurePlan?.premadePlayerCharacters?.filter(notSeated) || []
  const waitingOnHost = Boolean(seat.pending?.length) && !changingHero
  // How many more of their own heroes this guest may bring. A page from before the limit took one.
  const bringLeft = seat.bring ?? (userCharacter || seat.pending?.length ? 0 : 1)
  // A seated guest with heroes left to bring.
  const bringMore = Boolean(invite && userCharacter && seat.open > 0 && bringLeft > 0 && !seat.removed)
  const mutationBusy = mutation.kind !== "idle"
  // Join seats a guest's own hero at once. Ask to join waits for the host.
  const ownHeroButton = (id: string, name: string) => {
    const busy = invite ? mutation.kind === "asking" && mutation.characterId === id : mutation.kind === "joining" && mutation.characterId === id
    return joinButton(name, busy, Boolean(invite && seat.approve))
  }
  const bringOwn = Boolean(invite) && seat.open > 0 && (!namedSeat || seat.removed) && (bringLeft > 0 || changingHero)
  // Their heroes not already at the table, nor a copy of a hero offered beside them.
  const ownHeroes = userCharacters.filter((c) => playableHero(c) && !party?.some((p) => p.id === c.id || p.name === c.name))
  const isOwner = user?.id === adventure.ownerId
  // In a hosted game the host invites and starts, from their app.
  const guestOfHost = Boolean(hosted && !isOwner)
  // The host of a hosted game seats heroes and starts from their app. Here they see the table and the invite link.
  const hostOfGame = Boolean(hosted && isOwner)

  // Generate the invite link for the lobby
  const inviteLink = typeof window !== "undefined" ? `${window.location.origin}/settings/${params.settingId}/${params.adventurePlanId}/${adventure.id}` : ""
  // Calculate min and max party size. The host sets a hosted game's party in their app, so its host starts with any
  // hero seated, as the app does.
  const minParty = hosted ? 1 : adventurePlan?.party?.[0] || 1
  const maxParty = adventurePlan?.party?.[1] || 4
  const currentPartySize = party?.length || 0
  const canStartAdventure = currentPartySize >= minParty
  const partyIsFull = currentPartySize >= maxParty
  const hasEmptySlots = (party?.length || 0) < maxParty
  const inProgress = Boolean(hosted && adventure.status === "active")
  const claimableSeats = inProgress && !userCharacter && !hostOfGame
    ? (seat.claimable ?? [])
        .map((entry) => {
          const pc = party?.find(
            (p) =>
              p.controlledBy === "ai" &&
              (p.id === entry.heroId || entry.characterId.endsWith(`/${p.id}.json`))
          )
          return pc ? { ...entry, pc } : null
        })
        .filter((x): x is ClaimableSeat & { pc: PC } => Boolean(x))
        .sort((a, b) => Number(b.reclaim) - Number(a.reclaim))
    : []
  const seats = invite ? (party?.length ?? 0) + (seat.flex ? 0 : unseated.length) + seat.open : maxParty
  const seated = [...(party ?? [])].sort((a, b) => Number(mine(b)) - Number(mine(a)))
  const ownChoices = !invite || bringOwn ? ownHeroes.filter((c) => !availableCharacters.some((a) => a.name === c.name)) : []
  // Derived guest view: what seat-selection state the signed-in user is in.
  const guestView: GuestView = !isSignedIn
    ? { kind: "signed_out" }
    : hostOfGame || (userCharacter && !another && !bringMore)
      ? { kind: "seated_only" }
      : invite && availableCharacters.length === 0 && claimableSeats.length === 0 && seat.open < 1 && !seat.removed
        ? { kind: "table_full" }
        : waitingOnHost && (seat.open > 0 || claimableSeats.length > 0)
          ? { kind: "waiting_approval", pendingNames: seat.pending ?? [] }
          : { kind: "choosing" }
  const joining = guestView.kind === "table_full" || guestView.kind === "waiting_approval" || guestView.kind === "choosing"
  const canCreateHero = !invite || bringOwn
  const hasHeroChoices = ownChoices.length + availableCharacters.length + claimableSeats.length > 0
  const showHeroRoster = hasHeroChoices || canCreateHero
  // A short roster sits in the middle under the host's status rather than at the left of an empty row, and a lone
  // hero takes one wide card.
  const heroChoiceCount = ownChoices.length + availableCharacters.length + claimableSeats.length
  const rosterCards = heroChoiceCount + (canCreateHero ? 1 : 0)
  const loneHero = heroChoiceCount === 1 && rosterCards === 1
  const rosterWidth = rosterCards <= 2 ? "mx-auto max-w-2xl" : rosterCards === 3 ? "mx-auto max-w-4xl" : ""
  const rosterGrid = rosterCards === 1 ? "" : rosterCards === 2 ? "sm:grid-cols-2" : rosterCards === 3 ? "sm:grid-cols-2 lg:grid-cols-3" : "sm:grid-cols-2 lg:grid-cols-4"
  const seatedGuest = Boolean(isSignedIn && userCharacter && guestOfHost && !joining)
  const showHostStatus = guestOfHost && online !== undefined && !seatedGuest
  // The signed-in player's own seated heroes whose art they can shape: their sheets, not premades without a figure.
  const artTargets = seated.filter(mine).flatMap((pc) => {
    const isPremade = Boolean(adventurePlan?.premadePlayerCharacters?.some((p) => p.id === pc.id))
    const playerEntry = adventure.players?.find(
      (p) => p.userId === user?.id && p.controlledBy !== "ai" && (p.characterId.endsWith(`/${pc.id}.json`) || p.characterId === pc.id)
    )
    const characterId = playerEntry?.characterId
    if (!characterId?.startsWith("characters/")) return []
    if (isPremade && !figuresState?.figures[pc.id]) return []
    return [{ pc, characterId }]
  })
  const backBesideStatus = Boolean(showHostStatus && joining && showHeroRoster && creatingHero && creation)
  const createHeroHref =
    typeof window !== "undefined"
      ? `/player/${user?.username}/characters/new?redirectToAdventure=${encodeURIComponent(window.location.pathname + window.location.search)}`
      : `/player/${user?.username}/characters/new`
  const pendingCount = seat.pending?.length ?? 0
  // When seated without choosing another hero, show the detailed seated roster below the banner (gives owners AI Remove controls too).
  const showSeatedRosterPanel = Boolean(userCharacter && !joining) || hostOfGame || Boolean(isOwner && seated.some((pc) => pc.controlledBy === "ai"))

  const body = (
    <div className="flex w-full flex-col gap-6">
      {/* Whether the host's app is open, so a guest knows if play can start soon. */}
      {/* While a hero is being made, Back to Heroes sits beside it rather than in the creator's header. */}
      {showHostStatus && (
        <div className={cn("flex w-full items-center gap-3", !backBesideStatus && "mx-auto max-w-2xl")}>
          {backBesideStatus && (
            <Button variant="outline" size="xs" onClick={() => setCreatingHero(false)} className="shrink-0 gap-1.5">
              <ArrowLeft aria-hidden="true" className="size-3.5" />
              <span>Back to Heroes</span>
            </Button>
          )}
          <div className="inline-flex min-w-0 flex-1 items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2.5 font-sans text-xs text-white/80">
            <span
              aria-hidden="true"
              className={cn("size-2 shrink-0 rounded-full", online ? "bg-emerald-400 shadow-[0_0_0_3px_rgba(52,211,153,0.2)]" : "bg-white/35")}
            />
            <span>
              {inProgress
                ? online
                  ? "Adventure in progress · Host online — claim a seat or bring a hero to jump right in."
                  : "Adventure in progress · Host offline — claim a seat or ask to join now, and play resumes once the host returns."
                : online
                  ? "Host online. The game can start any time."
                  : "Host offline. You can join now, and play starts once the host is back."}
            </span>
          </div>
        </div>
      )}
      {/* Hero Portrait Gallery (Choose Your Hero) */}
      <Presence show={joining} motion="fade" asChild>
        {joining && (
          <div className="w-full">
            {isLoadingUserChars ? (
              <div className={cn(wellClass, "py-12 text-center font-sans text-xs text-white/55")}>
                Loading your characters…
              </div>
            ) : (
              <div className="enter-fade flex w-full flex-col gap-4">
                <Presence show={Boolean(joinError && !/redirect/i.test(joinError))} motion="drop" asChild>
                  <div className="rounded-lg border border-red-400/30 bg-red-950/40 px-4 py-2.5 text-center font-sans text-xs text-red-200">
                    {joinError}
                  </div>
                </Presence>

                <Presence show={guestView.kind === "table_full"} motion="fade" asChild>
                  <div className={cn(wellClass, "mx-auto w-full max-w-2xl text-center font-sans text-sm text-white/75")}>
                    Every seat at this table is taken.
                  </div>
                </Presence>

                <Presence show={guestView.kind === "waiting_approval"} asChild>
                  <div className="mx-auto flex w-full max-w-2xl flex-wrap items-center justify-between gap-3 rounded-xl border border-accent-300/30 bg-accent-300/[0.07] px-4 py-3">
                    <span className="inline-flex items-center gap-2.5 font-sans text-xs text-accent-100">
                      <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-accent-400 shadow-[0_0_0_3px_rgba(251,191,36,0.2)]" />
                      <span>Waiting for the host to approve {seat.pending?.join(" and ")}.</span>
                    </span>
                    <Button variant="outline" size="xs" onClick={() => setChangingHero(true)}>
                      Choose another hero
                    </Button>
                  </div>
                </Presence>

                <Presence show={Boolean(seat.request && seat.request.status !== "pending")} motion="drop" asChild>
                  {seat.request && seat.request.status !== "pending" && (
                    <p className="rounded-lg border border-accent-300/25 bg-accent-900/25 px-4 py-2.5 font-sans text-xs text-accent-200">
                      The host {seat.request.status === "removed" ? "removed" : "declined"} {seat.request.name}
                      {seat.request.note ? `: ${seat.request.note}` : "."}
                    </p>
                  )}
                </Presence>

                <Presence show={showHeroRoster} motion="fade" asChild>
                  <Swap id={creatingHero && creation ? "create" : "roster"} motion="fade" initial={false} className="w-full">
                    {creatingHero && creation ? (
                      <NewHero
                        inline
                        creation={creation}
                        lobby={{
                          href: typeof window !== "undefined" ? window.location.pathname + window.location.search : "",
                          settingId: params.settingId as string,
                          planId: params.adventurePlanId as string,
                          adventureId: adventure.id,
                          hosted: Boolean(hosted),
                          ...(figuresState ? { art: { portrait: figuresState.portrait, figure: figuresState.policy } } : {}),
                        }}
                        onClose={() => setCreatingHero(false)}
                        back={!backBesideStatus}
                        onPendingSeat={(name) => {
                          mutationSeqRef.current++
                          setSeat((s) => ({
                            ...s,
                            bring: Math.max(0, (s.bring ?? 1) - 1),
                            pending: [...(s.pending ?? []), name],
                            request: { name, status: "pending" },
                          }))
                          setChangingHero(false)
                          setCreatingHero(false)
                        }}
                      />
                    ) : (
                      <section className={cn("w-full", rosterWidth)}>
                        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                          <div className={siteLabel}>
                            {inProgress ? "Join the Adventure in Progress" : userCharacter ? "Add Another Hero" : "Choose Your Hero"}
                          </div>
                          {hasHeroChoices && (
                            <span className="font-sans text-xs text-white/45">
                              {inProgress
                                ? "Take over an AI seat or bring a hero beside the party"
                                : loneHero
                                  ? "Click the portrait to read their full sheet"
                                  : "Click any portrait to read their full sheet"}
                            </span>
                          )}
                        </div>
                        <ul className={cn("grid gap-4", rosterGrid)}>
                          <HeroRows>
                            {claimableSeats.map((entry) => {
                              const first = entry.pc.name.trim().split(/\s+/)[0] ?? ""
                              const busy = mutation.kind === "claiming" && mutation.characterId === entry.characterId
                              const label = entry.reclaim
                                ? first && first.length <= 10
                                  ? `Reclaim ${first}`
                                  : "Reclaim Seat"
                                : seat.approve && !entry.reclaim
                                  ? "Ask to Take Seat"
                                  : first && first.length <= 10
                                    ? `Play ${first}`
                                    : "Take Over Seat"
                              return (
                                <HeroCard
                                  key={`claim:${entry.characterId}`}
                                  character={entry.pc}
                                  badge={entry.reclaim ? "Your Seat · AI" : "AI Seat"}
                                  wide={loneHero}
                                  onOpen={() => handlePartySlotClick(entry.pc)}
                                  action={{
                                    label,
                                    busy,
                                    busyLabel: entry.reclaim ? "Reclaiming…" : seat.approve ? "Asking…" : "Joining…",
                                    disabled: mutationBusy,
                                    onClick: () => handleClaimSeat(entry.characterId, entry.pc.name),
                                  }}
                                />
                              )
                            })}
                            {ownChoices.map((char) => {
                              const charJoinId = `characters/${user?.id}/${slugify(char.name, { lower: true, strict: true })}.json`
                              return (
                                <HeroCard
                                  key={char.id}
                                  character={char}
                                  badge="Your Hero"
                                  wide={loneHero}
                                  onOpen={() => handlePartySlotClick(char)}
                                  action={{
                                    ...ownHeroButton(charJoinId, char.name),
                                    disabled: mutationBusy,
                                    onClick: () => (invite ? handleAskForSeat(charJoinId, char.name) : handleJoinAdventure(charJoinId)),
                                  }}
                                />
                              )
                            })}
                            {availableCharacters.map((char) => (
                              <HeroCard
                                key={char.id}
                                character={char}
                                wide={loneHero}
                                onOpen={() => handlePartySlotClick(char)}
                                action={{
                                  ...joinButton(char.name, mutation.kind === "joining" && mutation.characterId === char.id),
                                  disabled: mutationBusy,
                                  onClick: () => handleJoinAdventure(char.id),
                                }}
                              />
                            ))}
                          </HeroRows>
                          {canCreateHero && (
                            <CreateHeroCard
                              onClick={creation ? () => setCreatingHero(true) : undefined}
                              href={!creation ? createHeroHref : undefined}
                              prominent={!hasHeroChoices}
                            />
                          )}
                        </ul>
                      </section>
                    )}
                  </Swap>
                </Presence>
              </div>
            )}
          </div>
        )}
      </Presence>

      {/* Seated party & session controls */}
      {Boolean(userCharacter || hostOfGame) && (
        <div className="mx-auto flex w-full max-w-4xl flex-col gap-5">
          {/* The host starts a hosted game from their app */}
          <Presence show={hostOfGame} motion="fade" asChild>
            <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 font-sans text-xs text-white/85">
              <span className="inline-flex items-center gap-2.5">
                <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-accent-400 shadow-[0_0_0_3px_rgba(251,191,36,0.2)]" />
                <span>You host this game. Seat heroes and start the adventure from the D20 Adventures app.</span>
              </span>
              {seats > 0 && (
                <span className="shrink-0 font-mono text-3xs tracking-label opacity-70">
                  {party?.length ?? 0}/{seats} SEATED
                </span>
              )}
            </div>
          </Presence>

          {/* Hosted waiting readiness strip for seated guests (carries live host online status so there is only one strip) */}
          <Presence show={Boolean(isSignedIn && userCharacter && guestOfHost)} motion="fade" asChild>
            <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 font-sans text-xs text-white/85">
              <span className="inline-flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className={cn(
                    "size-2 shrink-0 rounded-full",
                    online === true
                      ? "bg-emerald-400 shadow-[0_0_0_3px_rgba(52,211,153,0.2)]"
                      : online === false
                        ? "bg-white/35"
                        : "bg-accent-400 shadow-[0_0_0_3px_rgba(251,191,36,0.2)]"
                  )}
                />
                <span>
                  You&apos;re seated at the table.{" "}
                  {online === false
                    ? "Host offline — play starts once they return."
                    : online === true
                      ? "Host online — waiting for the adventure to begin…"
                      : "Waiting for the host to start the adventure…"}
                </span>
              </span>
              {seats > 0 && (
                <span className="shrink-0 font-mono text-3xs tracking-label opacity-70">
                  {party?.length ?? 0}/{seats} SEATED
                </span>
              )}
            </div>
          </Presence>

          {/* A seated guest's portrait and 3D figure showcase, plus step-by-step art dialog */}
          {hosted && figuresState && !hostOfGame &&
            artTargets.map((target) => (
              <HeroArtWizard
                key={target.characterId}
                adventureId={adventure.id}
                target={target}
                state={figuresState}
                hostOnline={online}
                onUpdate={updateFigures}
                onOpenSheet={() => handlePartySlotClick(target.pc)}
              />
            ))}

          {/* Start Adventure controls for non-hosted (or host) owner */}
          <Presence show={Boolean(isSignedIn && userCharacter && !guestOfHost)} motion="fade">
            <StartAdventureButton
              canStartAdventure={canStartAdventure}
              partyIsFull={partyIsFull}
              isSignedIn={Boolean(isSignedIn)}
              adventure={adventure}
              minParty={minParty}
              maxParty={maxParty}
              currentPartySize={currentPartySize}
            />
          </Presence>

          {/* Seated Party Roster (gives quick sheet inspection and owner AI removal) */}
          {showSeatedRosterPanel && (seated.length > 0 || hostSeat?.hero) && (
            <section className={wellClass}>
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className={siteLabel}>At the Table · {party?.length ?? 0} of {seats}</div>
                <span className="font-sans text-2xs text-white/45">Click a hero to view sheet</span>
              </div>
              <ul className="grid gap-2.5 sm:grid-cols-2">
                <HeroRows>
                  {seated.map((pc) => (
                    <HeroRow
                      key={pc.id}
                      character={pc}
                      mine={mine(pc)}
                      onOpen={() => handlePartySlotClick(pc)}
                      tag={
                        mine(pc) ? (
                          <HeroTag tone="you">{user?.username || "You"}</HeroTag>
                        ) : pc.controlledBy === "ai" ? (
                          <HeroTag tone="ai">AI</HeroTag>
                        ) : (
                          <HeroTag tone="player">{(pc.userId && playerNames[pc.userId]) || "Player"}</HeroTag>
                        )
                      }
                      action={pc.controlledBy === "ai" && isOwner && !hosted ? { label: "Remove", onClick: () => handleRemoveAiCompanion(pc.id), disabled: mutationBusy } : undefined}
                    />
                  ))}
                  {hostSeat?.hero && (
                    <HeroRow key="host" character={hostSeat.hero} onOpen={() => handlePartySlotClick(hostSeat.hero!)} tag={<HeroTag tone="host">Host</HeroTag>} />
                  )}
                </HeroRows>
              </ul>
            </section>
          )}

          {/* Player-facing 3D figure picker for hosted games, scoped strictly to what the host's figurePolicy allows */}
          {hosted && figuresState && hostOfGame && (
            <LobbyFigurePicker
              adventureId={adventure.id}
              targets={artTargets}
              state={figuresState}
              isHost={hostOfGame}
              hostOnline={online}
              onUpdate={updateFigures}
            />
          )}

          {/* Invite link for owners with open slots */}
          <Presence show={Boolean(isSignedIn && (hostOfGame ? seat.open > 0 : userCharacter && hasEmptySlots && !guestOfHost))} motion="fade">
            <InviteLink inviteLink={inviteLink} />
          </Presence>

          {/* Owner can fill open slots with AI companions from the remaining premades.
              Secondary to inviting humans, so the roster stays collapsed until asked for. */}
          <Presence show={Boolean(isSignedIn && isOwner && userCharacter && hasEmptySlots && !invite && availableCharacters.length > 0)} motion="fade" asChild>
            <section className={wellClass}>
              <Presence show={Boolean(joinError)} motion="drop" asChild>
                <div className="mb-3 rounded-lg border border-red-400/30 bg-red-950/40 px-4 py-2 text-center font-sans text-xs text-red-200">
                  {joinError}
                </div>
              </Presence>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Sparkles aria-hidden="true" className="size-3.5 text-sky-300/80" />
                  <span className={siteLabel}>AI Companions</span>
                </div>
                <Button
                  variant="outline"
                  size="xs"
                  className="gap-1.5 border-sky-400/30 bg-sky-950/40 text-sky-200 hover:border-sky-300/50 hover:bg-sky-900/50 hover:text-white"
                  onClick={() => setShowAiCompanions((open) => !open)}
                  disabled={mutationBusy}
                >
                  <span>{showAiCompanions ? "Hide AI Companions" : "Add AI Companions"}</span>
                  <ChevronDown aria-hidden="true" className={cn("size-3.5 transition-transform duration-200", showAiCompanions && "rotate-180")} />
                </Button>
              </div>
              <Presence show={showAiCompanions} motion="drop" className="mt-3">
                <p className="mb-3 font-sans text-xs text-white/60">
                  AI companions fill open slots and take their own turns in character, so you can start without waiting for more players.
                </p>
                <ul className="grid w-full gap-2.5 sm:grid-cols-2">
                  <HeroRows>
                    {availableCharacters.map((char) => (
                      <HeroRow
                        key={char.id}
                        character={char}
                        onOpen={() => handlePartySlotClick(char)}
                        action={{
                          label: "Add as AI",
                          busy: mutation.kind === "adding_ai" && mutation.characterId === char.id,
                          busyLabel: "Adding…",
                          disabled: mutationBusy,
                          onClick: () => handleAddAiCompanion(char.id),
                        }}
                      />
                    ))}
                  </HeroRows>
                </ul>
              </Presence>
            </section>
          </Presence>
        </div>
      )}
    </div>
  )

  return (
    <>
      <CharacterSheetModal
        character={modalCharacter}
        open={isModalOpen}
        onOpenChange={(open) => {
          setIsModalOpen(open)
          if (!open) setModalCharacter(null)
        }}
      />

      {adventurePlan ? (
        <LobbyIntro
          plan={adventurePlan}
          compact={creatingHero && Boolean(creation)}
          bannerRight={
            <PartyMedallions
              seated={seated}
              hostHero={hostSeat?.hero}
              totalSeats={seats}
              pendingCount={pendingCount}
              isMine={mine}
              onOpen={handlePartySlotClick}
              compact={creatingHero && Boolean(creation)}
            />
          }
        >
          {body}
        </LobbyIntro>
      ) : (
        <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 md:px-8">{body}</div>
      )}

      {/* A hosted game has its host to talk to, even with one seat. */}
      <Presence show={Boolean(isSignedIn && userCharacter && (maxParty > 1 || hosted))} motion="fade" asChild>
        <div className="fixed top-20 right-8 z-overlay">
          <GameChat />
        </div>
      </Presence>
    </>
  )
}
