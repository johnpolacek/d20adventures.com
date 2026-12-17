import { type AnimationEventHandler, type CSSProperties, useEffect, useState } from "react"
import { DEFAULT_PORTRAIT_REPAINTS, type FigurePolicy, type HostFigureCapabilities, isFigurePolicy, isPortraitPolicy, isPortraitRepaints, type PortraitPolicy, policySupportedBy, portraitSupportedBy } from "@d20/gm-core/host/figures"
import { DEFAULT_DIFFICULTY, DIFFICULTY_MODES, DIFFICULTY_PROFILES, type DifficultyMode, difficultyOf } from "@d20/gm-core/sheet/difficulty"
import { Lock } from "@d20/ui/pen-icons"
import { ModuleCover, playersLine } from "@d20/ui/adventure/module-cover"
import { Button, buttonClassName, Option, Steady } from "@d20/ui/button"
import { Presence, Swap } from "@d20/ui/presence"
import { tourAgain } from "@d20/ui/stage/tips"
import { narratorVoice, warmNarrator } from "@d20/ui/sound/narrator"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@d20/ui/dialog"
import { siteLabel } from "@d20/ui/site"
import { cardVariants } from "@d20/ui/card"
import { cn } from "@/lib/utils"
import type { AdventureInfo, CatalogInfo } from "../runtime/game"
import type { Hero, PartyChoice } from "../runtime/heroes"
import type { GmModel } from "./bridge"
import { joinAs, openingParty, type Seat, seatCreated } from "./carry"
import { CharacterArtButton } from "./character-art"
import { type FigureArt, STOCK_FIGURES } from "./figures"
import { useLeaving } from "@d20/ui/leaving"
import { portraitFor } from "./scenes"

type Pick = { id: string; name: string; race: string; archetype: string; portrait?: string; hero?: Hero }
// The small controls over a roster hero's card.
// A text-only control: the quiet way out beside the main action.
// A CLI or local/HTTP provider by name, until its model is known and when it will not say.
const CLI: Record<string, string> = {
  claude: "Claude",
  codex: "Codex",
  grok: "Grok",
  antigravity: "Antigravity",
  opencode: "OpenCode",
  lmstudio: "LM Studio",
  ollama: "Ollama",
  openai: "OpenAI-Compatible",
}
// An adventure for sale that this app cannot play yet. Owned ones are downloading, or failed to.
export type Locked = CatalogInfo & { owned: boolean; failed: boolean }

const WHO = [
  ["you", "You"],
  ["ai", "AI"],
  ["invite", "Invite"],
] as const

export const price = (cents: number) => `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`

// The adventure that teaches the game. Its party screen also offers Play with Tour, which shows the first-look tour
// again on a device that has seen it.
const TUTORIAL = "the-midnight-summons"

// Party setup for the adventure chosen on the Adventures page: who goes, who plays each hero, and which CLI runs the
// GM. Where hosting and custom heroes are available (and not continuing a finished solo party), setup opens on Open
// Invite with the adventure's premades offered and every seat open for guests; otherwise the suggested party starts on
// You. Each hero can also be handed to AI or invited. A hero set to Invite makes it a game hosted on the website, with
// that hero held for a friend. With every hero on Invite, guests choose first and the player gets a hero they leave. A
// party of one invited hero leaves the player none, so they watch. Roster heroes appear only where the adventure
// accepts their race and class. Keyed by adventure, so each starts from its own suggested party, or from the heroes of
// the adventure just finished when the player continues the story.
export function NewGame(props: {
  adventures: AdventureInfo[]
  adventure: string
  heroes: Hero[]
  providers: string[]
  // What each CLI runs as the GM, by CLI. Empty until they answer.
  models: Record<string, GmModel>
  provider: string
  pickedModel?: string
  onProvider: (p: string, model?: string) => void
  busy: boolean
  // The opening scene is still loading, and how much of its files have come down, null while unknown or being built.
  waiting: boolean
  stageProgress?: number | null
  created: string | null
  // The party of the adventure just finished, when the player continues the story from its ending.
  carried?: PartyChoice[]
  initialDifficulty?: DifficultyMode
  onStart: (party: PartyChoice[], difficulty: DifficultyMode) => void
  onCreate?: () => void
  onEdit?: (hero: Hero) => void
  // Painting a hero's art, when an image-capable CLI is installed.
  art: Record<string, FigureArt>
  painting: string | null
  onPaint?: (hero: Hero) => void
  onDelete: (hero: Hero) => void
  onCancel?: () => void
  // Adventures for sale that are not playable here yet, and whether this computer is linked to an account.
  locked: Locked[]
  // Usual prices of free adventures, by id, shown crossed out.
  listPrices: Record<string, number>
  linked: boolean | "offline"
  onLink?: () => void
  // Shown in dev builds (or when pointed at a local server) so the host sees which website the game will live on before inviting.
  hostSite?: {
    label: string
    local: boolean
    otherLabel?: string
    onSwitch?: () => void
  }
  capabilities?: HostFigureCapabilities | null
  onSaveFalKey?: (key: string) => Promise<void>
  // Hosting the adventure on the website for friends instead: the player's heroes, and the heroes held for guests.
  // Needs a linked account, so Invite links first. Without a hero for the player, guests choose first, or with
  // watch the player has no hero at all. open is how many more seats take a guest's own hero, and approve whether
  // the host answers each of those. bring is how many of those seats one guest may fill. With flex, an open seat also
  // takes an invited hero, so guests choose one or bring their own, and invited heroes nobody takes stay home.
  onHost?: (
    you: string[],
    invites: string[],
    ais: string[],
    open: number,
    approve: boolean,
    watch: boolean,
    each?: number,
    bring?: number,
    flex?: boolean,
    figurePolicy?: FigurePolicy,
    portraitPolicy?: PortraitPolicy,
    portraitRepaints?: number
  ) => void
}) {
  const info = props.adventures.find((a) => a.id === props.adventure)
  const lockedInfo = info ? undefined : props.locked.find((a) => a.id === props.adventure)
  const [min, max] = info?.players ?? [1, 1]
  const canInvite = Boolean(props.onHost)
  const defaultOpen = Boolean(canInvite && props.linked === true && info?.options && !props.carried?.length)
  const seatsFor = (n: number) => Array.from({ length: Math.max(0, n) }, (_, i): Seat => ({ id: `open-${Date.now()}-${i}`, who: "invite", open: true }))
  const [party, setParty] = useState<Seat[]>(() => {
    const start = openingParty(info, props.heroes, props.carried)
    if (!defaultOpen || !info) return start.map((c) => ({ id: c.id, who: c.ai ? "ai" : "you" }))
    const extra = (info.premades ?? []).map((p) => p.id).filter((id) => !start.some((c) => c.id === id))
    return [...[...start.map((c) => c.id), ...extra].map((id): Seat => ({ id, who: "invite" })), ...seatsFor(max)]
  })
  const [deleting, setDeleting] = useState<string | null>(null)
  // Whether the host approves each hero a guest brings to an open seat. Off, the guest is seated at once.
  const [askFirst, setAskFirst] = useState(false)
  // Where guests choose first, how many heroes each guest may take.
  const [each, setEach] = useState(1)
  // How many open seats one guest may fill with heroes of their own.
  const [bring, setBring] = useState(1)
  // An open invite: each open seat takes an invited hero or a guest's own, so invited heroes take no seat themselves.
  const [flex, setFlex] = useState(defaultOpen)
  // What 3D figure generation options seated players may use or request for their hero in this hosted game.
  const [pickedPolicy, setPickedPolicy] = useState<FigurePolicy | null>(() => {
    try {
      const saved = localStorage.getItem("d20.hostFigurePolicy")
      return isFigurePolicy(saved) ? saved : null
    } catch {
      return null
    }
  })
  const defaultPolicy: FigurePolicy = props.capabilities?.variant ? "variant" : "stock"
  const rawPolicy = pickedPolicy ?? defaultPolicy
  const figurePolicy: FigurePolicy = policySupportedBy(rawPolicy, props.capabilities) ? rawPolicy : defaultPolicy
  const choosePolicy = (policy: FigurePolicy) => {
    setPickedPolicy(policy)
    try {
      localStorage.setItem("d20.hostFigurePolicy", policy)
    } catch {}
  }
  // Whether guests' heroes are painted by this app's image CLI, where it has one, or keep their stock figure's portrait.
  const [pickedPortrait, setPickedPortrait] = useState<PortraitPolicy | null>(() => {
    try {
      const saved = localStorage.getItem("d20.hostPortraitPolicy")
      return isPortraitPolicy(saved) ? saved : null
    } catch {
      return null
    }
  })
  const defaultPortrait: PortraitPolicy = portraitSupportedBy("paint", props.capabilities) ? "paint" : "stock"
  const portraitPolicy: PortraitPolicy = pickedPortrait && portraitSupportedBy(pickedPortrait, props.capabilities) ? pickedPortrait : defaultPortrait
  const choosePortrait = (policy: PortraitPolicy) => {
    setPickedPortrait(policy)
    try {
      localStorage.setItem("d20.hostPortraitPolicy", policy)
    } catch {}
  }
  // How many times a guest may have their hero painted again, each on this app's image credits.
  const [repaints, setRepaints] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem("d20.hostPortraitRepaints") ?? Number.NaN)
      return isPortraitRepaints(saved) ? saved : DEFAULT_PORTRAIT_REPAINTS
    } catch {
      return DEFAULT_PORTRAIT_REPAINTS
    }
  })
  const chooseRepaints = (n: number) => {
    setRepaints(n)
    try {
      localStorage.setItem("d20.hostPortraitRepaints", String(n))
    } catch {}
  }
  // The hero the player last held, so leaving a guest's choice of hero gives it back.
  const [lastYou, setLastYou] = useState<string | null>(null)
  const fits = (h: Hero) => Boolean(info?.options?.races.includes(h.race) && info.options.archetypes.includes(h.archetype))
  const picks: Pick[] = [
    ...(info?.premades ?? []).map((p) => ({ ...p, portrait: portraitFor(undefined, { ...p, type: "pc" }) })),
    ...props.heroes
      .filter(fits)
      .map((h) => ({ id: h.id, name: h.name, race: h.race, archetype: h.archetype, portrait: (h.painted && props.art[h.id]?.portrait) || STOCK_FIGURES[h.figure]?.art.portrait, hero: h })),
  ]
  // A hero just made from this screen joins the party as the player's, if they fit.
  const joining = props.created && picks.some((p) => p.id === props.created) ? props.created : null
  useEffect(() => {
    if (joining) setParty((p) => seatCreated(p, joining, max))
  }, [joining, max])
  // Heroes come in one after another, and a hero deleted or a guest seat given up is seen to go.
  const pickRows = useLeaving(picks, (p) => p.id)
  const seatRows = useLeaving(
    party.filter((c) => c.open),
    (c) => c.id,
    { enter: "pop" }
  )
  // Play pressed while the opening scene loads: the party chosen, started the moment the stage is ready.
  const [difficulty, setDifficulty] = useState<DifficultyMode>(() => difficultyOf(props.initialDifficulty ?? DEFAULT_DIFFICULTY))
  const [queued, setQueued] = useState<{ party: PartyChoice[]; difficulty: DifficultyMode } | null>(null)
  const { onStart, waiting } = props
  // The narrator's voice loads while the party is chosen, as the opening scene does, so it reads the first words.
  useEffect(() => {
    if (narratorVoice()) warmNarrator()
  }, [])
  useEffect(() => {
    if (!queued || waiting) return
    setQueued(null)
    onStart(queued.party, queued.difficulty)
  }, [queued, waiting, onStart])
  if (lockedInfo) return <LockedAdventure info={lockedInfo} linked={props.linked} onLink={props.onLink} onCancel={props.onCancel} busy={props.busy} />
  if (!info) return null
  const yours = party.filter((c) => c.who === "you")
  const invites = party.filter((c) => c.who === "invite" && !c.open).map((c) => c.id)
  const open = party.filter((c) => c.open).length
  // The party's size: in an open invite, the invited heroes are offered in the open seats instead of seated.
  const size = flex ? party.length - invites.length : party.length
  const sized = size >= min && size <= max
  // Any invited seat makes it a hosted game, with the player's heroes and AI heroes beside the guests.
  // With every hero invited, guests choose first and the player gets a hero they leave. A party of one invited seat
  // and AI heroes leaves none, and the player watches.
  const hosting = invites.length + open > 0
  const guestsChoose = !flex && yours.length === 0 && invites.length > 1
  const ais = party.filter((c) => c.who === "ai").map((c) => c.id)
  // A hosted game where the player chose no hero: they watch, unless guests choose first and leave them one.
  const watching = hosting && yours.length === 0 && !guestsChoose
  const hostable = flex ? open > 0 : yours.length > 0 || guestsChoose || watching
  const ready = sized && (hosting ? hostable : yours.length > 0)
  const seat = (id: string, who: Seat["who"]) => {
    if (who !== "you" && yours[0]?.id === id) setLastYou(id)
    // In an open invite, an offered hero the player or the AI takes fills a guest seat, so a full party gives one up.
    const seats = (cur: Seat[]) => (flex && who !== "invite" && cur.some((c) => c.id === id && c.who === "invite") && size >= max ? dropSeat(cur) : cur)
    setParty((cur) => seats(cur).map((c) => (c.id === id ? { ...c, who } : c)))
  }
  // A full party with a guest seat gives up its last one to make room.
  const dropSeat = (cur: Seat[]) => {
    const last = cur.findLastIndex((c) => c.open)
    return last < 0 ? cur : cur.filter((_, i) => i !== last)
  }
  const room = size < max || open > 0
  // Which hero a guest plays: the one invited, or their choice among them all, with the player on the hero left.
  const held = party.filter((c) => !c.open)
  const back = held.find((c) => c.id === lastYou) ?? held[0]
  const theirs = guestsChoose ? held.filter((c) => c.id !== back?.id) : held.filter((c) => c.who === "invite")
  const guestPlays = !flex && canInvite && invites.length > 0 && yours.length < 2 && held.length > 1 && !party.some((c) => c.who === "ai")
  const chooseAny = (on: boolean) => {
    if (on) setLastYou(yours[0]?.id ?? null)
    setParty((cur) => cur.map((c) => (c.open ? c : on ? { ...c, who: "invite" } : c.id === back?.id ? { ...c, who: "you" } : c)))
  }
  const toggle = (id: string) =>
    setParty((p) => {
      if (p.some((c) => c.id === id)) {
        const rest = p.filter((c) => c.id !== id)
        const first = rest.findIndex((c) => !c.open)
        // Without guests, someone has to play: the player takes the first hero left. A hosted game assigns nobody.
        return first >= 0 && !rest.some((c) => c.who === "you" || c.who === "invite") ? rest.map((c, i) => (i === first ? { ...c, who: "you" } : c)) : rest
      }
      // In an open invite, a hero added past the player's own is offered to guests and takes no seat.
      const who = flex ? "invite" : joinAs(p)
      if (flex && who === "invite") return [...p, { id, who }]
      return size < max ? [...p, { id, who }] : open > 0 ? [...dropSeat(p), { id, who }] : p
    })
  // The shortcuts over the party. Each sets the cards, which stay editable after.
  const premadeIds = new Set((info.premades ?? []).map((p) => p.id))
  const others = (info.premades ?? []).map((p) => p.id).filter((id) => !held.some((c) => c.id === id))
  const modes = {
    // The suggested premades (or currently held heroes), all played by the player.
    solo: () => {
      const ids = flex
        ? [...held.map((c) => c.id).filter((id) => !premadeIds.has(id)), ...info.party]
        : held.length
          ? held.map((c) => c.id)
          : info.party
      setParty(ids.slice(0, max).map((id) => ({ id, who: "you" })))
    },
    // Every seat takes a premade or a guest's own hero. The player picks a hero of their own on its card, or watches.
    open: () => setParty([...[...held.map((c) => c.id), ...others].map((id): Seat => ({ id, who: "invite" })), ...seatsFor(max)]),
  }
  const mode = flex ? "open" : !hosting ? "solo" : null
  const MODES = [
    ["solo", "Solo", false],
    ["open", "Open Invite", !info.options],
  ] as const
  const siteBadge = (
    <Presence show={hosting && Boolean(props.hostSite)} motion="fade" asChild>
      {props.hostSite && (
        <div
          title={
            props.hostSite.local
              ? "Local dev server — invite links only work on this computer."
              : "Live site — friends can join from any browser."
          }
          className={cn(
            "inline-flex items-center gap-2 rounded-md border px-2 py-0.5 font-sans text-3xs leading-snug",
            props.hostSite.local
              ? "border-accent-400/30 bg-accent-400/10 text-accent-200"
              : "border-white/15 bg-white/[0.04] text-white/75"
          )}
        >
          <span className="font-mono">{props.hostSite.label}</span>
          {props.hostSite.onSwitch && props.hostSite.otherLabel && (
            <Button
              variant="plain"
              type="button"
              disabled={props.busy}
              onClick={props.hostSite.onSwitch}
              className="border-l border-current/25 pl-2 font-sans text-3xs font-medium text-white/90 underline-offset-2 transition-colors hover:text-white hover:underline disabled:opacity-40"
            >
              Use {props.hostSite.otherLabel}
            </Button>
          )}
        </div>
      )}
    </Presence>
  )
  return (
    <section className={cn(cardVariants({ variant: "frame" }), "flex max-h-[94%] w-[min(72rem,96vw)] flex-col text-left backdrop-blur-xl")}>
      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-7 pb-5">
        <div className="grid gap-7 md:grid-cols-[minmax(240px,330px)_1fr]">
          <div className="relative md:sticky md:top-0 md:self-start">
            <ModuleCover id={info.id} title={info.title} players={info.players} className="border border-white/15" />
          </div>
          <div className="flex min-w-0 flex-col gap-5">
            {info.teaser ? (
              <div>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div className={siteLabel}>The adventure</div>
                  {siteBadge}
                </div>
                <p className="max-w-[70ch] text-base text-zinc-300">{info.teaser}</p>
              </div>
            ) : (
              hosting && Boolean(props.hostSite) && <div className="flex justify-end">{siteBadge}</div>
            )}
            <div>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <div className={siteLabel}>Party · {playersLine(info.players)}</div>
                {canInvite && (
                  <fieldset className="flex flex-wrap" aria-label="Who plays">
                    {MODES.map(([key, label, off], i) => (
                      <Option
                        key={key}
                        active={mode === key}
                        aria-pressed={mode === key}
                        disabled={off}
                        className={cn(i > 0 && "-ml-0.5 rounded-l-none", i < MODES.length - 1 && "rounded-r-none")}
                        onClick={() => {
                          setFlex(key === "open")
                          modes[key]()
                        }}
                      >
                        {label}
                      </Option>
                    ))}
                  </fieldset>
                )}
              </div>
              <Presence show={guestPlays} motion="drop" asChild>
                <div className="mb-3 flex flex-wrap items-center gap-3">
                  <span className={siteLabel}>{theirs.length > 1 ? "Guests play" : "Guest plays"}</span>
                  <fieldset className="flex" aria-label="Which hero a guest plays">
                    <Option active={!guestsChoose} aria-pressed={!guestsChoose} className="rounded-r-none" onClick={() => guestsChoose && chooseAny(false)}>
                      {theirs.length > 1 ? "Invited heroes" : (picks.find((p) => p.id === theirs[0]?.id)?.name ?? "Invited hero")}
                    </Option>
                    <Option active={guestsChoose} aria-pressed={guestsChoose} className="-ml-0.5 rounded-l-none" onClick={() => guestsChoose || chooseAny(true)}>
                      {held.length > 2 ? "Their choice" : "Either hero"}
                    </Option>
                  </fieldset>
                  <Presence show={guestsChoose} motion="fade" asChild>
                    <span className="text-sm text-white/70">{held.length > 2 ? "You choose who plays the rest at Start." : "You play the other."}</span>
                  </Presence>
                </div>
              </Presence>
              <Presence show={guestsChoose && held.length > 2} motion="drop" asChild>
                <div className="mb-3 flex flex-wrap items-center gap-3">
                  <span className={siteLabel}>Each guest picks</span>
                  <fieldset className="flex" aria-label="How many heroes each guest picks">
                    {Array.from({ length: held.length - 1 }, (_, i) => i + 1).map((n, i) => (
                      <Option
                        key={n}
                        active={each === n}
                        aria-pressed={each === n}
                        className={cn(i > 0 && "-ml-0.5 rounded-l-none", i < held.length - 2 && "rounded-r-none")}
                        onClick={() => setEach(n)}
                      >
                        {n}
                      </Option>
                    ))}
                  </fieldset>
                </div>
              </Presence>
              <Presence show={open > 1} motion="drop" asChild>
                <div className="mb-3 flex flex-wrap items-center gap-3">
                  <span className={siteLabel}>Each player can have up to</span>
                  <fieldset className="flex" aria-label="How many of their own heroes each guest brings">
                    {Array.from({ length: open }, (_, i) => i + 1).map((n, i) => (
                      <Option
                        key={n}
                        active={Math.min(bring, open) === n}
                        aria-pressed={Math.min(bring, open) === n}
                        className={cn(i > 0 && "-ml-0.5 rounded-l-none", i < open - 1 && "rounded-r-none")}
                        onClick={() => setBring(n)}
                      >
                        {n}
                      </Option>
                    ))}
                  </fieldset>
                  <span className={siteLabel}>{Math.min(bring, open) === 1 ? "character" : "characters"}</span>
                </div>
              </Presence>
              {/* One grid: a hero's card adds it to the party, and a party hero's card says who plays it. */}
              <ul className="grid grid-cols-[repeat(auto-fill,minmax(185px,1fr))] gap-2">
                {pickRows.map(({ key, item: p, motion }) => {
                  const choice = party.find((c) => c.id === p.id)
                  const full = !choice && !flex && !room
                  return (
                    <li
                      key={key}
                      {...motion}
                      className={cn(
                        "relative flex flex-col rounded-lg border bg-black transition-[opacity,border-color,box-shadow] duration-150 ease-snap",
                        choice ? "border-primary-400 ring-2 ring-primary-500" : "border-white/10",
                        !choice && !full && "hover:border-white/40",
                        full && "opacity-40",
                        motion.className
                      )}
                    >
                      <Button
                        variant="plain"
                        type="button"
                        aria-pressed={Boolean(choice)}
                        disabled={full}
                        onClick={() => toggle(p.id)}
                        className="flex w-full flex-1 flex-col items-stretch gap-2 p-2 text-left transition-opacity duration-150 ease-snap enabled:active:opacity-80 disabled:cursor-default"
                      >
                        <Face pick={p} size="h-24 w-full" />
                        <span className={cn("truncate font-display text-sm", choice?.who === "you" && "text-accent-400")}>{p.name}</span>
                        <span className="-mt-2 truncate text-xs text-white/70">
                          {p.race} {p.archetype}
                        </span>
                      </Button>
                      <Swap id={choice ? "seated" : "free"} className="flex flex-col">
                        {choice ? (
                          <fieldset className="flex px-2 pb-2" aria-label={`Who plays ${p.name}`}>
                            {(canInvite ? WHO : WHO.slice(0, 2)).map(([who, label], i, all) => (
                              <Option
                                key={who}
                                active={choice.who === who}
                                aria-pressed={choice.who === who}
                                className={cn("flex-1 px-1 py-1 text-xs", i > 0 && "-ml-0.5 rounded-l-none", i < all.length - 1 && "rounded-r-none")}
                                // The party keeps a hero for the player, unless another hero is invited or this is the
                                // only one: then this one can be invited too.
                                disabled={
                                  (who !== "you" && choice.who === "you" && yours.length === 1 && !(flex || (who === "invite" && (invites.length > 0 || open > 0 || party.length === 1)))) ||
                                  (flex && choice.who === "invite" && who !== "invite" && !room)
                                }
                                onClick={() => seat(p.id, who)}
                              >
                                {label}
                              </Option>
                            ))}
                          </fieldset>
                        ) : (
                          <Option className="mx-2 mb-2 px-1 py-1 text-xs disabled:opacity-100" disabled={full} onClick={() => toggle(p.id)}>
                            Add to Adventure
                          </Option>
                        )}
                      </Swap>
                      <Presence show={Boolean(choice)} motion="pop" asChild>
                        <Unseat label={`Remove ${p.name} from the party`} onClick={() => toggle(p.id)} />
                      </Presence>
                      {p.hero && (
                        <div className="absolute top-3 left-3 flex gap-1">
                          {props.onEdit && (
                            <Button variant="outline" size="xs" className="font-mono text-3xs" disabled={props.busy} onClick={() => props.onEdit!(p.hero!)} aria-label={`Edit ${p.name}`}>
                              Edit
                            </Button>
                          )}
                          {props.onPaint && (
                            <Button variant="ai" size="xs" className="text-3xs" loading={props.painting === p.id} loadingLabel="Painting…" disabled={props.busy} onClick={() => props.onPaint!(p.hero!)} aria-label={`Paint ${p.name}`}>
                              Paint
                            </Button>
                          )}
                          <Button
                            variant={deleting === p.id ? "destructive" : "outline"}
                            size="xs"
                            className="font-mono text-3xs"
                            disabled={props.busy}
                            aria-label={deleting === p.id ? `Confirm deleting ${p.name}` : `Delete ${p.name}`}
                            onBlur={() => setDeleting(null)}
                            onClick={() => {
                              if (deleting !== p.id) return setDeleting(p.id)
                              setDeleting(null)
                              setParty((cur) => cur.filter((c) => c.id !== p.id))
                              props.onDelete(p.hero!)
                            }}
                          >
                            {deleting === p.id ? "Confirm" : "Delete"}
                          </Button>
                        </div>
                      )}
                    </li>
                  )
                })}
                {seatRows.map(({ key, item: c, motion }) => (
                  <li key={key} {...motion} className={cn("relative flex flex-col gap-2 rounded-lg border border-dashed border-primary-400 bg-black p-2 ring-2 ring-primary-500", motion.className)}>
                    <span className="grid h-24 w-full place-items-center rounded-md border border-white/10 bg-white/5 font-display text-3xl text-white/40">?</span>
                    <span className="truncate font-display text-sm">{flex ? "Guest Seat" : "Any Hero"}</span>
                    <span className="-mt-2 truncate text-xs text-white/70">{flex ? "An invited hero or their own" : "A guest's own hero"}</span>
                    <fieldset className="flex" aria-label="Approving a guest's hero">
                      <Option active={!askFirst} aria-pressed={!askFirst} className="flex-1 rounded-r-none px-1 py-1 text-xs" onClick={() => setAskFirst(false)}>
                        Auto
                      </Option>
                      <Option active={askFirst} aria-pressed={askFirst} className="-ml-0.5 flex-1 rounded-l-none px-1 py-1 text-xs" onClick={() => setAskFirst(true)}>
                        Ask Me
                      </Option>
                    </fieldset>
                    <Unseat label="Remove the open seat" onClick={() => toggle(c.id)} />
                  </li>
                ))}
                {info.options && props.onCreate && <AddCard mark="+" title="New Hero" action="Create New Character" disabled={props.busy || !props.providers.length} onClick={props.onCreate} />}
                {info.options && canInvite && (
                  <AddCard
                    mark="?"
                    title={flex ? "Guest Seat" : "Any Hero"}
                    sub={flex ? "An invited hero or their own" : "A guest's own hero"}
                    action="Add to Adventure"
                    disabled={props.busy || size >= max}
                    onClick={() => setParty((p) => (size < max ? [...p, ...seatsFor(1)] : p))}
                  />
                )}
              </ul>
            </div>
          </div>
        </div>
      </div>
      <div className="relative flex flex-wrap items-center gap-4 border-t border-white/10 px-7 py-5">
        {/* Sits on the dividing line, out of the row, so the buttons hold still as it comes and goes. */}
        <div className="pointer-events-none absolute right-7 top-0 -translate-y-1/2">
          <Presence show={props.waiting && !hosting} motion="fade" asChild>
            <StageLoading progress={props.stageProgress ?? null} className="bg-black px-3" />
          </Presence>
        </div>
        <GameMaster providers={props.providers} models={props.models} provider={props.provider} pickedModel={props.pickedModel} onProvider={props.onProvider} />
        {!hosting && <DifficultyPicker difficulty={difficulty} onDifficulty={setDifficulty} />}
        <Presence show={open > 0} motion="fade">
          <CharacterArtButton
            portrait={portraitPolicy}
            repaints={repaints}
            figure={figurePolicy}
            capabilities={props.capabilities}
            onPortrait={choosePortrait}
            onRepaints={chooseRepaints}
            onFigure={choosePolicy}
            onSaveFalKey={props.onSaveFalKey}
          />
        </Presence>
        <div className="flex-1" />
        <Presence show={hosting && sized && !hostable} motion="fade" asChild>
          <p className="text-sm text-accent-300">{flex ? "Add a guest seat." : "Play a hero, or invite at least two."}</p>
        </Presence>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-4">
          {props.onCancel && (
            <Button variant="caps" disabled={props.busy} onClick={props.onCancel}>
              Cancel
            </Button>
          )}
          {!hosting && info.id === TUTORIAL && (
            <Button
              variant="ring"
              disabled={props.busy || Boolean(queued) || !ready || !props.providers.length}
              onClick={() => {
                tourAgain()
                const chosen = party.map((c) => ({ id: c.id, ai: c.who === "ai" }))
                if (props.waiting) setQueued({ party: chosen, difficulty })
                else props.onStart(chosen, difficulty)
              }}
            >
              Play with Tour
            </Button>
          )}
          <Swap id={hosting ? "invite" : "play"} motion="pop" className="flex">
            {hosting ? (
              <Button
                loading={props.busy} loadingLabel="Inviting…"
                variant="epic"
                className="text-xl"
                disabled={props.busy || !ready || !props.providers.length}
                onClick={() =>
                  props.linked === true
                    ? props.onHost?.(
                        yours.map((c) => c.id),
                        invites,
                        ais,
                        open,
                        askFirst,
                        watching,
                        guestsChoose ? Math.min(each, held.length - 1) : undefined,
                        open > 1 ? Math.min(bring, open) : undefined,
                        flex,
                        figurePolicy,
                        portraitPolicy,
                        repaints
                      )
                    : props.onLink?.()
                }
              >
                Invite
              </Button>
            ) : (
              <Button
                variant="epic"
                className={cn("relative overflow-hidden text-xl", queued && "disabled:opacity-100")}
                disabled={props.busy || Boolean(queued) || !ready || !props.providers.length}
                aria-busy={props.waiting || props.busy}
                onClick={() => {
                  const chosen = party.map((c) => ({ id: c.id, ai: c.who === "ai" }))
                  if (props.waiting) setQueued({ party: chosen, difficulty })
                  else props.onStart(chosen, difficulty)
                }}
              >
                {props.waiting && <span aria-hidden className="stage-sheen pointer-events-none absolute inset-0" />}
                {/* The label holds its width itself, so the sheen beside it stays seen while it waits. */}
                <span className="relative">
                  <Steady busy={props.busy || Boolean(queued)} label="Starting…">
                    Play
                  </Steady>
                </span>
              </Button>
            )}
          </Swap>
        </div>
      </div>
    </section>
  )
}

// While the opening scene loads behind the party: a die turning, its name, and a bar that fills as the files come down
// or sweeps while the size is unknown or the set is built. Play stays open, and pressed it waits for the stage.
function StageLoading(props: { progress: number | null; className?: string; onAnimationEnd?: AnimationEventHandler }) {
  const pct = props.progress === null ? null : Math.round(props.progress * 100)
  return (
    <div role="status" aria-live="polite" className={cn("flex items-center gap-3", props.className)} onAnimationEnd={props.onAnimationEnd}>
      <svg aria-hidden viewBox="0 0 24 24" className="stage-die size-6 text-accent-300">
        <path d="M12 2 21 7v10l-9 5-9-5V7z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
        <path d="M12 2v6m0 0-6 9h12zm0 0L3 7m9 1 9-1M6 17l-3 0m15 0 3 0M12 22v-5" fill="none" stroke="currentColor" strokeWidth="1" strokeLinejoin="round" opacity=".6" />
      </svg>
      <div className="flex flex-col gap-1.5">
        <span className={cn(siteLabel, "flex gap-2 text-accent-300")}>
          Setting the Stage
          {pct !== null && <span className="tabular-nums text-white/60">{pct}%</span>}
        </span>
        <span
          className="relative h-[3px] w-40 overflow-hidden rounded-full bg-white/10"
          role="progressbar"
          aria-label="Setting the stage"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct ?? undefined}
        >
          {pct === null ? (
            <span className="stage-sweep absolute inset-y-0 w-1/3 rounded-full bg-accent-300" />
          ) : (
            <span className="absolute inset-y-0 left-0 rounded-full bg-accent-300 transition-[width] duration-500 ease-out" style={{ width: `${pct}%` }} />
          )}
        </span>
      </div>
    </div>
  )
}

// Difficulty mode selector for local adventures: Story, Balanced, Tactician, and Honour.
function DifficultyPicker(props: { difficulty: DifficultyMode; onDifficulty: (mode: DifficultyMode) => void }) {
  const [open, setOpen] = useState(false)
  const current = DIFFICULTY_PROFILES[props.difficulty]
  return (
    <div className="flex items-center gap-3">
      <span className={siteLabel}>Difficulty</span>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger
          aria-label="Difficulty"
          className={buttonClassName(
            "outline",
            "sm",
            cn("h-auto gap-2 py-2 text-base shadow-none", props.difficulty === "honour" && "border-accent-400/50 text-accent-300")
          )}
        >
          {props.difficulty === "honour" && <Lock aria-hidden="true" className="h-3.5 w-3.5" />}
          {current.label}
        </DialogTrigger>
        <DialogContent className="max-h-[84vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Difficulty Mode</DialogTitle>
            <DialogDescription>Choose how forgiving or ruthless the rules are for this adventure.</DialogDescription>
          </DialogHeader>
          <fieldset className="grid gap-2" aria-label="Difficulty Mode">
            {DIFFICULTY_MODES.map((mode) => {
              const p = DIFFICULTY_PROFILES[mode]
              const active = mode === props.difficulty
              return (
                <Option
                  key={mode}
                  active={active}
                  aria-pressed={active}
                  className={cn(
                    "flex flex-col items-start gap-1.5 px-3.5 py-3 text-left",
                    mode === "honour" && active && "border-accent-400/60"
                  )}
                  onClick={() => {
                    props.onDifficulty(mode)
                    setOpen(false)
                  }}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className={cn("font-display text-base", mode === "honour" && "text-accent-300")}>
                      {p.label}
                    </span>
                    {mode === "balanced" && <span className="font-mono text-3xs uppercase tracking-label text-white/55">Default</span>}
                    {mode === "honour" && (
                      <span className="inline-flex items-center gap-1 font-mono text-3xs uppercase tracking-label text-accent-300">
                        <Lock aria-hidden="true" className="h-3 w-3" />
                        Single Save
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-white/80">{p.summary}</p>
                  <ul className="space-y-0.5 text-3xs text-white/60">
                    {p.details.map((detail) => (
                      <li key={detail}>• {detail}</li>
                    ))}
                  </ul>
                </Option>
              )
            })}
          </fieldset>
        </DialogContent>
      </Dialog>
    </div>
  )
}

// Which CLI or endpoint runs the GM, each named by the model it runs and its effort. Providers that expose model
// options list each model they offer. One choice is stated, not chosen.
function GameMaster(props: { providers: string[]; models: Record<string, GmModel>; provider: string; pickedModel?: string; onProvider: (p: string, model?: string) => void }) {
  const [open, setOpen] = useState(false)
  if (!props.providers.length) return null
  type Choice = { key: string; provider: string; model?: string; name: string; effort?: string; source?: string }
  const choices = props.providers.flatMap((p): Choice[] => {
    const effort = props.models[p]?.effort
    const source = props.models[p]?.source
    const options = props.models[p]?.options
    if (options?.length) return options.map((o) => ({ key: `${p}:${o.value}`, provider: p, model: o.value, name: o.name, effort, source }))
    return [{ key: p, provider: p, model: undefined, name: props.models[p]?.name ?? CLI[p] ?? p, effort, source }]
  })
  // Before a pick, a provider with options defaults to the model its CLI reports as active/default.
  const providerDefault = props.models[props.provider]?.options?.find((o) => o.name === props.models[props.provider]?.name)?.value
  const current = choices.find((c) => c.provider === props.provider && (!c.model || c.model === (props.pickedModel ?? providerDefault))) ?? choices.find((c) => c.provider === props.provider)
  const line = (c: Choice) => (
    <>
      <span className="truncate">{c.name}</span>
      {c.effort && <span className="shrink-0 text-sm text-white/60">{c.effort} effort</span>}
      {(c.provider === "opencode" || c.provider === "lmstudio" || c.provider === "ollama" || c.provider === "openai") && c.model && (
        <span className="ml-auto shrink-0 font-mono text-3xs uppercase tracking-label text-white/50">{c.source ?? CLI[c.provider]}</span>
      )}
    </>
  )
  return (
    <div className="flex items-center gap-3">
      <span className={siteLabel}>Game Master</span>
      {choices.length === 1 ? (
        <span className="text-base">{choices[0].name}</span>
      ) : (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger aria-label="Game Master" className={buttonClassName("outline", "sm", "h-auto gap-2 py-2 text-base shadow-none")}>
            {current?.name ?? "Choose"}
          </DialogTrigger>
          <DialogContent className="max-h-[84vh] overflow-y-auto sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Game Master</DialogTitle>
              <DialogDescription>The AI that runs this adventure: it tells the story and plays everyone else.</DialogDescription>
            </DialogHeader>
            <fieldset className="grid gap-1.5" aria-label="Game Master">
              {choices.map((c) => (
                <Option
                  key={c.key}
                  active={c.key === current?.key}
                  aria-pressed={c.key === current?.key}
                  className="flex items-baseline justify-start gap-2 px-3 py-2 text-left text-base"
                  onClick={() => {
                    props.onProvider(c.provider, c.model)
                    setOpen(false)
                  }}
                >
                  {line(c)}
                </Option>
              ))}
            </fieldset>
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}

// A locked adventure: its cover under a lock, its teaser, and how to get it.
function LockedAdventure(props: { info: Locked; linked: boolean | "offline"; onLink?: () => void; onCancel?: () => void; busy: boolean }) {
  const { info } = props
  const status = info.owned
    ? info.failed
      ? "The download failed. It tries again next time the app opens."
      : "Downloading…"
    : props.linked === "offline"
      ? "D20 Adventures cannot be reached. Adventures you own download when it can."
      : props.linked
        ? "The store opens soon."
        : "Already own it? Link your account to download it."
  return (
    <section className={cn(cardVariants({ variant: "frame" }), "flex max-h-[94%] w-[min(72rem,96vw)] flex-col text-left backdrop-blur-xl")}>
      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-7 pb-5">
        <div className="grid gap-7 md:grid-cols-[minmax(240px,330px)_1fr]">
          <div className="relative md:sticky md:top-0 md:self-start">
            <ModuleCover id={info.id} title={info.title} players={info.players} className="border border-white/15 [filter:grayscale(.55)_brightness(.7)]" />
            <div className="absolute inset-0 grid place-items-center">
              <div className="grid h-16 w-16 place-items-center rounded-full border-2 border-white/30 bg-black/70 text-accent-300">
                <svg aria-hidden="true" viewBox="0 0 16 16" className="h-7 w-7 fill-current">
                  <path d="M4 7V5a4 4 0 1 1 8 0v2h.5A1.5 1.5 0 0 1 14 8.5v5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 13.5v-5A1.5 1.5 0 0 1 3.5 7H4Zm2 0h4V5a2 2 0 1 0-4 0v2Z" />
                </svg>
              </div>
            </div>
          </div>
          <div className="flex min-w-0 flex-col gap-5">
            {info.teaser && (
              <div>
                <div className={cn(siteLabel, "mb-2")}>The adventure</div>
                <p className="max-w-[70ch] text-base text-zinc-300">{info.teaser}</p>
              </div>
            )}
            <div className={cn(cardVariants({ variant: "quiet" }), "max-w-md p-5")}>
              <div className={siteLabel}>{info.owned ? "In your library" : "Not in your library"}</div>
              {!info.owned && <div className="mt-2 font-display text-4xl text-accent-300">{price(info.priceCents)}</div>}
              <p className="mt-3 text-base text-zinc-300">{status}</p>
              <Presence show={Boolean(!info.owned && !props.linked && props.onLink)} motion="fade" asChild>
                <Button variant="outline" className="mt-4" onClick={props.onLink}>
                  Link Account
                </Button>
              </Presence>
            </div>
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-4 border-t border-white/10 px-7 py-5">
        <div className="flex-1" />
        {props.onCancel && (
          <Button variant="caps" disabled={props.busy} onClick={props.onCancel}>
            Cancel
          </Button>
        )}
        <Button variant="epic" className="text-xl" disabled>
          Locked
        </Button>
      </div>
    </section>
  )
}

function Face({ pick, size }: { pick: Pick; size: string }) {
  return pick.portrait ? (
    <img src={pick.portrait} alt="" className={cn(size, "block shrink-0 rounded-md border border-white/30 object-cover object-[50%_15%]")} />
  ) : (
    <span aria-hidden="true" className={cn(size, "grid shrink-0 place-items-center rounded-md border border-white/30 font-display text-accent-400")}>
      {pick.name[0]}
    </span>
  )
}

// A card at the end of the hero grid that adds something new: a hero made here, or a seat for a guest's own hero.
function AddCard(props: { mark: string; title: string; sub?: string; action: string; disabled: boolean; onClick: () => void }) {
  return (
    <li>
      <Button
        variant="plain"
        type="button"
        onClick={props.onClick}
        disabled={props.disabled}
        className="flex h-full w-full flex-col items-stretch gap-2 rounded-lg border border-dashed border-white/30 bg-black p-2 text-left transition-[border-color,scale] duration-150 ease-snap hover:border-white/50 active:scale-[.98] disabled:cursor-default disabled:opacity-40"
      >
        <span className="grid h-24 w-full place-items-center rounded-md border border-white/10 bg-white/5 font-display text-3xl text-white/40">{props.mark}</span>
        <span className="truncate font-display text-sm">{props.title}</span>
        {props.sub && <span className="-mt-2 truncate text-xs text-white/70">{props.sub}</span>}
        <span className={buttonClassName("outline", "sm", "mt-auto px-1 text-center text-xs")}>{props.action}</span>
      </Button>
    </li>
  )
}

// The x over a party card's corner that takes it out of the party. It takes the motion Presence gives it.
function Unseat(props: { label: string; onClick: () => void; className?: string; style?: CSSProperties; onAnimationEnd?: AnimationEventHandler<HTMLElement> }) {
  return (
    <Button
      variant="plain"
      type="button"
      aria-label={props.label}
      onClick={props.onClick}
      style={props.style}
      onAnimationEnd={props.onAnimationEnd}
      className={cn(
        "absolute top-3 right-3 grid h-6 w-6 place-items-center rounded-full border border-white/30 bg-black/80 text-base leading-none text-white/70 transition-[color,border-color,scale] duration-150 ease-snap hover:border-white/60 hover:text-white active:scale-90",
        props.className
      )}
    >
      ×
    </Button>
  )
}
