import type { Ask } from "@d20/gm-core/ask"
import { attackWeapon, isWeapon, rangedWeapon, throwable, type WeaponId } from "@d20/stage/figures/armory"
import { blockEquipment, fighters, ownWeapons, stageEquipment, weaponOfReply } from "./stage-equipment"
import { stageEffects } from "./stage-effects"
import { activeMagic, syncFigureConditions } from "./stage-conditions"
import { Heading } from "@d20/ui/typography/heading"
import { activeConversationTarget, type ConversationVote, isHeroConversationPrivate, type PublicSuggestionChip, VOTE_STANCE_LABELS, type VoteStance } from "@d20/gm-core/host/conversation-votes"
import { SPELL_WORD_SOUNDS } from "@d20/gm-core/story/spell-phrases"
import { beatPrivateTo, type HostedJobLike, privateAudienceLabel } from "@d20/gm-core/host/private-view"
import { hostWatches, type SeatedAdventure } from "@d20/gm-core/host/seating"
import { inFight, levelOwed } from "@d20/gm-core/sheet/level-owed"
import { canCommandSummon, castHotspots, inCombat, isHumanOwnedSummon, isHumanPc, isOpenSpotlight, pendingHumanPcs, type ReplyTarget, spotlightActor } from "@d20/gm-core/sheet/encounter-mode"
import type { Aware, AwareFloor } from "@d20/gm-core/sheet/awareness"
import { adrift, type Drift } from "@d20/gm-core/sheet/drift"
import type { MoveDestination } from "@d20/gm-core/sheet/floor-move"
import type { SpellAimCreature, SpellAimDestination } from "@d20/gm-core/sheet/floor-spell-aim"
import type { InventoryAction } from "@d20/gm-core/sheet/inventory"
import type { StepCommand } from "@d20/gm-core/sheet/step"
import type { MerchantDef, TradeAction } from "@d20/gm-core/sheet/merchants"
import { isPartyPackEmpty } from "@d20/gm-core/sheet/party-pack"
import { availableRollAssists } from "@d20/gm-core/sheet/roll-assist"
import { sideOf } from "@d20/gm-core/sheet/sides"
import { slotOf } from "@d20/gm-core/sheet/turn-slot"
import type { LevelUpChoices } from "@d20/gm-core/sheet/level-up"
import type { RespecChoices } from "@d20/gm-core/sheet/respec"
import type { SummonCommand } from "@d20/gm-core/sheet/summoned"
import { isHidden } from "@d20/gm-core/sheet/conditions"
import { metres } from "@d20/gm-core/sheet/space"
import { planPartyBanter } from "@d20/gm-core/story/banter"
import type { WayOffer } from "@d20/gm-core/services/way-offer"
import type { FeatureBeat, ObjectKind, Ready, RollBeat, StoryBeat, WayPick } from "@d20/gm-core/story/beats"
import { heroEpiloguesOf } from "@d20/gm-core/story/epilogue"
import { nameOf, rollSentence, storyNames, storyParagraphs } from "@d20/gm-core/story/render"
import { extractStoryLighting } from "@d20/gm-core/story/story-lighting"
import { toldClock, toldRests } from "@d20/gm-core/story/rests"
import { REST_SECONDS } from "@d20/gm-core/sheet/time"
import type { JournalData } from "@d20/gm-core/story/journal-book"
import { conditionLabel } from "@d20/gm-core/utils/condition-label"
import { hasFled, isApart, isDead, isDown } from "@d20/gm-core/utils/turn-actors"
import type { GroundMark, PickedTarget, SoundCue, Stage, StageHotspot, StoryLightingState, VRCameraMode, VRStanding } from "@d20/stage"
import { readingSeconds } from "@d20/stage/beats"
import { planTakes, type Take } from "@d20/stage/director"
import { served } from "@d20/stage/served"
import { type ReactNode, useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react"
import { useExamine } from "@d20/ui/adventure/use-examine"
import { useTactics } from "@d20/ui/adventure/use-tactics"
import { useSheetView, useSheetViews } from "@d20/ui/adventure/use-sheet-view"
import { CharacterCard } from "@d20/ui/stage/character-card"
import { ExamineCard } from "@d20/ui/stage/examine-card"
import { EncounterTitle } from "@d20/ui/stage/encounter-title"
import { InitiativeReveal } from "@d20/ui/stage/initiative-reveal"
import { LevelGained } from "@d20/ui/stage/level-gained"
import { MerchantSheet } from "@d20/ui/stage/merchant-sheet"
import { PartyPanel } from "@d20/ui/stage/party-panel"
import { CityMapInset, CityMapPanel } from "@d20/ui/stage/city-map"
import { NARRATOR_VOICES, type SpeakerVoice, sentenceOf, setNarratorNames, setNarratorVoice, toggleNarrator, voiceIsHosts, warmNarrator } from "@d20/ui/sound/narrator"
import { setSoundOn, soundOn, VOLUME_KINDS } from "@d20/ui/sound/settings"
import { withCharacters } from "@d20/ui/sound/pronunciations"
import { type Upcoming, useNarrator, useNarratorSetup, useNarratorVoice } from "@d20/ui/sound/use-narrator"
import { assignCastVoices, voiceForCharacter } from "@d20/ui/sound/voices"
import { opensWithMusic, stageScore } from "./stage-score"
import { useMusic } from "@d20/ui/sound/music"
import { useStageSound } from "@d20/ui/sound/use-stage-sound"
import { EndingRating, FeedbackButton, FeedbackPanel, type FeedbackStart } from "@d20/ui/stage/feedback"
import { Portrait, useOutsideDismiss } from "@d20/ui/stage/frame"
import { IconButton, inset, JournalTrigger, Pill, panel, type StageHome, StageHud, useCompact, useMedia } from "@d20/ui/stage/hud"
import { VolumeSlider } from "@d20/ui/stage/volume"
import { type ChatLine, Journal, type JournalTab, type JournalTurn } from "@d20/ui/stage/journal"
import { LevelUp } from "@d20/ui/stage/level-up"
import { RespecHero } from "@d20/ui/heroes/respec-hero"
import { Narration } from "@d20/ui/stage/narration"
import { NarratorOffer, NarratorStatus, narratorStatusText } from "@d20/ui/stage/narrator-setup"
import type { UnworkableSpell } from "@d20/gm-core/sheet/creature-gated-spells"
import { type CardListenable, type CardMode, type CardRoll, type CardRollExtra, type CardSuggestion, type CardTarget, type CardVote, PromptCard } from "@d20/ui/stage/prompt-card"
import { StageHotspots, type StageLabelItem } from "@d20/ui/stage/stage-hotspots"
import { ReactionCard, useExpired } from "@d20/ui/stage/reaction-card"
import { HitDiceCard, useHitDiceOffer } from "@d20/ui/stage/hit-dice-card"
import { RestHearth, type RestHero, useHitPointDice } from "@d20/ui/stage/rest-hearth"
import { restPasses } from "@d20/ui/sound/moments"
import { PrepareSpellsCard, useRestSpellsOffer } from "@d20/ui/stage/prepare-spells-card"
import { SummonCommandBar, useSummonCommandOptions } from "@d20/ui/stage/summon-command-bar"
import { heroReactions, type StandingOrders } from "@d20/ui/stage/reaction-view"
import { prefersReducedMotion } from "@d20/ui/motion"
import { rollPace, takesStage } from "@d20/ui/stage/roll-pace"
import { featureView, type RollView, rollView } from "@d20/ui/stage/roll-view"
import { type Bark, Barks, Bubbles, Plate } from "@d20/ui/stage/stage-dialogue"
import { passedOver, passedWords, standingOf } from "@d20/ui/stage/standing"
import { type TipId, TipCard, Tour, TOUR_UNVOICED, useTip, useTour } from "@d20/ui/stage/tips"
import { StepBar } from "@d20/ui/stage/steps"
import { TurnStrip } from "@d20/ui/stage/tactics"
import { Mending, mendSound, prepareLinen } from "@d20/ui/stage/mending"
import { contact, healingGlow, mendings, recoveredAt, wrapsAfter } from "./mending"
import { NOTICED_SECONDS, stagedBarks } from "./barks"
import { TurnOrder } from "@d20/ui/stage/turn-order"
import { useStage } from "@d20/ui/stage/use-stage"
import { Button } from "@d20/ui/button"
import { ChevronsLeft } from "@d20/ui/pen-icons"
import { Presence } from "@d20/ui/presence"
import { Tip } from "@d20/ui/tooltip"
import { cn } from "@d20/ui/utils"
import { cityMapTrail } from "@/lib/citymap"
import type { FeedbackDraft } from "@d20/ui/feedback-rules"
import type { Save } from "../runtime/store"
import { autopilot, logShot, useAutopilot } from "./autopilot"
import { HEADSET_BROWSER, VRInvite } from "./vr-invite"
import { BASIC_MOVES, buildVRBoard, panelLook, useVRVoice, type VRTabId } from "./vr-play"
import { useVRCardRoll, useVRStoryRoll } from "./vr-roll"
import { traceLine } from "./dev-trace"
import { characterInfo } from "./character-info"
import { describeStageError, isStageErrorBlocking, shouldShowDialoguePlate, shouldShowStoryBackdrop } from "./stage-error"
import type { FigureArt } from "./figures"
import { leavesAt } from "./leaving"
import { metIn, openingParagraph, storyMoments } from "./moments"
import {
  heldRollOf,
  initialPlaybackState,
  isPausedOf,
  isReadingOf,
  isStorySynced,
  levellingHeroIdOf,
  nextReadable,
  playbackReducer,
  prevReadable,
  prowlingKeyOf,
  viewingTurnIdOf,
} from "./playback-machine"
import { continueKeyOf, watchPaused, type WatchMark } from "./continue-key"
import {
  type Aim,
  entrancePace,
  joinedWay,
  moveTrails,
  PACE,
  StageChoreographer,
  STROLL,
  type ExitCue,
  type SpotInfo,
  type TrailMove,
  type View,
} from "./stage-choreographer"
import { useSceneFiles } from "./files"
import { requestSuggestions, type SuggestionResult } from "./suggestions"
import { recordDiagnostic } from "./diagnostics"
import { useSceneStats } from "./scene-stats"
import type { GraphicsTier, InputSource, PlaybackSpeed } from "@d20/gm-core/telemetry"
import { GM_USAGE_LIMIT } from "../runtime/usage-limit.mjs"
import { ListenBanner, ListenStrip, ListenVoteCard } from "./listen-controls"
import { isPointedStep, isRelevantParagraph, listenableHeroes, perHeroView, resolveCameraActor } from "./per-hero-view"
import { forAdventure, type JournalSeen, journalSeen, journalUnread, livePanel, type Panel, partyMenu, type PerAdventure, readJournal, recentStory, replyKey, stageSeconds } from "./stage-play-state"
import { resolveStageShortcut, STAGE_SHORTCUTS } from "./stage-shortcuts"
import { adventureOf, castIdFor, partyScene, portraitFor, sceneFor } from "./scenes"
import { stepGoals, StepLayer, type StepPointer } from "./step-layer"
import { noticedSpot, TacticsLayer, useSpellAim, walkPreview } from "./tactics-layer"
import { CombatCallouts, type CombatCalloutItem } from "@d20/ui/stage/combat-callouts"
import { extractCombatCallouts, type StagedCallout } from "./combat-callouts"
import { awake, undergroundChanges, wardens } from "./catacombs"
import { absentGuards, cellarStaff, clanWatch, mansionChanges, staffPresent, watchComes, watchStands } from "./mansion"
import { loadPlay, loadPronunciations } from "./stage-data"

// The built looks the game plays its sets in, loaded with the stage.

type Paragraph = { text: string; roll?: RollBeat; feature?: FeatureBeat; beats: StoryBeat[] }
// A turn's story as paragraphs to read. A dice roll keeps its sentence, which the camera and screen readers read, and
// its numbers, which the narration shows as the roll itself. A class feature used keeps its sentence too, and the
// narration shows it as an entry of its own.
const story = (turn: { story: StoryBeat[] } | undefined, originals = false): Paragraph[] =>
  (turn ? storyParagraphs(turn.story) : []).flatMap((p) => {
    const first = p.beats[0]
    if (first.kind === "reply") return originals ? [{ text: `Player action: ${first.text}`, beats: p.beats }] : []
    if (first.kind === "roll") return [{ text: rollSentence(first), roll: first, beats: p.beats }]
    if (first.kind === "feature") return [{ text: first.text, feature: first, beats: p.beats }]
    return [{ text: p.text, beats: p.beats }]
  })
// Where an authored cue's words come in the story: the first paragraph that holds them, and the sentence in it.
const when = (text: string[], words: string) => {
  const at = text.findIndex((p) => p.toLowerCase().includes(words.toLowerCase()))
  return { at, s: at >= 0 ? sentenceOf(text[at], words) : 0 }
}

type Character = Save["turns"][number]["characters"][number]

// What the card says while the GM plays an NPC's or AI hero's turn, when the sheet has no line of its own.
const MULLING = ["considers the moment…", "weighs the options…", "sizes up the scene…", "makes a choice…", "takes a breath…"]

// What the screen calls someone whose turn it is: a hero by first name, an NPC by the whole name, since NPC names
// often lead with a title or a trade ("Sister Danica", "Warehouse Thug").
const callName = (c: { name: string; type?: string }) => (c.type === "npc" ? c.name : c.name.split(" ")[0])

// The card while the GM works: the NPC or AI hero it is playing, with their own line or one picked by the turn, or the
// GM's own musings while it resolves a player's action.
function playing(turnId: string | undefined, actor: Character | undefined, ai: boolean, portrait: (c: Character) => string | undefined): CardMode {
  if (!actor || (actor.type !== "npc" && !ai)) return { kind: "thinking" }
  const name = callName(actor)
  let pick = 0
  for (const ch of `${turnId}:${actor.id}`) pick = (pick * 31 + ch.charCodeAt(0)) >>> 0
  const note = actor.thinking ?? `${name} ${MULLING[pick % MULLING.length]}`
  return { kind: "thinking", note, who: { id: actor.id, name, role: `${actor.race} ${actor.archetype}`, portrait: portrait(actor) } }
}

// Story view's painting: the encounter's art, drifting slowly, darkened at the edges and behind the text so the
// narration reads over it. Paintings are bundled under /stage/art (scripts/stage-encounter-art.ts). A new encounter's
// painting fades in over the last one, which goes once it has. One that is missing leaves the last, or the plain ground.
function StoryArt({ src, fallback }: { src: string; fallback?: string }) {
  const [layers, setLayers] = useState<{ src: string; loaded: boolean }[]>([])
  useEffect(() => {
    setLayers((all) => (all.some((l) => l.src === src) ? all : [...all.slice(-1), { src, loaded: false }]))
  }, [src])
  const loaded = (at: string) => {
    setLayers((all) => all.map((l) => (l.src === at ? { ...l, loaded: true } : l)))
    // The ones under it go once it is up. By then it may be gone itself, and those there stay.
    setTimeout(() => setLayers((all) => all.slice(Math.max(0, all.findIndex((l) => l.src === at)))), FADE_MS)
  }
  const failed = (at: string) => {
    setLayers((all) => {
      const rest = all.filter((x) => x.src !== at)
      if (fallback && at !== fallback && !rest.some((x) => x.src === fallback)) return [...rest, { src: fallback, loaded: false }]
      return rest
    })
  }
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {layers.map((l) => (
        <Painting key={l.src} src={l.src} shown={l.loaded} onLoad={() => loaded(l.src)} onError={() => failed(l.src)} />
      ))}
      <div className="absolute inset-0" style={{ background: "radial-gradient(ellipse at 50% 45%, transparent 35%, rgba(12,8,5,.7) 100%)" }} />
      <div className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(12,8,5,.55), transparent 22%, transparent 62%, rgba(12,8,5,.75))" }} />
    </div>
  )
}
const FADE_MS = 1600
// Seconds of play a rest's hours take to go by in the light.
// How many paragraphs the narrator readies past the one on screen.
const VOICED_AHEAD = 2
const REST_PASSES = { short: 3, long: 7 } as const
const SPEED_KEY = "d20.storySpeed"
const STORY_SPEEDS = {
  Normal: { wpm: 168, afterVoiceMs: 1200 },
  Relaxed: { wpm: 140, afterVoiceMs: 2500 },
}
type StorySpeed = keyof typeof STORY_SPEEDS

function savedSpeed(): StorySpeed {
  try {
    return autopilot || localStorage.getItem(SPEED_KEY) === "Normal" ? "Normal" : "Relaxed"
  } catch {
    return "Relaxed"
  }
}

function Painting({ src, shown, onLoad, onError }: { src: string; shown: boolean; onLoad: () => void; onError: () => void }) {
  const img = useRef<HTMLImageElement>(null)
  useEffect(() => {
    const el = img.current
    if (!el || !shown || prefersReducedMotion()) return
    const drift = el.animate([{ transform: "scale(1.04) translate(-1.2%, 0.6%)" }, { transform: "scale(1.13) translate(1.2%, -0.8%)" }], {
      duration: 70_000,
      iterations: Number.POSITIVE_INFINITY,
      direction: "alternate",
      easing: "ease-in-out",
    })
    return () => drift.cancel()
  }, [shown])
  return (
    <img
      ref={img}
      src={src}
      alt=""
      onLoad={onLoad}
      onError={onError}
      style={{ transitionDuration: `${FADE_MS}ms` }}
      className={`absolute inset-0 h-full w-full scale-[1.04] object-cover transition-opacity [filter:saturate(.85)_brightness(.78)] ${shown ? "opacity-100" : "opacity-0"}`}
    />
  )
}

// The stage-first play view: the 3D scene, the narration read paragraph by paragraph, and the prompt card for the
// player's own heroes. The desktop app plays local saves in it, and hosted games on the app and the website. The
// caller owns the game: it passes the save, says which heroes this player controls, and carries out each action.
export function StagePlay(props: {
  save: Save | null
  // The GM is working on an action, here or on the host's app.
  busy: boolean
  // Painted hero art by hero id.
  art: Record<string, FigureArt>
  // The encounter to show with no save, such as the chosen adventure's opening on the home screen.
  fallbackEncounter?: string
  // Whether this player acts for a hero on their turn. AI companions always act through Continue.
  controls: (character: Character) => boolean
  // True when an observing host (`hostWatches`) watches the table with no human hero seat of their own.
  observing?: boolean
  // A line under the name of the place, for what a player at a shared table needs to know: whether the GM is online.
  status?: string
  // Something over the stage, such as the home screen, which hides the play interface.
  overlay: boolean
  // Bumped to replay the adventure from its first round, once the play screen shows (a finished one's card).
  watchFromStart?: number
  // Leaves for the home screen, from the d20 beside the title.
  home?: StageHome
  // Header buttons before Inspect, and after Scene settings.
  actions?: ReactNode
  trailingActions?: ReactNode
  // Host-only controls shown inside Scene Settings (e.g. switching the local or hosted GM provider/model).
  hostSettings?: ReactNode
  // Each resolves to whether the action was accepted.
  onReply: (turnId: string, characterId: string, text: string, target?: ReplyTarget, inputSource?: InputSource, pick?: WayPick) => Promise<boolean>
  // The ways on that other heroes have chosen, by the hero who may click one in place of a reply. For the latest turn.
  wayOffers?: Record<string, WayOffer>
  // Ends a hero's turn with no reply. Without it the card has no Skip button.
  onSkip?: (turnId: string, characterId: string) => Promise<boolean>
  // `result` is the first d20, and `second` the other of a roll with Advantage or Disadvantage. `rerolled` is the d20
  // set aside when the player spent their hero's Heroic Inspiration on the throw. `extra` carries post-miss Bardic Inspiration or Keep choices.
  onRoll: (turnId: string, characterId: string, result: number, second?: number, rerolled?: number, extra?: CardRollExtra) => Promise<boolean>
  // Toggle or apply a teammate roll assist (Help, Guidance, Bardic Inspiration) right on a pending roll. Zero LLM calls.
  onAssist?: (turnId: string, characterId: string, assistId: string, remove?: boolean) => Promise<boolean>
  // A private question leaves the hero’s action draft and turn alone.
  onAsk?: Ask
  // Replies offered on a hero's turn, which fill the reply box. Without it none are offered.
  onSuggest?: (turnId: string, characterId: string) => Promise<CardSuggestion[]>
  // Only the desktop player running the GM can change its model.
  suggestionGm?: { key: string; label: string; picker: (limit?: string) => ReactNode; switching: boolean }
  onContinue?: (turnId: string) => void
  // Unprompted companion banter fired quietly after an exploration intro renders.
  onBanter?: (turnId: string) => Promise<void>
  // A player's answer to a reaction offered to their hero in the middle of an NPC's turn. Without it the offer shows
  // who is deciding, with no buttons. Resolves to whether it was taken.
  onReact?: (turnId: string, characterId: string, take: boolean) => Promise<boolean>
  // A hero's standing orders for their reactions, the whole set. Without it the hero's card shows none.
  onOrders?: (turnId: string, characterId: string, orders: StandingOrders) => Promise<boolean>
  // Hit Point Dice a player spends for their own hero as a Short Rest ends: `count` of them, or with none the engine's
  // own choice. Without it no dice are offered on the stage.
  onHitDice?: (turnId: string, characterId: string, count?: number) => Promise<boolean>
  // Prepared spells a player swaps for their own hero after a Long Rest (or Wizard Memorize Spell after a Short Rest).
  onPrepareSpells?: (turnId: string, characterId: string, spells: string[], classId?: string) => Promise<boolean>
  // A player's choices for the level a finished adventure owes their hero. Resolves to what stopped the level, or
  // nothing when it was taken. Without it no level is offered.
  onLevel?: (turnId: string, characterId: string, choices: LevelUpChoices) => Promise<string | undefined>
  // Rebuilds a player-controlled hero outside combat while preserving level, coin, magic items, pack, and story.
  onRespec?: (turnId: string, characterId: string, choices: RespecChoices) => Promise<string | undefined>
  onNameParty?: (turnId: string, name: string) => Promise<boolean>
  // Deterministic inventory mutation (equip/swap/attune/transfer), zero LLM calls.
  onInventory?: (turnId: string, characterId: string, action: InventoryAction) => Promise<boolean>
  // A step the player to act takes by pointing at the scene: walk there, jump there, go quietly. The engine alone rules
  // on it, zero LLM calls, and their turn waits for their words as before. Without it the floor is not clickable.
  onStep?: (turnId: string, characterId: string, command: StepCommand) => Promise<boolean>
  // Authored merchants present in the current encounter, and deterministic trade handler (zero LLM calls).
  merchants?: readonly MerchantDef[]
  onTrade?: (turnId: string, characterId: string, action: TradeAction) => Promise<boolean>
  // Deterministic player command for their own familiar, steed, summon, or animal companion (zero LLM calls).
  onSummonCommand?: (turnId: string, summonId: string, command: SummonCommand) => Promise<boolean>
  // NPC turns, AI heroes' turns and the end of a round run on their own. An NPC's or AI hero's turn is written while
  // the story before it is read, and the end of a round once the round has been read. One that fails leaves the
  // Continue button, to retry. Without it Continue always waits for a click.
  autoContinue?: boolean
  // With every hero played by the AI nobody has to be at the screen, so after this many rounds the game asks before it
  // plays on, and a forgotten window cannot spend the player's usage.
  pauseEvery?: number
  // The GM is writing a turn Continue asked for. Unlike `busy`, the story already told reads on, and the card shows
  // the turn being written only once it has been read.
  writing?: boolean
  // Estimated `serverNow - clientNow` ms offset for hosted tables so reaction timers tolerate skewed client clocks.
  clockOffset?: number
  // The quest journal and lore book, made by the host from the adventure's content and what the party has found. Null
  // or absent while it is unknown, such as before it has come.
  journal?: { quests?: JournalData["quests"]; lore?: JournalData["lore"] } | null
  // The table chat of a game with other players, and how a line is sent. Resolves to whether it was taken.
  chat?: ChatLine[]
  onChat?: (text: string) => Promise<boolean>
  // Hosted multiplayer: live listener votes, non-private speaker suggestions, recent jobs, and vote handlers.
  viewerUserId?: string
  votes?: readonly ConversationVote[]
  publicSuggestions?: Record<string, readonly PublicSuggestionChip[]>
  hostedJobs?: readonly HostedJobLike[]
  onVote?: (turnId: string, vote: { speakerId: string; stance?: VoteStance; nudge?: string; suggestionIndex?: number; suggestionLabel?: string }) => Promise<boolean>
  onClearVote?: (turnId: string, speakerId: string) => Promise<boolean>
  // Optional tactical top-down floor plan overlay for viewing positions and picking move destinations.
  renderFloorPlan?: (args: {
    encounterId: string
    /** How far the scene's boat has drifted. */
    drift?: Drift
    characters: readonly Character[]
    activeId?: string
    canMove: boolean
    fight: boolean
    onMove: (destination: MoveDestination) => void
    onStageMove: (destination: MoveDestination) => void
    onCastSpell: (destination: SpellAimDestination) => void
    onStageSpell: (destination: SpellAimDestination) => void
    onClose: () => void
  }) => ReactNode
  // The floor of the encounter shown, in the engine's feet and with only what players may know of it, for the Tactics
  // Lens of a fight (./tactics-layer): cover, the walk up to a foe, the ground a hero's movement reaches. Without it
  // the lens still tells distances, range and what is on each creature.
  floor?: AwareFloor | null
  // Called when the encounter shown on screen changes (including stepping to past rounds), so callers can load matching floor plans.
  onEncounterChange?: (encounterId: string | undefined) => void
  // Buttons on the closing panel beside Journal.
  endActions?: ReactNode
  // A card on the closing panel for the adventure that comes next, given the encounter the story ended in. It stands
  // under the epilogues, or beside them where the window is short.
  endNext?: (endingId: string | undefined) => ReactNode
  // Sends a player's feedback, resolving to an error or null. With it the top bar has the feedback button and the
  // closing panel asks for a rating.
  onFeedback?: (draft: FeedbackDraft) => Promise<string | null>
  // In place of the feedback form while it cannot be sent, such as the step to link an account.
  feedbackGate?: ReactNode
  onEscape?: () => void
  onError: (message: string) => void
  // The error the page shows beside the stage, for the panel in a headset.
  problem?: string | null
  // Reports whether the scene is still loading, how much of its files have come down (null while unknown or while the
  // set is built), and any stage error, for setup screens and the error panel.
  onStage?: (state: { waiting: boolean; progress: number | null; error: string | null }) => void
  onSettingsChanged?: (settings: { playbackSpeed?: PlaybackSpeed; graphicsTier?: GraphicsTier; stageMotion?: boolean }) => void
  playtestingSessionId?: string | null
  diagnosticsSummary?: { count: number; build: () => string }
  children?: ReactNode
}) {
  const { save, art, busy } = props
  const { onError, onEscape, onStage, onEncounterChange } = props

  const [draft, setDraft] = useState("")
  const [open, setOpen] = useState<Panel | null>(null)
  const [merchantId, setMerchantId] = useState<string | null>(null)
  const [respecHeroId, setRespecHeroId] = useState<string | null>(null)
  const [pickedSummonId, setPickedSummonId] = useState<string | null>(null)
  const [playback, dispatch] = useReducer(playbackReducer, save?.adventure._id ?? null, initialPlaybackState)
  const reading = isReadingOf(playback)
  const paragraph = playback.paragraph
  const paused = isPausedOf(playback)
  const prowling = prowlingKeyOf(playback)
  const held = heldRollOf(playback)
  const tries = playback.rollTries
  // The hero whose level-up screen is open, and the turn whose levels the player put off till the next round.
  const levelling = levellingHeroIdOf(playback)
  const levelLater = playback.levelDeferredTurnId
  const viewing = viewingTurnIdOf(playback)
  const continued = playback.continuedKey
  const [feedbackStart, setFeedbackStart] = useState<FeedbackStart>({ kind: "general" })
  // Kept for the adventure they belong to, so a new one starts with its ending unrated and its chat unread.
  const adventureId = save?.adventure._id ?? null
  const [endingSentFor, setEndingSentFor] = useState<PerAdventure<true> | null>(null)
  const endingSent = forAdventure(endingSentFor, adventureId) ?? false
  const closePanel = useCallback(() => setOpen(null), [])
  // The Chat button counts the lines said since the chat was last open. Lines already there when it loads are read.
  const chat = props.chat ?? []
  const lastChat = chat[chat.length - 1]?.at ?? 0
  const [chatReadFor, setChatReadFor] = useState<PerAdventure<number> | null>(null)
  const chatRead = forAdventure(chatReadFor, adventureId)
  const chatLoaded = props.chat !== undefined
  useEffect(() => {
    if (chatLoaded && (chatRead === null || open === "chat")) setChatReadFor({ adventureId, value: lastChat })
  }, [chatLoaded, chatRead, open, lastChat, adventureId])
  const unread = chatRead === null ? 0 : chat.filter((m) => (m.at ?? 0) > chatRead).length
  // The Journal's open tab, and what its Quests and Lore tabs have shown since each was last open. What is there when
  // the journal first comes is read, as the chat's lines are.
  const [journalTab, setJournalTab] = useState<Exclude<JournalTab, "chat">>("story")
  const journalNow = journalSeen(props.journal)
  const [journalReadFor, setJournalReadFor] = useState<PerAdventure<JournalSeen> | null>(null)
  const journalRead = forAdventure(journalReadFor, adventureId)
  const journalLoaded = Boolean(props.journal)
  const journalViewing = open === "journal" && (journalTab === "quests" || journalTab === "lore") ? journalTab : null
  const journalKey = JSON.stringify(journalNow)
  useEffect(() => {
    if (!journalLoaded) return
    const next = readJournal(journalRead, journalNow, journalViewing)
    if (next !== journalRead) setJournalReadFor({ adventureId, value: next })
  }, [journalLoaded, journalKey, journalViewing, adventureId, journalRead])
  const journalNew = journalUnread(journalNow, journalRead)
  const [packHeroId, setPackHeroId] = useState<string>()
  const partyOpen = open === "party" || open === "pack"
  const [cardId, setCardId] = useState<string | null>(null)
  // The creature examined (ExamineCard). Its sheet is one button further, and the two never share the screen.
  const [examineId, setExamineId] = useState<string | null>(null)
  const [hidden, setHidden] = useState(false)
  // Read by the stage's hotkeys, which stay quiet under a panel or a screen. Set once the panels' contents are known.
  const openRef = useRef(open)
  const overlay = useRef(false)
  overlay.current = props.overlay || Boolean(levelling)
  const [speed, setSpeed] = useState(savedSpeed)
  const chooseSpeed = (next: StorySpeed) => {
    setSpeed(next)
    try {
      localStorage.setItem(SPEED_KEY, next)
    } catch {
      // The choice still applies to this session when storage is disabled.
    }
    props.onSettingsChanged?.({ playbackSpeed: next })
  }
  const [sound, setSound] = useState(soundOn)
  // The first-look tour, the first time the game opens on this device. The story waits while it is up.
  const tour = useTour()
  // Where the narrator stands. A voice that has to be downloaded, as the website's own is, is offered on the loading
  // screen on the way into a game, and the game waits there for a yes or a no: "open" until then, "voice" after a yes
  // while the voice comes in, and "passed" for good once a scene has been played.
  const narration = useNarratorSetup()
  const [gate, setGate] = useState<"open" | "voice" | "passed">("open")
  // The same offer, asked for from the story panel's speaker.
  const [voiceAsk, setVoiceAsk] = useState(false)
  // Pushed by Stage.onShotChange via StageChoreographer (no 1s polling interval).
  const [activeShot, setActiveShot] = useState<string | null>(null)
  // Bumped only when user clicks tier/motion buttons in Scene Settings.
  const [, bumpStageSettings] = useState(0)
  // Bumped on Replay so choreography re-runs even when already reading paragraph 0.
  const [replaySeq, setReplaySeq] = useState(0)
  const choreographerRef = useRef<StageChoreographer | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const compact = useCompact()
  const latest = save?.turns.find((t) => t._id === save.adventure.currentTurnId)
  // The turn on screen. A round's end written while the round is still read, or while a roll's answer waits on the
  // card, waits to replace it until the round has been read.
  const kept = latest && playback.onScreenTurnId && playback.onScreenTurnId !== latest._id ? save?.turns.find((t) => t._id === playback.onScreenTurnId) : undefined
  const live = kept && (reading || held?.turnId === kept._id) ? kept : latest
  // A past round read again, reached by stepping back from a round's first paragraph or by the round arrows. It is only
  // read: nothing in it is played, and the game waits on the round in play until the reader returns to it.
  const past = viewing ? save?.turns.find((t) => t._id === viewing) : undefined
  const turn = past ?? live
  const turnRef = useRef(turn)
  turnRef.current = turn
  useEffect(() => {
    dispatch({ type: "RESET_ADVENTURE", adventureId: save?.adventure._id ?? null })
  }, [save?.adventure._id])
  const cardCharacter = turn?.characters.find((c) => c.id === cardId)
  // A turn that opens a new encounter starts with the end of the last round, which closes the old one. Those
  // paragraphs are told on the old encounter's scene, with its people, and the new scene follows them.
  const before = turn && save?.turns.find((t) => t.order === (turn.order ?? 0) - 1 && t.encounterId !== turn.encounterId)
  const closing = useMemo(() => {
    if (!before || !turn) return 0
    const end = turn.story.findIndex((b) => b.by.step !== "round")
    return story({ story: end < 0 ? turn.story : turn.story.slice(0, end) }).length
  }, [before, turn])
  // A turn not yet synced starts at its first paragraph. Until synced, the old scene stays, so the new
  // scene is not built and then thrown away for the closing paragraphs. A round stepped back into already
  // syncs its paragraph to the end in GO_TO_ROUND, so `newTurn` is false and `paragraph < closing` is false.
  const newTurn = turn !== undefined && playback.seen.turnId !== turn._id
  const closingNow = closing > 0 && (newTurn ? true : reading && paragraph < closing)
  const shown = closingNow ? before : turn
  // The floor as the turn shown has it, with the bank as far off as its boat has drifted.
  const floor = props.floor && adrift(props.floor, shown?.drift)
  const shownSeconds = save && shown ? stageSeconds(save.turns, shown, save.adventure.currentTurnId, save.adventure.clock?.seconds ?? 0) : 0
  // With no save, the stage shows the fallback encounter. Encounters without an authored scene play in story view.
  // In a game the scene holds the actual party, keyed by value so a reloaded save does not rebuild the stage. Each round
  // lists its characters by initiative, so the party is keyed in a fixed order: a new round neither rebuilds the stage
  // nor moves heroes between places in the line.
  const sceneId = shown?.encounterId ?? props.fallbackEncounter ?? "the-gates-of-kordavos"
  const authored = sceneFor(sceneId)
  // The scene's art and figures, downloaded before it shows (files.ts).
  const files = useSceneFiles(authored ? adventureOf(sceneId) : undefined, sceneId, Boolean(save))
  const painted = Object.fromEntries((save?.painted ?? []).flatMap((id) => (art[id] ? [[id, art[id]]] : [])))
  const partyKey = turn
    ? JSON.stringify([
        turn.characters
          .filter((c) => c.type === "pc")
          .map((c) => ({ id: c.id, name: c.name, race: c.race, archetype: c.archetype, gender: c.gender, type: c.type }))
          .sort((a, b) => a.id.localeCompare(b.id)),
        save?.figures ?? {},
        painted,
        save?.heroFigures ?? {},
      ])
    : ""
  const scene = useMemo(() => {
    if (!authored || !partyKey) return authored
    const [pcs, figures, paintedArt, heroFigures] = JSON.parse(partyKey)
    return partyScene(authored, pcs, figures, paintedArt, heroFigures)
  }, [authored, partyKey])
  const figures = save?.figures
  const portrait = (c: { id: string; name: string; type?: string; race?: string; gender?: string }) => portraitFor(scene, c, figures, painted)
  // A hero's rules sheet for the card. NPCs keep their numbers to themselves.
  const cardSheet = useSheetView(
    cardCharacter?.type === "pc" ? cardCharacter.sheet : undefined,
    cardCharacter?.hitPoints,
    cardCharacter?.spellSlots,
    cardCharacter?.spellEffects,
    cardCharacter?.featureUses,
    cardCharacter?.shape,
    cardCharacter?.heroicInspiration
  )
  // A hero this player plays shows their standing orders on the card, as the current turn keeps them.
  const cardOrders = latest?.characters.find((c) => c.id === cardCharacter?.id)?.standingOrders
  const ordersFor =
    props.onOrders && cardCharacter?.type === "pc" && cardCharacter.controlledBy !== "ai" && props.controls(cardCharacter) && cardSheet ? heroReactions(cardSheet.reactions, cardOrders) : undefined
  const cardAttitude = cardCharacter?.type === "npc" ? save?.adventure.worldState?.attitudes?.[cardCharacter.id] : undefined
  const liveFighting = Boolean(latest && inCombat(latest))
  const cardCanManageGear = Boolean(
    props.onInventory &&
      latest &&
      !past &&
      cardCharacter?.type === "pc" &&
      !cardCharacter.dead &&
      !cardCharacter.fled &&
      props.controls(cardCharacter)
  )
  const cardMerchant =
    cardCharacter?.type === "npc" && !liveFighting
      ? props.merchants?.find((m) => m.npcId === cardCharacter.id)
      : undefined
  const card = cardCharacter
    ? characterInfo(cardCharacter, portrait(cardCharacter), cardSheet, standingOf(cardCharacter, cardSheet), ordersFor, cardAttitude, {
        inCombat: liveFighting,
        canManageGear: cardCanManageGear,
        ...(cardMerchant ? { merchant: { id: cardMerchant.id, name: cardMerchant.name } } : {}),
      })
    : null
  const activeMerchant = useMemo(
    () => (merchantId ? props.merchants?.find((m) => m.id === merchantId) : props.merchants?.[0]),
    [merchantId, props.merchants]
  )
  const tradeHeroes = useMemo(
    () =>
      (latest?.characters ?? [])
        .filter((c) => c.type === "pc" && !c.dead && !c.fled && Boolean(c.sheet))
        .map((c) => ({
          id: c.id,
          name: c.name,
          sheet: c.sheet,
          controlled: props.controls(c),
        })),
    [latest?.characters, props.controls]
  )
  const packHeroes = useMemo(
    () =>
      (latest?.characters ?? [])
        .filter((c) => c.type === "pc" && !c.dead && !c.fled && Boolean(c.sheet))
        .map((c) => ({
          id: c.id,
          name: c.name,
          copper: c.sheet?.copper ?? 0,
          controlled: props.controls(c),
        })),
    [latest?.characters, props.controls]
  )
  const packHasContents = !isPartyPackEmpty(save?.adventure.partyPack)
  // Every hero's sheet, for their hit points and Armor Class in the turn order and the party row.
  const sheets = useSheetViews(shown?.characters ?? [])
  const mansion = adventureOf(sceneId)?.split("/").at(-1) === "welcome-to-kordavos"
  const cellar = mansion && sceneId === "the-wine-cellar"
  const speechScene = mansion && sceneId === "the-speech"
  const pierCrate = sceneId === "the-crate" && adventureOf(sceneId)?.split("/").at(-1) === "covert-cargo"
  const shrine = sceneId === "well-met"
  const previous = (mansion || pierCrate) && shown ? save?.turns.find(t => t.order === shown.order - 1 && t.encounterId === sceneId) : undefined
  const staffHere = cellar && staffPresent(shown)
  const staffArriving = staffHere && !staffPresent(previous)
  const staffLeaving = cellar && staffPresent(previous) && shown?.sceneFacts?.some(f => f.id === "cellar-staff-gone")
  // Only a changed search result rebuilds the room. Stepping back into an
  // older round reads that round's snapshot even in a hosted game.
  const searching = previous && shown && (newTurn || (reading && paragraph < story(shown).length - 1)) && !closingNow
  const quarrel = mansion && sceneId === "clan-conflict"
  const watchHere = quarrel && (watchStands(shown) || watchComes(closingNow, turn?.encounterId, save?.adventure.worldState?.flags?.["clanConflict.outcome"]))
  const watchArriving = watchHere && !watchStands(closingNow ? shown : previous)
  const hall = mansion && sceneId === "big-empty"
  const alreadyAwake = hall && save?.turns.some(t => t.order < (shown?.order ?? -1) && awake(t))
  const rising = hall && !alreadyAwake && awake(shown)
  const risen = rising || alreadyAwake
  const displayed = searching ? previous : shown
  const lostCargo = mansion && (sceneId === "mystery-cargo" || sceneId === "arrival-at-the-docks") && save?.adventure.worldState?.flags?.["crate.reachedKordavos"] === false
  // Hidden ashore or sunk in the scene before, it is not in the tug's cabin at nightfall.
  const movedCrate = sceneId === "nightfall-at-the-pier" && /^hidden-/.test(String(save?.adventure.worldState?.flags?.["crate.custody"]))
  const pierChanges = pierCrate ? ((closingNow ? turn?.roomChanges : undefined) ?? displayed?.roomChanges) : undefined
  // A later discovery rebuilds the room. The chains should only fall on the turn that opened it.
  const openedEarlier = pierChanges?.includes("crate-shipping-tally:found") && save?.turns.some(t =>
    t.encounterId === sceneId && t.order < ((closingNow ? turn : displayed)?.order ?? 0) &&
    t.roomChanges?.some(c => c === "crate-iron-lock:unlocked" || c === "crate-iron-lock:broken")
  )
  const changes = shrine ? (closingNow ? turn : displayed)?.roomChanges?.join(",") ?? "" : lostCargo || movedCrate ? "crate-lost" : pierCrate ? [...(pierChanges ?? []), ...(openedEarlier ? ["crate-settled"] : [])].join(",") : mansion
    ? undergroundChanges(displayed, save?.turns ?? [], closingNow ? turn?.encounterId : undefined) || mansionChanges(displayed, save?.turns ?? [])
    : ""
  const [storyFallback, setStoryFallback] = useState(false)
  const [dismissedStageError, setDismissedStageError] = useState<string | null>(null)
  const [copiedStageDiag, setCopiedStageDiag] = useState(false)
  const [vrCapable, setVrCapable] = useState<boolean | null>(() => (typeof navigator !== "undefined" && "xr" in navigator ? null : false))
  const [inVR, setInVR] = useState(false)
  const [enteringVR, setEnteringVR] = useState(false)
  // A player in a headset is asked once to step inside, since the top bar's button is small and easy to miss.
  const [vrInvite, setVrInvite] = useState(() => typeof navigator !== "undefined" && HEADSET_BROWSER.test(navigator.userAgent))
  const [vrTab, setVrTab] = useState<VRTabId>("play")
  const [vrJournalIdx, setVrJournalIdx] = useState<number | null>(null)
  // A headset follows the story's shots, as the flat screen does. Stay Put is there for a player who would rather not.
  const [vrCameraMode, setVrCameraMode] = useState<VRCameraMode>("tabletop")
  const lifeCamera = useRef<VRCameraMode>("director")
  const [vrViewPage, setVrViewPage] = useState(0)
  const [vrView, setVrView] = useState<VRStanding>("story")
  // The tour points at parts of the flat screen and holds the story until it ends, so it waits while a headset is on.
  const tourOpen = tour.open && !inVR
  useEffect(() => {
    if (vrCapable !== null) return
    let alive = true
    void import("@d20/stage")
      .then((m) => m.vrSupported())
      .then((ok) => alive && setVrCapable(ok))
      .catch(() => alive && setVrCapable(false))
    return () => {
      alive = false
    }
  }, [vrCapable])
  const vrResumeRef = useRef<(nextStage: Stage, session: XRSession) => void>(() => {})
  const specs = useMemo(() => {
    if (!scene || !files.ready || storyFallback || vrCapable === null) return null
    const play = async () => {
      const lib = await loadPlay()
      if (!changes) return lib
      const builtPlay: typeof lib.builtPlay = (set, staging, look, opts) =>
        lib.builtPlay(set, staging, look, { ...opts, changes: changes.split(",") })
      return { playedLook: lib.playedLook, builtPlay }
    }
    return {
      set: scene.set,
      staging: scene.staging,
      tier: "balanced" as const,
      vr: vrCapable,
      vrLabel: scene.location,
      onVRResume: (nextStage: Stage, session: XRSession) => vrResumeRef.current(nextStage, session),
      onVREnd: () => setInVR(false),
      flags: vrCapable ? { dynamicResolution: false } : undefined,
      play,
    }
  }, [scene, files.ready, changes, storyFallback, vrCapable])
  // The adventure the stage on screen was built for in a game. The title screen's scene belongs to none, so a game's
  // opening scene loads on black, not over the Gates of Kordavos. Within one adventure the last picture holds.
  const [builtFor, setBuiltFor] = useState<string | undefined>()
  const { stage, stageRef, status: loading, error: stageError, retry: retryStage } = useStage(
    containerRef,
    specs,
    Boolean(scene) && !storyFallback && builtFor !== undefined && builtFor === adventureOf(sceneId)
  )
  useEffect(() => {
    if (!stageError) setDismissedStageError(null)
  }, [stageError])
  const retry3d = useCallback(() => {
    setDismissedStageError(null)
    setStoryFallback(false)
    retryStage()
  }, [retryStage])
  const enterStoryFallback = useCallback(() => {
    if (stageError) {
      const kind = describeStageError(stageError).kind
      recordDiagnostic({
        category: kind === "wasm" ? "wasm_init" : kind === "webgl" ? "webgl_context_loss" : kind === "asset" ? "asset_load" : "runtime_exception",
        code: "STAGE_STORY_VIEW_FALLBACK",
        severity: "warning",
        source: "stage.fallback",
        message: `Player continued in Story View after 3D stage error: ${stageError}`,
        encounterId: shown?.encounterId,
        turnOrder: shown?.order,
        recoverable: true,
      })
    }
    setStoryFallback(true)
    setDismissedStageError(null)
  }, [stageError, shown?.encounterId, shown?.order])
  const reportStageIssue = useCallback(() => {
    setFeedbackStart({ kind: "general", attachDiagnostics: true })
    setOpen("feedback")
  }, [])
  const copyStageDiagnostics = useCallback(() => {
    const summary = props.diagnosticsSummary?.build()
    if (!summary) return
    void navigator.clipboard
      ?.writeText(summary)
      .then(() => {
        setCopiedStageDiag(true)
        setTimeout(() => setCopiedStageDiag(false), 2500)
      })
      .catch(() => {})
  }, [props.diagnosticsSummary])
  const stageBlocked = isStageErrorBlocking({
    hasSave: Boolean(save),
    overlay: Boolean(props.overlay),
    stageError,
    storyFallback,
  })
  const showStageBackdrop = shouldShowStoryBackdrop({
    hasScene: Boolean(scene),
    hasSave: Boolean(save),
    stageError,
    storyFallback,
  })
  const showDialoguePlate = shouldShowDialoguePlate({
    hasScene: Boolean(scene),
    hasStage: Boolean(stage),
    stageError,
    storyFallback,
  })
  const stageErrorSummary = stageError && !storyFallback && dismissedStageError !== stageError ? describeStageError(stageError) : null
  useEffect(() => {
    if (stage) setBuiltFor(save ? adventureOf(sceneId) : undefined)
  }, [stage])
  const sceneLoading = Boolean(scene && !storyFallback && !stage && !stageError)
  useSceneStats({ encounterId: save ? sceneId : undefined, loading: sceneLoading, downloading: !files.ready, stage })
  // The next scene still on its way: its files downloading, or its set being built. The story waits for it, so the
  // narration of a new place is never read over the last one.
  const gating = Boolean(save && scene) && (gate === "voice" || (gate === "open" && narration.offer !== "none"))
  // The story also waits for a player who is asked to step into a headset, and until they stand in the scene: its opening
  // played out behind the question.
  const inviting = Boolean(vrInvite && stage?.canEnterVR && !inVR && !gating && !hidden && save && !props.overlay)
  const sceneWaits = sceneLoading || gating || inviting || enteringVR
  useEffect(() => {
    // A scene played with nothing to ask: the offer never comes up over it.
    if (gate === "open" && (stage || storyFallback || stageError) && narration.offer === "none") setGate("passed")
    // The voice has come, or was turned off while it was on its way.
    else if (gate === "voice" && (narration.phase === "ready" || narration.phase === "off")) setGate("passed")
  }, [gate, stage, storyFallback, stageError, narration.offer, narration.phase])
  // Development only, with VITE_D20_TRACE: how long each scene change kept the story waiting for its stage.
  const waitedFrom = useRef<number | null>(null)
  useEffect(() => {
    if (sceneWaits) waitedFrom.current ??= performance.now()
    else if (waitedFrom.current !== null) {
      traceLine(`stage ${sceneId ?? "-"} ${stageError ? "failed" : "ready"} after ${Math.round(performance.now() - waitedFrom.current)}ms waiting`)
      waitedFrom.current = null
    }
  }, [sceneWaits])
  // Silent under the home screen and its pages: the set's ambience starts in play.
  useStageSound(stage, !props.overlay)
  const spotlight = save?.adventure.spotlight
  // A hosted game's GM answers each hero's beat as it is taken in parallel exploration, so no NPC is owed between them.
  const scoped = { scoped: save?.provider === "host" }
  const [pickedHeroId, setPickedHeroId] = useState<string | null>(null)
  // An observing host can click a hero portrait to follow that hero's camera across concurrent scenes.
  const [followedHeroId, setFollowedHeroId] = useState<string | null>(null)
  useEffect(() => {
    setFollowedHeroId(null)
  }, [adventureId, props.observing])
  // A seated player in hosted Open Spotlight can Listen In on another human hero's non-private conversation.
  const [listeningTo, setListeningTo] = useState<string | null>(null)
  useEffect(() => {
    setListeningTo(null)
  }, [adventureId, turn?._id, props.observing])
  // In Open Spotlight the player's own heroes come first: one of theirs mid-roll, then the one they picked or their
  // first still to act. Another player's hero mid-roll never takes their box.
  const actorOf = useCallback(
    (t: NonNullable<typeof turn>) => {
      if (!isOpenSpotlight(t, spotlight)) return spotlightActor(t, spotlight, scoped)
      const mine = t.characters.filter((c) => isHumanPc(c) && props.controls(c))
      const myRolling = mine.find((c) => slotOf(c).phase === "awaiting_roll")
      if (myRolling) return myRolling
      const humans = pendingHumanPcs(t)
      const controllable = humans.filter((c) => props.controls(c))
      const myPending = controllable.find((c) => c.id === pickedHeroId) ?? controllable[0]
      if (myPending) return myPending
      return spotlightActor(t, spotlight, scoped) ?? humans[0]
    },
    [spotlight, pickedHeroId, props.controls, scoped.scoped]
  )
  const actor = useMemo(() => (turn ? actorOf(turn) : undefined), [turn, actorOf])
  // This player's heroes, and whether their camera and narration follow them alone (./per-hero-view).
  const myHeroes = useMemo(() => new Set((turn?.characters ?? []).filter((c) => isHumanPc(c) && props.controls(c)).map((c) => c.id)), [turn?.characters, props.controls])
  const perHero = Boolean(
    turn &&
      perHeroView(
        isOpenSpotlight(turn, spotlight),
        myHeroes,
        turn.characters.filter((c) => isHumanPc(c)).map((c) => c.id)
      )
  )
  const combatMode = shown ? inCombat(shown) : false
  // Other human heroes currently in an active non-private exchange that this seated player can Listen In on.
  const listenables = useMemo(
    () => (turn && perHero && !combatMode && !props.observing ? listenableHeroes(turn, myHeroes, isOpenSpotlight(turn, spotlight), props.hostedJobs) : []),
    [turn, perHero, combatMode, props.observing, myHeroes, spotlight, props.hostedJobs]
  )
  // Auto-exit Listen In if combat begins, the conversation turns private, or the speaker leaves the scene.
  const activeListeningTo = useMemo(() => {
    if (!listeningTo || !turn || !perHero || combatMode || props.observing) return null
    if (myHeroes.has(listeningTo)) return null
    const targetHero = turn.characters.find((c) => c.id === listeningTo && isHumanPc(c) && !isDead(c) && !hasFled(c))
    if (!targetHero || isHeroConversationPrivate(turn, targetHero.id)) return null
    return targetHero.id
  }, [listeningTo, turn, perHero, combatMode, props.observing, myHeroes])
  useEffect(() => {
    if (listeningTo && !activeListeningTo) setListeningTo(null)
  }, [listeningTo, activeListeningTo])
  const listeningHero = activeListeningTo ? turn?.characters.find((c) => c.id === activeListeningTo) : undefined
  const listeningTarget = useMemo(
    () => (activeListeningTo && turn ? (listenables.find((h) => h.heroId === activeListeningTo)?.target ?? activeConversationTarget(turn, activeListeningTo, props.hostedJobs)) : null),
    [activeListeningTo, turn, listenables, props.hostedJobs]
  )
  // Who the turn passed over to reach the actor, because they cannot act, and why.
  const passed = turn && combatMode ? passedWords(passedOver(turn.characters, actor)) : ""
  // Read again only when the story itself changes, not on every save, such as positions after a walk.
  const told = turn ? JSON.stringify([turn._id, turn.story]) : ""
  const paragraphs = useMemo(() => story(turn), [told])
  // The beats those paragraphs hold, the players' own words among them.
  const toldBeats = useMemo(() => turn?.story ?? [], [told])
  const text = useMemo(() => paragraphs.map((p) => p.text), [paragraphs])
  // Which paragraphs this player reads: in a per-hero view, another hero's beat elsewhere moves the stage unread
  // unless this player opted to Listen In on that hero's non-private conversation (`activeListeningTo`). A step taken by
  // pointing at the scene is read by nobody.
  const relevantIn = (t: typeof turn, told: Paragraph[]) => {
    const pointed = told.map((p) => isPointedStep(p.beats))
    if (!t || (!perHero && !pointed.includes(true))) return undefined
    return told.map((p, i) => !pointed[i] && (!perHero || isRelevantParagraph(p.beats, myHeroes, inCombat(t), activeListeningTo)))
  }
  const relevant = useMemo(() => relevantIn(turn, paragraphs), [perHero, paragraphs, myHeroes, turn?.mode, activeListeningTo])
  // The rounds that can be read again, in order: each earlier one with a story, then the round in play.
  const rounds = useMemo(() => {
    if (!save || !live) return []
    const done = save.turns.filter((t) => t._id !== live._id && (t.order ?? 0) < (live.order ?? 0) && story(t).length > 0)
    return [...done.sort((a, b) => (a.order ?? 0) - (b.order ?? 0)), live]
  }, [save?.turns, live])
  const at = rounds.findIndex((t) => t._id === turn?._id)
  // Not while a roll waits on the card: its answer is read in the round in play.
  const roundBefore = at > 0 && !held ? rounds[at - 1] : undefined
  const roundAfter = at >= 0 && at < rounds.length - 1 ? rounds[at + 1] : undefined
  const goTo = (to: (typeof rounds)[number] | undefined, where: "start" | "end", pause = true) => {
    if (!to || !live || held) return
    if (to._id !== live._id) choreographerRef.current?.replayTurn(to._id)
    choreographerRef.current?.requestRoundJump(to._id, where)
    dispatch({
      type: "GO_TO_ROUND",
      targetTurnId: to._id,
      targetParagraphs: story(to).map((p) => p.text),
      where,
      paused: pause,
      liveTurnId: live._id,
      liveParagraphCount: story(live).length,
    })
  }
  const replay = (pause = true) => {
    if (!turn) return
    choreographerRef.current?.replayTurn(turn._id)
    setReplaySeq((n) => n + 1)
    dispatch({ type: "REPLAY", turnId: turn._id, paragraphCount: text.length, paused: pause, relevant })
  }
  // Back to the round in play, where the reader left it.
  const toNow = () => {
    if (!live) return
    const saved = playback.phase === "reading" ? playback.returnTo : null
    const back = saved?.turnId === live._id ? saved : null
    choreographerRef.current?.requestRoundJump(live._id, back && (back.paragraph > 0 || !back.wasReading) ? "end" : "start")
    const told = story(live)
    dispatch({ type: "RETURN_TO_LIVE", liveTurnId: live._id, liveParagraphs: told.map((p) => p.text), relevant: relevantIn(live, told) })
  }
  // On from the paragraph on screen: the next one, or past the last, the next round read again or the round's end.
  const advance = () => {
    if (nextReadable(relevant, paragraph + 1, text.length) >= 0) dispatch({ type: "ADVANCE", paragraphCount: text.length, relevant })
    else if (past) goTo(roundAfter, "start", paused)
    else dispatch({ type: "ADVANCE", paragraphCount: text.length, relevant })
  }
  // The paragraph's dice roll, for the narration to show: the numbers from the roll, the names and how a dying hero
  // stands from the turn, the roller's portrait from the scene. Or the class feature it tells.
  const rolled = paragraphs[paragraph]?.roll
  const roller = rolled ? turn?.characters.find((c) => c.id === rolled.character) : undefined
  const rollerPortrait = roller ? portrait(roller) : undefined
  const roll = useMemo<RollView | undefined>(() => (rolled && turn ? rollView(rolled, turn.characters, rollerPortrait) : undefined), [rolled, turn?.characters, rollerPortrait])
  // The roll that opens an encounter plays in full, and the ones after it are quick.
  const paces = turn ? `${save?.adventure._id}:${turn.encounterId}` : ""
  const pace = roll && turn ? rollPace(paces, `${turn._id}:${paragraph}`) : "full"
  const used = paragraphs[paragraph]?.feature
  const feature = useMemo(() => (used && turn ? featureView(used, turn.characters) : undefined), [used, turn?.characters])
  // The narrator reads the words in the panel. A roll or a class feature shows its own card, so it is not read.
  const narratorVoice = useNarratorVoice()
  // The adventure's names, said as its setting lists them (stage/pronunciations.json).
  // A character's name that is not listed is said as it sounds alone, the same in every sentence.
  const plan = save?.adventure.planId
  const characterNames = (turn?.characters ?? []).map((c) => c.name).sort().join("|")
  useEffect(() => {
    if (plan) void loadPronunciations(plan).then((list) => setNarratorNames(withCharacters({ ...SPELL_WORD_SOUNDS, ...list }, characterNames.split("|"))))
  }, [plan, characterNames])
  // For an observing host, label private paragraphs ("Private · X & Y") so they know who saw them.
  const turnNames = useMemo(() => storyNames(turn?.characters ?? []), [turn?.characters])
  const paragraphBadge = useMemo(
    () => (props.observing && paragraphs[paragraph] ? privateAudienceLabel(paragraphs[paragraph].beats, turnNames) : undefined),
    [props.observing, paragraphs, paragraph, turnNames]
  )
  // On a hosted guest screen, if the host is seated (not observing) and not part of this private beat, the host never
  // received or voiced it; skip requesting a host audio clip so narration never stalls waiting for a 404.
  const hostAdv = save?.provider === "host" ? (save.adventure as unknown as SeatedAdventure) : undefined
  const hostUserId = hostAdv?.host?.userId
  const hostOwns = useMemo(() => {
    if (!hostUserId || !turn) return new Set<string>()
    return new Set(turn.characters.filter((c) => isHumanPc(c) && (c as { userId?: string }).userId === hostUserId).map((c) => c.id))
  }, [hostUserId, turn?.characters])
  const unvoicedPrivate = useMemo(() => {
    if (save?.provider !== "host" || props.observing || !hostAdv || hostWatches(hostAdv)) return false
    const p = paragraphs[paragraph]
    if (!p) return false
    const ids: string[] = []
    for (const b of p.beats) {
      for (const id of beatPrivateTo(b) ?? []) if (!ids.includes(id)) ids.push(id)
    }
    return ids.length > 0 && !ids.some((id) => hostOwns.has(id))
  }, [save?.provider, props.observing, hostAdv, paragraphs, paragraph, hostOwns])
  // Each speaking character keeps their own Kokoro voice (authored, player-chosen, or deterministically assigned).
  const castVoices = useMemo(
    () => (narratorVoice ? assignCastVoices(turn?.characters ?? [], narratorVoice) : undefined),
    [turn?.characters, narratorVoice]
  )
  const speakerOf = (at: number): SpeakerVoice => {
    if (!narratorVoice) return undefined
    const line = paragraphs[at]?.beats.find((b) => b.kind === "line")
    if (line?.kind !== "line") return undefined
    const assigned = castVoices?.get(line.speaker)
    if (assigned) return assigned
    const fallback = before?.characters.find((c) => c.id === line.speaker)
    return voiceForCharacter({
      characterId: line.speaker,
      name: fallback?.name,
      gender: fallback?.gender,
      archetype: fallback?.archetype,
      race: fallback?.race,
      appearance: fallback?.appearance,
      personality: fallback?.personality,
      background: fallback?.background,
      explicitVoice: fallback?.voice,
      narratorVoice,
    })
  }
  // The next paragraphs read aloud, past any dice or feature card, so the words after a card are ready when it goes.
  const upcoming: Upcoming[] = []
  for (let at = nextReadable(relevant, paragraph + 1, text.length); at >= 0 && upcoming.length < VOICED_AHEAD; at = nextReadable(relevant, at + 1, text.length)) {
    if (!paragraphs[at]?.roll && !paragraphs[at]?.feature) upcoming.push({ text: text[at], speaker: speakerOf(at) })
  }
  // Extras use their real figure for picking and facing, without a second hit area on the floor.
  const extras = useMemo(
    () => stage ? castHotspots(turn?.hotspots, stage.cast, (id) => !!stage.set.marks[id]) : [],
    [turn?.hotspots, stage]
  )
  // The cast member who plays a character in the turn, by the character's id.
  const castOf = useCallback(
    (id: string | undefined) => {
      const c = id ? (turn?.characters.find((c) => c.id === id) ?? before?.characters.find((c) => c.id === id)) : undefined
      return stage && c ? castIdFor(stage.cast, c) : extras.find((h) => h.id === id)?.id
    },
    [stage, turn?.characters, before?.characters, extras]
  )
  useEffect(() => {
    if (!stage) return
    for (const c of shown?.characters ?? []) {
      const id = castOf(c.id)
      if (!id) continue
      if (c.sheet) {
        stage.models.equip(id, stageEquipment(c.sheet))
        continue
      }
      // An NPC has its weapons by it at all times, bystanders too, so one drawn in talk is the right one. Its shield it
      // takes up as a fight starts.
      const gear = blockEquipment(c.type === "npc" ? c.statBlock : undefined, ownWeapons(stage.cast, id))
      const fights = !!shown && inCombat(shown) && sideOf(c) !== "none"
      if (gear) stage.models.equip(id, fights ? gear : { ...gear, shield: false })
    }
  }, [stage, shown?.characters, castOf])
  const speakerLine = paragraphs[paragraph]?.beats.find((b) => b.kind === "line")
  const speakerCastId = speakerLine?.kind === "line" ? castOf(speakerLine.speaker) : undefined
  // Let the voice prepare behind the wide shot. The tour still needs the story card on screen.
  const [playedOpening, setPlayedOpening] = useState<string>()
  const musicFirst = playedOpening !== turn?._id && opensWithMusic({ plan, scene: sceneId, paragraphs, paragraph, reading })
  const storyWaits = sceneWaits || (musicFirst && !tourOpen)
  const readingPaused = paused || tourOpen || open === "journal" || stageBlocked
  const voiced = useNarrator({
    // A Replay reads the paragraph again even when it is the one already on screen.
    key: `${turn?._id}:${paragraph}:${replaySeq}`,
    text: rolled || used || unvoicedPrivate ? undefined : text[paragraph],
    upcoming,
    speaker: speakerOf(paragraph),
    pan: stage ? () => (speakerCastId ? stage.panOf(speakerCastId) : 0) : undefined,
    on: reading && !hidden && !props.overlay && !sceneWaits,
    paused: readingPaused || musicFirst,
  })
  useEffect(() => {
    if (!stage || !speakerCastId) return
    const speech = { id: speakerCastId, sample: voiced.mouth }
    stage.models.speech = speech
    return () => {
      if (stage.models.speech === speech) stage.models.speech = undefined
    }
  }, [stage, speakerCastId, voiced.mouth])
  // What the stage shows keeps time with the narrator. A paragraph read aloud plays nothing until its first words are
  // heard, and a cue tied to a later sentence ("the cabin door opened") waits for that sentence. `heard` is the sentence
  // being heard in the paragraph on screen: -1 before the first, and all of them when nothing is read aloud. While the
  // first-look tour is on screen nothing has been heard: no one moves, no sound plays and the camera holds until it ends.
  const speaking = voiced.status === "waiting" || voiced.status === "speaking"
  const touring = (tourOpen || gating) && !hidden && !props.overlay
  const heard = touring || musicFirst || voiced.status === "waiting" ? -1 : voiced.status === "speaking" ? voiced.sentence : Number.POSITIVE_INFINITY
  const started = heard >= 0 && !props.overlay && !sceneWaits
  // Whether the reader has reached a cue at sentence `s` of paragraph `at`, or has still to.
  const reached = (at: number, s: number) => reading && paragraph === at && heard >= s
  const toCome = (at: number, s: number) => reading && at >= 0 && (paragraph < at || (paragraph === at && heard < s))
  // The clock moves as the rules apply a rest, and the story tells the rest later. Its hours go by on the stage where
  // they are told. Words just in are unread, though `reading` only says so once the story has synced.
  const taken = isStorySynced(playback.seen, turn?._id, text)
  const rests = useMemo(() => (closingNow ? [] : toldRests(paragraphs)), [paragraphs, closingNow])
  const restToCome = (at: number) => (taken ? toCome(at, 0) : playback.seen.turnId !== turn?._id || at >= playback.seen.paragraphs.length)
  const toldSeconds = toldClock(shownSeconds, rests, restToCome)
  // The rest being told, and the last one told in the round being read, whose hours are going by.
  const restNow = reading && taken && started ? rests.find((r) => paragraph >= r.from && paragraph <= r.to) : undefined
  const restPassing = reading && taken ? rests.findLast((r) => !restToCome(r.from)) : undefined
  const scenery = stage?.scenery
  // Only the authored intro can trigger a set change. Later turns have
  // already passed it, even if a reply repeats the words of the cue.
  const introText = useMemo(() => paragraphs.map(p => p.beats.some(b => b.by.step === "intro") ? p.text : ""), [paragraphs])
  const line = scenery?.cue ? when(introText, scenery.cue) : undefined
  useEffect(() => {
    for (const [words, apply] of Object.entries(scenery?.beats ?? {})) {
      const { at, s } = when(introText, words)
      apply(!toCome(at, s), reached(at, s))
    }
  }, [scenery, introText, paragraph, reading, heard])
  const pastCue = line ? !toCome(line.at, line.s) : false
  const onCue = line ? reached(line.at, line.s) : false
  useEffect(() => {
    scenery?.setReached?.(pastCue, onCue)
  }, [scenery, pastCue, onCue])
  // The turn order tells no more than the story has: while a turn is read, each character stands as the turn before
  // left them until the paragraph that hurts, heals, drops or marks them, so Thalbern is not shown dying while his
  // arrow is still in the air. A creature new to this turn comes in unhurt, with nothing on it yet, and a hero the last
  // turn did not have shows as the turn ends.
  const prior = turn && save?.turns.find((t) => t.order === (turn.order ?? 0) - 1)
  const fresh = (c: NonNullable<typeof turn>["characters"][number]): typeof c | undefined => {
    if (c.type !== "npc") return undefined
    const { dead: _dead, deathSaves: _saves, ...rest } = c
    return { ...rest, healthPercent: 100, hitPoints: Math.max(1, c.hitPoints), conditions: [], turnEffects: [], spellEffects: [], concentration: undefined }
  }
  const touchedAt = useMemo(() => {
    const at = new Map<string, number>()
    paragraphs.forEach((p, i) => {
      for (const b of p.beats) {
        const ids =
          b.kind === "roll"
            ? [...(b.stabilized ?? []), b.attack?.target, ...(b.harm ?? []).map((h) => h.target), ...(b.conditions ?? []).map((c) => c.target), b.deathSave ? b.character : undefined]
            : b.kind === "feature"
              ? [b.recovery?.target, b.character, b.target, ...(b.targets ?? []), ...(b.harm ?? []).map((h) => h.target)]
              : b.kind === "action" && (b.effect || b.recovery)
                ? [b.recovery?.target, b.target]
                : []
        for (const id of ids) if (id) at.set(id, i)
      }
    })
    return at
  }, [paragraphs])
  const mends = useMemo(() => mendings(paragraphs[paragraph]?.beats ?? [], shown?.characters ?? []), [paragraphs, paragraph, shown?.characters])
  const mendKey = reading && started && stage && shown === turn && mends.length ? `${turn?._id}:${paragraph}:${replaySeq}` : ""
  const [pulse, setPulse] = useState({ key: "", elapsed: -1, wraps: 0 })
  const currentPulse = mendKey && pulse.key === mendKey ? pulse : undefined
  const elapsed = currentPulse?.elapsed ?? -1
  const edge = useRef<HTMLDivElement>(null)
  // The dressing stays on through later turns. Reconstruct it from visible history on a jump.
  const wrapped = useMemo(() => {
    const ids = new Set<string>()
    if (!shown) return ids
    for (const past of (save?.turns ?? []).filter(t => (t.order ?? 0) < (shown.order ?? 0)).sort((a, b) => (a.order ?? 0) - (b.order ?? 0))) {
      wrapsAfter(past.story, ids)
    }
    if (!reading || shown !== turn) return wrapsAfter(shown.story, ids)
    for (const p of paragraphs.slice(0, paragraph)) wrapsAfter(p.beats, ids)
    return ids
  }, [save?.turns, shown, turn, reading, paragraphs, paragraph])
  const wrapsFor = (id: string) => {
    const m = mendKey && mends.find(m => m.target === id)
    if (m && m.kind === "long" && elapsed >= 0) return 0
    if (m && m.binds) return currentPulse?.wraps ?? 0
    return wrapped.has(id) ? 3 : 0
  }
  const toldCharacters = (shown?.characters ?? []).map((c) => {
    const mend = mendKey && mends.find(m => m.target === c.id)
    if (mend && (elapsed < 0 || recoveredAt(mend, elapsed) !== mend.to)) {
      const hp = recoveredAt(mend, elapsed)
      const was = prior?.characters.find(p => p.id === c.id)
      return { ...c, hitPoints: hp, healthPercent: hp ? c.healthPercent : 0, deathSaves: hp ? undefined : was?.deathSaves }
    }
    const at = touchedAt.get(c.id)
    const then = closingNow || at === undefined || !toCome(at, 0) ? undefined : (prior?.characters.find((p) => p.id === c.id) ?? fresh(c))
    return then ?? c
  })
  const toldSheets = useSheetViews(toldCharacters)
  const score = stageScore({
    plan,
    scene: sceneId,
    roomChanges: changes.split(","),
    closingTo: closingNow && !newTurn && paragraph === closing - 1 ? turn?.encounterId : undefined,
    battle: authored?.score,
    characters: toldCharacters,
    combat: combatMode,
    waiting: touring || sceneWaits,
    paragraphs,
    reading,
    paragraph,
    heard,
  })
  useMusic(!shown || props.overlay ? null : score, {
    id: turn?._id,
    leadIn: musicFirst,
    onReady: () => setPlayedOpening(turn?._id),
  })
  useEffect(() => {
    if (stage) {
      syncFigureConditions(stage, toldCharacters)
      stage.setMagic(activeMagic(stage.cast, toldCharacters, shownSeconds))
    }
  }, [stage, toldCharacters, shownSeconds])
  // A creature examined, as the story has told them so far, with the odds of the hero to act: whoever's turn it is
  // where this player plays them, or else the first of their heroes still up.
  const examiner =
    actor?.type === "pc" && props.controls(actor) ? actor : toldCharacters.find((c) => c.type === "pc" && c.controlledBy !== "ai" && props.controls(c) && !isDown(c) && !hasFled(c))
  const examined = examineId ? toldCharacters.find((c) => c.id === examineId) : undefined
  const examineRules = useExamine(toldCharacters, examined?.id, examiner?.id)
  const examineInfo =
    examined && examineRules
      ? {
          ...examineRules,
          id: examined.id,
          name: examined.name,
          role: `${examined.race} ${examined.archetype}`,
          portrait: portrait(examined),
          npc: examined.type === "npc",
          standing: standingOf(examined, toldSheets[examined.id]),
          ...(examined.type === "npc" && save?.adventure.worldState?.attitudes?.[examined.id] ? { attitude: save.adventure.worldState.attitudes[examined.id] } : {}),
          ...(examiner && examineRules.odds.length ? { viewer: examiner.name.split(" ")[0] } : {}),
        }
      : null
  // The heroes' cast members, for views taken from behind them.
  const heroCastIds = useMemo(
    () =>
      (turn?.characters ?? []).flatMap((c) => {
        const id = c.type === "pc" ? castOf(c.id) : undefined
        return id ? [id] : []
      }),
    [turn?.characters, castOf]
  )
  // The narration paragraph by paragraph, from its beats: who speaks in it and where the camera goes. A paragraph that
  // names no one and no place leaves the camera where it is.
  const beats = useMemo((): { view: View; speech: { id: string; text: string; s: number }[] }[] => {
    if (!stage) return []
    return paragraphs.map((p) => {
      // One bubble a speaker: lines said in a row join, or they would stack over the same head.
      const speech = p.beats.reduce<{ id: string; text: string; s: number }[]>((all, b) => {
        const id = b.kind === "line" ? castOf(b.speaker) : undefined
        if (!id || b.kind !== "line") return all
        const said = all.find((l) => l.id === id)
        if (said) said.text = `${said.text} ${b.text}`
        else all.push({ id, text: b.text, s: sentenceOf(p.text, b.text) })
        return all
      }, [])
      const act = p.beats.find((b) => b.kind === "action")
      const actor = act?.kind === "action" ? castOf(act.actor) : undefined
      const target = act?.kind === "action" ? castOf(act.target) : undefined
      const place = p.beats.find((b) => b.kind === "narration" && b.place)
      const roller = p.beats[0].kind === "roll" ? castOf(p.beats[0].character) : undefined
      const view: View =
        actor && target ? { pair: [actor, target] } : actor ? { subject: actor } : roller ? { subject: roller } : place?.kind === "narration" && place.place ? { place: place.place } : null
      return { view, speech }
    })
  }, [stage, paragraphs, castOf])
  // Whose turn the top of the screen names: while the story is read, whoever the paragraph's turn belongs to, and no one
  // for an intro or the end of a round. A hero's turn that is told while the next one is played is still theirs.
  const tellerId = reading ? paragraphs[paragraph]?.beats[0]?.by.character : undefined
  const spotlit = reading ? shown?.characters.find((c) => c.id === tellerId) : actor
  // Everyone who speaks in the paragraph gets a bubble once the narrator reaches their words.
  const speech = useMemo(
    () =>
      reading && stage
        ? (beats[paragraph]?.speech ?? []).flatMap((l) => {
            const cast = heard >= l.s && stage.cast.find((c) => c.id === l.id)
            return cast ? [{ cast, text: l.text }] : []
          })
        : [],
    [stage, beats, paragraph, reading, heard]
  )
  // In story view, whoever speaks first in the paragraph gets the portrait plate a scene would give them.
  const voice = useMemo(() => {
    if (scene || !reading) return null
    const beats = paragraphs[paragraph]?.beats ?? []
    const line = beats.find((b) => b.kind === "line")
    if (line?.kind !== "line") return null
    const c = shown?.characters.find((c) => c.id === line.speaker)
    if (!c) return null
    const text = beats.flatMap((b) => (b.kind === "line" && b.speaker === line.speaker ? [b.text] : [])).join(" ")
    return { name: c.name, role: c.type === "npc" ? c.archetype || c.race : `${c.race} ${c.archetype}`, portrait: portrait(c), text }
  }, [scene, reading, paragraphs, paragraph, shown])
  // The walks the engine made this turn, by character, each at the paragraph it is read in (story/beats `MoveBeat`), and
  // its pace: the story's for the mover in that paragraph, else in the same step, else the engine's, a hurry for a Dash.
  // A walk in the story leaves a Dash a hurry.
  // Steps taken before the turn has any words are walked at once.
  const trails = useMemo(
    () => (shown === turn ? moveTrails(paragraphs.length ? paragraphs : [{ text: "", beats: [...(turn?.story ?? [])] }]) : new Map<string, TrailMove[]>()),
    [shown, turn, paragraphs]
  )
  // Where the engine has each character, in the stage's metres, by cast id, with the character it stands for, as far as
  // the story has been read: one the turn walks stands where they started until the paragraph of each walk, so the
  // Owlbear waits at the tree line while Thalbern shoots and closes on him on its own turn. `walked` marks one whose
  // spot the story's moves give, `teleport` one whose last move set them down there. Ambient extras, and anyone the
  // engine has not placed, stand where the staging puts them.
  const spots = useMemo(() => {
    const out = new Map<string, SpotInfo>()
    for (const c of shown?.characters ?? []) {
      const id = stage && c.position && castIdFor(stage.cast, c)
      if (!id || !c.position) continue
      const moves = trails.get(c.id) ?? []
      const done = moves.filter((m) => !toCome(m.at, 0))
      const last = done[done.length - 1]
      const at = done.length === moves.length ? c.position : (last?.to ?? moves[0].from)
      const way = last?.path?.length ? joinedWay(done) : undefined
      const path = way?.path.map((pt) => ({ x: metres(pt.x), z: metres(pt.y), ...(pt.z !== undefined ? { y: metres(pt.z) } : {}) }))
      out.set(id, {
        character: c.id,
        at: [metres(at.x), metres(at.y)],
        ...(at.z !== undefined ? { y: metres(at.z) } : {}),
        ...(path ? { path } : {}),
        ...(way?.segments?.length ? { segments: way.segments } : {}),
        ...(way?.since ? { since: way.since } : {}),
        ...(moves.length ? { walked: true as const } : {}),
        ...(last?.teleport ? { teleport: true as const } : {}),
        ...(last?.pace ? { pace: last.pace } : {}),
      })
    }
    return out
  }, [stage, shown?.characters, trails, reading, paragraph, heard])
  // Entrances the scene ties to the narration: offstage until the paragraph that brings them on ("the cabin door
  // opened"), then they walk on from the door to where the engine has them. Narration without the phrase finds them
  // in place. An action that brings someone on from a place does the same, at its own paragraph.
  // A hero is in the scene from its start, so one the story brings out of a place, as Poppen creeping out of the bushes
  // at the treeline, waits there in plain view and is not taken off the stage until then.
  const staffBeat = useCallback((cast: string) => paragraphs.findIndex(p => p.beats.some(b => {
    const actor = b.kind === "action" ? b.actor : b.kind === "line" ? b.speaker : undefined
    return actor === cast || castOf(actor) === cast
  })), [paragraphs, castOf])
  const cues = useMemo(() => {
    const entrances = stage?.staging?.entrances ?? []
    const authored = entrances.flatMap((e) =>
      e.when && e.from !== undefined && !cellar && !hall && !quarrel ? [{ ...e, from: e.from, speed: entrancePace(e.pace) ?? 0.9, sneak: e.pace === "sneak", here: false, ...when(sceneId === "final-confrontation" ? introText : text, e.when) }] : []
    )
    if (rising) {
      const beats = wardens.map(staffBeat).filter(i => i >= 0)
      const at = beats.length ? Math.min(...beats) : Math.max(0, paragraphs.length - 1)
      for (const e of entrances) if (e.from && wardens.includes(e.cast))
        authored.push({ ...e, from: e.from, speed: PACE.walk, sneak: false, here: false, at, s: 0 })
    }
    // In the cellar a warning never brings the servants downstairs. An
    // explicit arrival fact puts them on stage even when no walk is told.
    if (staffHere) for (const e of entrances) {
      if (!cellarStaff.includes(e.cast) || !e.from) continue
      const at = staffArriving ? staffBeat(e.cast) : -1
      authored.push({ ...e, from: e.from, speed: PACE.walk, sneak: false, here: false, at, s: 0 })
    }
    // The watch breaks in as the round's end is told, which is the first paragraph whatever words it uses: "the watch" is
    // often said only later. Already there from the round before, it stands in place.
    if (watchArriving) for (const e of entrances) {
      if (!clanWatch.includes(e.cast) || !e.from) continue
      authored.push({ ...e, from: e.from, speed: entrancePace(e.pace) ?? PACE.walk, sneak: false, here: false, at: 0, s: 0 })
    }
    const told = paragraphs.flatMap((p, at) =>
      p.beats.flatMap((b) => {
        const cast = b.kind === "action" && b.enters && stage?.set.marks[b.enters.from] ? castOf(b.actor) : undefined
        if (cellar && cast && cellarStaff.includes(cast) && !staffArriving) return []
        const here = b.kind === "action" && turn?.characters.find((c) => c.id === b.actor)?.type === "pc"
        // The staging's entrance for them gives its shot, and its start and pace over the story's: the Owlbear prowls on
        // from deep in the trees.
        const staged = entrances.find((e) => e.cast === cast)
        const pace = staged?.pace ?? (b.kind === "action" ? b.enters?.pace : undefined)
        return cast && b.kind === "action" && b.enters
          ? [{ cast, from: staged?.from ?? (b.enters.from as string | [number, number]), via: staged?.via, when: "", shot: staged?.shot, speed: entrancePace(pace) ?? PACE.walk, sneak: pace === "sneak", here, at, s: sentenceOf(p.text, b.text) }]
          : []
      })
    )
    return [...authored.filter((e) => !told.some((t) => t.cast === e.cast)), ...told]
  }, [stage, text, paragraphs, castOf, turn?.characters, cellar, staffHere, staffBeat, staffArriving, hall, rising, quarrel, watchArriving, sceneId, introText])
  const arriving = cues.find((e) => reached(e.at, e.s))
  // Who the game has taken out of this encounter, by cast id: the dead and those who fled. A round is built without
  // them, so each character's last appearance in the encounter says how they left.
  // While the end of the last round is told on the old scene, that is the encounter, and the turn that closes it can
  // say who left in it.
  const gone = useMemo(() => {
    const out = new Map<string, "dead" | "fled" | "absent">()
    if (!stage || !save || !turn || !shown) return out
    // Up to the round on screen: someone who falls in a later round is still here in a round read again.
    const rounds = save.turns.filter((t) => t.encounterId === shown.encounterId && (t.order ?? 0) <= (turn.order ?? 0)).sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    for (const t of rounds)
      for (const c of t.characters) {
        const id = castIdFor(stage.cast, c)
        if (!id) continue
        // A hero who is dying or Stable stays on the stage, down.
        if (isDead(c)) out.set(id, c.type === "pc" && !c.position ? "absent" : "dead")
        else if (hasFled(c)) out.set(id, "fled")
        // A stowaway on a boat that has left is nowhere on this ground.
        else if (isApart(c, t.characters)) out.set(id, "absent")
        else out.delete(id)
      }
    // NPCs recorded dead in worldState at or before this turn order never reappear as background staging cast.
    const deadNpcs = save.adventure.worldState?.deadNpcs
    if (deadNpcs) {
      const currentOrder = turn.order ?? 0
      for (const [npcId, rec] of Object.entries(deadNpcs)) {
        if (rec.round > currentOrder) continue
        const id = castIdFor(stage.cast, { id: npcId, name: rec.name ?? npcId })
        if (id) out.set(id, rec.atEncounterId === shown.encounterId ? "dead" : "absent")
      }
    }
    if (shown !== turn)
      for (const c of turn.characters) {
        const id = castIdFor(stage.cast, c)
        if (id && isDead(c)) out.set(id, "dead")
        else if (id && hasFled(c)) out.set(id, "fled")
      }
    // The drake shown here can be Eamon's likeness of a beast lost at the docks.
    if (speechScene || (mansion && sceneId === "death-to-the-murderer")) out.delete("forest-drake")
    if (hall && !risen) for (const id of wardens) out.set(id, "absent")
    if (mansion && sceneId === "mystery-cargo") for (const id of absentGuards(rounds)) out.set(id, "absent")
    if (cellar && !staffHere) for (const id of cellarStaff) out.set(id, "absent")
    if (quarrel && !watchHere) for (const id of clanWatch) out.set(id, "absent")
    return out
  }, [stage, save, turn, shown, speechScene, mansion, sceneId, cellar, staffHere, quarrel, watchHere, hall, risen])
  // Someone who goes while the turn is being told leaves at the paragraph that came with the news. Anyone already gone
  // when the turn was opened is simply not there.
  const [leftAt, setLeftAt] = useState<Record<string, number>>({})
  const leaving = useRef<{ turn?: string; paragraphs: number; out: Set<string> }>({ paragraphs: 0, out: new Set() })
  // The turn, and the scene it is told on: the end of the last round on the old one, then its own.
  const leavingKey = `${turn?._id}:${shown?.encounterId}`
  useEffect(() => {
    if (!stage) return
    const old = leaving.current
    const now = leavingKey
    const sameTurn = old.turn === now
    const fresh = sameTurn ? [...gone.keys()].filter((id) => !old.out.has(id)) : []
    // A turn that opens on the end of the last round tells there how someone still on the old scene left it.
    const closingOut = !sameTurn && shown !== turn && closing > 0 ? [...gone.keys()].filter((id) => stage.isOnStage(id)) : []
    setLeftAt((was) => {
      if (sameTurn && !fresh.length) return was
      const next = sameTurn ? { ...was } : {}
      for (const id of fresh) {
        const at = leavesAt(paragraphs, old.paragraphs, (who) => castOf(who) === id)
        next[id] = at >= 0 ? at : Math.min(old.paragraphs, Math.max(0, text.length - 1))
      }
      for (const id of closingOut) {
        const at = leavesAt(paragraphs.slice(0, closing), 0, (who) => castOf(who) === id)
        if (at >= 0) next[id] = at
      }
      return next
    })
    leaving.current = { turn: now, paragraphs: text.length, out: new Set(gone.keys()) }
  }, [gone, text, leavingKey, shown, turn, stage, closing])
  // Exits, the mirror of entrances: a fall or a run the staging ties to the narration, and anyone the game has taken
  // out. They stay until their paragraph. Then a runner makes for their way out and is gone, and the rest lie down.
  const exits = useMemo(() => {
    const authored = stage?.staging?.exits ?? []
    const out = new Map<string, ExitCue>()
    for (const e of authored)
      if (e.when)
        out.set(e.cast, {
          run: Boolean(e.to),
          to: e.to,
          via: e.via,
          lands: e.lands,
          shot: e.shot,
          speed: PACE[e.pace ?? "hurry"],
          sneak: e.pace === "sneak",
          ...when(speechScene ? introText : text, e.when),
        })
    // Someone just gone, whose paragraph the effect above has still to find, waits for it: taken now, they would be
    // gone before the paragraph that tells it.
    const settled = leaving.current
    for (const [id, how] of gone) {
      // Someone killed elsewhere never arrived. Keep the staging slot
      // available for its camera but leave the body out of this scene.
      if (how === "absent") {
        out.set(id, { run: true, speed: PACE.hurry, at: -1, s: 0 })
        continue
      }
      if (!(id in leftAt) && !(settled.turn === leavingKey && settled.out.has(id))) continue
      const way = authored.find((e) => e.cast === id)
      if (!out.has(id)) out.set(id, { run: how === "fled", to: way?.to, via: way?.via, lands: way?.lands, shot: way?.shot, speed: PACE[way?.pace ?? "hurry"], sneak: way?.pace === "sneak", at: leftAt[id] ?? -1, s: 0 })
    }
    if (staffLeaving) {
      let first = -1
      for (const id of cellarStaff) {
        const at = staffBeat(id)
        if (at < 0) continue
        first = Math.max(first, at)
        out.set(id, { run: true, speed: PACE.hurry, at: first, s: 0, to: "stair", shot: "stair" })
      }
    }
    // An encounter that ends with someone still in it, who has a way off, sends them along it while its end is told:
    // the Owlbear that never found Thalbern walks back into the trees. They go at the first closing paragraph that
    // names them, or the first.
    if (closingNow)
      for (const e of authored) {
        if (e.when || !e.to || out.has(e.cast)) continue
        const name = e.cast.replace(/-/g, " ")
        const named = text.findIndex((p, i) => i < closing && p.toLowerCase().includes(name))
        out.set(e.cast, { run: true, to: e.to, via: e.via, shot: e.shot, speed: PACE[e.pace ?? "hurry"], sneak: e.pace === "sneak", at: Math.max(0, named), s: named >= 0 ? sentenceOf(text[named], name) : 0 })
      }
    return out
  }, [stage, text, speechScene, introText, gone, leftAt, leavingKey, closingNow, closing, staffLeaving, staffBeat])
  // The exit this paragraph shows, when its staging says where to watch it from.
  const departing = [...exits.values()].find((e) => reached(e.at, e.s) && e.shot)
  // A weapon kept in hand, as Thalbern's arrow nocked in the thicket: the last one the story readied for each cast member
  // in this encounter, in its earlier turns and in this one as far as it has been read. One put away leaves the hand
  // empty, and so does a new encounter.
  const toldReady = (() => {
    if (!shown) return ""
    const out = new Map<string, Ready | WeaponId>()
    const waiting = (id: string) => shown.characters.find((c) => c.id === id)?.rollRequired?.rollType
    const take = (b: StoryBeat) => {
      const coming = weaponOfReply(toldBeats, b, waiting)
      const attacker = coming && castOf(coming.character)
      if (attacker) out.set(attacker, coming.weapon)
      if (b.kind === "roll" && b.attack && !b.spell) {
        const id = castOf(b.character)
        const item = attackWeapon(b.check)
        if (id && item) out.set(id, b.attack.strike === "arrow" && throwable(item) ? "away" : item)
      }
      if (b.kind !== "action" || !b.ready) return
      const id = castOf(b.actor)
      if (!id) return
      const last = out.get(id)
      if (last && isWeapon(last) && b.ready !== "away" && rangedWeapon(last) === (b.ready === "bow")) return
      out.set(id, b.ready)
    }
    const earlier = (save?.turns ?? []).filter((t) => t.encounterId === shown.encounterId && (t.order ?? 0) < (shown.order ?? 0))
    for (const t of earlier.sort((a, b) => (a.order ?? 0) - (b.order ?? 0))) for (const b of t.story) take(b)
    if (closingNow) for (const b of shown.story) take(b)
    else paragraphs.forEach((p, at) => p.beats.forEach((b) => {
      if (b.kind === "action" && !toCome(at, sentenceOf(p.text, b.text))) take(b)
      if (b.kind === "roll" && !toCome(at, 0)) take(b)
    }))
    return JSON.stringify([...out])
  })()
  // Bumped by StageChoreographer when an object hand-off begins so `inHand` reflects the receiver holding it.
  const [, setHandings] = useState(0)
  // Dynamic story lighting inputs from elapsed adventure clock, active worldObjects (lit torches/lanterns/spell lights),
  // and character spell effects (Light, Daylight, Darkness, flame spells, Sun Blade).
  const extractedLighting = useMemo(
    () =>
      save && shown
        ? extractStoryLighting({
            clock: { seconds: toldSeconds },
            worldObjects: save.adventure.worldObjects,
            encounterId: shown.encounterId,
            characters: shown.characters,
            lanterns: stage?.staging?.cast.filter((c) => c.lantern).map((c) => c.id),
          })
        : null,
    [toldSeconds, save?.adventure.worldObjects, shown?.encounterId, shown?.characters, stage?.staging]
  )
  // An object kept in hand, as the scroll case Aelar takes from Silas: handed-over items and carried story/light props
  // stay in hand till put away (ready: away) or the encounter ends. Transient solo implements (books, scrolls, potions,
  // tools, instruments, coins) are shown briefly by `stage.prop` during the beat and then lowered so characters don't
  // stay stuck holding an open book while talking.
  const inHand = (() => {
    if (!shown) return ""
    const KEPT_SOLO = new Set<ObjectKind>(["scrollcase", "letter", "map", "key", "relic", "lantern", "torch"])
    const out = new Map<string, ObjectKind>()
    const take = (b: StoryBeat) => {
      if (b.kind === "feature" && b.stolenObject) {
        const owner = castOf(b.target)
        if (owner && out.get(owner) === b.stolenObject) out.delete(owner)
      }
      if (b.kind === "feature" && b.drank) {
        const holder = castOf(b.character)
        if (holder && out.get(holder) === "potion") out.delete(holder)
      }
      if (b.kind !== "action") return
      const actor = castOf(b.actor)
      // Put away, as a letter tucked into a coat, or a weapon sheathed: the hand is empty.
      if (b.ready === "away" && actor) out.delete(actor)
      if (!b.object) return
      if (b.object.use) {
        if (actor && b.object.kind === "potion" && out.get(actor) === "potion") out.delete(actor)
        return
      }
      const to = castOf(b.object.to)
      if (actor && to && actor !== to) {
        out.delete(actor)
        out.set(to, b.object.kind)
        return
      }
      if (actor && KEPT_SOLO.has(b.object.kind)) out.set(actor, b.object.kind)
    }
    const earlier = (save?.turns ?? []).filter((t) => t.encounterId === shown.encounterId && (t.order ?? 0) < (shown.order ?? 0))
    for (const t of earlier.sort((a, b) => (a.order ?? 0) - (b.order ?? 0))) for (const b of t.story) take(b)
    // In the paragraph being read, a hand-off counts once the stage has begun to play it, so the receiver does not hold
    // the object before it is handed over.
    if (closingNow) for (const b of shown.story) take(b)
    else paragraphs.forEach((p, at) => p.beats.forEach((b) => {
      if (b.kind === "feature" && (b.drank || b.stolenObject) && !toCome(at, 0)) take(b)
      if (b.kind === "action" && !toCome(at, sentenceOf(p.text, b.text)) && (!b.object || at < paragraph || choreographerRef.current?.hasHandedOver(b))) take(b)
    }))
    if (changes.split(",").includes("key-on-altar")) {
      for (const [actor, object] of out) if (object === "key") out.delete(actor)
    }
    // Carried lit torches/lanterns from worldObjects show in hand when that cast member isn't holding another story prop.
    for (const src of extractedLighting?.sources ?? []) {
      if (!src.handProp || !src.carrierId) continue
      const holder = castOf(src.carrierId)
      if (holder && !out.has(holder)) out.set(holder, src.handProp)
    }
    return JSON.stringify([...out])
  })()
  // In a fight everyone in it stands ready, with their first weapon drawn unless the story has said what they hold or
  // their hands are full.
  const fighting = shown && inCombat(shown) && !closingNow ? fighters(shown.characters, castOf, (id) => (stage ? ownWeapons(stage.cast, id) : undefined)) : null
  const guarding = JSON.stringify([...(fighting?.keys() ?? [])])
  const readied = (() => {
    if (!fighting) return toldReady
    const out = new Map<string, Ready | WeaponId>(JSON.parse(toldReady))
    const full = new Map<string, ObjectKind>(inHand ? JSON.parse(inHand) : [])
    for (const [id, weapon] of fighting) if (weapon && !out.has(id) && !full.has(id)) out.set(id, weapon)
    return JSON.stringify([...out])
  })()
  // Walks the scene ties to the narration for someone already on stage, such as Thalbern on his way through the woods as
  // the story opens. They stand where the walk starts until its paragraph, then walk to where the engine has them.
  const walks = useMemo(
    () =>
      (stage?.staging?.walks ?? [])
        .map((w) => ({ ...w, speed: w.pace === "stroll" ? STROLL : PACE[w.pace ?? "walk"], sneak: w.pace === "sneak", ...when(text, w.when) }))
        .filter((w) => w.at >= 0),
    [stage, text]
  )
  const staged = useMemo(
    () => stageEffects(paragraphs, turn ?? undefined, sentenceOf, props.viewerUserId || perHero ? myHeroes : undefined),
    [paragraphs, turn?._id, turn?.characters, props.viewerUserId, perHero, myHeroes]
  )
  const paragraphCallouts = useMemo(
    () => extractCombatCallouts(paragraphs, turn ?? undefined, staged, sentenceOf),
    [paragraphs, turn?._id, turn?.characters, staged]
  )
  const [combatCallouts, setCombatCallouts] = useState<CombatCalloutItem[]>([])
  const firedCalloutsRef = useRef(new Set<string>())
  const calloutMetaRef = useRef<{ turnId?: string; paragraph: number; replaySeq: number }>({ paragraph: -1, replaySeq: 0 })
  const paragraphCalloutsRef = useRef(paragraphCallouts)
  paragraphCalloutsRef.current = paragraphCallouts
  const castOfRef = useRef(castOf)
  castOfRef.current = castOf
  const stageNowRef = useRef(stage)
  stageNowRef.current = stage
  const paragraphNowRef = useRef(paragraph)
  paragraphNowRef.current = paragraph

  const enqueueCallouts = useCallback((entries: readonly StagedCallout[]) => {
    const curStage = stageNowRef.current
    if (!curStage || !entries.length) return
    const now = typeof performance !== "undefined" ? performance.now() : Date.now()
    const perTarget = new Map<string, number>()
    const next: CombatCalloutItem[] = []
    for (const c of entries) {
      if (firedCalloutsRef.current.has(c.key)) continue
      const castId = castOfRef.current(c.target)
      if (!castId || !curStage.isOnStage(castId)) continue
      firedCalloutsRef.current.add(c.key)
      const count = perTarget.get(castId) ?? 0
      perTarget.set(castId, count + 1)
      next.push({
        id: `${c.key}:${Math.round(now)}`,
        targetId: castId,
        text: c.text,
        ...(c.tag ? { tag: c.tag } : {}),
        tone: c.tone,
        kind: c.kind,
        createdAt: now,
        ...(count > 0 ? { delayMs: count * 130 } : {}),
      })
    }
    if (next.length) setCombatCallouts((was) => [...was.slice(-14), ...next])
  }, [])

  const expireCallout = useCallback((id: string) => {
    setCombatCallouts((was) => (was.some((c) => c.id === id) ? was.filter((c) => c.id !== id) : was))
  }, [])

  const onCombatContactRef = useRef<NonNullable<ConstructorParameters<typeof StageChoreographer>[1]["onCombatContact"]>>(() => {})
  onCombatContactRef.current = ({ effectKey, castId }) => {
    const list = paragraphCalloutsRef.current.get(paragraphNowRef.current)
    if (!list?.length) return
    const matching = list.filter((c) => {
      if (c.effectKey !== effectKey || firedCalloutsRef.current.has(c.key)) return false
      if (!castId) return true
      return castOfRef.current(c.target) === castId
    })
    if (matching.length) enqueueCallouts(matching)
  }

  // Reset fired callouts on turn switch, rewind, or replay, and trigger standalone (non-effect-bound) beats at their sentence.
  useEffect(() => {
    const prev = calloutMetaRef.current
    if (prev.turnId !== turn?._id || prev.replaySeq !== replaySeq) {
      firedCalloutsRef.current.clear()
      setCombatCallouts([])
    } else if (reading && paragraph < prev.paragraph) {
      for (const [at, list] of paragraphCallouts) {
        if (at < paragraph) continue
        for (const c of list) firedCalloutsRef.current.delete(c.key)
      }
      setCombatCallouts([])
    }
    calloutMetaRef.current = { turnId: turn?._id, paragraph, replaySeq }
    if (!reading || !stage) return
    const list = paragraphCallouts.get(paragraph)
    if (!list?.length) return
    const reduced = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    const ready = list.filter((c) => (!c.effectKey || reduced) && heard >= c.s && !firedCalloutsRef.current.has(c.key))
    if (ready.length) enqueueCallouts(ready)
  }, [reading, paragraph, heard, turn?._id, replaySeq, stage, paragraphCallouts, enqueueCallouts])
  // Sounds the story names (a door, a lid, a splash), each heard once at the sentence that tells it, from where its
  // actor stands when it is theirs.
  const sounded = useMemo(() => {
    const out = new Map<number, { key: string; cue: SoundCue; actor?: string; s: number }[]>()
    for (const [at, p] of paragraphs.entries())
      for (const [j, beat] of p.beats.entries()) {
        if ((beat.kind !== "action" && beat.kind !== "narration") || !beat.sound) continue
        const entry = { key: `${turn?._id}:${at}:${j}:sound`, cue: beat.sound, actor: beat.kind === "action" ? beat.actor : undefined, s: sentenceOf(p.text, beat.text) }
        out.set(at, [...(out.get(at) ?? []), entry])
      }
    return out
  }, [paragraphs, turn?._id])
  // Who this player met in earlier turns. An NPC not among them is introduced by the camera.
  const met = useMemo(() => {
    const out = new Set<string>()
    for (const t of save?.turns ?? []) {
      if ((t.order ?? 0) >= (turn?.order ?? 0)) continue
      const told = story(t).filter((p) => !perHero || isRelevantParagraph(p.beats, myHeroes, inCombat(t)))
      for (const id of metIn(told)) out.add(id)
    }
    return out
  }, [save?.turns, turn?.order, perHero, myHeroes])
  // Each paragraph as a moment for the stage's director (packages/stage/src/director.ts): a crit, a death, a threat, a
  // quiet word, a monster coming on. The director plans the turn's takes as one sequence, so every player sees the same.
  const plans = useMemo(() => {
    if (!stage || !turn) return []
    const spot = (at: string | number[] | undefined) => (typeof at === "string" ? stage.set.marks[at]?.at : at) as [number, number] | undefined
    // Heroes the turn leaves dying: dropped in the last paragraph that hurt them.
    const dropped = new Map<number, string[]>()
    for (const c of turn.characters) {
      const id = c.type === "pc" && c.hitPoints === 0 && !isDead(c) ? castOf(c.id) : undefined
      if (!id) continue
      const at = paragraphs.findLastIndex((p) => p.beats.some((b) => b.kind === "roll" && (b.attack?.target === c.id || b.harm?.some((h) => h.target === c.id && h.kind === "damage"))))
      if (at >= 0) dropped.set(at, [...(dropped.get(at) ?? []), id])
    }
    const moments = storyMoments(paragraphs, {
      castOf,
      staged: (id) => stage.cast.find((c) => c.id === id)?.id,
      big: (id) => {
        const c = stage.cast.find((m) => m.id === id)
        return !!c && (c.height >= 2.3 || c.voice !== undefined)
      },
      killed: (i) => [...exits].flatMap(([id, e]) => (!e.run && e.at === i ? [id] : [])),
      dropped: (i) => dropped.get(i) ?? [],
      arriving: (i) => {
        const e = cues.find((c) => c.at === i)
        const from = spot(e?.from)
        const home = spot(e && (spots.get(e.cast)?.at ?? stage.staging?.cast.find((c) => c.id === e.cast)?.at))
        return e && from && home ? { cast: e.cast, from, home, speed: e.speed } : undefined
      },
      effects: (i) =>
        (staged.get(i) ?? []).flatMap(({ beat, effect, miss, outcome, place, point, spell }) => {
          const actor = castOf(beat.actor)
          return effect && beat.effect && actor ? [{ actor, target: castOf(beat.target), point: spot(place) ?? point, spell, kind: beat.effect.kind, miss, outcome }] : []
        }),
      party: heroCastIds.filter((id) => stage.isOnStage(id)),
      newcomer: (id) => !met.has(id) && turn.characters.some((c) => c.id === id && c.type === "npc"),
      read: (i) => relevant?.[i] !== false,
    })
    return planTakes(moments, turn._id)
  }, [stage, turn, paragraphs, castOf, exits, cues, spots, staged, heroCastIds, met, relevant])
  const planKey = JSON.stringify(plans[paragraph] ?? null)
  const openingAt = useMemo(() => openingParagraph(paragraphs), [paragraphs])
  // A speaker framed only where the director has no take, so a bubble that comes up mid-paragraph does not restart one.
  const lead = plans[paragraph] ? undefined : speech[0]?.cast.id
  const holding = Boolean(held)
  // A finished adventure ends on its final narration. Its last turn has characters but takes no more actions.
  const finished = save?.adventure.status === "completed"
  const ended = finished && turn === latest
  // A ring on the ground about whoever's turn it is, as the turn order marks them.
  const ringed = ended || past ? undefined : castOf(actor?.id)
  // One StageChoreographer owned per Stage instance: disposes all timers, walks, and listeners on stage teardown.
  const onErrorRef = useRef(onError)
  onErrorRef.current = onError
  useEffect(() => {
    if (!stage) {
      choreographerRef.current = null
      setActiveShot(null)
      return
    }
    const c = new StageChoreographer(
      stage,
      {
        onProwlingChange: (key, active) => dispatch(active ? { type: "SET_PROWLING", key } : { type: "CLEAR_PROWLING", key }),
        onHandedOver: () => setHandings((n) => n + 1),
        onActiveShotChange: setActiveShot,
        onCombatContact: (event) => onCombatContactRef.current(event),
        onError: (msg) => onErrorRef.current(msg),
        logShot,
        traceLine,
        traceShot: (s, p, which, take, cast, words) => traceShot(s as Stage, p, which, take, cast, words),
      },
      { initialTurnId: turnRef.current?._id }
    )
    choreographerRef.current = c
    return () => {
      c.dispose()
      if (choreographerRef.current === c) choreographerRef.current = null
    }
  }, [stage])
  // An observing host can lock the camera to a followed hero; otherwise, in a per-hero view the camera stays on this
  // player's hero while another hero acts (./per-hero-view).
  const followedHero = props.observing && followedHeroId ? turn?.characters.find((c) => c.id === followedHeroId && c.type === "pc") : undefined
  const followedCastId = followedHero ? castOf(followedHero.id) : undefined
  const followedSet = useMemo(() => (followedHero ? new Set([followedHero.id]) : null), [followedHero?.id])
  const followOverride = Boolean(
    followedHero &&
      followedCastId &&
      reading &&
      paragraphs[paragraph] &&
      !isRelevantParagraph(paragraphs[paragraph].beats, followedSet!, false)
  )
  const cameraActor = resolveCameraActor({
    actor,
    turn,
    mine: myHeroes,
    perHero,
    listeningTo: activeListeningTo,
    observing: props.observing,
    followedHeroId,
  })
  // A focus moment frames one shot on every player's screen: its NPC, its hotspot, or the hero who reached the way out.
  const focusShot = useMemo(() => {
    const focus = live?.focus
    if (!focus || !live || turn?._id !== live._id) return null
    const subject = focus.kind === "npc" ? castOf(focus.id) : focus.kind === "way" ? castOf(focus.pulled[0]) : undefined
    const aim: Aim | null = subject ? { subject } : focus.kind === "prop" || focus.kind === "exit" || focus.kind === "place" ? { place: focus.id } : null
    return aim ? { key: `${live._id}:${focus.id}`, aim } : null
  }, [live?._id, live?.focus?.id, live?.focus?.kind, turn?._id, castOf])
  const passSeconds = restPassing && REST_PASSES[restPassing.kind]
  const stageStoryLighting = useMemo<StoryLightingState | null>(() => {
    if (!extractedLighting || !stage) return null
    return {
      clockSeconds: extractedLighting.clockSeconds,
      ...(passSeconds ? { passSeconds } : {}),
      sources: extractedLighting.sources.map((s) => {
        const castId = s.carrierId ? castOf(s.carrierId) : undefined
        return {
          id: s.id,
          kind: s.kind,
          ...(castId ? { castId } : {}),
          ...(s.atMeters ? { at: s.atMeters } : {}),
          brightMeters: s.brightMeters,
          dimMeters: s.dimMeters,
          ...(s.sunlight ? { sunlight: true } : {}),
          ...(s.dimmed ? { dimmed: true } : {}),
          ...(s.spellLevel !== undefined ? { spellLevel: s.spellLevel } : {}),
        }
      }),
    }
  }, [extractedLighting, stage, castOf, passSeconds])
  useEffect(() => {
    if (!stage || stageRef.current !== stage) return
    stage.setStoryLighting(stageStoryLighting)
  }, [stage, stageRef, stageStoryLighting])
  // A night that ends in daylight, by the light of the set on screen. A room with no sky, or one that keeps its own
  // hour, has no morning to show.
  const restMorning = (() => {
    if (!stage || restNow?.kind !== "long") return false
    const before = toldClock(shownSeconds, rests, (at) => at >= restNow.from)
    const [from, to] = [stage.phaseAt(before), stage.phaseAt(before + REST_SECONDS.long)]
    return (from === "night" || from === "dusk") && (to === "dawn" || to === "day")
  })()
  const restKey = restNow && stage ? `${turn?._id}:${restNow.from}:${replaySeq}` : ""
  useEffect(() => {
    if (restKey && restNow) restPasses(restNow.kind, restMorning)
  }, [restKey])
  // A hero's bark comes up with the paragraph that tells what they noticed, and goes by itself. One figure says one
  // thing at a time, and a spoken line or another round clears them all.
  const paragraphBarks = useMemo(() => stagedBarks(paragraphs, turn), [paragraphs, turn?._id, turn?.characters])
  const [barks, setBarks] = useState<(Omit<Bark, "anchor"> & { cast: string })[]>([])
  const barkHere = reading && taken && started ? paragraphBarks.get(paragraph) : undefined
  const barkCast = barkHere && castOf(barkHere.character)
  // The floor glimmers where they noticed it, for as long as it is worth a look.
  const [noticed, setNoticed] = useState<GroundMark | null>(null)
  useEffect(() => {
    if (!noticed) return
    const timer = setTimeout(() => setNoticed(null), NOTICED_SECONDS * 1000)
    return () => clearTimeout(timer)
  }, [noticed])
  const barkKey = barkHere && barkCast ? `${barkHere.key}:${replaySeq}` : ""
  const quiet = speech.length > 0 || !reading
  // Before the one that adds, so a round that opens on a bark keeps it.
  useEffect(() => {
    setBarks((was) => (was.length ? [] : was))
    setNoticed(null)
  }, [turn?._id, stage, quiet])
  useEffect(() => {
    if (!barkKey || !barkHere || !barkCast) return
    const { text, tag } = barkHere
    setBarks((was) => [...was.filter((b) => b.cast !== barkCast), { key: barkKey, cast: barkCast, text, tag }])
    if (stage?.isOnStage(barkCast)) setNoticed({ kind: "shimmer", at: noticedSpot(stage, barkCast, barkHere.at, castOf), seconds: NOTICED_SECONDS })
  }, [barkKey, barkCast])
  const endBark = useCallback((key: string) => setBarks((was) => was.filter((b) => b.key !== key)), [])
  // Earlier turns' beats in the encounter currently on screen, so conversational facing stays deterministic across rounds.
  const earlierBeats = useMemo(() => {
    if (!shown || !save) return [] as StoryBeat[]
    const cutoff = turn?.order ?? shown.order ?? 0
    return save.turns
      .filter((t) => t.encounterId === shown.encounterId && (t.order ?? 0) < cutoff)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      .flatMap((t) => t.story)
  }, [save?.turns, shown?.encounterId, shown?.order, turn?.order])
  // Sync all stage choreography (entrances, exits, hero falls, weapons/props/FX, strolls, engine walks, facing, camera) in one pass.
  // Wait for SYNC_STORY to catch up when new paragraphs or a new turn arrive, so stale `reading` / `paragraph` state
  // never moves cast to post-beat spots on the frame before reading starts and then walks them backward while waiting on
  // narration.
  useEffect(() => {
    if (!stage || stageRef.current !== stage || !choreographerRef.current || !taken) return
    choreographerRef.current.sync({
      turnId: turn?._id,
      shown,
      isSameTurnAsShown: shown === turn,
      priorCharacters: prior?.characters,
      priorDrift: prior?.encounterId === shown?.encounterId ? prior?.drift : undefined,
      reading,
      paragraph,
      started,
      heard,
      holding,
      actorId: cameraActor?.id,
      actorCastId: cameraActor ? castIdFor(stage.cast, cameraActor) : undefined,
      ringedCastId: ringed ?? null,
      openingAt,
      heroes: heroCastIds,
      text,
      paragraphs,
      earlierBeats,
      sentenceAt: sentenceOf,
      beatsView: followOverride && followedCastId ? { subject: followedCastId } : (beats[paragraph]?.view ?? null),
      lead: followOverride ? undefined : lead,
      plan: followOverride ? null : (plans[paragraph] ?? null),
      spots,
      cues,
      arriving,
      exits,
      departing,
      walks,
      staged,
      sounded,
      readied,
      guarding,
      inHand,
      castOf,
      focus: focusShot,
    })
  }, [
    cameraActor,
    followOverride,
    followedCastId,
    focusShot,
    stage,
    stageRef,
    turn,
    shown,
    prior?.characters,
    reading,
    paragraph,
    started,
    heard,
    holding,
    actor,
    ringed,
    openingAt,
    heroCastIds,
    text,
    paragraphs,
    earlierBeats,
    beats,
    lead,
    planKey,
    spots,
    cues,
    arriving,
    exits,
    departing,
    walks,
    staged,
    sounded,
    readied,
    guarding,
    inHand,
    castOf,
    replaySeq,
    taken,
  ])
  // Start after the choreographer has cleared the previous paragraph. Saves
  // and sentence changes during this paragraph must not restart the treatment.
  const treatment = useRef({ mends, castOf })
  treatment.current = { mends, castOf }
  useEffect(() => {
    if (!stage || !taken || !mendKey) return
    const { mends: group, castOf: locate } = treatment.current
    const first = group[0]
    const rescue = first.kind === "rescue" && first.binds
    const fromZero = group.some(m => m.from === 0)
    const actors = group.map(m => locate(m.target))
    const impact = stage.motion ? contact(first) : 0
    const start = rescue && stage.motion ? 2 : 0
    const wraps = first.binds ? [0.12, 0.38, 0.64, 0.94].map(f => start + f * (impact - start)) : []
    const filter = stage.canvas.style.filter
    let strips = 0, beats = 0, step = -1
    if (first.binds) prepareLinen()
    setPulse({ key: mendKey, elapsed: -1, wraps: 0 })
    const stop = stage.mend(!!rescue && choreographerRef.current?.camera.phase !== "manual", time => {
      const since = time - impact
      const next = since < 0 ? -1 : Math.min((first.gains?.length ?? 1) - 1, Math.floor(since / 0.55))
      if (fromZero && stage.motion && since < 0 && time >= 1.22 * beats) {
        mendSound("heart")
        beats++
      }
      if (fromZero && stage.motion && since < 1.6) {
        const dim = 1 - Math.min(first.to === 0 ? 0.5 : 1, Math.max(0, since / 1.4))
        if (edge.current) edge.current.style.opacity = String(dim * (0.83 + 0.15 * Math.cos(time * 5.15)))
        stage.canvas.style.filter = dim ? `saturate(${1 - dim * 0.64})` : filter
      }
      let wrap = strips
      while (wrap < wraps.length && time >= wraps[wrap]) wrap++
      if (strips !== wrap || next !== step) {
        if (wrap > strips && stage.motion) mendSound(wrap - 1)
        if (step < 0 && next >= 0) {
          if (fromZero && group.some(m => m.from === 0 && m.to > 0)) mendSound("breath")
          if (healingGlow(first, 0)) mendSound("hum")
        }
        strips = wrap
        step = next
        setPulse({ key: mendKey, elapsed: since, wraps: Math.min(wrap, 3) })
      }
      if (since < 3.5) group.forEach((m, i) => {
        const id = actors[i]
        const power = healingGlow(m, since)
        if (id && power > 0) stage.healingLight(id, power, m.kind === "potion")
      })
    })
    return () => {
      stop()
      stage.canvas.style.filter = filter
    }
  }, [mendKey, stage, taken])
  // A short cast sentence can finish before the camera settles and the rings dissolve.
  const divination = stage?.motion && staged.get(paragraph)?.some(({ beat }) => beat.effect?.kind === "sense" || beat.effect?.kind === "inspect")
  const minCastMs = divination ? (voiced.status === "done" ? 2200 : 3750) : 0
  const minMendMs = mendKey && stage?.motion && voiced.status !== "done"
    ? contact(mends[0]) * 1000 + 1850 + 550 * ((mends[0].gains?.length ?? 1) - 1)
    : 0
  // A hero who rests alone has one paragraph for the whole night.
  const minRestMs = restMorning && restNow && restNow.from === restNow.to && stage?.motion ? REST_PASSES[restNow.kind] * 1000 : 0
  const { wpm, afterVoiceMs } = STORY_SPEEDS[speed]
  const continueMs = busy || !text.length || speaking || prowling || stageBlocked
    ? undefined
    : Math.max(minCastMs, minMendMs, minRestMs, roll ? 5000 : voiced.status === "done" ? afterVoiceMs : Math.round(readingSeconds(text[paragraph] ?? "", wpm) * 1000))
  useEffect(() => {
    onStage?.({
      waiting: Boolean(scene && !storyFallback && !stage && !stageError),
      progress: files.ready ? null : files.progress,
      error: storyFallback ? null : (stageError ?? null),
    })
  }, [onStage, scene, storyFallback, stage, stageError, files.ready, files.progress])
  useEffect(() => {
    if (!stageError) return
    recordDiagnostic({
      source: "stage.build",
      message: stageError,
      encounterId: shown?.encounterId,
      turnOrder: shown?.order,
      graphicsTier: stage?.tier,
      recoverable: true,
    })
  }, [stageError, shown?.encounterId, shown?.order, stage?.tier])

  const heldActorId = held?.actor.id
  const heldFrom = held?.fromBeatCount
  useEffect(() => {
    // The roll on the card, not one they made earlier in the turn.
    const since = new Set<StoryBeat>(heldFrom === undefined ? [] : toldBeats.slice(heldFrom))
    const rollBeatIndex = paragraphs.findIndex((p) => p.roll?.character === heldActorId && since.has(p.beats[0]))
    dispatch({
      type: "SYNC_STORY",
      adventureId: save?.adventure._id ?? null,
      turnId: turn?._id ?? null,
      paragraphs: text,
      isPast: Boolean(past),
      rollBeatIndex,
      relevant,
    })
  }, [save?.adventure._id, turn?._id, text, paragraphs, toldBeats, past, heldActorId, heldFrom, relevant])
  useEffect(() => {
    onEncounterChange?.(shown?.encounterId)
  }, [onEncounterChange, shown?.encounterId])
  // Replay from the Start: runs after SYNC_STORY so an initial watchFromStart (e.g. read-only replay) is not overwritten.
  const watchedFrom = useRef(0)
  useEffect(() => {
    const want = props.watchFromStart ?? 0
    if (want === 0) {
      watchedFrom.current = 0
      return
    }
    if (want === watchedFrom.current || props.overlay || !live || !rounds.length) return
    watchedFrom.current = want
    if (rounds[0]._id === live._id) replay(false)
    else goTo(rounds[0], "start", false)
  })
  // A reply being written is kept while a past round is read.
  const [replyTarget, setReplyTarget] = useState<CardTarget | null>(null)
  const [hoveredTarget, setHoveredTarget] = useState<PickedTarget | null>(null)
  // Moving by pointing at the floor (./step-layer): the hero the camera is raised over, the one a leap is being picked
  // for, and the one going quietly.
  const [raisedFor, setRaisedFor] = useState<string | null>(null)
  const [jumpFor, setJumpFor] = useState<string | null>(null)
  const [sneakFor, setSneakFor] = useState<string | null>(null)
  const [stepping, setStepping] = useState(false)
  const stepPointer = useRef<StepPointer | null>(null)
  const [altHeld, setAltHeld] = useState(false)
  const [revealPinned, setRevealPinned] = useState(false)
  // A focus moment still drawing the hero in starts their reply aimed at it (@d20/gm-core/sheet/focus).
  const liveFocus = live?.focus
  const liveActor = live ? actorOf(live) : undefined
  const liveApart = !!liveActor && !!turn && isApart(liveActor, turn.characters)
  const focusTarget = liveFocus && liveFocus.kind !== "way" && liveActor && !liveFocus.pulled.includes(liveActor.id) ? liveFocus : undefined
  // A new round or another hero of theirs clears the box. Another player's beat never does: their draft stays. Nor does
  // reading a past round, whose hero is not the one writing (./stage-play-state).
  const draftKey = replyKey({ live, past }, actorOf)
  useEffect(() => {
    setDraft("")
  }, [draftKey])
  useEffect(() => {
    setReplyTarget(focusTarget ? { id: focusTarget.id, kind: focusTarget.kind as CardTarget["kind"], label: focusTarget.label } : null)
  }, [draftKey, focusTarget?.id])
  // Resolve the turn's authored hotspots against the set's marks so coordinates stay owned by the set.
  const covered = speechScene && !!scenery?.cue && !pastCue
  const stageHotspots = useMemo<Array<StageHotspot & { prompt: string }>>(() => {
    if (!turn?.hotspots?.length || !scene || liveApart) return []
    return turn.hotspots.flatMap((h) => {
      if (covered && h.id === "cage") return []
      const mark = scene.set.marks[h.id]
      const at = h.at && h.at.length >= 2 ? ([h.at[0], h.at[1]] as [number, number]) : mark ? ([mark.at[0], mark.at[1]] as [number, number]) : null
      if (!at) return []
      return [{ id: h.id, kind: h.kind, label: h.label, prompt: h.prompt, at, ...(h.radius ? { radius: h.radius } : {}), ...(h.height ? { height: h.height } : {}) }]
    })
  }, [turn?.hotspots, scene, covered, liveApart])
  useEffect(() => {
    if (!stage) return
    stage.setHotspots(stageHotspots)
    return () => {
      stage.setHotspots([])
      stage.setHovered(null)
    }
  }, [stage, stageHotspots])
  useEffect(() => {
    stage?.setHovered(hoveredTarget)
  }, [stage, hoveredTarget])
  // Floating labels for hover and Alt/HUD reveal: authored hotspots plus living NPCs on stage.
  const stageLabels = useMemo<StageLabelItem[]>(() => {
    if (!stage || !turn) return []
    const items: StageLabelItem[] = stageHotspots.map((h) => ({
      key: `hotspot:${h.id}`,
      id: h.id,
      kind: h.kind,
      label: h.label,
      prompt: h.prompt,
      anchor: () => stage.projectHotspot(h.id),
    }))
    for (const h of extras) {
      items.push({ key: `cast:${h.id}`, id: h.id, kind: "npc", label: h.label, prompt: h.prompt, anchor: () => stage.project(h.id) })
    }
    for (const c of turn.characters) {
      if (c.type !== "npc" || isDead(c) || hasFled(c)) continue
      const sid = castIdFor(stage.cast, c)
      if (!sid || (covered && sid === "forest-drake") || (cellar && !staffHere && cellarStaff.includes(sid))) continue
      items.push({
        key: `cast:${sid}`,
        id: c.id,
        kind: "npc",
        label: c.name,
        prompt: `Speak with ${c.name}`,
        anchor: () => stage.project(sid),
      })
    }
    return items
  }, [stage, turn, stageHotspots, extras, covered, cellar, staffHere])
  useEffect(() => {
    setRevealPinned(false)
  }, [shown?.encounterId])
  const toggleInspect = useCallback(() => {
    const next = !revealPinned
    setRevealPinned(next)
    if (!next || !stage) return
    const npcCastIds = stageLabels.filter((l) => l.kind === "npc" && l.key.startsWith("cast:")).map((l) => l.key.slice(5))
    const preferSwitch = choreographerRef.current?.camera.phase === "actor"
    const viewId = stage.inspectShot(npcCastIds, preferSwitch)
    if (viewId) choreographerRef.current?.selectShot(viewId)
  }, [revealPinned, stage, stageLabels])
  // Shows one character's sheet, or examines them. One takes the other's place.
  const openSheet = useCallback((id: string) => {
    setExamineId(null)
    setCardId(id)
  }, [])
  const examine = useCallback((id: string) => {
    setCardId(null)
    setExamineId(id)
  }, [])
  // A click frames a character, and a click on one already framed examines them. `sheet` opens their card instead,
  // for a hero picked from the party row.
  const focus = useCallback(
    (id: string, sheet = false) => {
      const characters = turnRef.current?.characters
      const character = characters?.find((c) => c.id === id) ?? characters?.find((c) => stage && castIdFor(stage.cast, c) === id)
      if (!character) return
      const sid = stage && castIdFor(stage.cast, character)
      if (choreographerRef.current?.focusCharacter(id, sid)) return
      if (sheet) openSheet(character.id)
      else examine(character.id)
    },
    [stage, openSheet, examine]
  )
  // In exploration Open Spotlight, clicking another controlled hero's portrait on the card hands them the spotlight
  // and frames them; clicking the already-selected hero focuses/opens their sheet as usual.
  const pickParty = useCallback(
    (id: string) => {
      // Not while one of this player's heroes is mid-roll. Another player's roll holds no one up.
      const myRoll = turn?.characters.some((c) => isHumanPc(c) && props.controls(c) && slotOf(c).phase === "awaiting_roll")
      if (turn && isOpenSpotlight(turn, spotlight) && !myRoll) {
        const candidate = pendingHumanPcs(turn).find((c) => c.id === id && props.controls(c))
        if (candidate && candidate.id !== actor?.id) {
          setPickedHeroId(candidate.id)
          focus(id, true)
          return
        }
      }
      focus(id, true)
    },
    [turn, spotlight, props.controls, actor?.id, focus]
  )
  // Observing hosts click any hero portrait to follow their camera (click again to return to automatic camera).
  const pickObserverHero = useCallback(
    (id: string) => {
      if (!props.observing) return focus(id)
      const target = turnRef.current?.characters.find((c) => c.id === id)
      if (!target || target.type !== "pc") return focus(id)
      if (followedHeroId === id) {
        setFollowedHeroId(null)
        return
      }
      setFollowedHeroId(id)
      const sid = stage && castIdFor(stage.cast, target)
      choreographerRef.current?.focusCharacter(id, sid)
    },
    [props.observing, followedHeroId, stage, focus]
  )
  const startListen = useCallback(
    (heroId: string) => {
      if (!perHero || combatMode || props.observing) return
      if (activeListeningTo === heroId) {
        setListeningTo(null)
        return
      }
      setListeningTo(heroId)
      const sid = castOf(heroId)
      choreographerRef.current?.focusCharacter(heroId, sid)
    },
    [perHero, combatMode, props.observing, activeListeningTo, castOf]
  )
  const returnFromListen = useCallback(() => {
    setListeningTo(null)
    const own = turnRef.current?.characters.find((c) => isHumanPc(c) && props.controls(c))
    if (own) choreographerRef.current?.focusCharacter(own.id, castOf(own.id))
  }, [props.controls, castOf])
  const stepInFromListen = useCallback(() => {
    const npcTarget = listeningTarget
    setListeningTo(null)
    if (npcTarget) {
      setReplyTarget(npcTarget)
      choreographerRef.current?.focusCharacter(npcTarget.id, castOf(npcTarget.id))
    }
  }, [listeningTarget, castOf])
  const listenableMap = useMemo<Record<string, CardListenable> | undefined>(() => {
    if (!listenables.length) return undefined
    return Object.fromEntries(listenables.map((h) => [h.heroId, { label: h.target?.label, listening: activeListeningTo === h.heroId }]))
  }, [listenables, activeListeningTo])
  const myHeroDisplay = useMemo(
    () => (turn?.characters ?? []).find((c) => isHumanPc(c) && props.controls(c)),
    [turn?.characters, props.controls]
  )
  const canStepIn = Boolean(
    turn &&
      !past &&
      !ended &&
      pendingHumanPcs(turn).some((c) => props.controls(c))
  )
  const listeningVotes = useMemo(
    () => (activeListeningTo ? (props.votes ?? []).filter((v) => v.speakerId === activeListeningTo) : []),
    [activeListeningTo, props.votes]
  )
  const myListeningVote = useMemo(
    () => (props.viewerUserId ? listeningVotes.find((v) => v.voterUserId === props.viewerUserId) : undefined),
    [listeningVotes, props.viewerUserId]
  )
  const listeningSuggestions = activeListeningTo ? (props.publicSuggestions?.[activeListeningTo] ?? []) : []

  // Interactive check shared by pointer clicks and revealed hotspot label buttons.
  const canClickToActRef = useRef(false)
  // With a spell aimed in a fight, a click on someone aims it at them. True when it did.
  const aimAtRef = useRef<(characterId: string) => boolean>(() => false)
  // A click takes up the walk drawn to what was hovered, until something else is.
  const [walkTaken, setWalkTaken] = useState(false)
  useEffect(() => setWalkTaken(false), [hoveredTarget])
  const applyStageClick = useCallback(
    (picked: PickedTarget) => {
      setWalkTaken(true)
      const extra = picked.kind === "cast" && extras.find((h) => h.id === picked.id)
      if (picked.kind === "hotspot" || extra) {
        const spot = extra || stageHotspots.find((h) => h.id === picked.id)
        if (!spot) return
        if (extra) choreographerRef.current?.focusCharacter(extra.id, extra.id)
        else {
          const viewId = stage?.shotForHotspot(spot.id)
          if (viewId) choreographerRef.current?.selectShot(viewId)
        }
        if (canClickToActRef.current) {
          setReplyTarget({ id: spot.id, kind: spot.kind, label: spot.label })
          setDraft(spot.prompt)
        }
        return
      }
      const characters = turnRef.current?.characters
      const character = characters?.find((c) => c.id === picked.id) ?? characters?.find((c) => stage && castIdFor(stage.cast, c) === picked.id)
      if (character && character.type === "npc" && !isDead(character) && !hasFled(character) && canClickToActRef.current) {
        if (aimAtRef.current(character.id)) return
        setReplyTarget({ id: character.id, kind: "npc", label: character.name })
        setDraft(`Speak with ${character.name}`)
        const sid = stage && castIdFor(stage.cast, character)
        choreographerRef.current?.focusCharacter(character.id, sid)
        return
      }
      focus(picked.id)
    },
    [stage, stageHotspots, extras, focus]
  )
  useEffect(() => {
    const el = containerRef.current
    if (!stage || !el) return
    let down = [0, 0]
    let hoverKey = ""
    let hoverRaf = 0
    let lastX = 0
    let lastY = 0
    const pd = (e: PointerEvent) => {
      down = [e.clientX, e.clientY]
    }
    const pm = (e: PointerEvent) => {
      if (e.buttons) return
      lastX = e.clientX
      lastY = e.clientY
      if (hoverRaf) return
      hoverRaf = requestAnimationFrame(() => {
        hoverRaf = 0
        const r = el.getBoundingClientRect()
        // With nobody and nothing under the pointer it is the floor, and a leap being picked goes to the floor alone.
        const steps = stepPointer.current
        const hit = steps?.picking ? null : stage.pickTarget(lastX - r.left, lastY - r.top)
        if (hit) steps?.leave()
        else steps?.hover(lastX - r.left, lastY - r.top)
        const nextKey = hit ? `${hit.kind}:${hit.id}` : ""
        if (nextKey === hoverKey) return
        hoverKey = nextKey
        el.style.cursor = hit ? "pointer" : ""
        setHoveredTarget(hit)
      })
    }
    const pl = () => {
      if (hoverRaf) {
        cancelAnimationFrame(hoverRaf)
        hoverRaf = 0
      }
      stepPointer.current?.leave()
      if (!hoverKey) return
      hoverKey = ""
      el.style.cursor = ""
      setHoveredTarget(null)
    }
    const pu = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return
      const r = el.getBoundingClientRect()
      const steps = stepPointer.current
      const hit = steps?.picking ? null : stage.pickTarget(e.clientX - r.left, e.clientY - r.top)
      if (hit) applyStageClick(hit)
      else if (!e.button) steps?.press(e.clientX - r.left, e.clientY - r.top, e.pointerType === "touch")
    }
    el.addEventListener("pointerdown", pd)
    el.addEventListener("pointermove", pm)
    el.addEventListener("pointerleave", pl)
    el.addEventListener("pointerup", pu)
    return () => {
      if (hoverRaf) cancelAnimationFrame(hoverRaf)
      el.style.cursor = ""
      setHoveredTarget(null)
      el.removeEventListener("pointerdown", pd)
      el.removeEventListener("pointermove", pm)
      el.removeEventListener("pointerleave", pl)
      el.removeEventListener("pointerup", pu)
    }
  }, [stage, applyStageClick])
  // Hold Alt to reveal all clickable stage labels (classic CRPG pattern); blur clears it safely.
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === "Alt" && !overlay.current) setAltHeld(true)
    }
    const up = (e: KeyboardEvent) => {
      if (e.key === "Alt") setAltHeld(false)
    }
    const blur = () => setAltHeld(false)
    addEventListener("keydown", down)
    addEventListener("keyup", up)
    addEventListener("blur", blur)
    return () => {
      removeEventListener("keydown", down)
      removeEventListener("keyup", up)
      removeEventListener("blur", blur)
    }
  }, [])
  // ── The Tactics Lens of a fight (./tactics-layer) ──
  // What the hero to act knows of the fight, read from the rules for whoever `examiner` is, as the story has told
  // everyone so far. Only in a live fight on the stage: a past round read again has none.
  const fightLive = Boolean(stage && combatMode && !past && !ended && examiner)
  const characterOfCast = (castId: string) => toldCharacters.find((c) => c.id === castId || castOf(c.id) === castId)?.id
  const hoveredCharacter = fightLive && hoveredTarget?.kind === "cast" ? (characterOfCast(hoveredTarget.id) ?? null) : null
  const lensAsked = altHeld || revealPinned
  const tactics = useTactics(toldCharacters as unknown as readonly Aware[], fightLive ? examiner?.id : null, floor, {
    on: fightLive,
    // The floor's slower sums wait for the lens: a pointer passing over someone asks for none of them.
    walks: lensAsked || (replyTarget?.kind === "npc" && toldCharacters.some((c) => c.id === replyTarget.id)),
  })
  const tacticsChosen = tactics && replyTarget?.kind === "npc" ? (tactics.targets.find((t) => t.id === replyTarget.id)?.id ?? null) : null
  const tacticsFocus = tactics && hoveredCharacter ? (tactics.targets.find((t) => t.id === hoveredCharacter)?.id ?? null) : null
  // An area spell aimed on the floor plan, over whoever is looked at now: the ground it takes and who is in it.
  const aimKnown = tactics ? toldCharacters.filter((c) => c.id === examiner?.id || tactics.targets.some((t) => t.id === c.id)) : []
  const aimOver = tacticsFocus ? toldCharacters.find((c) => c.id === tacticsFocus && c.type === "npc")?.position : undefined
  const spellAim = useSpellAim({ target: tactics ? replyTarget : null, heroId: examiner?.id, known: aimKnown as unknown as readonly SpellAimCreature[], floor, over: aimOver })
  // The words the aim put in the reply box, so aiming again rewrites them and never what the player wrote.
  const aimText = useRef("")
  aimAtRef.current = (id) => {
    const at = spellAim && toldCharacters.find((c) => c.id === id)?.position
    if (!spellAim || !at) return false
    const aimed = spellAim.aimedAt(at)
    if (aimed) {
      const wrote = aimText.current
      setReplyTarget(aimed.target)
      setDraft((prev) => (!prev.trim() || prev === wrote ? aimed.text : prev))
      aimText.current = aimed.text
    }
    return true
  }
  const hiddenIds = new Set(toldCharacters.filter(isHidden).map((c) => c.id))
  // The lens is up while it is asked for, and while someone in the fight is chosen.
  const lensUp = Boolean(tactics) && (lensAsked || Boolean(tacticsChosen))
  // Whose turn the strip tells of: the hero to act, where this player plays them.
  const tacticsTurn = tactics && actor && examiner?.id === actor.id ? tactics.turn : null
  const tacticsMarked = tactics?.targets.find((t) => t.marks.some((m) => m.mine))
  const lookAt = useCallback((id: string | null) => setHoveredTarget(id ? { kind: "cast", id: castOf(id) ?? id } : null), [castOf])
  const chooseInFight = useCallback(
    (id: string) => {
      // Chosen again, they are let go.
      if (replyTarget?.id === id) setReplyTarget(null)
      else applyStageClick({ kind: "cast", id })
    },
    [replyTarget?.id, applyStageClick]
  )
  const shortcutsRef = useRef<{
    hidden: boolean
    hasMap: boolean
    hasPack: boolean
    reading: boolean
    paused: boolean
    canContinueRoll: boolean
    advance: () => void
    stepBack: () => void
    stepNext: () => void
    leaveRoll: () => void
    fight: boolean
    toggleTactics: () => void
    dropTarget: () => void
    /** Leaves off picking a leap, then the view from above. False when neither is on. */
    lower: () => boolean
    canStep: boolean
    toggleMove: () => void
    toggleJump: () => void
    toggleSneak: () => void
  }>({
    hidden: false,
    hasMap: false,
    hasPack: false,
    reading: false,
    paused: false,
    canContinueRoll: false,
    advance: () => {},
    stepBack: () => {},
    stepNext: () => {},
    leaveRoll: () => {},
    fight: false,
    toggleTactics: () => {},
    dropTarget: () => {},
    lower: () => false,
    canStep: false,
    toggleMove: () => {},
    toggleJump: () => {},
    toggleSneak: () => {},
  })
  useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      if (target.matches?.("input,textarea,select,[contenteditable]")) return
      // Over the stage, a screen or dialog keeps the keys to itself.
      if (overlay.current || target.closest?.('[role="dialog"],[role="alertdialog"]') || document.querySelector('[aria-modal="true"]')) return
      const cur = shortcutsRef.current
      const shots = Object.keys(stage?.shots ?? {})
      const action = resolveStageShortcut({
        key: e.key,
        metaKey: e.metaKey,
        ctrlKey: e.ctrlKey,
        altKey: e.altKey,
        defaultPrevented: e.defaultPrevented,
        onButton: Boolean(target.closest?.('button,a,[role="button"]')),
        open: openRef.current,
        hidden: cur.hidden,
        hasMap: cur.hasMap,
        hasPack: cur.hasPack,
        reading: cur.reading,
        paused: cur.paused,
        canContinueRoll: cur.canContinueRoll,
        shotCount: shots.length,
        fight: cur.fight,
        canStep: cur.canStep,
      })
      if (!action) return
      switch (action.kind) {
        case "escape":
          if (cur.hidden) {
            setHidden(false)
            return
          }
          if (!openRef.current && cur.lower()) return
          setOpen(null)
          setCardId(null)
          setExamineId(null)
          setRevealPinned(false)
          cur.dropTarget()
          if (!openRef.current) onEscape?.()
          return
        case "toggle-hidden":
          setHidden((h) => !h)
          return
        case "toggle-panel":
          if (action.panel === "pack") {
            setCardId(null)
            setExamineId(null)
          }
          setOpen((prev) => (prev === action.panel ? null : action.panel))
          return
        case "shot": {
          const view = shots[action.index]
          if (view) choreographerRef.current?.selectShot(view)
          setRaisedFor(null)
          return
        }
        case "advance":
          e.preventDefault()
          cur.advance()
          return
        case "toggle-pause":
          e.preventDefault()
          dispatch({ type: "SET_PAUSED", paused: !cur.paused })
          return
        case "step-back":
          e.preventDefault()
          cur.stepBack()
          return
        case "step-next":
          e.preventDefault()
          cur.stepNext()
          return
        case "leave-roll":
          e.preventDefault()
          cur.leaveRoll()
          return
        case "toggle-tactics":
          cur.toggleTactics()
          return
        case "toggle-move":
          cur.toggleMove()
          return
        case "toggle-jump":
          cur.toggleJump()
          return
        case "toggle-sneak":
          cur.toggleSneak()
          return
      }
    }
    addEventListener("keydown", fn)
    return () => removeEventListener("keydown", fn)
  }, [stage, onEscape])
  useEffect(() => {
    if (!stage) return
    stage.setCameraKeys({
      enabled: () =>
        !overlay.current &&
        !openRef.current &&
        !document.querySelector('[role="dialog"],[role="alertdialog"],[aria-modal="true"]'),
      horizontalArrows: () => !shortcutsRef.current.reading,
    })
    return () => stage.setCameraKeys(null)
  }, [stage])
  // The action dock spans the stage. Keep labels and summon controls above its measured edge.
  const smallOrder = useMedia("(max-height: 840px)")
  const [dockHeight, setDockHeight] = useState(0)
  const onTop = useCallback(
    (px: number, rect?: DOMRect, docked?: boolean) => {
      setDockHeight(docked ? Math.ceil(px) : 0)
      // Frame the cast between the turn order and the editor. On short screens
      // leave at least half of the remaining picture for the actors.
      if (docked) stage?.setInsets({ top: Math.min(smallOrder ? 116 : 172, (innerHeight - px) / 2), bottom: px })
      else if (px > innerHeight * 0.45 && rect && rect.left > innerWidth * 0.22) stage?.setInsets({ right: innerWidth - rect.left + 12, bottom: 0 })
      else stage?.setInsets({ bottom: px > 0 ? px + 12 : 0 })
    },
    [stage, smallOrder]
  )
  const roster = partyMenu(turn?.characters ?? [], save?.adventure.worldState)
  const soloOpen = Boolean(roster.solo && cardId === roster.solo.id)
  const members = roster.members.map((c) => {
    const standing = standingOf(c, sheets[c.id])
    const role = `${c.race} ${c.archetype}${c.type === "npc" || c.controlledBy === "ai" ? " · AI" : ""}`
    return { id: c.id, type: c.type, name: c.name, level: c.sheet?.level, role, portrait: portrait(c), standing }
  })
  // The action card only switches between heroes with seats.
  const party = members.filter((c) => c.type === "pc")
  // A hero the player plays down to a quarter of their hit points, or down, reddens the picture's edges.
  const danger = toldCharacters.some((c) => c.type === "pc" && c.controlledBy !== "ai" && props.controls(c) && !isDead(c) && (isDown(c) || (c.healthPercent ?? 100) <= 25))
  // Heroes the AI plays take their turns like NPCs, through Continue.
  const aiActor = actor?.type === "pc" && actor.controlledBy === "ai"
  const cardActor = aiActor || !actor || past || !props.controls(actor) ? null : (party.find((c) => c.id === actor.id) ?? null)
  const speakerVotes = useMemo<CardVote[] | undefined>(() => {
    if (!cardActor || !props.votes?.length || !turn) return undefined
    const matching = props.votes.filter((v) => v.speakerId === cardActor.id)
    if (!matching.length) return undefined
    return matching.map((v) => {
      const voter = turn.characters.find((c) => c.id === v.voterHeroId)
      return {
        voterHeroId: v.voterHeroId,
        voterName: voter?.name ?? v.voterHeroId,
        voterPortrait: voter ? portrait(voter) : undefined,
        ...(v.stance ? { stance: v.stance, stanceLabel: VOTE_STANCE_LABELS[v.stance] } : {}),
        ...(v.nudge ? { nudge: v.nudge } : {}),
        ...(v.suggestionIndex !== undefined ? { suggestionIndex: v.suggestionIndex } : {}),
        ...(v.suggestionLabel ? { suggestionLabel: v.suggestionLabel } : {}),
      }
    })
  }, [cardActor, props.votes, turn])
  const rr = actor?.rollRequired
  // The levels owed to each hero this player plays, taken once a fight is over.
  const owed = props.onLevel && latest && !inFight(latest) ? latest.characters.filter((c) => c.type === "pc" && c.controlledBy !== "ai" && props.controls(c) && levelOwed(c)) : []
  const epilogues = useMemo(
    () =>
      ended && save && latest
        ? heroEpiloguesOf({
            planId: save.adventure.planId,
            adventureTitle: save.adventure.title,
            endingEncounterId: latest.encounterId,
            endingTitle: latest.title,
            characters: latest.characters,
            turns: save.turns,
            worldState: save.adventure.worldState,
          })
        : [],
    [ended, save, latest]
  )
  const levelHero = owed.find((c) => c.id === levelling)
  const respecHero =
    props.onRespec && latest && !inFight(latest) && respecHeroId
      ? latest.characters.find((c) => c.id === respecHeroId && c.type === "pc" && c.sheet && props.controls(c))
      : undefined
  // Unprompted party banter: fires once per eligible exploration arrival behind the intro narration so companions
  // naturally trade remarks before the player takes their turn, and refreshes suggestions afterward.
  const banterRef = useRef(props.onBanter)
  banterRef.current = props.onBanter
  const banteredTurns = useRef(new Set<string>())
  const [banterInFlight, setBanterInFlight] = useState<string | null>(null)
  const banterEligibleTurnId = useMemo(() => {
    if (!props.onBanter || past || ended || props.overlay || !latest || latest !== turn) return null
    if (banteredTurns.current.has(latest._id)) return null
    const planned = planPartyBanter({ turn: latest, worldState: save?.adventure.worldState })
    return planned ? latest._id : null
  }, [props.onBanter, past, ended, props.overlay, latest, turn, save?.adventure.worldState])
  useEffect(() => {
    if (!banterEligibleTurnId || !banterRef.current || banteredTurns.current.has(banterEligibleTurnId)) return
    banteredTurns.current.add(banterEligibleTurnId)
    setBanterInFlight(banterEligibleTurnId)
    void Promise.resolve(banterRef.current(banterEligibleTurnId))
      .catch(() => {})
      .finally(() => {
        setBanterInFlight((cur) => (cur === banterEligibleTurnId ? null : cur))
      })
  }, [banterEligibleTurnId])

  // Prefetch while the narration plays. A new GM gets a fresh cache, even when switching back to a previous model.
  const suggestRef = useRef(props.onSuggest)
  suggestRef.current = props.onSuggest
  const gm = props.suggestionGm
  const asked = useMemo(() => new Map<string, Promise<SuggestionResult>>(), [save?.adventure._id, gm?.key])
  const [offered, setOffered] = useState<{ key: string; cache: typeof asked; result: SuggestionResult } | null>(null)
  const [retry, setRetry] = useState(0)
  const holdTurn = turn?._id
  const holdActor = cardActor?.id
  const banterCount = turn?.story.filter((b) => b.by.step === "banter").length ?? 0
  const banterWaiting = Boolean(holdTurn && (banterInFlight === holdTurn || banterEligibleTurnId === holdTurn))
  // A way on offered to the hero, until the player asks to reply in their own words or has begun to. In a headset the
  // reply card stays as it was.
  const [ownWords, setOwnWords] = useState<string | null>(null)
  const wayKey = `${holdTurn}:${holdActor}`
  const wayOffer = holdActor && turn === latest && !inVR && !props.observing && ownWords !== wayKey && !replyTarget && !draft.trim() ? props.wayOffers?.[holdActor] : undefined
  const holdKey = !wayOffer && props.onSuggest && holdTurn && holdActor && !rr && !ended && !props.overlay && !banterWaiting ? `${holdTurn}:${holdActor}:${banterCount}` : null
  useEffect(() => {
    if (!holdKey || !holdTurn || !holdActor) return
    let live = true
    let request = asked.get(holdKey)
    if (!request) {
      const ask = suggestRef.current!
      request = requestSuggestions(() => ask(holdTurn, holdActor))
      asked.set(holdKey, request)
    }
    void request.then((result) => live && setOffered({ key: holdKey, cache: asked, result }))
    return () => {
      live = false
    }
  }, [holdKey, holdTurn, holdActor, asked, retry])
  // The hero's spells with no one here to work on (Speak with Animals before an Owlbear), so a reply that names one asks
  // first. The rules are loaded only when a hero's turn comes up.
  const [unworkable, setUnworkable] = useState<{ key: string; list: UnworkableSpell[] } | null>(null)
  const holdCharacters = turn?.characters
  useEffect(() => {
    const hero = holdCharacters?.find((c) => c.id === holdActor)
    if (!holdTurn || !hero?.sheet || !holdCharacters) return
    let live = true
    const key = `${holdTurn}:${hero.id}`
    void import("@d20/gm-core/sheet/creature-gated-spells").then(({ spellsWithNoOneToWorkOn }) => {
      if (live) setUnworkable({ key, list: spellsWithNoOneToWorkOn(hero, holdCharacters.filter((c) => !c.dead && !c.fled)) })
    })
    return () => {
      live = false
    }
  }, [holdTurn, holdActor, holdCharacters])
  // A new round can start without words. Look back into the same encounter, using
  // that round's own cast and visibility, never the next round being written.
  const recent = useMemo(() => {
    if (!holdActor || !turn || reading) return []
    const limit = 16
    let lines = recentStory(paragraphs, relevant, closing)
    if (roundBefore && roundBefore.encounterId === turn.encounterId && lines.length < limit) {
      const prior = story(roundBefore)
      const mine = new Set(roundBefore.characters.filter((c) => isHumanPc(c) && props.controls(c)).map((c) => c.id))
      const scoped = perHeroView(isOpenSpotlight(roundBefore, spotlight), mine, roundBefore.characters.filter(isHumanPc).map((c) => c.id))
      const mask = scoped ? prior.map((p) => isRelevantParagraph(p.beats, mine, inCombat(roundBefore))) : undefined
      const previousScene = save?.turns.some((t) => t.order === (roundBefore.order ?? 0) - 1 && t.encounterId !== roundBefore.encounterId)
      const start = previousScene ? prior.findIndex((p) => p.beats[0].by.step !== "round") : 0
      if (start >= 0) lines = [...recentStory(prior, mask, start), ...lines]
    }
    return lines.slice(-limit).map(({ text, speaker }) => {
      const c = speaker && (turn.characters.find((c) => c.id === speaker) ?? roundBefore?.characters.find((c) => c.id === speaker))
      return { text, speaker: c ? { name: c.name, portrait: portraitFor(scene, c, figures, painted) } : undefined }
    })
  }, [holdActor, turn, reading, paragraphs, relevant, closing, roundBefore, save?.turns, props.controls, spotlight, scene, figures, painted])
  // The engine's answer to the roll on the card, once it is in: the roll beat after the story the roll was made on.
  const heldTurn = held ? save?.turns.find((t) => t._id === held.turnId) : undefined
  const answer = held && heldTurn?.story.slice(held.fromBeatCount).find((b): b is RollBeat => b.kind === "roll" && b.character === held.actor.id)
  const result = useMemo(() => (answer && heldTurn ? rollView(answer, heldTurn.characters) : undefined), [answer, heldTurn?.characters])
  const retrySuggestions = () => {
    if (holdKey) asked.delete(holdKey)
    setOffered(null)
    setRetry((n) => n + 1)
  }
  let mode: CardMode | null = null
  if (held) mode = { kind: "roll", roll: held.roll, made: held.dice, resolving: props.busy, ...(result ? { result } : {}) }
  else if (past) mode = null
  else if (busy) mode = reading ? null : playing(turn?._id, actor, aiActor, portrait)
  else if (props.writing) mode = reading ? null : playing(turn?._id, actor, aiActor, portrait)
  // An action waits for the next scene to be on screen.
  else if (scene && !storyFallback && !stage && !stageError) mode = { kind: "thinking", note: loading }
  else if (ended) mode = null
  else if (cardActor && rr) {
    const canAssist = Boolean(actor && turn && isHumanPc(actor) && props.controls(actor) && props.onAssist)
    const rollAssists = canAssist && turn && actor ? availableRollAssists({ characters: turn.characters, rollerId: actor.id, roll: rr, inCombat: inCombat(turn) }) : []
    const appliedAssists = rr.assists?.map((a) => ({ id: a.id, kind: a.kind, byName: a.byName, ...(a.die !== undefined ? { die: a.die } : {}), ...(a.bonus !== undefined ? { bonus: a.bonus } : {}) }))
    mode = {
      kind: "roll",
      roll: {
        kind: "attack" in rr || "cast" in rr ? "attack" : "deathSave" in rr ? "death" : "check",
        skill: rr.rollType,
        dc: rr.difficulty,
        modifier: rr.modifier,
        ...(rr.modifierParts?.length ? { modifierParts: rr.modifierParts } : {}),
        ...(rr.mode === "advantage" || rr.mode === "disadvantage" ? { mode: rr.mode, reasons: rr.reasons } : {}),
        ...("attack" in rr ? { target: nameOf(storyNames(turn?.characters ?? []), rr.attack.target) } : {}),
        // A spell with a spell attack is thrown at its first target, against that target's Armor Class.
        ...("cast" in rr ? { target: nameOf(storyNames(turn?.characters ?? []), rr.cast.targets[0] ?? ""), spell: rr.rollType } : {}),
        ...("deathSave" in rr ? { deathSaves: { successes: actor?.deathSaves?.successes ?? 0, failures: actor?.deathSaves?.failures ?? 0 } } : {}),
        // A player's own hero with Heroic Inspiration: a failed throw offers to spend it.
        ...(actor?.heroicInspiration && isHumanPc(actor) && props.controls(actor) ? { inspiration: true } : {}),
        ...(rollAssists.length ? { assists: rollAssists } : {}),
        ...(appliedAssists?.length ? { appliedAssists } : {}),
      },
    }
  }
  else if (cardActor) {
    const result = offered?.key === holdKey && offered.cache === asked ? offered.result : undefined
    mode = { kind: "hold", recent, prompt: `What does ${cardActor.name.split(" ")[0]} do?` }
    if (wayOffer) mode.offer = { options: wayOffer.options.map((option) => ({ id: option.answer, way: option.way, with: party.filter((c) => option.with.includes(c.id)) })) }
    if (Array.isArray(result)) mode.suggestions = result
    else if (holdKey && !result) mode.suggestions = "loading"
    else if (holdKey && gm && result) {
      mode.suggestions = {
        notice: (
          <>
            <p role="status" className="w-full text-xs text-foreground/85">
              {result.limit === GM_USAGE_LIMIT ? `${gm.label} reached its usage limit.` : (result.limit ?? "The Game Master couldn’t suggest a move.")}
            </p>
            {gm.picker(result.limit)}
            <Pill disabled={gm.switching} onClick={retrySuggestions}>
              Retry suggestions
            </Pill>
          </>
        ),
      }
    }
  }
  // What Continue would run: an NPC's or AI hero's turn, or the end of the round, in the turn the game is on, which
  // may be a round ahead of the screen. Each is tried once on its own. Played on its own, the next one is written while
  // the story before it is read, or while a roll's answer waits on the card. The end of a round is written ahead only
  // for the round on screen, so the game is never more than a round ahead of the reader. Narration that has just
  // arrived is unread, though `reading` only says so after the effect above has run.
  // A reaction offered to a hero holds the round: nothing runs on while it waits, an answer plays the turn on itself,
  // and one that runs out unanswered is played on once, by the hero's standing order.
  const { autoContinue, onContinue } = props
  const reaction = latest?.reaction
  const offerExpired = useExpired(reaction?.expiresAt, props.clockOffset)
  const offerWaits = Boolean(reaction && reaction.answer === undefined && !offerExpired)
  const offerHolds = Boolean(reaction && (reaction.answer !== undefined || !offerExpired))
  const next = latest ? spotlightActor(latest, spotlight, scoped) : undefined
  const nextAi = next?.type === "pc" && next.controlledBy === "ai"
  const nextSummonOwned = Boolean(
    latest &&
      next &&
      !isOpenSpotlight(latest, spotlight) &&
      isHumanOwnedSummon(next, latest.characters) &&
      (() => {
        const ownerId = next.master?.summonerId ?? next.master?.id
        const owner = ownerId ? latest.characters.find((c) => c.id === ownerId) : undefined
        return Boolean(owner && props.controls(owner))
      })()
  )
  const unseen = reading || !taken
  // Levels are offered between rounds: once the latest narration has been read and nothing waits on a roll, before
  // the next action card comes up or the game moves on. Not while the next round is being written, which has moved on.
  const levelStep = Boolean(owed.length > 0 && !ended && !past && !busy && !props.writing && !held && !reading && taken && turn === latest && levelLater !== latest?._id)
  const ahead = Boolean(autoContinue && !props.writing && (!mode || (held && !props.busy)) && (next || latest === turn))
  const { pauseEvery } = props
  const [watchMark, setWatchMark] = useState<WatchMark | null>(null)
  const latestOrder = latest?.order
  useEffect(() => {
    if (!pauseEvery || !adventureId || latestOrder === undefined) return setWatchMark(null)
    // Counted from the round the watching began at. Going back to an earlier one starts the count there.
    setWatchMark((m) => (m && m.adventureId === adventureId && m.order <= latestOrder ? m : { adventureId, order: latestOrder }))
  }, [pauseEvery, adventureId, latestOrder])
  const askWatch = watchPaused(watchMark, adventureId, latestOrder, pauseEvery)
  const continueKey =
    !askWatch && !past && !finished && !busy && !stageBlocked && !offerHolds && (ahead || (!unseen && !mode)) && !props.overlay && !levelStep && !levelHero && latest && !(next?.type === "pc" && !nextAi) && !nextSummonOwned
      ? continueKeyOf(latest, next?.id)
      : null
  useEffect(() => {
    if (!autoContinue || !onContinue || !continueKey || continued === continueKey) return
    dispatch({ type: "MARK_CONTINUED", key: continueKey })
    onContinue(continueKey.split(":")[0])
  }, [autoContinue, continueKey, continued, onContinue])
  // The offer shows once the story before it has been read to its last paragraph, so it never cuts into one.
  const offerHero = reaction && latest?.characters.find((c) => c.id === reaction.offer.to)
  const offerShown = Boolean(reaction && !offerExpired && !busy && !held && turn === latest && (!reading || paragraph >= text.length - 1))
  const offerMine = Boolean(offerHero && offerHero.type === "pc" && offerHero.controlledBy !== "ai" && props.controls(offerHero) && props.onReact)
  // A first-time tip for what the card asks of the player: typing an action (then the hero's sheet), a roll, an
  // attack, or a reaction offered to their hero.
  const tipsWanted: TipId[] = []
  if (offerShown && offerMine) tipsWanted.push("reaction")
  else if (levelStep || levelHero) {
    // No tips for a card that waits behind the level-up step.
  } else if (mode?.kind === "roll" && !held && !reading) tipsWanted.push(mode.roll.kind === "attack" ? "attack" : "roll")
  else if (mode?.kind === "hold" && !reading) tipsWanted.push("act", "sheet")
  const tips = useTip(tipsWanted)
  // A roll in the middle of the stage has its heading at the top, so the Turn Order leaves for it and its tip stands at
  // the lower left.
  // The pace of the roll on the card, which is a roll of its own beside the story's. Asked only with a roll up, since
  // the first to ask is the one that plays in full.
  const cardRoller = (held?.actor ?? cardActor)?.id
  const cardPace = turn && cardRoller && mode?.kind === "roll" ? rollPace(paces, `${held?.turnId ?? turn._id}:card:${cardRoller}`) : "full"
  const rollCentered = mode?.kind === "roll" && !mode.roll.versus && takesStage(mode.roll.kind, cardPace)
  const react = (take: boolean) => {
    if (latest && reaction) void props.onReact?.(latest._id, reaction.offer.to, take)
  }
  // Hit Point Dice a Short Rest left to a hero this player plays, offered once the story before it has been read. Not
  // Now or Done sets it aside for the round. The card stays after a spend, to show what it gave.
  const myLatestHeroes = useMemo(() => (latest?.characters ?? []).filter((c) => isHumanPc(c) && props.controls(c)).map((c) => c.id), [latest?.characters, props.controls])
  // Player-owned familiars, steeds, summons, and companions in the live turn.
  const mySummons = useMemo(() => {
    if (!latest || !props.onSummonCommand) return []
    return latest.characters.filter((c) => {
      if (!isHumanOwnedSummon(c, latest.characters) || isDead(c) || c.fled) return false
      const ownerId = c.master?.summonerId ?? c.master?.id
      const owner = ownerId ? latest.characters.find((hero) => hero.id === ownerId) : undefined
      if (!owner || !props.controls(owner)) return false
      return Boolean(canCommandSummon(latest, c.id, spotlight) || canCommandSummon(latest, c.id, spotlight, { kind: "recall" }))
    })
  }, [latest, props.controls, props.onSummonCommand, spotlight])
  const activeCombatSummon = nextSummonOwned && next && mySummons.some((s) => s.id === next.id) ? next : undefined
  const activeSummonId = activeCombatSummon?.id ?? (pickedSummonId && mySummons.some((s) => s.id === pickedSummonId) ? pickedSummonId : undefined)
  const summonOffer = useSummonCommandOptions(latest, activeSummonId)
  const summonBarShown = Boolean(summonOffer && latest && turn === latest && !past && !ended && !busy && !held && !reading && !offerShown && props.onSummonCommand)
  const sendSummonCommand = async (command: SummonCommand) => {
    if (!latest || !activeSummonId || !props.onSummonCommand) return false
    const ok = await props.onSummonCommand(latest._id, activeSummonId, command)
    if (ok && !activeCombatSummon) setPickedSummonId(null)
    return ok
  }
  const hitDice = useHitDiceOffer(props.onHitDice && latest ? latest : undefined, myLatestHeroes)
  const hitDiceKey = hitDice && latest ? `${latest._id}:${hitDice.heroId}` : null
  const [hitDiceSeen, setHitDiceSeen] = useState<{ spent: string[]; dismissed: string[] }>({ spent: [], dismissed: [] })
  const hitDiceHero = hitDice && latest?.characters.find((c) => c.id === hitDice.heroId)
  const hitDiceShown = Boolean(
    hitDice && hitDiceKey && hitDiceHero && !hitDiceSeen.dismissed.includes(hitDiceKey) && (hitDice.offered || hitDiceSeen.spent.includes(hitDiceKey)) && !ended && !busy && turn === latest && !reading && !offerShown
  )
  const spendHitDice = async (count?: number) => {
    if (!latest || !hitDice || !hitDiceKey || !props.onHitDice) return false
    const ok = await props.onHitDice(latest._id, hitDice.heroId, count)
    if (ok) setHitDiceSeen((seen) => (seen.spent.includes(hitDiceKey) ? seen : { ...seen, spent: [...seen.spent, hitDiceKey] }))
    return ok
  }
  const restSpells = useRestSpellsOffer(props.onPrepareSpells && latest ? latest : undefined, myLatestHeroes)
  const restSpellsKey = restSpells && latest ? `${latest._id}:${restSpells.heroId}:${restSpells.rest}:${restSpells.classId}` : null
  const [restSpellsDismissed, setRestSpellsDismissed] = useState<string[]>([])
  const restSpellsHero = restSpells && latest?.characters.find((c) => c.id === restSpells.heroId)
  const restSpellsShown = Boolean(
    restSpells && restSpellsKey && restSpellsHero && !restSpellsDismissed.includes(restSpellsKey) && !hitDiceShown && !ended && !busy && turn === latest && !reading && !offerShown
  )
  const saveRestSpells = async (spells: string[], classId: string) => {
    if (!latest || !restSpells || !props.onPrepareSpells) return false
    return props.onPrepareSpells(latest._id, restSpells.heroId, spells, classId)
  }
  canClickToActRef.current = Boolean(mode?.kind === "hold" && cardActor && !busy && !reading && !past && !ended)
  const reply = async (value: string) => {
    if (!turn || !actor) return
    const trimmed = value.trim()
    const offered = mode?.kind === "hold" && Array.isArray(mode.suggestions) ? mode.suggestions : []
    const inputSource: InputSource = replyTarget
      ? "hotspot"
      : offered.some((s) => s.text.trim() === trimmed)
        ? "suggested"
        : offered.some((s) => {
              const base = s.text.trim()
              return base.length >= 12 && (trimmed.includes(base.slice(0, 12)) || base.includes(trimmed.slice(0, 12)))
            })
          ? "edited_suggestion"
          : "custom"
    if (await props.onReply(turn._id, actor.id, value, replyTarget ?? undefined, inputSource)) {
      setDraft("")
      setReplyTarget(null)
    }
  }
  const goWith = async (answer: string) => {
    const option = wayOffer?.options.find((each) => each.answer === answer)
    if (turn && actor && wayOffer && option) await props.onReply(turn._id, actor.id, option.text, undefined, "suggested", { question: wayOffer.question, answer })
  }
  const skip = async () => {
    if (turn && actor && (await props.onSkip?.(turn._id, actor.id))) {
      setDraft("")
      setReplyTarget(null)
    }
  }
  const makeRoll = async (dice: number[], rerolled?: number, extra?: CardRollExtra) => {
    if (!turn || !actor || !cardActor || mode?.kind !== "roll") return
    const nextRoll: CardRoll = extra?.bardicAssist
      ? {
          ...mode.roll,
          appliedAssists: [
            ...(mode.roll.appliedAssists ?? []),
            {
              id: extra.bardicAssist.assistId,
              kind: "bardic-inspiration",
              byName: mode.roll.assists?.find((a) => a.id === extra.bardicAssist?.assistId)?.byName ?? actor.name,
              bonus: extra.bardicAssist.rolled,
            },
          ],
        }
      : mode.roll
    dispatch({
      type: "START_ROLL",
      roll: { turnId: turn._id, actor: cardActor, roll: nextRoll, dice, at: Date.now(), fromBeatCount: turn.story.length },
    })
    if (await props.onRoll(turn._id, actor.id, dice[0], dice[1], rerolled, extra)) return
    dispatch({ type: "ROLL_REJECTED" })
  }
  const applyAssist = async (assistId: string, remove?: boolean) => {
    if (!turn || !actor || !props.onAssist) return
    await props.onAssist(turn._id, actor.id, assistId, remove)
  }
  // From the roll on the card to the story after it.
  const leaveRoll = () => {
    dispatch({ type: "LEAVE_ROLL", paragraphCount: text.length, relevant })
  }
  // A roll from a game no longer on screen.
  useEffect(() => {
    if (held && !save?.turns.some((t) => t._id === held.turnId)) dispatch({ type: "CLEAR_STALE_ROLL" })
  }, [held, save])
  useAutopilot({
    mode,
    reading,
    working: Boolean(props.busy || props.writing),
    held: held?.at ?? null,
    ended: Boolean(ended && !props.busy),
    turn: turn?._id,
    actor: actor ? { id: actor.id, name: actor.name } : undefined,
    story: text,
    step: turn?.story.length,
    encounter: turn?.encounterId,
    paragraph: reading ? `${turn?._id}:${paragraph}:${voiced.status}` : null,
    advance,
    setDraft,
    reply,
    roll: makeRoll,
    // A scripted hero takes the Hit Point Dice a Short Rest offers them, as many as the engine would spend.
    hitDice: hitDice?.offered && hitDiceKey ? { key: hitDiceKey, spend: () => spendHitDice().then(() => {}) } : undefined,
    deferLevel: levelStep && latest ? () => dispatch({ type: "DEFER_LEVEL", turnId: latest._id }) : undefined,
  })
  // Where the party has been on the city map, up to the turn on screen.
  const encountersSoFar = (save?.turns ?? [])
    .filter((t) => (t.order ?? 0) <= (shown?.order ?? 0))
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .map((t) => t.encounterId)
  const city = useMemo(() => (save ? cityMapTrail(save.adventure.planId, encountersSoFar) : null), [save?.adventure.planId, encountersSoFar.join()])
  // The wares or the map left open once there is no merchant or map to show closes, and the stage's keys work again.
  const hasFloorPlan = Boolean(props.renderFloorPlan && shown?.characters.some((character) => Boolean(character.position)))
  const activePanel = livePanel(open, { merchant: Boolean(activeMerchant && props.onTrade), map: Boolean(city), floor: hasFloorPlan })
  openRef.current = activePanel
  useEffect(() => {
    if (activePanel !== open) setOpen(activePanel)
  }, [activePanel, open])
  const journal: JournalTurn[] = (save?.turns ?? [])
    .map((t) => {
      const names = storyNames(t.characters)
      return {
        number: t.order,
        title: t.title,
        paragraphs: story(t, true).map((p) => {
          if (p.roll) return { roll: rollView(p.roll, t.characters) }
          if (p.feature) return { feature: featureView(p.feature, t.characters) }
          const privateLabel = props.observing ? privateAudienceLabel(p.beats, names) : undefined
          return privateLabel ? { text: p.text, privateLabel } : p.text
        }),
      }
    })
    .filter((t) => t.paragraphs.length > 0)
  // 1-indexed round number within the current combat run (contiguous combat turns in this encounter up to `shown`).
  const combatRound = useMemo(() => {
    if (!shown || !combatMode) return 1
    const ordered = (save?.turns ?? [])
      .filter((t) => (t.order ?? 0) <= (shown.order ?? 0))
      .sort((a, b) => (b.order ?? 0) - (a.order ?? 0))
    let count = 0
    for (const t of ordered) {
      if (t.encounterId !== shown.encounterId || !inCombat(t)) break
      count++
    }
    return Math.max(1, count)
  }, [save?.turns, shown, combatMode])
  const canReadTurn = text.length > 0 || Boolean(roundBefore)
  const readTurn = () => {
    if (text.length > 0) replay()
    else if (roundBefore) goTo(roundBefore, "end")
  }
  const humanCount = (turn?.characters ?? []).filter((c) => isHumanPc(c)).length
  // The play interface is up. Each part of it comes and goes on its own, so hiding it lets every part leave.
  const on = !hidden && !props.overlay && !gating
  const settingsPanelRef = useRef<HTMLElement>(null)
  const shortcutsPanelRef = useRef<HTMLElement>(null)
  useOutsideDismiss(settingsPanelRef, closePanel, { enabled: on && open === "settings", toggle: "settings" })
  useOutsideDismiss(shortcutsPanelRef, closePanel, { enabled: on && open === "shortcuts" })
  const patients = mendKey ? mends.flatMap(m => {
    const c = shown?.characters.find(c => c.id === m.target)
    if (!c) return []
    return [{ name: c.name, image: portrait(c), current: recoveredAt(m, elapsed), max: sheets[c.id]?.hitPoints.maximum, wraps: wrapsFor(c.id) }]
  }) : []
  const care = mends[0]
  // Out of a fight, the walk to whatever clickable thing is hovered while the hero can act. An idle stage stays clean.
  const canStroll = Boolean(on && stage && !combatMode && !walkTaken && canClickToActRef.current)
  const strollKey = canStroll && hoveredTarget ? `${hoveredTarget.kind}:${hoveredTarget.id}` : ""
  const strollCast = canStroll ? castOf(cardActor?.id) : undefined
  const stroll = useMemo(() => {
    if (!stage || !strollKey || !strollCast || !hoveredTarget || !stageLabels.some((l) => l.key === strollKey)) return null
    if (hoveredTarget.kind === "cast") return walkPreview(stage, strollCast, stage.castAt(hoveredTarget.id))
    const spot = stageHotspots.find((h) => h.id === hoveredTarget.id)
    return spot ? walkPreview(stage, strollCast, { x: spot.at[0], z: spot.at[1] }, spot.radius) : null
  }, [stage, strollKey, strollCast, stageLabels, stageHotspots])
  // The floor holds one set of marks. While the lens or an aimed spell draws there, it lays these with its own.
  const lensMarks = Boolean(on && tactics && (lensUp || spellAim))
  useEffect(() => {
    if (!stage || !on || lensMarks) return
    const marks = [...(stroll?.marks ?? []), ...(noticed ? [noticed] : [])]
    if (!marks.length) return
    stage.setGroundMarks(marks)
    return () => stage.setGroundMarks([])
  }, [stage, on, lensMarks, stroll, noticed])
  // On their turn a hero may walk and leap by pointing at the floor (./step-layer).
  const stepCast = cardActor ? castOf(cardActor.id) : undefined
  const canStep = Boolean(on && stage && props.onStep && floor && turn && canClickToActRef.current && stepCast && stage.isOnStage(stepCast) && !stage.isDown(stepCast))
  const jumping = canStep && jumpFor === cardActor?.id
  const sneaking = canStep && sneakFor === cardActor?.id
  const raised = canStep && raisedFor === cardActor?.id
  const raise = () => setRaisedFor(cardActor?.id ?? null)
  const toggleMove = () => {
    if (raised) setJumpFor(null)
    setRaisedFor(raised ? null : (cardActor?.id ?? null))
  }
  const toggleJump = () => {
    if (!jumping) raise()
    setJumpFor(jumping ? null : (cardActor?.id ?? null))
  }
  const toggleSneak = () => {
    if (!sneaking) raise()
    setSneakFor(sneaking ? null : (cardActor?.id ?? null))
  }
  const takeStep = async (command: StepCommand) => {
    if (!turn || !cardActor || !props.onStep || stepping) return
    setStepping(true)
    setJumpFor(null)
    try {
      await props.onStep(turn._id, cardActor.id, command)
    } finally {
      setStepping(false)
    }
  }
  // The view from above, taken again wherever they come to stand, and let go when they are done with it.
  const stepFrom = stepCast && toldCharacters.find((c) => c.id === cardActor?.id)?.position
  const stepSpot = stepFrom ? `${stepFrom.x},${stepFrom.y},${stepFrom.z ?? 0}` : ""
  const lookedFor = useRef("")
  const foesOf = useRef<() => string[]>(() => [])
  foesOf.current = () => (combatMode ? toldCharacters.flatMap((c) => (c.type === "npc" && !isDead(c) && !hasFled(c) ? (castOf(c.id) ?? []) : [])) : [])
  useEffect(() => {
    if (!raised || !stage || !stepCast || !floor) return
    let timer: ReturnType<typeof setTimeout>
    const look = () => {
      if (stage.isWalking(stepCast)) timer = setTimeout(look, 150)
      // The same view goes along with them, turned as the player has it, for as long as it shows them.
      else if (lookedFor.current !== `${stepCast} ${jumping}` || stage.losesSight(stepCast)) {
        lookedFor.current = `${stepCast} ${jumping}`
        choreographerRef.current?.overlook(stepCast, stepGoals(stage, floor, stepCast, foesOf.current(), jumping))
      }
    }
    // A step just taken is walked from the next frame on.
    timer = setTimeout(look, 60)
    return () => clearTimeout(timer)
  }, [raised, jumping, stage, stepCast, stepSpot, floor])
  useEffect(() => {
    if (!raised) return
    return () => {
      lookedFor.current = ""
      choreographerRef.current?.endOverlook()
    }
  }, [raised])
  const recovered = care ? recoveredAt(care, elapsed) : 0
  const gain = care ? recovered - care.from : 0
  const outcome = !care ? "" : patients.length > 1 ? patients.map(p => p.name).join(" · ")
    : elapsed < 0 ? patients[0]?.name ?? "" : !care.to ? "Still at 0 Hit Points"
    : care.kind === "long" && care.to === patients[0]?.max ? "Fully healed"
    : care.gains?.length ? `${care.gains.length} Hit Point ${care.gains.length === 1 ? "Die" : "Dice"} · +${gain} HP`
    : `${care.from ? "+" + gain : "0 → " + recovered} Hit Point${gain === 1 ? "" : "s"}${care.kind === "rescue" ? " · Prone" : ""}`
  // Everyone at the hearth, as the story has told them so far: each hero's numbers come back on their own paragraph.
  const hitPointDice = useHitPointDice(toldCharacters, Boolean(restNow) || hitDiceShown)
  const hearth = (litId: string | undefined): RestHero[] =>
    toldCharacters
      .filter((c) => c.type === "pc" && !isDead(c) && !hasFled(c))
      .map((c) => ({
        id: c.id,
        name: c.name,
        portrait: portrait(c),
        current: c.hitPoints,
        maximum: toldSheets[c.id]?.hitPoints.maximum,
        dice: hitPointDice[c.id],
        lit: c.id === litId,
        wraps: wrapsFor(c.id),
      }))
  const restingId = restNow?.heroes[paragraph - restNow.from]
  // The initiative reveal, once for each fight this window sees begin: the game's live turn becomes a fight it was
  // not in before. A fight already on as the game opens, or a round read again from the journal, is not revealed. It
  // plays once the stage shows that fight, and the turn order waits for it and drops in as it ends.
  const liveFight = latest && liveFighting ? latest.encounterId : null
  const fightKey = shown && combatMode ? shown.encounterId : null
  const [revealFor, setRevealFor] = useState<string | null>(null)
  const fightSeen = useRef<{ adventureId: string | null; key: string | null } | null>(null)
  useEffect(() => {
    const was = fightSeen.current
    fightSeen.current = { adventureId, key: liveFight }
    if (was && was.adventureId === adventureId && liveFight && was.key !== liveFight) setRevealFor(liveFight)
    else if (!liveFight) setRevealFor(null)
  }, [adventureId, liveFight])
  const revealing = Boolean(revealFor) && revealFor === fightKey && !past
  // A quiet encounter title when the party enters a new non-combat scene (never on reopen, past rounds, or fights).
  const liveEncounter = latest?.encounterId ?? null
  const [enteredFor, setEnteredFor] = useState<string | null>(null)
  const encounterSeen = useRef<{ adventureId: string | null; id: string | null } | null>(null)
  useEffect(() => {
    const was = encounterSeen.current
    encounterSeen.current = { adventureId, id: liveEncounter }
    if (was && was.adventureId === adventureId && liveEncounter && was.id && was.id !== liveEncounter && !liveFight) setEnteredFor(liveEncounter)
    else if (!liveEncounter || liveFight) setEnteredFor(null)
  }, [adventureId, liveEncounter, liveFight])
  const announcing = Boolean(enteredFor) && enteredFor === shown?.encounterId && !revealing && !past
  // A level gained: a hero of the party stands a level higher than this window last saw them.
  const [gained, setGained] = useState<{ id: string; name: string; level: number; kind: string } | null>(null)
  const levelsSeen = useRef<{ adventureId: string | null; levels: Record<string, number> } | null>(null)
  const levelsKey = (latest?.characters ?? []).flatMap((c) => (c.type === "pc" && c.sheet ? [`${c.id}:${c.sheet.level}`] : [])).join()
  useEffect(() => {
    const heroes = (latest?.characters ?? []).flatMap((c) => (c.type === "pc" && c.sheet ? [c] : []))
    const was = levelsSeen.current
    levelsSeen.current = { adventureId, levels: Object.fromEntries(heroes.map((c) => [c.id, c.sheet?.level ?? 0])) }
    if (!was || was.adventureId !== adventureId) return
    const up = heroes.find((c) => was.levels[c.id] !== undefined && (c.sheet?.level ?? 0) > was.levels[c.id])
    if (!up?.sheet) return
    // The crest has the stage to itself: a plate left open is put away.
    setExamineId(null)
    setGained({ id: up.id, name: up.name, level: up.sheet.level, kind: up.archetype })
    // `levelsKey` says all of `latest` this reads.
  }, [adventureId, levelsKey])
  // A game's first stage, still being built on black. The story and the cards wait for it under Loading: put up over
  // the build, which holds the window up for seconds, the story card drew half laid out.
  // The offer of a narrator keeps it there too, over a stage that may be built already, until it is answered.
  const opening = Boolean(save && scene && ((!storyFallback && !stage && !stageError && builtFor !== adventureOf(sceneId)) || gating))
  // The narrator on, with the sound it needs. The voice is the one last heard.
  const narratorOn = () => {
    if (!sound) {
      setSoundOn(true)
      setSound(true)
    }
    if (!narratorVoice) toggleNarrator()
  }
  // The story panel's speaker. A voice that would have to be downloaded first is offered, not fetched on a press.
  const asking = voiceAsk && !narratorVoice
  const speaker = () => {
    if (narratorVoice) toggleNarrator()
    else if (narration.download && !narration.download.cached) setVoiceAsk(true)
    else narratorOn()
  }
  const stepBack = () => {
    const prev = past ? paragraph - 1 : prevReadable(relevant, paragraph - 1)
    if (prev >= 0) dispatch({ type: "STEP_BACK", relevant })
    else goTo(roundBefore, "end")
  }
  const stepNext = () => {
    const next = past ? (paragraph < text.length - 1 ? paragraph + 1 : -1) : nextReadable(relevant, paragraph + 1, text.length)
    if (next >= 0) dispatch({ type: "STEP_NEXT", paragraphCount: text.length, relevant })
    else if (roundAfter) goTo(roundAfter, "start", paused)
    else advance()
  }
  shortcutsRef.current = {
    hidden,
    hasMap: Boolean(city),
    hasPack: party.length > 0,
    reading: Boolean(on && reading && !opening && !storyWaits),
    paused: readingPaused,
    canContinueRoll: Boolean(on && held && !props.busy),
    advance,
    stepBack,
    stepNext,
    leaveRoll,
    fight: Boolean(on && tactics),
    toggleTactics: toggleInspect,
    dropTarget: () => {
      if (tacticsChosen) setReplyTarget(null)
    },
    lower: () => {
      if (jumping) setJumpFor(null)
      else if (raised) setRaisedFor(null)
      return jumping || raised
    },
    canStep,
    toggleMove,
    toggleJump,
    toggleSneak,
  }
  // The story's own time in a headset. The panel's Continue is timed by a page animation, and a headset stops those while
  // it shows a scene, so the story stood at its first paragraph and nobody came on.
  const vrTelling = inVR && Boolean(on && reading && !opening && !storyWaits) && !readingPaused
  useEffect(() => {
    if (!vrTelling || continueMs === undefined) return
    const timer = setTimeout(() => shortcutsRef.current.advance(), continueMs)
    return () => clearTimeout(timer)
  }, [vrTelling, continueMs, turn?._id, paragraph, replaySeq])
  const vrVoice = useVRVoice()
  // A headset has no keyboard, so a player whose suggested moves fail, or are long in coming, is given basic ones.
  const suggestionsFailed = Boolean(holdKey && offered?.key === holdKey && offered.cache === asked && !Array.isArray(offered.result))
  const vrWaitsForMoves = inVR && mode?.kind === "hold" && !reading && !Array.isArray(mode.suggestions) ? `${holdTurn}:${holdActor}` : null
  const [vrMovesLate, setVrMovesLate] = useState<string | null>(null)
  useEffect(() => {
    if (!vrWaitsForMoves) return
    const timer = setTimeout(() => setVrMovesLate(vrWaitsForMoves), 12_000)
    return () => clearTimeout(timer)
  }, [vrWaitsForMoves])
  const vrBasicMoves = suggestionsFailed || !props.onSuggest || (vrWaitsForMoves !== null && vrMovesLate === vrWaitsForMoves)
  const vrJournalEntries = useMemo(
    () =>
      journal.map((j) => ({
        title: j.title,
        text: j.paragraphs
          .map((p) => (typeof p === "string" ? p : "text" in p ? p.text : ""))
          .filter(Boolean)
          .slice(-2)
          .join("\n"),
      })),
    [journal]
  )
  const vrParty = useMemo(
    () =>
      party.map((h) => {
        const ch = turn?.characters.find((c) => c.id === h.id)
        const s = h.standing
        const hp = s
          ? s.kind === "hero"
            ? `${s.hitPoints}/${s.maximum} HP`
            : s.kind === "dying"
              ? "Dying"
              : s.kind === "stable"
                ? "Stable"
                : s.kind === "dead"
                  ? "Fallen"
                  : s.word
          : undefined
        const ac = s?.kind === "hero" ? s.armorClass : undefined
        const conditions = ch?.conditions?.map((c) => c.id.charAt(0).toUpperCase() + c.id.slice(1)) ?? []
        return { id: h.id, name: h.name, role: h.role, hp, ac, conditions, portrait: h.portrait, active: (held?.actor ?? cardActor)?.id === h.id }
      }),
    [party, turn?.characters, held?.actor?.id, cardActor?.id]
  )
  const vrTurnOrder = useMemo(
    () => (combatMode && turn?.characters ? turn.characters.filter((c) => !isDead(c) && !hasFled(c)).map((c) => c.name.split(" ")[0]) : undefined),
    [combatMode, turn?.characters]
  )
  const vrViews = useMemo(
    () => (stage ? Object.entries(stage.shots).map(([id, s]) => ({ id, label: s.label ?? id })) : []),
    [stage]
  )
  // The page's own roll stands aside while the panel plays it, or each would be thrown and heard twice.
  const vrStoryRoll = useVRStoryRoll(inVR && on && reading && !opening && !storyWaits ? `${turn?._id}:${paragraph}:${replaySeq}` : null, roll, pace)
  const vrRoll = useVRCardRoll({
    id: inVR && mode?.kind === "roll" && (!unseen || held) ? `${held?.turnId ?? turn?._id}:${cardRoller}:${tries}` : null,
    inside: inVR && !enteringVR,
    mode: mode?.kind === "roll" ? mode : null,
    actor: held?.actor ?? cardActor,
    forced: turn && actor ? save?.rolls?.[`${turn._id}:${actor.id}`] : undefined,
    pace: cardPace,
    onRoll: (dice, rerolled, extra) => void makeRoll(dice, rerolled, extra),
    onContinue: held && !props.busy ? leaveRoll : undefined,
  })
  const vrBoard = useMemo(
    () =>
      vrCapable && save
        ? buildVRBoard({
            tab: vrTab,
            adventureTitle: save.adventure.title,
            sceneTitle: shown?.title ?? "",
            combatRound: combatMode ? combatRound : undefined,
            turnOrder: vrTurnOrder,
            reading: Boolean(reading && !opening && !storyWaits),
            paragraphText: text[paragraph],
            paragraphIndex: paragraph,
            paragraphCount: text.length,
            storyRoll: vrStoryRoll,
            // As on the page, a hero's moves wait until the story before them is told.
            mode: !unseen || busy || held ? mode : null,
            actorName: (held?.actor ?? cardActor)?.name,
            cardRoll: !unseen || held ? vrRoll.card : undefined,
            busy: Boolean(busy || props.writing),
            ended: Boolean(ended && !unseen),
            canSkipTurn: Boolean(props.onSkip && humanCount > 1),
            reaction:
              offerShown && offerMine && reaction && offerHero
                ? { heroName: offerHero.name, label: reaction.offer.id }
                : undefined,
            hitDice:
              hitDiceShown && hitDice?.offered && hitDiceHero
                ? { heroName: hitDiceHero.name, remaining: hitDice.left }
                : undefined,
            replyTarget,
            draft,
            basicMoves: vrBasicMoves,
            canRetrySuggestions: suggestionsFailed,
            problem: props.problem,
            voice: {
              supported: vrVoice.supported,
              listening: vrVoice.listening,
              transcript: vrVoice.transcript,
              error: vrVoice.error,
            },
            party: vrParty,
            chatEnabled: Boolean(props.onChat),
            chatLines: props.chat,
            listening: listeningHero
              ? {
                  speakerId: listeningHero.id,
                  speakerName: listeningHero.name,
                  targetLabel: listeningTarget?.label,
                  myStance: myListeningVote?.stance,
                  canVote: Boolean(turn && props.onVote && props.onClearVote && !held && !past && !ended),
                  canStepIn,
                }
              : null,
            listenables: listenables.map((l) => {
              const h = turn?.characters.find((c) => c.id === l.heroId)
              return { heroId: l.heroId, heroName: h?.name ?? l.heroId, targetLabel: l.target?.label }
            }),
            objective: props.journal?.quests?.objective?.text,
            journalEntries: vrJournalEntries,
            journalIndex: vrJournalIdx ?? Math.max(0, vrJournalEntries.length - 1),
            cameraMode: vrCameraMode,
            narratorOn: Boolean(narratorVoice),
            narratorAvailable: Boolean(narration.available && narration.phase !== "unsupported"),
            soundOn: sound,
            views: vrViews,
            viewPage: vrViewPage,
            view: vrView,
            paused,
          })
        : null,
    [
      vrCapable,
      vrTab,
      save?.adventure.title,
      shown?.title,
      combatMode,
      combatRound,
      vrTurnOrder,
      reading,
      opening,
      storyWaits,
      text,
      paragraph,
      vrStoryRoll,
      vrRoll.card,
      mode,
      unseen,
      held,
      cardActor?.name,
      busy,
      props.writing,
      ended,
      props.onSkip,
      humanCount,
      offerShown,
      offerMine,
      reaction,
      offerHero?.name,
      hitDiceShown,
      hitDice,
      hitDiceHero?.name,
      replyTarget,
      draft,
      vrBasicMoves,
      suggestionsFailed,
      props.problem,
      vrVoice.supported,
      vrVoice.listening,
      vrVoice.transcript,
      vrVoice.error,
      vrParty,
      props.onChat,
      props.chat,
      listeningHero,
      listeningTarget?.label,
      myListeningVote?.stance,
      turn,
      props.onVote,
      props.onClearVote,
      past,
      canStepIn,
      listenables,
      props.journal?.quests?.objective?.text,
      vrJournalEntries,
      vrJournalIdx,
      vrCameraMode,
      narratorVoice,
      narration.available,
      narration.phase,
      sound,
      vrViews,
      vrViewPage,
      vrView,
      paused,
    ]
  )
  useEffect(() => {
    if (stage?.canEnterVR) stage.setVRBoard(vrBoard)
  }, [stage, vrBoard])
  useEffect(() => {
    if (!stage) setInVR(false)
  }, [stage])
  const vrActionRef = useRef<(id: string) => void>(() => {})
  vrActionRef.current = (id: string) => {
    if (id === "tab:play" || id === "tab:back") return setVrTab("play")
    if (id === "tab:party") return setVrTab("party")
    if (id === "tab:chat") return setVrTab("chat")
    if (id === "tab:journal") {
      setVrJournalIdx(Math.max(0, vrJournalEntries.length - 1))
      return setVrTab("journal")
    }
    if (id === "tab:controls") return setVrTab("controls")
    if (id === "vr:leave") {
      vrVoice.stop()
      stage?.leaveVR()
      return
    }
    if (id === "chat:sendvoice" && props.onChat && vrVoice.transcript.trim()) {
      const msg = vrVoice.transcript.trim()
      vrVoice.clear()
      void props.onChat(msg)
      return
    }
    if (id.startsWith("chat:quick:") && props.onChat) {
      void props.onChat(id.slice("chat:quick:".length))
      return
    }
    if (id.startsWith("listen:start:")) {
      startListen(id.slice("listen:start:".length))
      setVrTab("play")
      return
    }
    if (id === "listen:return") {
      returnFromListen()
      return
    }
    if (id === "listen:stepin") {
      stepInFromListen()
      return
    }
    if (id.startsWith("vote:") && listeningHero && turn && props.onVote && props.onClearVote) {
      const stance = id.slice("vote:".length) as VoteStance
      if (myListeningVote?.stance === stance) void props.onClearVote(turn._id, listeningHero.id)
      else void props.onVote(turn._id, { speakerId: listeningHero.id, stance })
      return
    }
    if (id === "scale:tabletop" || id === "scale:life") {
      if (vrCameraMode !== "tabletop") lifeCamera.current = vrCameraMode
      stage?.setVRCameraMode(id === "scale:tabletop" ? "tabletop" : lifeCamera.current)
      return
    }
    if (id === "ctrl:camera") {
      const next: VRCameraMode = vrCameraMode === "fixed" ? "director" : "fixed"
      setVrCameraMode(next)
      stage?.setVRCameraMode(next)
      return
    }
    if (id === "ctrl:director") {
      stage?.snapVRDirector()
      return
    }
    if (id === "ctrl:narrator") {
      speaker()
      return
    }
    if (id === "ctrl:sound") {
      setSoundOn(!sound)
      setSound(!sound)
      return
    }
    if (id === "views:more") return setVrViewPage((n) => n + 1)
    if (id.startsWith("view:")) {
      const index = vrViews.findIndex((v) => v.id === id.slice("view:".length))
      if (index >= 0) stage?.jumpVRView(index)
      return
    }
    if (id === "journal:prev") {
      setVrJournalIdx((cur) => Math.max(0, (cur ?? Math.max(0, vrJournalEntries.length - 1)) - 1))
      return
    }
    if (id === "journal:next") {
      setVrJournalIdx((cur) => Math.min(Math.max(0, vrJournalEntries.length - 1), (cur ?? 0) + 1))
      return
    }
    if (id.startsWith("party:pick:")) {
      const heroId = id.slice("party:pick:".length)
      pickParty(heroId)
      setVrTab("play")
      return
    }
    if (id === "read:next") return advance()
    if (id === "read:pause") return dispatch({ type: "SET_PAUSED", paused: !paused })
    if (id === "read:back") return stepBack()
    if (id === "read:skip") return past ? toNow() : dispatch({ type: "SKIP_READING" })
    if (id === "react:yes") return react(true)
    if (id === "react:no") return react(false)
    if (id === "hitdice:spend") return void spendHitDice(1)
    if (id === "hitdice:done" && hitDiceKey) {
      setHitDiceSeen((seen) => (seen.dismissed.includes(hitDiceKey) ? seen : { ...seen, dismissed: [...seen.dismissed, hitDiceKey] }))
      return
    }
    if (id === "roll:throw") return vrRoll.throwIt()
    if (id === "roll:keep") return vrRoll.keep()
    if (id === "roll:heroic") return vrRoll.spendHeroic()
    if (id.startsWith("roll:bardic:")) return vrRoll.spendBardic(id.slice("roll:bardic:".length))
    if (id.startsWith("unassist:") && props.onAssist) {
      void applyAssist(id.slice("unassist:".length), true)
      return
    }
    if (id.startsWith("assist:") && props.onAssist) {
      void applyAssist(id.slice("assist:".length))
      return
    }
    if (id === "roll:continue" && held && !props.busy) return leaveRoll()
    if (id === "turn:skip" && props.onSkip && humanCount > 1) return void skip()
    if (id === "voice:start") return vrVoice.start()
    if (id === "voice:stop") return vrVoice.stop()
    if (id === "voice:clear") return vrVoice.clear()
    if (id === "voice:send" && vrVoice.transcript.trim()) {
      const spoken = vrVoice.transcript.trim()
      vrVoice.clear()
      void reply(spoken)
      return
    }
    if (id === "draft:send" && draft.trim()) {
      void reply(draft.trim())
      return
    }
    if (id === "target:clear") {
      setReplyTarget(null)
      setDraft("")
      return
    }
    if (id === "suggest:retry") return retrySuggestions()
    if (id.startsWith("move:") && mode?.kind === "hold") {
      const move = BASIC_MOVES[combatMode ? "fight" : "explore"][Number(id.slice("move:".length))]
      if (move) void reply(move.text)
      return
    }
    if (id.startsWith("suggest:") && mode?.kind === "hold" && Array.isArray(mode.suggestions)) {
      const idx = Number(id.slice("suggest:".length))
      const chosen = mode.suggestions[idx]
      if (chosen) void reply(chosen.text)
    }
  }
  const vrPickRef = useRef<(target: PickedTarget) => void>(() => {})
  vrPickRef.current = (target) => {
    setVrTab("play")
    applyStageClick(target)
  }
  const startVRSession = (targetStage: Stage, existingSession?: XRSession) => {
    if (!targetStage.canEnterVR) {
      if (existingSession) void existingSession.end().catch(() => {})
      setInVR(false)
      return
    }
    setInVR(true)
    setEnteringVR(true)
    setVrView("story")
    if (!existingSession) setVrTab("play")
    void targetStage
      .enterVR(
        {
          cameraMode: vrCameraMode,
          board: vrBoard,
          onPick: (t) => vrPickRef.current(t),
          onBoardAction: (id) => vrActionRef.current(id),
          onCameraModeChange: setVrCameraMode,
          onViewChange: setVrView,
          boardLook: panelLook(),
          onEnd: () => {
            vrVoice.stop()
            setInVR(false)
          },
        },
        existingSession
      )
      .catch((err) => {
        console.error(err)
        setInVR(false)
        props.onError?.(`VR did not start. ${err instanceof Error ? err.message : "Press Enter VR to try again."}`)
      })
      .finally(() => setEnteringVR(false))
  }
  vrResumeRef.current = (nextStage, session) => startVRSession(nextStage, session)
  const enterHeadset = () => {
    if (!stage?.canEnterVR) return
    setVrInvite(false)
    startVRSession(stage)
  }
  const savePhoto = useCallback(async () => {
    const blob = await stage?.capture()
    if (!blob) return
    const slug = (shown?.encounterId || save?.adventure.title || "stage").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")
    const a = document.createElement("a")
    a.href = URL.createObjectURL(blob)
    a.download = `d20-${slug || "stage"}.png`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 2000)
  }, [stage, shown?.encounterId, save?.adventure.title])
  const showPrompt = on && !ended && !opening && !levelStep && !levelHero && (!listeningHero || Boolean(held)) && Boolean(mode && ((!reading && taken) || busy || held))
  const docked = showPrompt && mode?.kind === "hold"
  // Where the narration sits over a scene, and any contextual left-side pills.
  const nook = compact ? "bottom-[118px] left-8 w-[min(460px,45vw)]" : "bottom-[84px] left-8 w-[min(460px,35vw)]"
  const journalUnreadAny = journalNew.quests || journalNew.lore
  const rewindLabel = reading && paragraph === 0 && roundBefore ? "Previous round" : "Rewind turn"
  // A stage still coming in, or a game not yet begun, shows Loading and no way to step through the turn.
  const underLoading = Boolean(scene && !storyFallback && (!files.ready || opening))
  const canRewind = canReadTurn && !held && !opening && (!reading || paragraph > 0 || Boolean(roundBefore))
  const rewindTurn = () => {
    if (reading) {
      if (paragraph > 0) replay()
      else if (roundBefore) goTo(roundBefore, "start")
      return
    }
    readTurn()
  }
  return (
    <StageHud
      containerRef={containerRef}
      backdrop={
        showStageBackdrop && save && shown ? (
          <StoryArt src={served(`/stage/art/${save.adventure.planId}/${shown.encounterId}.webp`)} fallback={served(`/stage/covers/${save.adventure.planId}.jpg`)} />
        ) : undefined
      }
      home={props.home}
      title={{ eyebrow: (save?.adventure.title ?? "").toUpperCase(), text: shown?.title ?? "" }}
      location={{
        name: save ? (scene ? (storyFallback || stageError ? `${scene.location} · Story View` : scene.location) : "Story View") : "",
        status: props.status,
      }}
      views={stage ? Object.entries(stage.shots).map(([id, s]) => ({ id, label: s.label ?? id })) : []}
      activeView={activeShot}
      onView={(id) => {
        choreographerRef.current?.selectShot(id)
        setRaisedFor(null)
      }}
      bottomLeft={
        <>
          <JournalTrigger open={open === "journal"} unread={journalUnreadAny} compact={compact} onClick={() => setOpen(open === "journal" ? null : "journal")} />
          {on && tactics && (
            <div className={compact ? "ml-2" : "ml-5"}>
              <TurnStrip
                turn={tacticsTurn}
                on={tacticsMarked?.name}
                onShow={tacticsMarked ? () => chooseInFight(tacticsMarked.id) : undefined}
                lens={lensUp}
                onLens={toggleInspect}
                compact={compact}
              />
            </div>
          )}
        </>
      }
      beforeViews={
        !underLoading && (
          <Tip label={rewindLabel}>
            <Button
              variant="ghost"
              size={compact ? "xs" : "icon"}
              type="button"
              aria-label={rewindLabel}
              disabled={!canRewind}
              onClick={rewindTurn}
              className={cn(
                "shrink-0 rounded-hud border border-transparent text-soft-foreground not-disabled:hover:bg-white/5 not-disabled:hover:text-accent",
                compact ? "h-7 w-7 min-h-0 px-0" : "h-9 w-9"
              )}
            >
              <ChevronsLeft aria-hidden="true" className={compact ? "h-3.5 w-3.5" : "h-4 w-4"} />
            </Button>
          </Tip>
        )
      }
      hidden={hidden || !save || props.overlay || gating}
      docked={docked}
      map={city && <CityMapInset data-tour="map" className={docked ? "h-12 w-20" : "h-[112px] w-[200px]"} map={city.map} trail={city.trail} onOpen={() => setOpen(open === "map" ? null : "map")} />}
      compact={compact}
      danger={danger && !mendKey}
      actions={
        <>
          {props.actions}
          {stage?.canEnterVR && !inVR && (
            <Pill variant="primary" onClick={enterHeadset}>
              Enter VR
            </Pill>
          )}
          {storyFallback && scene && (
            <Pill variant="outline" onClick={retry3d}>
              Retry 3D
            </Pill>
          )}
          {/* In a fight the Tactics strip by the views carries this. */}
          {stage && stageLabels.length > 0 && !tactics && (
            <Pill variant={revealPinned || altHeld ? "primary" : "outline"} aria-pressed={revealPinned || altHeld} onClick={toggleInspect}>
              Inspect
            </Pill>
          )}
          {hasFloorPlan && (
            <Pill active={open === "floor"} variant={canClickToActRef.current ? "primary" : "outline"} onClick={() => setOpen(open === "floor" ? null : "floor")}>
              Encounter Map
            </Pill>
          )}
          {compact && city && (
            <Pill data-tour="map" data-stage-panel-toggle="map" onClick={() => setOpen(open === "map" ? null : "map")}>
              Map
            </Pill>
          )}
          {party.length > 0 && (
            <Pill
              active={partyOpen || soloOpen}
              variant={packHasContents ? "primary" : "outline"}
              data-stage-panel-toggle={roster.solo ? "character" : "party"}
              onClick={() => {
                if (roster.solo) {
                  setOpen(null)
                  if (soloOpen) setCardId(null)
                  else openSheet(roster.solo.id)
                  return
                }
                setCardId(null)
                setExamineId(null)
                setOpen(partyOpen && !card && !examineInfo ? null : "party")
              }}
            >
              {roster.label}
            </Pill>
          )}
          {props.onTrade && props.merchants && props.merchants.length > 0 && !liveFighting && !closingNow && (
            <Pill
              active={open === "merchant"}
              data-stage-panel-toggle="merchant"
              onClick={() => {
                if (open === "merchant") {
                  setOpen(null)
                } else {
                  setMerchantId(props.merchants?.[0]?.id ?? null)
                  setOpen("merchant")
                }
              }}
            >
              Wares
            </Pill>
          )}
          {props.onChat && (
            <Pill variant={unread > 0 ? "primary" : "outline"} data-stage-panel-toggle="journal" onClick={() => setOpen(open === "chat" ? null : "chat")}>
              Chat{unread > 0 ? ` · ${unread}` : ""}
            </Pill>
          )}
          <IconButton data-tour="settings" data-stage-panel-toggle="settings" label="Scene Settings" active={open === "settings"} onClick={() => setOpen(open === "settings" ? null : "settings")}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.35" aria-hidden="true">
              <path d="M5 3v18M12 3v18M19 3v18" />
              <path d="M2 8h6M9 16h6M16 9h6" strokeWidth="3" />
            </svg>
          </IconButton>
          {props.onFeedback && (
            <FeedbackButton
              active={open === "feedback"}
              visible={Boolean(save) && !hidden && !props.overlay}
              compact={compact}
              onClick={() => {
                setFeedbackStart({ kind: "general" })
                setOpen(open === "feedback" ? null : "feedback")
              }}
            />
          )}
          {props.trailingActions}
        </>
      }
    >
      {inviting && !opening && <VRInvite onEnter={enterHeadset} onDecline={() => setVrInvite(false)} />}
      {underLoading && (
        <SceneLoading progress={files.ready ? null : files.progress} ready={gating && files.ready && Boolean(stage || stageError)} cover={gating}>
          {gating && narration.offer !== "pending" && (
            <NarratorOffer
              setup={narration}
              waiting={gate === "voice"}
              decline="Play Without"
              compact={compact}
              className="mt-4"
              onAccept={() => {
                narratorOn()
                setGate("voice")
              }}
              onDecline={() => setNarratorVoice(null)}
              onStart={() => setGate("passed")}
              onRetry={warmNarrator}
            />
          )}
        </SceneLoading>
      )}
      {save && (
        <>
          {on && stage && tactics && (
            <TacticsLayer
              stage={stage}
              tactics={tactics}
              aim={spellAim}
              noticed={noticed}
              hidden={hiddenIds}
              castOf={castOf}
              portraits={Object.fromEntries(toldCharacters.map((c) => [c.id, portrait(c)]))}
              up={lensUp}
              focusId={tacticsFocus}
              chosenId={tacticsChosen}
              rail={!activePanel && !card && !examineInfo}
              compact={compact}
              dockHeight={dockHeight}
              onChoose={chooseInFight}
              onHover={lookAt}
            />
          )}
          {canStep && stage && stepCast && cardActor && floor && (
            <StepLayer
              stage={stage}
              floor={floor}
              heroId={cardActor.id}
              castId={stepCast}
              characters={toldCharacters as unknown as readonly Aware[]}
              fight={Boolean(combatMode)}
              encounterId={shown?.encounterId}
              game={save.adventure}
              story={toldBeats}
              jump={jumping}
              sneak={sneaking}
              compact={compact}
              pointer={stepPointer}
              onStep={(command) => void takeStep(command)}
            />
          )}
          {on && stage && stageLabels.length > 0 && (
            <StageHotspots
              dockHeight={dockHeight}
              // In a fight the lens tags the creatures (./tactics-layer), and these are the things and the ways out.
              items={tactics ? stageLabels.filter((l) => !tactics.targets.some((t) => t.id === l.id)) : stageLabels}
              hoveredKey={hoveredTarget ? `${hoveredTarget.kind}:${hoveredTarget.id}` : null}
              hoverDetail={stroll?.detail}
              revealed={altHeld || revealPinned}
              compact={compact}
              onSelect={(item) => {
                setRevealPinned(false)
                applyStageClick(item.kind === "npc" ? { kind: "cast", id: item.id } : { kind: "hotspot", id: item.id })
              }}
            />
          )}
          {on && stage && combatCallouts.length > 0 && (
            <CombatCallouts
              items={combatCallouts}
              anchor={(id) => stage.project(id)}
              onExpire={expireCallout}
              compact={compact}
            />
          )}
          {on && stage && speech.length > 0 && !(mendKey && care.kind === "rescue") && (
            <Bubbles
              compact={compact}
              moving={() => stage.cameraMoving}
              backdrop={() => stage.thumbnail()}
              bubbles={speech.map((l, i) => ({ key: paragraph * 100 + i, anchor: () => stage.project(l.cast.id), text: l.text, named: true }))}
            />
          )}
          {on && stage && barks.length > 0 && (
            <Barks
              compact={compact}
              moving={() => stage.cameraMoving}
              barks={barks.map(({ cast, ...bark }) => ({ ...bark, anchor: () => stage.project(cast) }))}
              onDone={endBark}
            />
          )}
          <Presence show={on && showDialoguePlate && Boolean(voice)} motion="fade" asChild>
            {voice && <Plate compact={compact} line={{ key: paragraph, side: "right", ...voice }} />}
          </Presence>
          {on && revealing && !opening && (
            <InitiativeReveal
              key={revealFor}
              title={shown?.title}
              order={toldCharacters.filter((c) => !isDead(c) && !hasFled(c)).map((c) => ({ id: c.id, name: c.name, portrait: portrait(c), npc: c.type === "npc", initiative: c.initiative }))}
              compact={compact}
              onDone={() => setRevealFor(null)}
            />
          )}
          {on && announcing && !opening && shown?.title && (
            <EncounterTitle
              key={enteredFor}
              title={shown.title}
              label={scene?.location ?? save?.adventure.title ?? "Entering"}
              compact={compact}
              onDone={() => setEnteredFor(null)}
            />
          )}
          <Presence show={on && Boolean(restNow) && !revealing} motion="rise" asChild>
            {restNow && (
              <RestHearth
                key={`${turn?._id}:${restNow.from}`}
                kind={restNow.kind}
                morning={restMorning}
                heroes={hearth(restingId)}
                detail={mendKey && elapsed >= 0 && care?.target === restingId ? outcome : undefined}
                compact={compact}
                // To the side, since the camera holds the hero who rests in the middle.
                className={`absolute z-raised ${compact ? "top-16 right-3 w-[min(330px,calc(100%-24px))]" : `right-5 lg:right-11 ${props.observing ? "top-44" : "top-28"} w-[min(480px,calc(100%-40px))]`}`}
              />
            )}
          </Presence>
          {on && taken && mendKey && !restNow && patients.length > 0 && !revealing && (
            <div key={mendKey} className="pointer-events-none absolute inset-0 z-10">
              <div ref={edge} className="absolute inset-0 opacity-0" style={{ background: "radial-gradient(ellipse,transparent 31%,#07111de6 100%)" }} />
              <Mending people={patients} inOrder={combatMode || !!props.observing} finished={elapsed >= 0}
                label={elapsed < 0 && care.kind === "rescue" ? "Binding wounds" : care.label} detail={outcome} />
            </div>
          )}
          <Presence show={on && (combatMode || Boolean(props.observing && toldCharacters.some((c) => c.type === "pc"))) && !revealing && !(showPrompt && rollCentered)} motion="drop" asChild>
            <TurnOrder
              order={(combatMode ? toldCharacters : toldCharacters.filter((c) => c.type === "pc")).map((c) => {
                const standing = standingOf(c, toldSheets[c.id])
                const conditions = conditionLabel(c)
                return { id: c.id, name: c.name, portrait: portrait(c), wraps: wrapsFor(c.id), npc: c.type === "npc", ...(standing ? { standing } : {}), ...(conditions ? { conditions } : {}) }
              })}
              activeId={followedHero?.id ?? (ended ? null : (spotlit?.id ?? null))}
              turnId={ended ? null : (actor?.id ?? null)}
              label={
                followedHero
                  ? `Following ${followedHero.name}`
                  : !combatMode && props.observing
                    ? (ended ? undefined : "Observing · Click a hero to follow")
                    : ended
                      ? undefined
                      : spotlit?.name
              }
              passed={!combatMode || ended || spotlit !== actor ? undefined : passed || undefined}
              compact={compact || (docked && smallOrder)}
              onPick={props.observing ? pickObserverHero : focus}
              onExamine={examine}
              litId={tacticsFocus ?? tacticsChosen}
              onHover={tactics ? lookAt : undefined}
            />
          </Presence>
          {/* The narration and the button that brings it back each have the place to themselves, so one leaves as the other comes. */}
          <div data-tour="story" className={`pointer-events-none absolute z-20 ${scene && !storyFallback && !stageError ? nook : "left-1/2 top-1/2 w-[min(680px,75vw)] -translate-x-1/2 -translate-y-1/2"}`}>
            {/* Down while the next scene's stage is built, so the new place is never read over a still of the last. */}
            <Presence show={on && reading && !opening && !storyWaits} motion="rise" asChild>
              <Narration
                heading={combatMode ? `Round ${combatRound} · ${shown?.title}` : (shown?.title ?? "")}
                badge={paragraphBadge}
                text={text[paragraph]}
                roll={inVR ? undefined : roll}
                rollPace={pace}
                feature={feature}
                index={paragraph}
                count={text.length}
                compact={compact}
                step
                autoMs={inVR ? undefined : continueMs}
                progress={inVR || voiced.status === "off" || busy ? undefined : voiced.progress}
                paused={readingPaused}
                onPause={(next) => dispatch({ type: "SET_PAUSED", paused: next })}
                onReplay={() => replay()}
                onBack={stepBack}
                onNext={stepNext}
                onSkip={() => (past ? toNow() : dispatch({ type: "SKIP_READING" }))}
                onContinue={advance}
                canBack={Boolean(roundBefore)}
                rounds={
                  rounds.length > 1
                    ? {
                        label: at >= 0 ? `${at + 1} / ${rounds.length}` : undefined,
                        onPrev: roundBefore && (() => goTo(roundBefore, "start")),
                        onNext: roundAfter && (() => goTo(roundAfter, "start")),
                      }
                    : undefined
                }
                onNow={past ? toNow : undefined}
                voice={narration.available && narration.phase !== "unsupported" ? { on: Boolean(narratorVoice), status: narratorStatusText(narration), onToggle: speaker } : undefined}
              />
            </Presence>
          </div>
          <div className={`pointer-events-none absolute z-20 flex flex-wrap items-center gap-1.5 ${nook}`} style={dockHeight ? { bottom: dockHeight + 8 } : undefined}>
            <Presence show={on && !reading && !held && !past && Boolean(roundBefore && props.observing)} motion="rise" asChild>
              <div className="pointer-events-auto flex items-center gap-1.5">
                {roundBefore && props.observing && (
                  <Pill onClick={() => goTo(rounds[0], "start", false)}>
                    From start
                  </Pill>
                )}
              </div>
            </Presence>
            {canStep && <StepBar move={raised} jump={jumping} sneak={sneaking} disabled={stepping} compact={compact} onMove={toggleMove} onJump={toggleJump} onSneak={toggleSneak} />}
            {on && !past && !ended && !busy && !reading && !held && !activeCombatSummon && mySummons.length > 0 && (
              <>
                {mySummons.map((s) => (
                  <Pill
                    key={s.id}
                    active={pickedSummonId === s.id}
                    className="pointer-events-auto border-accent/40 text-accent"
                    onClick={() => setPickedSummonId((cur) => (cur === s.id ? null : s.id))}
                  >
                    {s.master?.dismissed ? `Recall ${s.name}` : `Command ${s.name}`}
                  </Pill>
                ))}
              </>
            )}
          </div>
          <Presence show={on && Boolean(listeningHero) && !opening} motion="drop" asChild>
            {listeningHero && (
              <ListenBanner
                speakerName={listeningHero.name}
                speakerPortrait={portrait(listeningHero)}
                target={listeningTarget}
                myHeroName={myHeroDisplay?.name ?? "My Hero"}
                canStepIn={canStepIn}
                compact={compact}
                onReturn={returnFromListen}
                onStepIn={stepInFromListen}
              />
            )}
          </Presence>
          <Presence show={on && !listeningHero && !combatMode && !props.observing && !opening && listenables.length > 0 && (!mode || mode.kind !== "hold")} motion="drop" asChild>
            <ListenStrip
              heroes={listenables.map((h) => {
                const c = turn?.characters.find((x) => x.id === h.heroId)
                return { heroId: h.heroId, name: h.name, portrait: c ? portrait(c) : undefined, target: h.target }
              })}
              compact={compact}
              onListen={startListen}
            />
          </Presence>
          <Presence show={on && !opening && !levelStep && !levelHero && Boolean(listeningHero && turn && props.onVote && props.onClearVote && !held && !past && !ended)} motion="rise" asChild>
            {listeningHero && turn && props.onVote && props.onClearVote && (
              <ListenVoteCard
                speakerName={listeningHero.name}
                target={listeningTarget}
                votes={listeningVotes}
                myVote={myListeningVote}
                suggestions={listeningSuggestions}
                voterLookup={(heroId) => {
                  const voter = turn.characters.find((c) => c.id === heroId)
                  return { name: voter?.name ?? heroId, portrait: voter ? portrait(voter) : undefined }
                }}
                compact={compact}
                busy={busy}
                onVote={(input) => props.onVote!(turn._id, { speakerId: listeningHero.id, ...input })}
                onClearVote={() => props.onClearVote!(turn._id, listeningHero.id)}
              />
            )}
          </Presence>
          <Presence show={showPrompt && !((inVR || inviting) && mode?.kind === "roll")} motion="rise" asChild>
            {mode && (
              <PromptCard
                key={`${turn?._id}:${(held?.actor ?? actor)?.id}:${mode.kind}:${tries}`}
                mode={mode}
                actor={held?.actor ?? cardActor}
                party={party}
                compact={compact}
                onReply={reply}
                onOffer={goWith}
                onOwnWords={() => setOwnWords(wayKey)}
                onAsk={props.onAsk && holdTurn && holdActor && !props.observing && !past ? request => props.onAsk!(holdTurn, holdActor, request) : undefined}
                onReviewStory={journal.length ? () => {
                  setJournalTab("story")
                  setOpen("journal")
                } : undefined}
                onSkip={props.onSkip && humanCount > 1 ? skip : undefined}
                onRoll={(dice, rerolled, extra) => void makeRoll(dice, rerolled, extra)}
                onAssist={props.onAssist ? applyAssist : undefined}
                onPick={pickParty}
                listenable={listenableMap}
                onListen={listenables.length ? startListen : undefined}
                votes={speakerVotes}
                onContinue={held && !props.busy ? leaveRoll : undefined}
                onTop={onTop}
                draft={draft}
                onDraft={setDraft}
                target={replyTarget}
                onClearTarget={() => setReplyTarget(null)}
                forcedRoll={turn && actor ? save.rolls?.[`${turn._id}:${actor.id}`] : undefined}
                rollPace={cardPace}
                unworkable={unworkable?.key === `${turn?._id}:${cardActor?.id}` ? unworkable.list : undefined}
              />
            )}
          </Presence>
          <Presence show={on && Boolean(ended && !busy && !reading)} motion="rise" asChild>
            <div
              className={cn(
                panel,
                "absolute bottom-20 left-1/2 z-raised w-[min(92vw,34rem)] -translate-x-1/2 p-6 text-center text-balance",
                props.endNext &&
                  "grid max-h-[calc(100%-7rem)] overflow-y-auto [@media(max-height:900px)]:w-[min(94vw,52rem)] [@media(max-height:900px)]:grid-cols-[1fr_1.1fr] [@media(max-height:900px)]:gap-x-5 [@media(max-height:520px)]:bottom-3 [@media(max-height:520px)]:max-h-[calc(100%-1.5rem)] [@media(max-height:520px)]:p-4"
              )}
            >
              <div>
                <div className="text-4xs tracking-label text-accent">THE END</div>
                <p className="mt-2 mb-4 font-display text-2xl [@media(max-height:520px)]:mt-1 [@media(max-height:520px)]:mb-2 [@media(max-height:520px)]:text-lg">{save.adventure.title}</p>
                {epilogues.length > 0 && (
                  <div className={cn("mb-4 max-h-[38vh] space-y-2.5 overflow-y-auto pr-1 text-left", props.endNext && "[@media(max-height:520px)]:mb-3 [@media(max-height:520px)]:max-h-[28vh]")}>
                    {epilogues.map((entry) => {
                      const hero = latest?.characters.find((c) => c.id === entry.characterId)
                      const src = hero ? portrait(hero) : undefined
                      return (
                        <div key={entry.characterId} className={`${inset} flex gap-3.5 p-3`}>
                          <Portrait src={src} name={entry.name} dead={entry.fallen} className="h-[62px] w-[50px]" />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                              <span className="font-display text-sm">{entry.name}</span>
                              <span className="text-3xs tracking-label text-accent/90 uppercase">{entry.epithet}</span>
                            </div>
                            <p className="mt-1 text-xs leading-relaxed text-wrap text-muted-foreground">{entry.text}</p>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
              {props.endNext && <div className="mb-4 [@media(max-height:900px)]:col-start-2 [@media(max-height:900px)]:row-span-2 [@media(max-height:900px)]:row-start-1 [@media(max-height:900px)]:mb-0">{props.endNext(latest?.encounterId)}</div>}
              <div>
                {owed.length > 0 && (
                  <div className="mb-3 flex flex-wrap justify-center gap-2">
                    {owed.map((c) => (
                      <Pill key={c.id} variant="primary" onClick={() => latest && dispatch({ type: "OPEN_LEVEL", turnId: latest._id, heroId: c.id })}>
                        Level Up {c.name}
                      </Pill>
                    ))}
                  </div>
                )}
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {props.endActions}
                  {rounds.length > 0 && (
                    <Pill onClick={() => (rounds[0]._id === live?._id ? replay(false) : goTo(rounds[0], "start", false))}>
                      Replay
                    </Pill>
                  )}
                  <Pill onClick={() => setOpen("journal")}>
                    Journal
                  </Pill>
                </div>
                {props.onFeedback && (
                  <EndingRating
                    sent={endingSent}
                    onRate={(rating) => {
                      setFeedbackStart({ kind: "ending", rating })
                      setOpen("feedback")
                    }}
                  />
                )}
              </div>
            </div>
          </Presence>
          <Presence show={on && !opening && levelStep && !levelHero} motion="rise" asChild>
            <div className="absolute bottom-28 left-1/2 z-raised flex -translate-x-1/2 flex-wrap justify-center gap-2">
              {owed.map((c) => (
                <Pill key={c.id} variant="primary" onClick={() => latest && dispatch({ type: "OPEN_LEVEL", turnId: latest._id, heroId: c.id })}>
                  Level Up {c.name}
                </Pill>
              ))}
              <Pill onClick={() => latest && dispatch({ type: "DEFER_LEVEL", turnId: latest._id })}>Later</Pill>
            </div>
          </Presence>
          <Presence show={on && Boolean(levelHero?.sheet && latest)} motion="fade" asChild>
            {levelHero?.sheet && latest && (
              <div className="absolute inset-0 z-panel flex items-center justify-center bg-black/60 p-3">
                <LevelUp
                  hero={levelHero.name}
                  portrait={portrait(levelHero)}
                  sheet={levelHero.sheet}
                  compact={compact}
                  className={compact ? "max-h-full w-[min(480px,100%)]" : "max-h-[88%] w-[min(600px,100%)]"}
                  onClose={() => dispatch({ type: "CLOSE_LEVEL", relevant })}
                  onTake={async (choices) => {
                    const refused = await props.onLevel?.(latest._id, levelHero.id, choices)
                    if (!refused) dispatch({ type: "CLOSE_LEVEL", relevant })
                    return refused
                  }}
                />
              </div>
            )}
          </Presence>
          {on && gained && !levelHero && <LevelGained key={`${gained.id}:${gained.level}`} hero={gained.name} level={gained.level} kind={gained.kind} compact={compact} onDone={() => setGained(null)} />}
          {on && tourOpen && !(scene && (!files.ready || !stage)) && <Tour compact={compact} onDone={tour.done} stops={narration.available && narration.phase !== "unsupported" ? undefined : TOUR_UNVOICED} />}
          <Presence show={on && !tourOpen && asking} motion="drop" asChild>
            <NarratorOffer
              setup={narration}
              decline="Not Now"
              compact={compact}
              className={`absolute left-1/2 z-raised -translate-x-1/2 ${compact ? "top-16" : "top-28"}`}
              onAccept={() => {
                narratorOn()
                setVoiceAsk(false)
              }}
              onDecline={() => setVoiceAsk(false)}
              onRetry={warmNarrator}
            />
          </Presence>
          <Presence show={on && !tourOpen && !asking && Boolean(tips.tip)} motion="drop" asChild>
            {tips.tip && (
              <TipCard
                key={tips.tip}
                tip={tips.tip}
                compact={compact}
                className={`absolute z-raised ${rollCentered ? (compact ? "bottom-14 left-3 max-w-[300px]" : "bottom-36 left-10") : `left-1/2 -translate-x-1/2 ${compact ? "top-16" : "top-28"}`}`}
                onSeen={() => tips.tip && tips.seen(tips.tip)}
                onNone={tips.none}
              />
            )}
          </Presence>
          <Presence show={on && hitDiceShown && !tips.tip && !asking} motion="rise" asChild>
            {hitDice && hitDiceKey && hitDiceHero && (
              <HitDiceCard
                key={hitDiceKey}
                hero={hitDiceHero.name}
                portrait={portrait(hitDiceHero)}
                offer={hitDice}
                party={hearth(hitDice.heroId)}
                compact={compact}
                className={`absolute left-1/2 z-raised -translate-x-1/2 ${compact ? "top-16 w-[min(430px,calc(100%-24px))]" : "top-28 w-[min(520px,calc(100%-40px))]"}`}
                onSpend={(count) => spendHitDice(count)}
                onDismiss={() => setHitDiceSeen((seen) => ({ ...seen, dismissed: [...seen.dismissed, hitDiceKey] }))}
              />
            )}
          </Presence>
          <Presence show={on && restSpellsShown && !tips.tip && !asking} motion="rise" asChild>
            {restSpells && restSpellsKey && restSpellsHero && (
              <PrepareSpellsCard
                key={restSpellsKey}
                hero={restSpellsHero.name}
                portrait={portrait(restSpellsHero)}
                offer={restSpells}
                compact={compact}
                className={`absolute left-1/2 z-raised -translate-x-1/2 ${compact ? "top-16 w-[min(460px,calc(100%-24px))]" : "top-28 w-[min(560px,calc(100%-40px))]"}`}
                onSave={(spells, classId) => saveRestSpells(spells, classId)}
                onDismiss={() => setRestSpellsDismissed((seen) => (seen.includes(restSpellsKey) ? seen : [...seen, restSpellsKey]))}
              />
            )}
          </Presence>
          <Presence show={on && Boolean(reaction && offerShown)} motion="rise" asChild>
            {reaction && (
              <ReactionCard
                key={`${reaction.npc}:${reaction.expiresAt}`}
                reaction={reaction.offer.id}
                hero={offerHero?.name ?? "A hero"}
                portrait={offerHero ? portrait(offerHero) : undefined}
                expiresAt={reaction.expiresAt}
                clockOffset={props.clockOffset}
                text={reaction.text}
                mine={offerMine}
                answered={reaction.answer !== undefined}
                compact={compact}
                className={`absolute left-1/2 z-raised -translate-x-1/2 ${compact ? "bottom-[50px] w-[min(430px,calc(100%-24px))]" : "bottom-[118px] w-[min(520px,calc(100%-40px))]"}`}
                onTake={() => react(true)}
                onPass={() => react(false)}
              />
            )}
          </Presence>
          <Presence show={on && summonBarShown} motion="rise" asChild>
            {summonOffer && (
              <SummonCommandBar
                key={summonOffer.options.summonId}
                offer={summonOffer}
                compact={compact}
                busy={busy}
                className={`absolute left-1/2 z-raised -translate-x-1/2 ${
                  activeCombatSummon
                    ? compact
                      ? "bottom-[50px] w-[min(430px,calc(100%-24px))]"
                      : "bottom-[118px] w-[min(520px,calc(100%-40px))]"
                    : compact
                      ? "top-16 w-[min(430px,calc(100%-24px))]"
                      : "top-28 w-[min(520px,calc(100%-40px))]"
                }`}
                onCommand={sendSummonCommand}
                onClose={activeCombatSummon ? undefined : () => setPickedSummonId(null)}
              />
            )}
          </Presence>
          <Presence show={on && Boolean(!past && !ended && !busy && !reading && !mode && turn && !offerWaits && !summonBarShown && !(askWatch && turn !== latest) && !(autoContinue && continueKey && continued !== continueKey))} motion="rise" asChild>
            {turn && (
              <div className={`${panel} absolute bottom-28 left-1/2 z-raised -translate-x-1/2 p-6 text-center`}>
                <p className={`${passed ? "mb-1" : "mb-3"} font-serif text-xl`}>{askWatch ? "Keep Watching?" : actor ? `${actor.name}’s Turn` : "The Round Is Complete"}</p>
                {passed && <p className="mb-3 font-serif text-sm text-roll-failure">Passed Over · {passed}</p>}
                {/* Another player's hero acts from their own screen. */}
                {askWatch ? (
                  <>
                    <p className="mb-3 text-sm text-muted-foreground">Paused after {pauseEvery} rounds to save your AI usage.</p>
                    <Button
                      variant="epic"
                      size="xs"
                      className="py-1.5 text-sm"
                      onClick={() => adventureId && latestOrder !== undefined && setWatchMark({ adventureId, order: latestOrder })}
                    >
                      Keep Watching
                    </Button>
                  </>
                ) : actor?.type === "pc" && !aiActor ? (
                  <p className="text-sm text-muted-foreground">Waiting for {actor.name.split(" ")[0]}</p>
                ) : props.onContinue ? (
                  <Button variant="epic" size="xs" className="py-1.5 text-sm" onClick={() => props.onContinue?.(turn._id)}>
                    {!actor ? "Continue adventure" : aiActor ? `Continue ${actor.name.split(" ")[0]}'s turn` : "Continue NPC turn"}
                  </Button>
                ) : (
                  <p className="text-sm text-muted-foreground">{!actor ? "Waiting to continue" : `Waiting for ${actor.name.split(" ")[0]}`}</p>
                )}
              </div>
            )}
          </Presence>
          <Presence show={on && (open === "journal" || open === "chat")} motion="right" asChild>
            <Journal
              turns={journal}
              chat={chat}
              quests={props.journal?.quests}
              lore={props.journal?.lore}
              unread={journalNew}
              compact={compact}
              onClose={() => setOpen(null)}
              tab={open === "chat" ? "chat" : journalTab}
              onTab={(tab) => {
                if (tab !== "chat") setJournalTab(tab)
                setOpen(tab === "chat" ? "chat" : "journal")
              }}
              onChat={props.onChat}
            />
          </Presence>
          <Presence show={on && open === "map" && Boolean(city)} motion="pop" asChild>
            {city && <CityMapPanel map={city.map} trail={city.trail} compact={compact} onClose={() => setOpen(null)} />}
          </Presence>
          {on && open === "floor" && hasFloorPlan && shown && props.renderFloorPlan?.({
            encounterId: shown.encounterId,
            drift: shown.drift,
            characters: shown.characters,
            activeId: actor?.id,
            canMove: Boolean(canClickToActRef.current && turn && actor),
            fight: Boolean(combatMode),
            onMove: (destination) => {
              if (!turn || !actor) return
              setOpen(null)
              void props.onReply(turn._id, actor.id, destination.text, destination.target, "hotspot").then((ok) => {
                if (ok) {
                  setDraft("")
                  setReplyTarget(null)
                }
              })
            },
            onStageMove: (destination) => {
              setReplyTarget(destination.target)
              setDraft((prev) => (prev.trim() ? prev : destination.text))
              setOpen(null)
            },
            onCastSpell: (destination) => {
              if (!turn || !actor) return
              setOpen(null)
              void props.onReply(turn._id, actor.id, destination.text, destination.target, "hotspot").then((ok) => {
                if (ok) {
                  setDraft("")
                  setReplyTarget(null)
                }
              })
            },
            onStageSpell: (destination) => {
              aimText.current = destination.text
              setReplyTarget(destination.target)
              setDraft((prev) => (prev.trim() ? prev : destination.text))
              setOpen(null)
            },
            onClose: () => setOpen(null),
          })}
          <Presence show={on && partyOpen && !card && !examineInfo} motion="right" asChild>
            <PartyPanel
              key={save.adventure._id}
              name={save.adventure.partyName}
              onName={latest && props.onNameParty?.bind(null, latest._id)}
              tab={open === "pack" ? "pack" : "party"}
              onTab={setOpen}
              party={members}
              turnId={ended ? null : (actor?.id ?? null)}
              onSheet={openSheet}
              pack={save.adventure.partyPack}
              heroes={packHeroes}
              initialHeroId={packHeroId}
              compact={compact}
              onClose={() => setOpen(null)}
              onTransfer={
                latest && props.onInventory
                  ? async (characterId, op) => {
                      await props.onInventory?.(latest._id, characterId, { kind: "transfer", op })
                    }
                  : undefined
              }
            />
          </Presence>
          <Presence show={on && open === "merchant" && Boolean(activeMerchant && props.onTrade)} motion="right" asChild>
            {activeMerchant && (
              <MerchantSheet
                merchant={activeMerchant}
                state={save.adventure.merchants?.[activeMerchant.id]}
                heroes={tradeHeroes}
                partyPack={save.adventure.partyPack}
                initialHeroId={cardCharacter?.type === "pc" ? cardCharacter.id : undefined}
                inCombat={liveFighting}
                compact={compact}
                onClose={() => setOpen(null)}
                onTrade={
                  latest && props.onTrade
                    ? async (characterId, action) => Boolean(await props.onTrade?.(latest._id, characterId, action))
                    : undefined
                }
              />
            )}
          </Presence>
          <Presence show={on && Boolean(examineInfo)} motion="right" asChild>
            {examineInfo && <ExamineCard info={examineInfo} compact={compact} onClose={() => setExamineId(null)} onSheet={() => openSheet(examineInfo.id)} />}
          </Presence>
          <Presence show={on && Boolean(card)} motion="right" asChild>
            {card && (
              <CharacterCard
                info={card}
                compact={compact}
                onClose={() => setCardId(null)}
                onOrders={(changed) => {
                  if (latest && cardCharacter) void props.onOrders?.(latest._id, cardCharacter.id, { ...cardOrders, ...changed })
                }}
                onInventory={
                  latest && cardCharacter && props.onInventory
                    ? async (action) => {
                        await props.onInventory?.(latest._id, cardCharacter.id, action)
                      }
                    : undefined
                }
                onOpenPartyPack={() => {
                  setPackHeroId(cardCharacter?.id)
                  setCardId(null)
                  setOpen("pack")
                }}
                onBrowseMerchant={
                  props.onTrade
                    ? (id) => {
                        setCardId(null)
                        setMerchantId(id)
                        setOpen("merchant")
                      }
                    : undefined
                }
                onRespec={
                  latest && cardCharacter && cardCharacter.type === "pc" && cardCharacter.sheet && props.controls(cardCharacter) && props.onRespec && !inFight(latest)
                    ? () => {
                        setCardId(null)
                        setRespecHeroId(cardCharacter.id)
                      }
                    : undefined
                }
              />
            )}
          </Presence>
          {on && respecHero?.sheet && latest && props.onRespec && (
            <RespecHero
              hero={respecHero.name}
              portrait={portrait(respecHero)}
              sheet={respecHero.sheet}
              onClose={() => setRespecHeroId(null)}
              onSave={async (choices) => {
                const refused = await props.onRespec?.(latest._id, respecHero.id, choices)
                if (!refused) setRespecHeroId(null)
                return refused
              }}
            />
          )}
          <Presence show={on && open === "feedback" && Boolean(props.onFeedback)} motion="right" asChild>
            {props.onFeedback && (
              <FeedbackPanel
                // A star on the closing panel reopens it as the ending's form.
                key={`${feedbackStart.kind}:${feedbackStart.rating ?? 0}:${feedbackStart.attachDiagnostics ? 1 : 0}`}
                start={feedbackStart}
                context={{
                  adventure: save.adventure.title,
                  plan: save.adventure.planId,
                  adventureId: String(save.adventure._id ?? ""),
                  encounter: shown?.encounterId ?? "",
                  turn: shown?._id ?? "",
                  turnOrder: String(shown?.order ?? ""),
                  gm: [save.provider, save.model].filter(Boolean).join(" "),
                  ...(props.playtestingSessionId ? { playtestingSessionId: props.playtestingSessionId } : {}),
                }}
                diagnosticsSummary={props.diagnosticsSummary}
                compact={compact}
                gate={props.feedbackGate}
                onSend={props.onFeedback}
                onSent={(kind) => kind === "ending" && setEndingSentFor({ adventureId, value: true })}
                onClose={closePanel}
              />
            )}
          </Presence>
          <Presence show={on && open === "settings"} motion="drop" asChild>
            <section ref={settingsPanelRef} className={`${panel} absolute right-10 top-24 z-panel max-h-[calc(100vh-7rem)] w-80 overflow-y-auto p-6`}>
              <Heading variant="h3" as="h2" className="mb-4 whitespace-nowrap">Scene Settings</Heading>
              {props.hostSettings}
              <Heading variant="h6" as="h3" className="mb-2 text-muted-foreground">Story speed</Heading>
              <div className="mb-4 flex gap-2">
                {(["Normal", "Relaxed"] as const).map((option) => (
                  <Pill key={option} active={speed === option} aria-pressed={speed === option} onClick={() => chooseSpeed(option)}>
                    {option}
                  </Pill>
                ))}
              </div>
              <Heading variant="h6" as="h3" className="mb-2 text-muted-foreground">Graphics</Heading>
              <div className="mb-4 flex gap-2">
                {(["balanced", "high", "ultra"] as const).map((t) => (
                  <Pill
                    key={t}
                    className="capitalize"
                    disabled={!stage}
                    active={stage?.tier === t}
                    onClick={() => {
                      stage?.setTier(t)
                      bumpStageSettings((n) => n + 1)
                      props.onSettingsChanged?.({ graphicsTier: t })
                    }}
                  >
                    {t}
                  </Pill>
                ))}
              </div>
              <Heading variant="h6" as="h3" className="mb-2 text-muted-foreground">Stage</Heading>
              <div className="flex gap-2">
                <Pill
                  disabled={!stage}
                  active={Boolean(stage?.motion)}
                  onClick={() => {
                    if (stage) {
                      stage.motion = !stage.motion
                      bumpStageSettings((n) => n + 1)
                      props.onSettingsChanged?.({ stageMotion: stage.motion })
                    }
                  }}
                >
                  Motion {stage?.motion ? "on" : "off"}
                </Pill>
                <Pill
                  active={sound}
                  onClick={() => {
                    setSoundOn(!sound)
                    setSound(!sound)
                  }}
                >
                  Sound {sound ? "on" : "off"}
                </Pill>
              </div>
              <Heading variant="h6" as="h3" className="mb-2 mt-5 text-muted-foreground">Volume</Heading>
              <div className="flex flex-col gap-1">
                {VOLUME_KINDS.map((kind) => (
                  <VolumeSlider key={kind} kind={kind} disabled={!sound} />
                ))}
              </div>
              {narration.available && (
                <>
                  <Heading variant="h6" as="h3" className="mb-2 mt-5 text-muted-foreground">Narrator</Heading>
                  <div className="flex flex-wrap gap-2">
                    <Pill active={!narratorVoice} disabled={narration.phase === "unsupported"} onClick={() => setNarratorVoice(null)}>
                      Off
                    </Pill>
                    {/* A guest hears the host's voice, so they only turn it on. */}
                    {voiceIsHosts() && (
                      <Pill active={Boolean(narratorVoice)} onClick={() => setNarratorVoice("bf_emma")}>
                        On
                      </Pill>
                    )}
                    {!voiceIsHosts() && NARRATOR_VOICES.map((v) => (
                      <Pill key={v.id} active={narratorVoice === v.id} disabled={narration.phase === "unsupported"} onClick={() => setNarratorVoice(v.id)}>
                        {v.label}
                      </Pill>
                    ))}
                  </div>
                  <NarratorStatus setup={narration} className="mt-3" onRetry={warmNarrator} onOff={() => setNarratorVoice(null)} />
                </>
              )}
              <div className="mt-4 flex flex-wrap gap-2">
                <Pill onClick={() => setHidden(true)}>Hide UI</Pill>
                <Pill disabled={!stage} onClick={() => void savePhoto()}>
                  Save photo
                </Pill>
                <Pill onClick={() => setOpen("shortcuts")}>Shortcuts · ?</Pill>
              </div>
            </section>
          </Presence>
          <Presence show={on && open === "shortcuts"} motion="drop" asChild>
            <section ref={shortcutsPanelRef} className={`${panel} absolute right-10 top-24 z-panel w-80 p-6`} aria-label="Keyboard shortcuts">
              <div className="mb-4 flex items-center justify-between gap-2">
                <Heading variant="h2">Shortcuts</Heading>
                <Pill onClick={closePanel}>Close</Pill>
              </div>
              <dl className="space-y-2 text-xs">
                {STAGE_SHORTCUTS.map((item) => (
                  <div key={item.keys} className="flex items-center justify-between gap-4">
                    <dt className="text-muted-foreground">{item.label}</dt>
                    <dd className="shrink-0 rounded border border-foreground/20 bg-foreground/5 px-2 py-0.5 font-mono text-4xs text-foreground">{item.keys}</dd>
                  </div>
                ))}
              </dl>
            </section>
          </Presence>
        </>
      )}
      <Presence show={hidden} motion="rise" asChild>
        <div className="absolute bottom-4 right-4 z-overlay flex items-center gap-2">
          {stage && (
            <Pill onClick={() => void savePhoto()}>
              Save photo
            </Pill>
          )}
          <Pill onClick={() => setHidden(false)}>Show interface · H</Pill>
        </div>
      </Presence>
      {props.children}
      <Presence show={Boolean(stageErrorSummary)} motion="drop" asChild>
        {stageErrorSummary && (
          <div
            role="alert"
            data-stage-error={stageErrorSummary.kind}
            className={`${panel} absolute left-1/2 top-24 z-alert w-[min(560px,90vw)] -translate-x-1/2 p-4 text-sm`}
          >
            <p className="font-display text-base text-foreground">{stageErrorSummary.title}</p>
            <p className="mt-1.5 leading-relaxed text-foreground/80">{stageErrorSummary.body}</p>
            {stageErrorSummary.detail && <p className="mt-2 font-mono text-xs text-foreground/55">{stageErrorSummary.detail}</p>}
            <div className="mt-3 flex flex-wrap gap-2">
              <Pill variant="primary" onClick={retry3d}>
                Retry 3D stage
              </Pill>
              {save ? (
                <Pill onClick={enterStoryFallback}>Continue in Story View</Pill>
              ) : (
                <Pill onClick={() => setDismissedStageError(stageError)}>Dismiss</Pill>
              )}
              {save && props.onFeedback && (
                <Pill variant="outline" onClick={reportStageIssue}>
                  Report issue
                </Pill>
              )}
              {props.diagnosticsSummary && (
                <Pill variant="outline" onClick={copyStageDiagnostics}>
                  {copiedStageDiag ? "Copied diagnostics" : "Copy diagnostics"}
                </Pill>
              )}
            </div>
          </div>
        )}
      </Presence>
    </StageHud>
  )
}

// Development only, with VITE_D20_TRACE: each shot with the first words of the paragraph it is for, where the cast
// stands for it, and where the camera has got to once it settles, with the nearest of them, so a lens inside someone
// shows in the log. Once settled, who is in the picture: "in" well inside it, "edge" in its outer tenth, where a figure
// is cut off, "off" out of it. A paragraph framed on no one, or on the wrong one, reads plainly off the log. A view of a
// place with no one in it, as the tree line a noise came from, is "NO ONE IN FRAME" too, and may be meant.
function traceShot(stage: Stage, paragraph: number, which: unknown, take: Take | null, cast: readonly { id: string; x: number; z: number; height: number }[], words = "") {
  if (!import.meta.env.DEV || !import.meta.env.VITE_D20_TRACE) return
  const r = (n: number) => Math.round(n * 100) / 100
  const who = cast.map((c) => `${c.id}@${r(c.x)},${r(c.z)} h${r(c.height)}${stage.isDown(c.id) ? " down" : ""}`).join("; ")
  traceLine(`shot p${paragraph} ${take?.label ?? (typeof which === "string" ? which : "view")} ${JSON.stringify(take?.shot ?? which)} | ${who} | "${words.slice(0, 70)}"`)
  setTimeout(() => {
    const camera = stage.camera
    const p = camera.position
    const near = cast.map((c) => ({ id: c.id, d: Math.hypot(c.x - p.x, c.z - p.z), height: c.height })).sort((a, b) => a.d - b.d)[0]
    // A lens nearer a figure's middle than its body is wide is inside it: the picture is all feathers or cloak.
    const inside = near && p.y < near.height && near.d < Math.max(0.35, near.height * 0.22) ? ` | LENS INSIDE ${near.id}` : ""
    camera.updateMatrixWorld()
    // Each figure by its head and its chest, as the lens sees them: -1 to 1 across the picture, behind the lens past 1 in
    // depth. The better of the two counts, so a face in close-up is in.
    const where = (x: number, y: number, z: number) => {
      const v = p.clone().set(x, y, z).project(camera)
      return v.z > 1 || Math.abs(v.x) > 1 || Math.abs(v.y) > 1 ? 2 : Math.abs(v.x) > 0.8 || Math.abs(v.y) > 0.8 ? 1 : 0
    }
    const seen = cast.map((c) => `${c.id} ${["in", "edge", "off"][Math.min(where(c.x, c.height * 0.92, c.z), where(c.x, c.height * 0.55, c.z))]}`)
    const none = cast.length > 0 && seen.every((s) => s.endsWith(" off"))
    traceLine(`camera p${paragraph} at ${r(p.x)},${r(p.y)},${r(p.z)} nearest ${near?.id} ${near ? r(near.d) : "-"}m | ${seen.join(", ")}${none ? " | NO ONE IN FRAME" : ""}${inside}`)
  }, 2500)
}

// While a scene's files download: a quiet pulse, and a bar once the wait looks longer than a few seconds. `ready` is
// a game that has loaded and waits on the player's answer to what the screen asks (`children`), and `cover` keeps a
// stage already built out of sight behind it.
function SceneLoading({ progress, ready = false, cover = false, children }: { progress: number | null; ready?: boolean; cover?: boolean; children?: ReactNode }) {
  return (
    <div className={`pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 ${cover ? "bg-black" : ""}`}>
      <div className={`font-display text-sm tracking-[0.2em] text-brass-pale uppercase ${ready ? "" : "animate-pulse"}`} role="status" aria-live="polite">
        {ready ? "Game Ready" : "Loading"}
      </div>
      {progress !== null && (
        <div className="h-[3px] w-48 overflow-hidden bg-black/50 shadow-[0_0_0_1px_#0008]" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
          <div className="h-full bg-brass-pale transition-[width] duration-500 ease-out" style={{ width: `${Math.round(progress * 100)}%` }} />
        </div>
      )}
      {children}
    </div>
  )
}
