import { buildHostSetupPrompt, type HostFigureCapabilities } from "@d20/gm-core/host/figures"
import { difficultyDisplayLabel } from "@d20/gm-core/sheet/difficulty"
import { Heading } from "@d20/ui/typography/heading"
import { srdAttribution } from "@d20/srd/attribution"
import { Lock, Trash2, X } from "@d20/ui/pen-icons"
import { type CSSProperties, type ReactNode, useEffect, useState } from "react"
import { journeyOrder, kordavosJourney as journey } from "@d20/ui/adventure/kordavos-journey"
import { textShadow, textShadowSpread } from "@d20/ui/typography/styles"
import { Button, buttonClassName, buttonStyle } from "@d20/ui/button"
import ImageHeader from "@d20/ui/image-header"
import { Input } from "@d20/ui/input"
import { Presence } from "@d20/ui/presence"
import { Chip, SectionDivider, siteLabel } from "@d20/ui/site"
import { cardVariants } from "@d20/ui/card"
import { cn } from "@/lib/utils"
import type { HostedSummary } from "../../../lib/host/server"
import type { AdventureInfo } from "../runtime/game"
import type { Hero } from "../runtime/heroes"
import type { SaveSummary } from "../runtime/store"
import type { GmModel, HttpProviderTestResult, OpenAiConfigInfo } from "./bridge"
import { GameMasterPicker } from "./gm-picker"
import { PROD_SITE_URL, siteHostLabel } from "./site"
import { type FigureArt, STOCK_FIGURES } from "./figures"
import { fittingModel, gpuMemory, LOCAL_GM_TIERS } from "./gpu-memory"
import type { PlaytestingHook } from "./playtesting"
import { PlaytestingSettingsSection } from "./playtesting-settings"
import { type RowMotion, useLeaving } from "@d20/ui/leaving"
import { served } from "@d20/stage/served"
import { portraitFor, sceneFor } from "./scenes"
import { type Locked } from "./new-game"
import { LockIcon } from "@d20/ui/icons"
import type { Realm } from "./realm"

// The pages behind the title screen, in the website's look: its image header with the d20 painting, amber section
// plates, and black ringed cards in a grid.

export type Page = "adventures" | "characters" | "settings"

// A card's place in a row that comes in one after another.
const nth = (i: number) => ({ "--i": Math.min(i, 8) }) as CSSProperties

const played = (ms?: number) =>
  ms ? new Date(ms).toLocaleDateString(undefined, { month: "short", day: "numeric", year: new Date(ms).getFullYear() === new Date().getFullYear() ? undefined : "numeric" }) : ""

// plate sets the title on the header's parchment plate, for a painting too light for shadowed type.
function PageShell(props: { title: string; image?: string; plate?: boolean; children: ReactNode }) {
  return (
    <div className="absolute inset-0 overflow-x-hidden overflow-y-auto bg-zinc-950 text-white">
      {/* The stage panels' black paper grain under the page, fixed while it scrolls. */}
      <div aria-hidden="true" className="stage-grain pointer-events-none fixed inset-0 opacity-50" />
      {/* A container, so a section can take the page's whole width (100cqw) without its scrollbar's. */}
      <div className="@container relative">
        {/* The header's box again, so a fade from its black bottom edge eases into the grain below. */}
        <div aria-hidden="true" className="absolute inset-x-0 top-0 aspect-[3] min-h-[480px]">
          <div className="absolute inset-x-0 top-full h-48 bg-gradient-to-b from-black to-transparent" />
        </div>
        <ImageHeader
          variant="compact"
          imageUrl={props.image ?? "/images/app/backgrounds/d20-hero.webp"}
          title={props.plate ? undefined : props.title}
          subtitle={props.plate ? props.title : undefined}
          imageAlt={props.title}
        />
        <div className="relative z-10 mx-auto -mt-32 max-w-6xl space-y-6 px-8 pb-12">{props.children}</div>
      </div>
    </div>
  )
}

// The website's small red delete control. The first press asks, the second confirms.
function RemoveButton(props: { confirming: boolean; label: string; confirmLabel: string; className?: string; disabled?: boolean; onBlur: () => void; onClick: () => void }) {
  return (
    <Button
      variant="destructive"
      size="xs"
      disabled={props.disabled}
      aria-label={props.confirming ? props.confirmLabel : props.label}
      onBlur={props.onBlur}
      onClick={props.onClick}
      className={cn(props.confirming ? "px-2 font-mono text-3xs" : "w-7 px-0", props.className)}
    >
      <span key={props.confirming ? "confirm" : "ask"} className="enter-pop grid place-items-center">
        {props.confirming ? "Confirm" : <Trash2 aria-hidden="true" className="h-4 w-4" />}
      </span>
    </Button>
  )
}

// What the adventure's heroes are: its premades, the player's own, or either.
const heroesLabel = (a: AdventureInfo) =>
  a.premades.length && a.options ? "Premade or your own heroes" : a.premades.length ? (a.premades.length === 1 ? "Premade hero" : `${a.premades.length} premade heroes`) : "Create your heroes"

// A playable adventure, or one for sale that is not installed yet.
type Listed = { info?: AdventureInfo; locked?: Locked; id: string; title: string; teaser: string; players: [number, number] }

// Scenes and heroes, as one mono line. The cover already gives the player count.
function Details({ a, className }: { a: Listed; className?: string }) {
  if (!a.info) return null
  return (
    <span className={cn("block", siteLabel, className)}>
      {a.info.scenes} scenes · {heroesLabel(a.info)}
    </span>
  )
}

// A locked adventure's lock. Prices and free tags stay off the cards.
function LockChip({ a }: { a: Listed }) {
  if (!a.locked || a.locked.owned) return null
  return (
    <Chip>
      <LockIcon />
    </Chip>
  )
}

const openLabel = (a: Listed, title: string) => (a.locked ? `${title}, ${a.locked.owned ? "owned, not downloaded" : "locked"}` : `New game of ${title}`)

// The look of a button on an adventure that is itself the button.
function PlayLook({ a, size, className }: { a: Listed; size?: "sm"; className?: string }) {
  const variant = a.locked ? "ring" : "epic"
  return (
    <span className={buttonClassName(variant, size, className)} style={buttonStyle(variant, size)}>
      {a.locked ? "Details" : "Play"}
    </span>
  )
}

// A short adventure on the way to the featured one: a small painting beside its words.
function Chapter({ a, onOpen }: { a: Listed; onOpen: () => void }) {
  const chapter = journey.chapter(a.id)
  return (
    <Button
      variant="plain"
      type="button"
      onClick={onOpen}
      className="group grid w-full grid-cols-[7.2rem_minmax(0,1fr)] items-center gap-5 rounded-lg text-left focus-visible:ring-2 focus-visible:ring-primary-400 focus-visible:ring-offset-4 focus-visible:ring-offset-black focus-visible:outline-none"
      aria-label={openLabel(a, `Part ${chapter?.number}, ${a.title}`)}
    >
      <span className="relative block aspect-square overflow-hidden rounded-lg border border-white/15 bg-black shadow-float transition-[border-color,scale] duration-200 ease-out group-hover:border-accent-300/70 group-active:scale-[0.98]">
        <img src={served(`/stage/covers/wide/${a.id}.jpg`)} alt="" className={cn("absolute inset-0 h-full w-full object-cover object-[45%_0] transition-transform duration-700 ease-out group-hover:scale-105", a.locked && "[filter:grayscale(.55)_brightness(.7)]")} />
        <span className="absolute bottom-2 left-2">
          <LockChip a={a} />
        </span>
      </span>
      <span className="block">
        <span className="block font-mono text-xs text-accent-300">Part {chapter?.number}</span>
        <span className="mt-1 block font-display text-lg leading-tight text-balance text-white transition-colors duration-150 group-hover:text-accent-200" style={textShadow}>
          {a.title}
        </span>
        <span className="mt-2 block text-sm text-pretty text-zinc-300" style={textShadow}>
          {chapter?.teaser ?? a.teaser}
        </span>
        <Details a={a} className="mt-2 text-3xs" />
        <PlayLook a={a} size="sm" className="mt-3" />
      </span>
    </Button>
  )
}

// A saved card's X. It asks over the whole card: the art dims and blurs behind Cancel and Archive, with Delete
// Permanently set small beneath. Cancel takes focus, and Escape or a click off the buttons cancels.
function CardRemove(props: {
  title: string
  confirming: boolean
  disabled?: boolean
  onAsk: () => void
  onCancel: () => void
  onArchive: () => void
  onDelete: () => void
}) {
  const { confirming, onCancel } = props
  useEffect(() => {
    if (!confirming) return
    const key = (e: KeyboardEvent) => e.key === "Escape" && onCancel()
    window.addEventListener("keydown", key)
    return () => window.removeEventListener("keydown", key)
  }, [confirming, onCancel])
  return (
    <>
      <Presence show={!confirming} motion="fade" initial={false} asChild>
        <Button
          variant="plain"
          type="button"
          disabled={props.disabled}
          aria-label={`Archive or delete ${props.title}`}
          onClick={props.onAsk}
          className="absolute top-6 right-6 grid size-8 place-items-center rounded-md bg-black/60 text-white/70 transition-[color,background-color,scale] duration-150 ease-snap hover:bg-black/80 hover:text-white active:scale-90 disabled:opacity-40"
        >
          <X aria-hidden="true" className="h-4 w-4" />
        </Button>
      </Presence>
      {/* The dim fades and the question grows from its centre, so the blur behind is never scaled. */}
      <Presence show={confirming} motion="fade" asChild>
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="remove-title"
          onClick={(e) => e.target === e.currentTarget && onCancel()}
          className="absolute inset-0 grid scale-[.985] place-items-center rounded-xl bg-black/75 backdrop-blur-sm"
        >
          <div className="enter-pop flex flex-col items-center text-center">
            <Heading variant="h2" as="h3" id="remove-title">
              Archive {props.title}?
            </Heading>
            <div className="mt-6 flex items-center gap-4">
              <Button variant="ring" autoFocus onClick={onCancel}>
                Cancel
              </Button>
              <Button variant="plain" type="button" disabled={props.disabled} onClick={props.onArchive} className={buttonClassName("epic", undefined, "text-sm")} style={buttonStyle("epic")}>
                Archive
              </Button>
            </div>
            <Button variant="destructive" size="xs" disabled={props.disabled} onClick={props.onDelete} className="mt-5 font-display">
              Delete Permanently
            </Button>
          </div>
        </div>
      </Presence>
    </>
  )
}

// An archived save or hosted game, as a slim row: Restore lists it with the others again, and the small red control
// deletes it for good.
function ArchivedRow(props: { planId: string; title: string; kicker: string; busy: boolean; motion?: RowMotion; onRestore: () => void; children: ReactNode }) {
  return (
    <li {...props.motion} className={cn("flex items-center gap-5 px-5 py-3", props.motion?.className)}>
      <img src={served(`/stage/covers/${props.planId}.jpg`)} alt="" className="aspect-[3/4] w-10 rounded-sm object-cover saturate-50" />
      <div className="flex-1">
        <div className="font-display text-lg text-white/80">{props.title}</div>
        {props.kicker && <div className={siteLabel}>{props.kicker}</div>}
      </div>
      <Button variant="outline" disabled={props.busy} onClick={props.onRestore} className="font-display">
        Restore
      </Button>
      {props.children}
    </li>
  )
}

// A hero on a saved card: their portrait when there is one, and their health when the save knows it.
type CardHero = { name: string; portrait?: string; healthPercent?: number }

// A saved or hosted adventure as a wide still of the scene the party stands in. The cover, title, where the run stands
// and the button sit top left, the button's foot level with the cover's, and the party stands bottom left. Archives
// saved before scenes were recorded show the cover as the still.
function SavedCard(props: {
  planId: string
  title: string
  encounterId?: string
  completed: boolean
  kicker?: string
  badge?: { label: string; tone: "honour" | "dishonoured" | "tactician" | "story" }
  status: string
  heroes: CardHero[]
  action: string
  label: string
  busy: boolean
  motion?: RowMotion
  onOpen: () => void
  // An action before the card's own, such as a finished adventure's Replay from the Start. With one, both are buttons.
  lead?: { action: string; label: string; onClick: () => void }
  children?: ReactNode
}) {
  const cover = served(`/stage/covers/${props.planId}.jpg`)
  const [missing, setMissing] = useState(false)
  const art = props.encounterId && !missing ? served(`/stage/art/${props.planId}/${props.encounterId}.webp`) : cover
  return (
    <li {...props.motion} className={cn("relative", props.motion?.className)}>
      {/* The card is a picture over one button that fills it, so a second button can sit on it, and both grow with it. */}
      <div
        className={cn(
          cardVariants({ variant: "pick" }),
          "relative block aspect-[21/8] w-full scale-[.985] text-left has-[[data-card-open]:focus-visible]:ring-8 has-[[data-card-open]:focus-visible]:ring-primary-500",
          props.busy && "cursor-default"
        )}
      >
        <Button
          variant="plain"
          type="button"
          data-card-open=""
          disabled={props.busy}
          onClick={props.onOpen}
          aria-label={props.label}
          // With two buttons on the card, the picture is only a way to click; the buttons are what is tabbed to.
          tabIndex={props.lead ? -1 : undefined}
          aria-hidden={props.lead ? true : undefined}
          className="absolute inset-0 size-full cursor-pointer outline-none disabled:cursor-default"
        />
        <div className="pointer-events-none absolute inset-0">
          <img
            src={art}
            alt=""
            onError={() => setMissing(true)}
            className={cn("absolute inset-0 h-full w-full object-cover", props.completed && "[filter:saturate(.5)_brightness(.75)]")}
          />
          <div className="absolute inset-0 bg-gradient-to-r from-black/90 via-black/40 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-transparent to-black/80" />
          <div className="absolute top-8 left-8 flex items-stretch gap-6">
            <img src={cover} alt="" className="aspect-[3/4] w-28 shrink-0 rounded-md object-cover shadow-raised ring-1 ring-white/20" />
            <div className="flex flex-col items-start">
              <div className="flex items-center gap-2.5">
                <Heading variant="h1" as="h3" className="[text-shadow:0_2px_12px_#000]">{props.title}</Heading>
                {props.badge && (
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-3xs uppercase tracking-label backdrop-blur-xs",
                      props.badge.tone === "honour" && "border-accent-400/60 bg-accent-500/20 text-accent-300",
                      props.badge.tone === "dishonoured" && "border-amber-500/45 bg-amber-950/60 text-amber-200",
                      props.badge.tone === "tactician" && "border-primary-400/50 bg-primary-950/60 text-primary-200",
                      props.badge.tone === "story" && "border-white/25 bg-black/50 text-white/80"
                    )}
                  >
                    {props.badge.tone === "honour" && <Lock aria-hidden="true" className="h-3 w-3" />}
                    {props.badge.label}
                  </span>
                )}
              </div>
              {props.kicker && <div className={cn(siteLabel, "mt-1")}>{props.kicker}</div>}
              <div className="font-display text-xl text-accent-300 [text-shadow:0_2px_8px_#000]">{props.status}</div>
              <div className="mt-auto flex items-center gap-4">
                {props.lead && (
                  <Button variant="epic" disabled={props.busy} onClick={props.lead.onClick} aria-label={props.lead.label} className="pointer-events-auto text-sm">
                    {props.lead.action}
                  </Button>
                )}
                {props.lead ? (
                  <Button variant="epic" disabled={props.busy} onClick={props.onOpen} aria-label={props.label} className="pointer-events-auto text-sm">
                    {props.action}
                  </Button>
                ) : (
                  <span className={buttonClassName("epic", undefined, "text-sm")} style={buttonStyle("epic")}>
                    {props.action}
                  </span>
                )}
              </div>
            </div>
          </div>
          <div className="absolute bottom-6 left-8 flex items-end gap-6">
            {props.heroes.map((h) => (
              <div key={h.name} className="flex items-center gap-3">
                {h.portrait && <img src={h.portrait} alt="" className="size-14 rounded-full object-cover object-top ring-2 ring-accent-400/70" />}
                <div>
                  <div className="font-display text-lg text-white [text-shadow:0_2px_8px_#000]">{h.name}</div>
                  {h.healthPercent !== undefined && (
                    <div className="mt-1 h-1.5 w-28 overflow-hidden rounded-full bg-white/15">
                      <div className="h-full bg-emerald-500" style={{ width: `${Math.max(0, Math.min(100, h.healthPercent))}%` }} />
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
      {props.children}
    </li>
  )
}

const ARCHIVED_HOSTED = "d20.archivedHosted"

export function AdventuresPage(props: {
  saves: SaveSummary[]
  // Painted art fetched for heroes, by character id.
  art: Record<string, FigureArt>
  adventures: AdventureInfo[]
  locked: Locked[]
  listPrices: Record<string, number>
  busy: boolean
  onContinue: () => void
  onResume: (archiveId: number) => void
  // Opens a finished adventure at its first round: the current one with none, else the archive.
  onWatch?: (archiveId?: number) => void
  // Deletes a saved adventure: an archived one by id, or the current one.
  onRemove: (archiveId?: number) => void
  // Archives a saved adventure, the current one without an id, or with restore lists an archived one again.
  onArchive: (archiveId?: number, restore?: boolean) => void
  onAdventure: (id: string) => void
  // Website games this account hosts, and the one whose GM this app is running.
  hosted: HostedSummary[]
  hostingNow: string | null
  onOpenHosted: (adventureId: string) => void
  onRemoveHosted: (adventureId: string) => void
  // The setting these adventures are set in, which heads the page. Explore opens its page on the website.
  realm: Realm | null
  onRealm: () => void
}) {
  const [removing, setRemoving] = useState<string | null>(null)
  // Hosted games live on the website, so which ones the player archived is kept on this machine.
  const [archivedHosted, setArchivedHosted] = useState<string[]>(() => JSON.parse(localStorage.getItem(ARCHIVED_HOSTED) ?? "[]"))
  const archiveHosted = (id: string, archived: boolean) => {
    const next = archived ? [...new Set([...archivedHosted, id])] : archivedHosted.filter((h) => h !== id)
    localStorage.setItem(ARCHIVED_HOSTED, JSON.stringify(next))
    setArchivedHosted(next)
  }
  // Archive, Restore and Delete move or drop a card at once, before the app answers. The next list from the app, or the
  // app going idle after a failed command, is the truth again.
  const [pending, setPending] = useState<Record<string, "archived" | "restored" | "deleted">>({})
  const mark = (key: string, to: "archived" | "restored" | "deleted") => setPending((p) => ({ ...p, [key]: to }))
  useEffect(() => setPending({}), [props.saves, props.hosted])
  useEffect(() => {
    if (!props.busy) setPending({})
  }, [props.busy])
  const saveKey = (s: SaveSummary) => `save-${s.archiveId ?? "current"}`
  const hostKey = (h: HostedSummary) => `hosted-${h.adventureId}`
  const hidden = (s: SaveSummary) => (pending[saveKey(s)] === "archived" ? true : pending[saveKey(s)] === "restored" ? false : Boolean(s.hidden))
  const kept = props.saves.filter((s) => pending[saveKey(s)] !== "deleted")
  const keptHosted = props.hosted.filter((h) => pending[hostKey(h)] !== "deleted")
  const saves = kept.filter((s) => !hidden(s))
  const hosted = keptHosted.filter((h) => !archivedHosted.includes(h.adventureId))
  const shelvedSaves = kept.filter(hidden)
  const shelvedHosted = keptHosted.filter((h) => archivedHosted.includes(h.adventureId))
  const heroesOf = (s: SaveSummary): CardHero[] => {
    if (!s.heroes) return s.party.map((name) => ({ name }))
    const painted = Object.fromEntries((s.painted ?? []).flatMap((id) => (props.art[id] ? [[id, props.art[id]]] : [])))
    return s.heroes.map((h) => ({ name: h.name, healthPercent: h.healthPercent, portrait: portraitFor(sceneFor(s.encounterId), { ...h, type: "pc" }, s.figures, painted) }))
  }
  const listed: Listed[] = [...props.adventures.map((info) => ({ ...info, info })), ...props.locked.map((locked) => ({ ...locked, locked }))]
  const featured = listed.find((a) => a.id === journey.featuredId)
  const chapters = listed.filter((a) => journey.chapter(a.id)).sort(journeyOrder)
  // The journey's scene needs both ends of it. Whatever it leaves out is a card in the grid under it.
  const scene = featured && chapters.length > 0 ? featured : undefined
  const cards = scene ? listed.filter((a) => a !== scene && !chapters.includes(a)) : [...listed].sort(journeyOrder)
  // Cards and rows come in one after another, and one archived, restored or deleted is seen to go. The current save
  // gets an id when it is archived: the row with the id takes over from the one without.
  const sameRun = (a: SaveSummary, b: SaveSummary) => a.planId === b.planId && a.title === b.title && a.round === b.round && a.turnTitle === b.turnTitle
  const savedRows = useLeaving(saves, saveKey, { like: sameRun })
  const hostedRows = useLeaving(hosted, hostKey, { from: saves.length })
  const shelvedRows = useLeaving(shelvedSaves, saveKey, { like: sameRun })
  const shelvedHostedRows = useLeaving(shelvedHosted, hostKey, { from: shelvedSaves.length })
  return (
    <PageShell title={`${props.realm?.name ?? "Realm of Myr"} Adventures`} image={props.realm?.image ?? "/stage/realm/realm-of-myr/realm.jpg"} plate>
      <Presence show={saves.length + hosted.length > 0} as="section" motion="fade" initial={false}>
        <ul className="flex flex-col gap-6 py-2">
          {savedRows.map(({ key: rowKey, item: s, motion }) => {
            const current = s.archiveId === undefined
            const key = String(s.archiveId ?? "current")
            const badge =
              s.difficulty && s.difficulty !== "balanced"
                ? {
                    label: difficultyDisplayLabel(s.difficulty, s.honour),
                    tone: (s.difficulty === "honour" ? (s.honour?.failed ? "dishonoured" : "honour") : s.difficulty) as "honour" | "dishonoured" | "tactician" | "story",
                  }
                : undefined
            return (
              <SavedCard
                key={rowKey}
                motion={motion}
                planId={s.planId}
                title={s.title}
                encounterId={s.encounterId}
                completed={s.status === "completed"}
                kicker={[current ? "" : played(s.playedAt), s.status === "completed" ? "" : `Round ${s.round}`].filter(Boolean).join(" · ")}
                badge={badge}
                status={s.status === "completed" ? "Complete" : s.turnTitle}
                heroes={heroesOf(s)}
                action={s.status === "completed" ? "View the Ending" : current ? "Continue" : "Resume"}
                label={`${s.status === "completed" ? "View the ending of" : current ? "Continue" : "Resume"} ${s.title}`}
                busy={props.busy}
                onOpen={() => (current ? props.onContinue() : props.onResume(s.archiveId!))}
                lead={
                  s.status === "completed" && props.onWatch
                    ? { action: "Replay from the Start", label: `Replay ${s.title} from the start`, onClick: () => props.onWatch!(current ? undefined : s.archiveId) }
                    : undefined
                }
              >
                <CardRemove
                  title={s.title}
                  confirming={removing === key}
                  disabled={props.busy}
                  onAsk={() => setRemoving(key)}
                  onCancel={() => setRemoving(null)}
                  onArchive={() => {
                    setRemoving(null)
                    mark(saveKey(s), "archived")
                    props.onArchive(s.archiveId)
                  }}
                  onDelete={() => {
                    setRemoving(null)
                    mark(saveKey(s), "deleted")
                    props.onRemove(s.archiveId)
                  }}
                />
              </SavedCard>
            )
          })}
          {hostedRows.map(({ key: rowKey, item: h, motion }) => (
            <SavedCard
              key={rowKey}
              motion={motion}
              planId={h.planId}
              title={h.title}
              encounterId={h.encounterId}
              completed={h.status === "completed"}
              kicker={[props.hostingNow === h.adventureId ? "Hosting Now" : "Hosted", h.status !== "completed" && h.round ? `Round ${h.round}` : ""].filter(Boolean).join(" · ")}
              status={h.status === "completed" ? "Complete" : h.round ? h.turnTitle : "Waiting for Players"}
              heroes={h.party.map((name) => ({ name }))}
              action="Open"
              label={`Open hosted game ${h.title}`}
              busy={props.busy}
              onOpen={() => props.onOpenHosted(h.adventureId)}
            >
              <CardRemove
                title={h.title}
                confirming={removing === h.adventureId}
                disabled={props.busy}
                onAsk={() => setRemoving(h.adventureId)}
                onCancel={() => setRemoving(null)}
                onArchive={() => {
                  setRemoving(null)
                  archiveHosted(h.adventureId, true)
                }}
                onDelete={() => {
                  setRemoving(null)
                  mark(hostKey(h), "deleted")
                  props.onRemoveHosted(h.adventureId)
                }}
              />
            </SavedCard>
          ))}
        </ul>
      </Presence>
      {scene && (
        <section>
          <SectionDivider>{journey.title}</SectionDivider>
          <p className="mx-auto max-w-3xl text-balance text-center text-base leading-relaxed text-zinc-300">
            {journey.intro} {journey.carry}
          </p>
          {/* The home page's Open Gate: the short adventures on the left, and the one they lead to on a painting that
              runs off the right of the window. It leaves the page's column for the width of the page. */}
          <div className="relative mt-10 ml-[calc(50%-50cqw)] w-[100cqw]">
            <div className="mx-auto max-w-6xl px-8">
              <ul className="relative z-10 flex min-h-[42rem] w-[36%] max-w-[25rem] flex-col justify-center gap-10 py-10">
                {chapters.map((a, i) => (
                  <li key={a.id} className="enter-rise" style={nth(i)}>
                    <Chapter a={a} onOpen={() => props.onAdventure(a.id)} />
                  </li>
                ))}
              </ul>
            </div>
            <Button
              variant="plain"
              type="button"
              onClick={() => props.onAdventure(scene.id)}
              className="enter-rise group absolute inset-y-0 right-0 w-[68%] text-left focus-visible:outline-none"
              style={nth(chapters.length)}
              aria-label={openLabel(scene, scene.title)}
            >
              <span aria-hidden="true" className="absolute inset-0 overflow-hidden mask-t-from-88% mask-b-from-84% mask-l-from-66%">
                <img
                  src={served(`/stage/covers/large/${scene.id}.jpg`)}
                  alt=""
                  className={cn("absolute inset-0 h-full w-full object-cover object-top transition-transform duration-700 ease-out group-hover:scale-[1.03]", scene.locked && "[filter:grayscale(.55)_brightness(.7)]")}
                />
                <span className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/60 via-35% to-transparent to-70%" />
              </span>
              <span className="absolute right-0 bottom-0 left-[24%] block pr-12 pb-12">
                <span className="block font-display text-sm font-bold tracking-label text-accent-200/80 uppercase" style={textShadow}>
                  Featured Adventure
                </span>
                <Heading variant="h3" className="mt-2 text-[clamp(2rem,3.6vw,3rem)] leading-tight sm:text-[clamp(2rem,3.6vw,3rem)]" style={textShadowSpread}>
                  {scene.title}
                </Heading>
                <span className="mt-3 block max-w-[60ch] text-base text-pretty text-zinc-200" style={textShadow}>
                  {journey.featuredTeaser}
                </span>
                <span className="mt-2 block text-base text-accent-200" style={textShadow}>
                  {journey.invitation}
                </span>
                <Details a={scene} className="mt-4" />
                <span className="mt-5 flex items-center gap-5">
                  <PlayLook a={scene} className="text-xl" />
                  <LockChip a={scene} />
                </span>
              </span>
            </Button>
          </div>
        </section>
      )}
      {cards.length > 0 && (
        <section>
          <SectionDivider>{scene ? "More Adventures" : "Adventures"}</SectionDivider>
          <ul className={cn("grid auto-rows-fr gap-6 pt-2 pb-2", cards.length === 2 ? "mx-auto max-w-4xl grid-cols-2" : "grid-cols-3")}>
            {cards.map((a, i) => (
              <li key={a.id} className="enter-rise" style={nth(i)}>
                <Button
                  variant="plain"
                  type="button"
                  onClick={() => props.onAdventure(a.id)}
                  className={cn(cardVariants({ variant: "pick" }), "flex h-full w-full flex-col text-center disabled:cursor-default")}
                  aria-label={openLabel(a, a.title)}
                >
                  {/* The adventure's wide painting, snapshotted by scripts/desktop-wide-covers.ts. */}
                  <div className="relative aspect-video w-full overflow-hidden bg-black">
                    <img src={served(`/stage/covers/wide/${a.id}.jpg`)} alt="" className={cn("absolute inset-0 h-full w-full object-cover", a.locked && "[filter:grayscale(.55)_brightness(.7)]")} />
                    <div className="absolute bottom-3 left-3">
                      <LockChip a={a} />
                    </div>
                  </div>
                  <div className="flex flex-1 flex-col px-5 pt-4 pb-5">
                    <Heading variant="h4" className="text-xl">{a.title}</Heading>
                    <p className="mt-2 flex-1 text-sm text-zinc-300">{a.teaser}</p>
                    <Details a={a} className="mt-3" />
                    <div className="mt-4 flex justify-center">
                      <PlayLook a={a} className="text-sm" />
                    </div>
                  </div>
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {/* The setting, after its adventures: its first sentence, and Explore to open its page on the website. */}
      <section className="flex flex-col items-center gap-8 pt-12 pb-32 text-center">
        <p className="max-w-[60ch] text-xl text-zinc-300" style={textShadow}>
          {props.realm?.description.split(/(?<=\.)\s/)[0] ?? ""}
        </p>
        <Button variant="plain" type="button" onClick={props.onRealm} className={buttonClassName("epic", undefined, "text-xl")} style={buttonStyle("epic")}>
          Explore Setting
        </Button>
      </section>
      <Presence show={shelvedSaves.length + shelvedHosted.length > 0} as="section" motion="fade" initial={false}>
        <SectionDivider>Archived</SectionDivider>
        <ul className="mx-auto mt-2 max-w-4xl divide-y divide-white/10 overflow-hidden rounded-lg border border-white/10 bg-black/60">
          {shelvedRows.map(({ key: rowKey, item: s, motion }) => {
            const key = `archived-${s.archiveId}`
            return (
              <ArchivedRow
                key={rowKey}
                motion={motion}
                planId={s.planId}
                title={s.title}
                kicker={[played(s.playedAt), s.status === "completed" ? "Complete" : `Round ${s.round}`].filter(Boolean).join(" · ")}
                busy={props.busy}
                onRestore={() => {
                  mark(saveKey(s), "restored")
                  props.onArchive(s.archiveId, true)
                }}
              >
                <RemoveButton
                  confirming={removing === key}
                  label={`Delete ${s.title} permanently`}
                  confirmLabel={`Confirm deleting ${s.title}`}
                  disabled={props.busy}
                  onBlur={() => setRemoving(null)}
                  onClick={() => {
                    if (removing !== key) return setRemoving(key)
                    setRemoving(null)
                    mark(saveKey(s), "deleted")
                    props.onRemove(s.archiveId)
                  }}
                />
              </ArchivedRow>
            )
          })}
          {shelvedHostedRows.map(({ key: rowKey, item: h, motion }) => (
            <ArchivedRow
              key={rowKey}
              motion={motion}
              planId={h.planId}
              title={h.title}
              kicker={["Hosted", h.status === "completed" ? "Complete" : h.round ? `Round ${h.round}` : ""].filter(Boolean).join(" · ")}
              busy={props.busy}
              onRestore={() => archiveHosted(h.adventureId, false)}
            >
              <RemoveButton
                confirming={removing === h.adventureId}
                label={`Delete ${h.title} permanently`}
                confirmLabel={`Confirm deleting ${h.title}`}
                disabled={props.busy}
                onBlur={() => setRemoving(null)}
                onClick={() => {
                  if (removing !== h.adventureId) return setRemoving(h.adventureId)
                  setRemoving(null)
                  archiveHosted(h.adventureId, false)
                  mark(hostKey(h), "deleted")
                  props.onRemoveHosted(h.adventureId)
                }}
              />
            </ArchivedRow>
          ))}
        </ul>
      </Presence>
    </PageShell>
  )
}

// Three stock heroes, dimmed and fanned, stand around an empty place for the player's own.
const EMPTY_FAN = ["elf-b", "dwarf-a"]

function NoHeroes(props: { busy: boolean; canCreate: boolean; onCreate: () => void }) {
  const [left, right] = EMPTY_FAN.map((id) => STOCK_FIGURES[id].art.portrait)
  const side = "aspect-[4/5] w-36 overflow-hidden rounded-lg border border-white/10 ring-4 ring-black/60 [filter:grayscale(.7)_brightness(.45)]"
  return (
    <section className={cn(cardVariants({ variant: "frame" }), "enter-rise mx-auto max-w-2xl items-center gap-6 px-10 pt-10 pb-9 text-center")}>
      <div aria-hidden="true" className="flex items-end justify-center">
        <img src={left} alt="" className={cn(side, "translate-x-4 translate-y-3 -rotate-6 object-cover object-[50%_15%]")} />
        <div className="relative z-10 grid aspect-[4/5] w-40 place-items-center rounded-lg border-2 border-dashed border-accent-400/50 bg-black/80 ring-4 ring-black">
          <span className="font-display text-6xl leading-none text-accent-400/80">+</span>
        </div>
        <img src={right} alt="" className={cn(side, "-translate-x-4 translate-y-3 rotate-6 object-cover object-[50%_15%]")} />
      </div>
      <div className="flex flex-col items-center gap-2">
        <Heading variant="h3" className="text-3xl text-accent-400" style={textShadow}>
          No Heroes Yet
        </Heading>
        <p className="max-w-md text-base text-zinc-300">Make a hero once, then bring them into any adventure that lets you play your own.</p>
      </div>
      <Button variant="epic" disabled={props.busy || !props.canCreate} onClick={props.onCreate}>
        Create New Character
      </Button>
      {!props.canCreate && <p className="text-sm text-white/60">Install Claude Code, Codex, Grok, Antigravity, or OpenCode — or start LM Studio / Ollama or add an OpenAI-compatible endpoint under Settings.</p>}
    </section>
  )
}

export function CharactersPage(props: {
  heroes: Hero[]
  art: Record<string, FigureArt>
  busy: boolean
  painting: string | null
  canCreate: boolean
  onCreate?: () => void
  onEdit?: (hero: Hero) => void
  onPaint?: (hero: Hero) => void
  onDelete: (hero: Hero) => void
}) {
  const [deleting, setDeleting] = useState<string | null>(null)
  const rows = useLeaving(props.heroes, (h) => h.id)
  return (
    <PageShell title="Characters">
      {props.heroes.length === 0 && props.onCreate && <NoHeroes busy={props.busy} canCreate={props.canCreate} onCreate={props.onCreate} />}
      {props.heroes.length > 0 && props.onCreate && (
        <div className="flex flex-col items-center gap-3">
          <Button variant="epic" disabled={props.busy || !props.canCreate} onClick={props.onCreate}>
            Create New Character
          </Button>
          {!props.canCreate && <p className="text-sm text-white/70">Install Claude Code, Codex, Grok, Antigravity, or OpenCode — or start LM Studio / Ollama or add an OpenAI-compatible endpoint under Settings.</p>}
        </div>
      )}
      {rows.length > 0 && (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-8">
          {rows.map(({ key, item: h, motion }) => {
            const portrait = (h.painted && props.art[h.id]?.portrait) || STOCK_FIGURES[h.figure]?.art.portrait
            return (
              <li key={key} {...motion} className={cn("group relative", motion.className)}>
                <Button
                  variant="plain"
                  type="button"
                  disabled={props.busy || !props.onEdit}
                  onClick={() => props.onEdit?.(h)}
                  aria-label={`Edit ${h.name}`}
                  className={cn(cardVariants({ variant: "portrait", interactive: true }), "h-full w-full")}
                >
                  <div className="relative aspect-[4/5] w-full">
                    {portrait ? (
                      <img src={portrait} alt="" className="h-full w-full object-cover object-[50%_15%]" />
                    ) : (
                      <span className="grid h-full w-full place-items-center text-5xl text-accent-400">{h.name[0]}</span>
                    )}
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black via-transparent to-transparent" />
                  </div>
                  <div className="relative z-10 -mt-10 flex w-full flex-col items-center pb-6">
                    <div className="mb-1 w-full truncate px-3 text-center text-2xl font-bold text-accent-400" style={textShadow}>
                      {h.name}
                    </div>
                    <div className="mb-4 text-center text-sm">
                      {h.race} {h.archetype}
                    </div>
                    {props.onEdit && (
                      <span className={buttonClassName("epic", undefined, "text-sm")} style={buttonStyle("epic")}>Edit</span>
                    )}
                  </div>
                </Button>
                {props.onPaint && (
                  <Button
                    variant="ai"
                    size="xs"
                    type="button"
                    loading={props.painting === h.id}
                    loadingLabel="Painting…"
                    disabled={props.busy}
                    onClick={() => props.onPaint!(h)}
                    aria-label={`Paint ${h.name}`}
                    className={cn("absolute top-2 right-2 px-2 py-0.5 text-3xs", props.painting !== h.id && "opacity-0 group-focus-within:opacity-100 group-hover:opacity-100")}
                  >
                    Paint
                  </Button>
                )}
                <RemoveButton
                  className="absolute right-2 bottom-2"
                  confirming={deleting === h.id}
                  label={`Delete ${h.name}`}
                  confirmLabel={`Confirm deleting ${h.name}`}
                  disabled={props.busy}
                  onBlur={() => setDeleting(null)}
                  onClick={() => {
                    if (deleting !== h.id) return setDeleting(h.id)
                    setDeleting(null)
                    props.onDelete(h)
                  }}
                />
              </li>
            )
          })}
        </ul>
      )}
    </PageShell>
  )
}

// Explore opens the setting's page on the website.
function validateEndpointDraftUrl(raw: string): string | null {
  const clean = raw.trim()
  if (!clean) return "Enter an http:// or https:// base URL (for example https://api.openai.com/v1)."
  if (clean.length > 512 || /[\s\u0000-\u001f]/.test(clean)) {
    return "Invalid endpoint URL. Remove spaces or line breaks and use http:// or https://."
  }
  try {
    const parsed = new URL(clean)
    if ((parsed.protocol !== "http:" && parsed.protocol !== "https:") || !parsed.hostname) {
      return "Invalid endpoint URL. Enter a full http:// or https:// URL (for example https://api.openai.com/v1)."
    }
    return null
  } catch {
    return "Invalid endpoint URL. Enter a full http:// or https:// URL (for example https://api.openai.com/v1)."
  }
}

export function SettingsPage(props: {
  providers?: string[]
  models?: Record<string, GmModel>
  provider?: string
  pickedModel?: string
  onProvider?: (p: string, model?: string) => void
  returnToGame?: { label: string; onReturn: () => void }
  capabilities?: HostFigureCapabilities | null
  openaiConfig?: OpenAiConfigInfo | null
  onSaveOpenAiConfig?: (baseUrl: string, apiKey?: string, model?: string) => Promise<void>
  onClearOpenAiConfig?: () => Promise<void>
  onTestProvider?: (input: { provider: "lmstudio" | "ollama" | "openai"; baseUrl?: string; apiKey?: string; model?: string }) => Promise<HttpProviderTestResult>
  onRefreshProviders?: () => void
  onSaveFalKey?: (key: string) => Promise<void>
  onClearFalKey?: () => Promise<void>
  onRefreshCapabilities?: () => void
  playtesting?: PlaytestingHook
  site?: {
    current: string
    local: boolean
    localSite: string
    busy?: boolean
    onSwitch: (url: string) => void
  }
}) {
  const [falDraft, setFalDraft] = useState("")
  const [savingFal, setSavingFal] = useState(false)
  const [falError, setFalError] = useState<string | null>(null)
  const [baseUrlDraft, setBaseUrlDraft] = useState("")
  const [apiKeyDraft, setApiKeyDraft] = useState("")
  const [modelDraft, setModelDraft] = useState("")
  const [savingOpenAi, setSavingOpenAi] = useState(false)
  const [openAiError, setOpenAiError] = useState<string | null>(null)
  const [testingProvider, setTestingProvider] = useState<"lmstudio" | "ollama" | "openai" | null>(null)
  const [testResults, setTestResults] = useState<Partial<Record<"lmstudio" | "ollama" | "openai", HttpProviderTestResult>>>({})
  const [gpu] = useState(() => gpuMemory())
  const recommendedTier = fittingModel(LOCAL_GM_TIERS, gpu)
  const [copiedPrompt, setCopiedPrompt] = useState(false)
  const [showGuide, setShowGuide] = useState(false)
  const caps = props.capabilities
  const hasLmStudio = Boolean(props.providers?.includes("lmstudio"))
  const hasOllama = Boolean(props.providers?.includes("ollama"))
  const openai = props.openaiConfig
  const testEndpoint = async (provider: "lmstudio" | "ollama" | "openai", draft?: { baseUrl?: string; apiKey?: string; model?: string }) => {
    if (!props.onTestProvider) return
    if (provider === "openai" && draft?.baseUrl !== undefined) {
      const bad = validateEndpointDraftUrl(draft.baseUrl)
      if (bad) {
        setOpenAiError(bad)
        setTestResults((cur) => ({ ...cur, openai: undefined }))
        return
      }
      setOpenAiError(null)
    }
    setTestingProvider(provider)
    try {
      const res = await props.onTestProvider({
        provider,
        ...(draft?.baseUrl ? { baseUrl: draft.baseUrl.trim() } : {}),
        ...(draft?.apiKey ? { apiKey: draft.apiKey.trim() } : {}),
        ...(draft?.model ? { model: draft.model.trim() } : {}),
      })
      setTestResults((cur) => ({ ...cur, [provider]: res }))
      if (res.ok && ((provider === "lmstudio" && !hasLmStudio) || (provider === "ollama" && !hasOllama))) {
        props.onRefreshProviders?.()
      }
    } catch (e) {
      setTestResults((cur) => ({
        ...cur,
        [provider]: { ok: false, error: e instanceof Error ? e.message : String(e) },
      }))
    } finally {
      setTestingProvider(null)
    }
  }
  const saveEndpoint = async () => {
    const trimmed = baseUrlDraft.trim()
    const bad = validateEndpointDraftUrl(trimmed)
    if (bad) {
      setOpenAiError(bad)
      return
    }
    if (!props.onSaveOpenAiConfig) return
    setSavingOpenAi(true)
    setOpenAiError(null)
    setTestResults((cur) => ({ ...cur, openai: undefined }))
    try {
      await props.onSaveOpenAiConfig(trimmed, apiKeyDraft.trim() || undefined, modelDraft.trim() || undefined)
      setBaseUrlDraft("")
      setApiKeyDraft("")
      setModelDraft("")
    } catch (e) {
      setOpenAiError(e instanceof Error ? e.message : String(e))
    } finally {
      setSavingOpenAi(false)
    }
  }
  const clearEndpoint = async () => {
    if (!props.onClearOpenAiConfig) return
    setSavingOpenAi(true)
    setOpenAiError(null)
    setTestResults((cur) => ({ ...cur, openai: undefined }))
    try {
      await props.onClearOpenAiConfig()
    } catch (e) {
      setOpenAiError(e instanceof Error ? e.message : String(e))
    } finally {
      setSavingOpenAi(false)
    }
  }
  const copyAgentPrompt = () => {
    if (!caps) return
    void navigator.clipboard.writeText(buildHostSetupPrompt(caps, props.providers)).then(() => {
      setCopiedPrompt(true)
      setTimeout(() => setCopiedPrompt(false), 1800)
    })
  }
  const saveKey = async () => {
    const trimmed = falDraft.trim()
    if (!trimmed || !props.onSaveFalKey) return
    setSavingFal(true)
    setFalError(null)
    try {
      await props.onSaveFalKey(trimmed)
      setFalDraft("")
    } catch (e) {
      setFalError(e instanceof Error ? e.message : String(e))
    } finally {
      setSavingFal(false)
    }
  }
  const clearKey = async () => {
    if (!props.onClearFalKey) return
    setSavingFal(true)
    setFalError(null)
    try {
      await props.onClearFalKey()
    } catch (e) {
      setFalError(e instanceof Error ? e.message : String(e))
    } finally {
      setSavingFal(false)
    }
  }
  const badge = (ok: boolean, yes: string, no: string) => (
    <span
      className={cn(
        "shrink-0 rounded-full border px-2.5 py-0.5 font-sans text-3xs font-medium",
        ok ? "border-roll-success/40 bg-roll-success/15 text-[#d9ebb9]" : "border-white/15 bg-white/5 text-white/55"
      )}
    >
      {ok ? yes : no}
    </span>
  )
  const renderTestStatus = (result: HttpProviderTestResult | undefined) => {
    if (!result) return null
    if (result.ok) {
      const countText = typeof result.modelCount === "number" ? ` · ${result.modelCount} chat ${result.modelCount === 1 ? "model" : "models"}` : ""
      return (
        <div className="space-y-0.5 font-sans text-xs">
          <p className="text-[#d9ebb9]">
            Connected{result.model ? ` · ${result.model}` : ""}
            {countText}
          </p>
          {result.warning && <p className="text-accent-200">{result.warning}</p>}
        </div>
      )
    }
    return <p className="font-sans text-xs text-red-300">{result.error ?? "Connection test failed."}</p>
  }
  return (
    <PageShell title="Settings">
      {props.returnToGame && (
        <div className="mx-auto mb-6 flex max-w-3xl justify-center">
          <Button variant="primary" size="sm" type="button" onClick={props.returnToGame.onReturn}>
            {props.returnToGame.label}
          </Button>
        </div>
      )}
      {props.onProvider && props.provider && (
        <section className="mx-auto mb-10 max-w-3xl">
          <SectionDivider>Game Master</SectionDivider>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/55 p-5">
            <div className="min-w-0">
              <GameMasterPicker
                providers={props.providers ?? []}
                models={props.models ?? {}}
                provider={props.provider}
                pickedModel={props.pickedModel}
                onProvider={props.onProvider}
              />
              <p className="mt-2 font-sans text-xs text-white/60">
                Switch anytime — your active adventure or hosted table immediately uses the selected Game Master.
              </p>
            </div>
          </div>
        </section>
      )}
      {props.site && (
        <section className="mx-auto mb-10 max-w-3xl">
          <SectionDivider>Website (Dev)</SectionDivider>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/55 p-5">
            <div className="min-w-0">
              <div className="font-display text-base text-white">{siteHostLabel(props.site.current)}</div>
              <div className="font-sans text-xs text-white/60">
                {props.site.local
                  ? "Hosted games live in your local dev database and show local web changes. Invite links only work on this computer."
                  : "Hosted games live on d20adventures.com so friends can join from any browser. Local web changes will not appear there."}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Button
                variant="outline"
                size="xs"
                type="button"
                active={!props.site.local}
                disabled={props.site.busy || !props.site.local}
                onClick={() => props.site?.onSwitch(PROD_SITE_URL)}
              >
                d20adventures.com
              </Button>
              <Button
                variant="outline"
                size="xs"
                type="button"
                active={props.site.local}
                disabled={props.site.busy || props.site.local}
                onClick={() => props.site?.onSwitch(props.site.localSite)}
              >
                {siteHostLabel(props.site.localSite)}
              </Button>
            </div>
          </div>
        </section>
      )}
      <section className="mx-auto max-w-3xl">
        <SectionDivider>Local &amp; Custom AI</SectionDivider>
        {props.onRefreshProviders && (
          <div className="flex justify-center">
            <Button variant="outline" size="xs" type="button" onClick={props.onRefreshProviders}>
              Re-scan local servers
            </Button>
          </div>
        )}
        <div className="mt-4 space-y-2.5 rounded-xl border border-white/10 bg-black/55 p-5">
          {gpu && (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-white/[0.03] px-3.5 py-2.5">
              <div className="min-w-0">
                <div className="font-display text-base text-white">
                  {gpu.gpu} · ~{gpu.gb} GB {gpu.shared ? "shared GPU" : "VRAM"}
                </div>
                <div className="font-sans text-xs text-white/60">
                  {recommendedTier
                    ? `Recommended local GM tier: ${recommendedTier.label} (${recommendedTier.examples}).`
                    : "Tight VRAM for local GM models alongside the 3D stage; use a CLI or hosted OpenAI-compatible endpoint."}
                </div>
              </div>
              {badge(Boolean(recommendedTier), recommendedTier?.label ?? "Fit", "Low VRAM")}
            </div>
          )}
          <div className="space-y-2 rounded-lg border border-white/10 bg-white/[0.03] px-3.5 py-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="font-display text-base text-white">LM Studio (local, no account)</div>
                <div className="font-sans text-xs text-white/60">Auto-detected at http://127.0.0.1:1234/v1 when its local server is running.</div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {props.onTestProvider && (
                  <Button variant="outline" size="xs" type="button" disabled={testingProvider !== null} onClick={() => void testEndpoint("lmstudio")}>
                    {testingProvider === "lmstudio" ? "Testing…" : "Test"}
                  </Button>
                )}
                {badge(hasLmStudio, "Running", "Not running")}
              </div>
            </div>
            {renderTestStatus(testResults.lmstudio)}
          </div>
          <div className="space-y-2 rounded-lg border border-white/10 bg-white/[0.03] px-3.5 py-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="font-display text-base text-white">Ollama (local, no account)</div>
                <div className="font-sans text-xs text-white/60">Auto-detected at http://127.0.0.1:11434/v1 when Ollama is running with a chat model.</div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {props.onTestProvider && (
                  <Button variant="outline" size="xs" type="button" disabled={testingProvider !== null} onClick={() => void testEndpoint("ollama")}>
                    {testingProvider === "ollama" ? "Testing…" : "Test"}
                  </Button>
                )}
                {badge(hasOllama, "Running", "Not running")}
              </div>
            </div>
            {renderTestStatus(testResults.ollama)}
          </div>
          <div className="space-y-2.5 rounded-lg border border-white/10 bg-white/[0.03] px-3.5 py-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="font-display text-base text-white">OpenAI-compatible endpoint</div>
                <div className="truncate font-sans text-xs text-white/60">
                  {openai?.configured
                    ? `${openai.baseUrl}${openai.model ? ` · ${openai.model}` : ""}${openai.hasApiKey ? " · API key saved" : ""}`
                    : "Connect OpenAI, OpenRouter, Together, vLLM, or any OpenAI-compatible URL. Key stored privately (0600)."}
                </div>
              </div>
              {badge(Boolean(openai?.configured), "Saved", "Not set")}
            </div>
            {openai?.configured ? (
              <div className="flex items-center justify-end gap-2">
                {props.onTestProvider && (
                  <Button variant="outline" size="xs" type="button" disabled={savingOpenAi || testingProvider !== null} onClick={() => void testEndpoint("openai")}>
                    {testingProvider === "openai" ? "Testing…" : "Test connection"}
                  </Button>
                )}
                <Button variant="outline" size="xs" type="button" disabled={savingOpenAi || testingProvider !== null} onClick={() => void clearEndpoint()}>
                  Remove endpoint
                </Button>
              </div>
            ) : (
              props.onSaveOpenAiConfig && (
                <form
                  noValidate
                  className="grid gap-2 sm:grid-cols-[1fr_1fr_auto_auto]"
                  onSubmit={(e) => {
                    e.preventDefault()
                    void saveEndpoint()
                  }}
                >
                  <Input
                    type="text"
                    inputMode="url"
                    value={baseUrlDraft}
                    onChange={(e) => {
                      setBaseUrlDraft(e.target.value)
                      setOpenAiError(null)
                    }}
                    placeholder="https://api.openai.com/v1"
                    aria-label="OpenAI-compatible base URL"
                    className="h-8 text-xs sm:col-span-4"
                  />
                  <Input
                    type="password"
                    value={apiKeyDraft}
                    onChange={(e) => setApiKeyDraft(e.target.value)}
                    placeholder="API key (optional for local)"
                    aria-label="OpenAI-compatible API key"
                    className="h-8 text-xs"
                  />
                  <Input
                    type="text"
                    value={modelDraft}
                    onChange={(e) => setModelDraft(e.target.value)}
                    placeholder="Default model id (optional)"
                    aria-label="OpenAI-compatible model id"
                    className="h-8 text-xs"
                  />
                  {props.onTestProvider && (
                    <Button
                      variant="outline"
                      size="xs"
                      type="button"
                      disabled={savingOpenAi || testingProvider !== null || !baseUrlDraft.trim()}
                      onClick={() => void testEndpoint("openai", { baseUrl: baseUrlDraft, apiKey: apiKeyDraft, model: modelDraft })}
                    >
                      {testingProvider === "openai" ? "Testing…" : "Test connection"}
                    </Button>
                  )}
                  <Button variant="primary" size="xs" type="submit" disabled={savingOpenAi || testingProvider !== null || !baseUrlDraft.trim()}>
                    Save endpoint
                  </Button>
                </form>
              )
            )}
            {openAiError && <p className="font-sans text-xs text-red-300">{openAiError}</p>}
            {renderTestStatus(testResults.openai)}
          </div>
        </div>
      </section>
      {caps && (
        <section className="mx-auto max-w-3xl">
          <SectionDivider>3D Figure Tools</SectionDivider>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="xs"
                type="button"
                className={cn(copiedPrompt && "border-roll-success/45 bg-roll-success/20 text-roll-success")}
                onClick={copyAgentPrompt}
              >
                {copiedPrompt ? "Copied agent prompt" : "Copy setup prompt for AI agent"}
              </Button>
              <Button variant="outline" size="xs" type="button" onClick={() => setShowGuide((v) => !v)}>
                {showGuide ? "Hide guide" : "Setup guide"}
              </Button>
              {props.onRefreshCapabilities && (
                <Button variant="outline" size="xs" type="button" onClick={props.onRefreshCapabilities}>
                  Re-check
                </Button>
              )}
            </div>
          </div>
          <Presence show={showGuide} motion="drop" asChild>
            {showGuide && (
              <div className="mt-4 space-y-2.5 rounded-xl border border-accent-300/25 bg-black/65 p-4 font-sans text-xs text-white/80">
                <div className={siteLabel}>How hosting 3D figures works</div>
                <ol className="list-decimal space-y-1.5 pl-4">
                  <li>
                    <strong className="text-white">Tier 1 — Stock &amp; local 3D ($0, instant):</strong> Ready out of the box. Guests who join automatically get a matching 3D figure from the shelf, or you can assign any local GLB in the lobby.
                  </li>
                  <li>
                    <strong className="text-white">Tier 2 — $0 Blender variants:</strong> Install Blender (<code className="text-accent-200">blender.org</code> or <code className="text-accent-200">brew install --cask blender</code>), then click <em>Re-check</em> to unlock automatic outfit recoloring and face projection.
                  </li>
                  <li>
                    <strong className="text-white">Tier 3 — Bespoke 3D sculpts (fal + Blender):</strong> Create a key at <code className="text-accent-200">fal.ai/dashboard/keys</code> and paste it below. In the lobby you can preview the A-pose sheet first before spending credits (~$0.40 Low Poly, ~$2.30 Hi3D).
                  </li>
                </ol>
                <p className="text-white/60">
                  Using Claude Code, Codex, Antigravity, or another setup agent? Click <em>Copy setup prompt for AI agent</em> above — it lists what&apos;s already detected on your machine and tells the agent never to ask for your API key in chat.
                </p>
              </div>
            )}
          </Presence>
          <div className="mt-5 space-y-2.5 rounded-xl border border-white/10 bg-black/55 p-5">
            <div className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-white/[0.03] px-3.5 py-2.5">
              <div className="min-w-0">
                <div className="font-display text-base text-white">Stock &amp; local 3D figures</div>
                <div className="font-sans text-xs text-white/60">Assign published shelf models or upload local GLBs to guests ($0, instant).</div>
              </div>
              {badge(true, "Ready", "Unavailable")}
            </div>
            <div className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-white/[0.03] px-3.5 py-2.5">
              <div className="min-w-0">
                <div className="font-display text-base text-white">Blender ($0 variants &amp; rigging)</div>
                <div className="truncate font-sans text-xs text-white/60">
                  {caps.blender.available ? caps.blender.path : "Install Blender to build $0 outfit-recolored & face-projected variants."}
                </div>
              </div>
              {badge(caps.blender.available, "Detected", "Not found")}
            </div>
            <div className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-white/[0.03] px-3.5 py-2.5">
              <div className="min-w-0">
                <div className="font-display text-base text-white">Image CLI (faces &amp; pose sheets)</div>
                <div className="font-sans text-xs text-white/60">
                  {caps.painter.available ? `Using ${caps.painter.provider} for custom faces and pose sheets.` : "Optional: install Codex or Grok CLI for custom faces."}
                </div>
              </div>
              {badge(caps.painter.available, caps.painter.provider ?? "Ready", "Optional")}
            </div>
            <div className="space-y-2.5 rounded-lg border border-white/10 bg-white/[0.03] px-3.5 py-2.5">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-display text-base text-white">fal API key (custom 3D sculpts)</div>
                  <div className="font-sans text-xs text-white/60">Stored privately on this device (0600). Never sent to D20 Adventures.</div>
                </div>
                {badge(caps.fal.configured, "Saved", "Not set")}
              </div>
              {caps.fal.configured ? (
                <div className="flex items-center justify-end">
                  <Button variant="outline" size="xs" type="button" disabled={savingFal} onClick={() => void clearKey()}>
                    Remove key
                  </Button>
                </div>
              ) : (
                props.onSaveFalKey && (
                  <form
                    className="flex items-center gap-2"
                    onSubmit={(e) => {
                      e.preventDefault()
                      void saveKey()
                    }}
                  >
                    <Input
                      type="password"
                      value={falDraft}
                      onChange={(e) => setFalDraft(e.target.value)}
                      placeholder="Paste your fal.ai API key"
                      aria-label="fal API key"
                      className="h-8 flex-1 text-xs"
                    />
                    <Button variant="primary" size="xs" type="submit" disabled={savingFal || !falDraft.trim()}>
                      Save key
                    </Button>
                  </form>
                )
              )}
              {falError && <p className="font-sans text-xs text-red-300">{falError}</p>}
            </div>
          </div>
        </section>
      )}
      {props.playtesting && (
        <section className="mx-auto mb-10 max-w-3xl">
          <SectionDivider>Playtesting &amp; Diagnostics</SectionDivider>
          <PlaytestingSettingsSection playtesting={props.playtesting} />
        </section>
      )}
      <section>
        <SectionDivider>Licenses</SectionDivider>
        <p className="mx-auto mt-6 max-w-3xl text-sm text-zinc-300">{srdAttribution}</p>
        <p className="mx-auto mt-3 max-w-3xl text-sm text-zinc-300">
          3D figures: Generated by Hi3D, hi3d.ai. Serpent and Sundercoil creature models adapted from The Lost Storm (CC0 1.0 / MIT), github.com/marginsystems/the-lost-storm. Local LLM HTTP client, GPU memory estimation, and stage shadow helpers adapted from ArcDirector (MIT), github.com/danielsig/ArcDirector.
        </p>
      </section>
    </PageShell>
  )
}
