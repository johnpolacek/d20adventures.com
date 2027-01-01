import { playableHero } from "@d20/gm-core/character/hero-draft"
import type { FigurePolicy, HostFigureCapabilities, PortraitPolicy } from "@d20/gm-core/host/figures"
import type { DifficultyMode } from "@d20/gm-core/sheet/difficulty"
import type { WayOffer } from "@d20/gm-core/services/way-offer"
import type { JournalData } from "@d20/gm-core/story/journal-book"
import { useCallback, useEffect, useRef, useState } from "react"
import { Presence, Swap } from "@d20/ui/presence"
import { Pill, panel } from "@d20/ui/stage/hud"
import { cn } from "@/lib/utils"
import type { HostedSummary } from "../../../lib/host/server"
import type { AdventureInfo, CatalogInfo, GameCommand } from "../runtime/game"
import type { Hero, HeroCommand, PartyChoice } from "../runtime/heroes"
import type { HostedState, HostResponse } from "../runtime/host-commands"
import type { LocalFigureOption } from "../runtime/local-figures"
import type { Save, SaveSummary } from "../runtime/store"
import { AccountBadge, AccountNotice, FeedbackLink, LinkGate, useAccount } from "./account"
import { AppHeader } from "./app-header"
import { autopilot, mark } from "./autopilot"
import {
  clearFalKey,
  clearOpenAiConfig,
  type GmModel,
  gmModel,
  type HostWorkerState,
  host,
  hostRunning,
  hostStart,
  hostStop,
  isFullscreen,
  type OpenAiConfigInfo,
  openaiConfigInfo,
  openSite,
  send,
  setFalKey,
  setOpenAiConfig,
  ask,
  suggest,
  testHttpProvider,
  toggleFullscreen,
} from "./bridge"
import { partyOf } from "./carry"
import { sendFeedback } from "./feedback"
import type { FigureArt } from "./figures"
import { FullscreenButton } from "./fullscreen"
import { claudeWindowLimited, isUsageLimit } from "../runtime/usage-limit.mjs"
import { GameMasterPicker, gmDisplayLabel } from "./gm-picker"
import { HeroCreator, type HeroIdea, type HeroMaking } from "./hero-creator"
import { Home } from "./home"
import { hostedArt, hostedFigures, hostedPending, hostedSave, hostedWork, myHeroIds, useHostedAsk, useHostedSuggest } from "./hosted"
import { HostedLobby } from "./hosted-lobby"
import { HostedSeatsDrawer } from "./hosted-seats-drawer"
import { useHostedVoice } from "./hosted-voice"
import { type Locked, NewGame } from "./new-game"
import { PROD_SITE_URL, siteHostLabel } from "./site"
import { AdventuresPage, CharactersPage, type Page, SettingsPage } from "./pages"
import {
  CommandQueue,
  type CommandMode,
  type CommandQueueState,
  escapeUserRoute,
  HostedPollController,
  resolveAppRoute,
  type UserRoute,
} from "./play-machine"
import { useRealm } from "./realm"
import { usePackageFloor } from "./stage-data"
import { StagePlay } from "./stage-play"
import { UpdateDialog, UpdatePill, useUpdateCheck } from "./update-notice"
import { clearDiagnosticSceneContext, formatDiagnosticsForFeedback, getDiagnostics, setDiagnosticSceneContext, subscribeDiagnostics } from "./diagnostics"
import { usePlaytesting } from "./playtesting"
import { PlaytestingOptInDialog } from "./playtesting-prompt"

// A call the app could not make at all, told as one the website refused.
const failed = (error: unknown): HostResponse => ({ error: String(error) })

export function DesktopGame() {
  const [save, setSave] = useState<Save | null>(null)
  const [journal, setJournal] = useState<JournalData | null>(null)
  const [offers, setOffers] = useState<Record<string, WayOffer>>({})
  const [loaded, setLoaded] = useState(false)
  const [providers, setProviders] = useState<string[]>([])
  const [provider, setProvider] = useState(() => {
    try {
      return localStorage.getItem("gm-provider") || "claude"
    } catch {
      return "claude"
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem("gm-provider", provider)
    } catch {}
  }, [provider])
  // Per-provider model picked for the GM (Claude alias or Antigravity slug). Kept between launches.
  const [pickedModels, setPickedModels] = useState<Record<string, string>>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("gm-picked-models") ?? "{}") as Record<string, string>
      const legacy = localStorage.getItem("gm-claude-model")
      if (legacy && !saved.claude) saved.claude = legacy
      return saved
    } catch {
      return {}
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem("gm-picked-models", JSON.stringify(pickedModels))
      if (pickedModels.claude) localStorage.setItem("gm-claude-model", pickedModels.claude)
    } catch {}
  }, [pickedModels])
  // What each installed CLI runs as the GM. Each is asked once and answers in its own time, so a slow one holds up
  // no other. The last answers are kept, so the picker has them at once the next time the app opens.
  const [models, setModels] = useState<Record<string, GmModel>>(() => {
    try {
      return JSON.parse(localStorage.getItem("gm-models") ?? "{}")
    } catch {
      return {}
    }
  })
  useEffect(() => localStorage.setItem("gm-models", JSON.stringify(models)), [models])
  const rawPickedModel = pickedModels[provider]
  const providerOptions = models[provider]?.options
  const pickedModel = providerOptions?.length && rawPickedModel && !providerOptions.some((o) => o.value === rawPickedModel) ? undefined : rawPickedModel
  const pickGm = (p: string, model?: string) => {
    setProvider(p)
    setPickedModels((cur) => {
      const next = { ...cur }
      if (model) next[p] = model
      else delete next[p]
      return next
    })
  }
  const askedModels = useRef(new Set<string>())
  useEffect(() => {
    for (const p of providers) {
      if (askedModels.current.has(p)) continue
      askedModels.current.add(p)
      gmModel(p).then(
        (res) => setModels((cur) => ({ ...cur, [p]: res.model ?? {} })),
        () => {}
      )
    }
  }, [providers])
  const [adventures, setAdventures] = useState<AdventureInfo[]>([])
  const [adventure, setAdventure] = useState("welcome-to-kordavos")
  // Set once the player picks an adventure, so loading never moves their choice.
  const pickedAdventure = useRef(false)
  // Every adventure for sale, for the locked ones on the new game screen.
  const [catalog, setCatalog] = useState<CatalogInfo[]>([])
  const [heroes, setHeroes] = useState<Hero[]>([])
  const [saves, setSaves] = useState<SaveSummary[]>([])
  const realm = useRealm()
  const [options, setOptions] = useState<{ races: string[]; archetypes: string[] }>({ races: [], archetypes: [] })
  // The hero creator, over the new game screen. A hero it saves joins the party there. It stays mounted, closed, while
  // it goes, and each opening is a new one.
  const [creator, setCreator] = useState<{ editing?: Hero; open: boolean; n: number } | null>(null)
  const openCreator = (editing?: Hero) => setCreator((c) => ({ editing, open: true, n: (c?.n ?? 0) + 1 }))
  const closeCreator = () => setCreator((c) => c && { ...c, open: false })
  const [created, setCreated] = useState<string | null>(null)
  // Painted hero art, kept as blob URLs, which the stage and the app's content policy accept.
  const [art, setArt] = useState<Record<string, FigureArt>>({})
  const [painting, setPainting] = useState<string | null>(null)
  const askedArt = useRef(new Set<string>())
  const keepArt = useCallback((incoming: Record<string, FigureArt>) => {
    setArt((current) => {
      const next = { ...current }
      for (const [id, urls] of Object.entries(incoming)) {
        for (const url of Object.values(current[id] ?? {})) URL.revokeObjectURL(url)
        next[id] = { front: blobUrl(urls.front), back: blobUrl(urls.back), portrait: blobUrl(urls.portrait) }
      }
      return next
    })
  }, [])
  const [queueState, setQueueState] = useState<CommandQueueState>({ phase: "idle", shown: false, writing: false })
  const queueRef = useRef<CommandQueue | null>(null)
  if (!queueRef.current) queueRef.current = new CommandQueue(setQueueState)
  const busy = queueState.shown
  // Continue in local play: the GM writes the next NPC's or AI hero's turn, often while the story before it is read.
  const writing = queueState.writing
  const working = busy || writing
  const [error, setError] = useState<string | null>(null)
  // Explicit user route behind account/boot resolution (AppRoute: booting | gate | menu | setup | local_play | hosted).
  const [userRoute, setUserRoute] = useState<UserRoute>({ kind: "menu", page: "home" })
  const [returnRoute, setReturnRoute] = useState<{ kind: "local_play" } | { kind: "hosted"; adventureId: string } | null>(null)
  const returnRouteRef = useRef(returnRoute)
  returnRouteRef.current = returnRoute
  const navigate = (page: Page | "home") => {
    setReturnRoute(null)
    setUserRoute({ kind: "menu", page })
  }
  const chosen = adventures.find((a) => a.id === adventure)
  const [stageState, setStageState] = useState<{ waiting: boolean; progress: number | null; error: string | null }>({ waiting: false, progress: null, error: null })

  const saveRef = useRef(save)
  saveRef.current = save

  const telemetry = usePlaytesting()
  const telemetryRef = useRef(telemetry)
  telemetryRef.current = telemetry
  const [diagCount, setDiagCount] = useState(() => getDiagnostics().length)
  useEffect(() => subscribeDiagnostics((list) => setDiagCount(list.length)), [])
  const currentStageSettings = useCallback(() => {
    let playbackSpeed: "Normal" | "Relaxed" = "Relaxed"
    try {
      if (localStorage.getItem("d20.storySpeed") === "Normal") playbackSpeed = "Normal"
    } catch {}
    return { playbackSpeed, graphicsTier: "balanced" as const, stageMotion: true }
  }, [])

  // Every command waits its turn behind the one running. A written turn shows the GM at work only once the story before
  // it has been read. A shown command asked while another is waiting or running is dropped, as a second click. A quiet
  // one, such as a hero's standing orders, shows nothing at work.
  const invoke = useCallback(
    (command: GameCommand | HeroCommand, how: CommandMode = "shown") =>
      queueRef.current!.run(how, async () => {
        setError(null)
        try {
          const res = await send(command)
          setSave(res.state)
          if (res.state) {
            telemetryRef.current.trackSaveChange(res.state, res.telemetry?.gmCalls)
          }
          if (res.offers) setOffers(res.offers)
          if (!res.state) setJournal(null)
          else if (res.journal !== undefined) setJournal(res.journal)
          if (res.adventures) {
            const playable = res.adventures
            setAdventures(playable)
            if (!pickedAdventure.current && playable.length) setAdventure((cur) => (playable.some((a) => a.id === cur) ? cur : playable[0].id))
          }
          if (res.catalog) setCatalog(res.catalog)
          if (res.heroes) setHeroes(res.heroes.filter(playableHero))
          if (res.saves) setSaves(res.saves)
          if (res.art && Object.keys(res.art).length) keepArt(res.art)
          if (res.options) setOptions(res.options)
          if (res.providers) {
            setProviders(res.providers)
            setProvider((p) => (res.providers!.includes(p) ? p : (res.providers![0] ?? "claude")))
          }
          if (res.error) setError(res.error)
          return res
        } catch (e) {
          setError(String(e))
          return null
        } finally {
          setLoaded(true)
        }
      }),
    [keepArt]
  )
  // Hosted games: state from the website, and every game this account hosts. While route.kind === "hosted"
  // the app polls it sequentially (AbortController-backed), and the host worker runs its GM jobs.
  const [hosted, setHosted] = useState<HostedState | null>(null)
  const [hostedList, setHostedList] = useState<HostedSummary[]>([])
  const [worker, setWorker] = useState<HostWorkerState | null>(null)
  const pollRef = useRef<HostedPollController<HostedState, HostWorkerState> | null>(null)
  if (!pollRef.current) pollRef.current = new HostedPollController<HostedState, HostWorkerState>()

  // Playing needs a linked account. Home holds at the link step until there is one.
  const acct = useAccount({
    // Not dropped behind the first load, which may have read the packs before these came.
    onPacks: () => void invoke({ kind: "load" }, "quiet"),
    onSiteChange: () => {
      pollRef.current?.stop()
      setHosted(null)
      setHostedList([])
      setWorker(null)
      setReturnRoute(null)
      setUserRoute((cur) => (cur.kind === "hosted" ? { kind: "menu", page: "adventures" } : cur))
    },
  })
  // Lightweight, non-blocking check for a newer desktop release. Shown only in the non-play header.
  const update = useUpdateCheck()
  const [updateOpen, setUpdateOpen] = useState(false)
  const route = resolveAppRoute(userRoute, { accountReady: acct.ready, gated: acct.gated, loaded })
  const routeRef = useRef(route)
  routeRef.current = route
  // The title screen and its pages wait for the account check and the first load.
  const ready = route.kind !== "booting" && route.kind !== "gate"
  // Derived screen key for the menu/setup/gate overlay shell (null while in local_play or hosted).
  const screen: "home" | Page | "new" | null =
    route.kind === "menu" ? route.page : route.kind === "setup" ? "new" : route.kind === "booting" || route.kind === "gate" ? "home" : null
  const hosting = route.kind === "hosted" ? route.adventureId : null
  useEffect(() => {
    if (acct.gated) {
      setHosted(null)
      setReturnRoute(null)
      setUserRoute({ kind: "menu", page: "home" })
    }
  }, [acct.gated])
  useEffect(() => {
    void invoke({ kind: "load" })
  }, [invoke])
  // Emit a lightweight launch heartbeat once providers & account state resolve (only sent when opted into statsAndDiagnostics).
  useEffect(() => {
    if (!loaded || !acct.ready || acct.state === null) return
    telemetry.trackAppLaunch({
      detectedProviders: providers,
      linkedAccount: acct.state.linked === true,
    })
  }, [loaded, acct.ready, acct.state, providers, telemetry.trackAppLaunch])
  // Painted art is fetched once for each hero, 24 at a time, the most the runtime answers in one go.
  const askArt = useCallback(
    (wanted: string[]) => {
      const ids = [...new Set(wanted)].filter((id) => !askedArt.current.has(id))
      for (const id of ids) askedArt.current.add(id)
      for (let i = 0; i < ids.length; i += 24) void invoke({ kind: "art", ids: ids.slice(i, i + 24) }, "quiet")
    },
    [invoke]
  )
  // For roster heroes, the saved party and the parties of archived saves.
  useEffect(() => {
    if (working || !loaded) return
    askArt([...heroes.filter((h) => h.painted).map((h) => h.id), ...(save?.painted ?? []), ...saves.flatMap((s) => s.painted ?? [])])
  }, [working, loaded, heroes, save?.painted, saves, askArt])
  // A new game moves the saved adventure to the archive, where home lists it. Party setup stays open if the start fails.
  const start = async (chosenParty: PartyChoice[], difficulty: DifficultyMode = "balanced") => {
    const next = (
      await invoke({
        kind: "start",
        provider: provider as "claude",
        model: pickedModel,
        adventure,
        party: chosenParty,
        replace: Boolean(save),
        continues: Boolean(carried),
        difficulty,
      })
    )?.state
    if (!next || next.adventure._id === save?.adventure._id) return
    telemetryRef.current.beginSession({ save: next, launchKind: "start", mode: "solo", settings: currentStageSettings() })
    setCreated(null)
    setCarried(null)
    setUserRoute({ kind: "local_play" })
  }
  // The development autopilot starts its play once the recorder has had a moment to start. Full screen unless the
  // recorder asked for a borderless 16:9 window.
  const piloted = useRef(false)
  useEffect(() => {
    if (!autopilot || !ready || !providers.includes(provider) || piloted.current) return
    piloted.current = true
    const play = autopilot
    void (async () => {
      const windowed = import.meta.env.VITE_D20_AUTOPILOT_WINDOWED === "1"
      const person = play.hand || play.watched
      if (person && !windowed) {
        // A reload of the window goes on with the fight instead of starting it over.
        if (sessionStorage.getItem("d20-dropped")) return setUserRoute({ kind: "local_play" })
        sessionStorage.setItem("d20-dropped", "1")
      } else if (!windowed && !(await isFullscreen())) await toggleFullscreen()
      await mark("ready", {
        at: Date.now(),
        ...(windowed ? { frame: { x: window.screenX, y: window.screenY, width: window.innerWidth, height: window.innerHeight, dpr: window.devicePixelRatio } } : {}),
      })
      if (windowed || !person) await new Promise((r) => setTimeout(r, 4000))
      if (play.watch) return watch()
      const aiSet = new Set(play.ai ?? [])
      const res = await invoke({ kind: "start", provider: provider as "claude", model: play.model ?? pickedModel, adventure: play.adventure, party: play.party.map((id) => ({ id, ai: aiSet.has(id) })), replace: true, dropIn: play.dropIn })
      if (res?.state) setUserRoute({ kind: "local_play" })
      else await mark("done", { spans: [], problems: [res?.error ?? "The game did not start."], at: Date.now() })
    })()
  }, [ready, providers, provider, pickedModel, invoke])
  const resume = async (archiveId: number, fromStart = false) => {
    const res = await invoke({ kind: "resume", archiveId })
    if (!res || res.error) return
    if (res.state) {
      telemetryRef.current.beginSession({ save: res.state, launchKind: "resume", mode: "solo", settings: currentStageSettings() })
    }
    if (fromStart) setWatchFromStart((n) => n + 1)
    setUserRoute({ kind: "local_play" })
  }
  // A finished adventure replayed from its first round: the play screen takes it up once it shows. One that cannot be
  // opened leaves the game on screen where it is.
  const [watchFromStart, setWatchFromStart] = useState(0)
  const watch = (archiveId?: number) => {
    if (archiveId !== undefined) return void resume(archiveId, true)
    setWatchFromStart((n) => n + 1)
    setUserRoute({ kind: "local_play" })
  }
  // The heroes of the adventure just finished, offered to the next one's party when the player continues the story.
  const [carried, setCarried] = useState<PartyChoice[] | null>(null)
  const pickAdventure = (id: string) => {
    pickedAdventure.current = true
    setAdventure(id)
    setCreated(null)
    setCarried(null)
  }
  const locked = catalog.filter((c) => !adventures.some((a) => a.id === c.id)).map((c): Locked => ({ ...c, owned: acct.owned.includes(c.id), failed: acct.failed.includes(c.id) }))
  const listPrices: Record<string, number> = Object.fromEntries(catalog.flatMap((c) => (c.free && c.listPriceCents ? [[c.id, c.listPriceCents]] : [])))
  // Painting uses the Game Master's CLI when it can paint, else Grok, then Codex.
  const painters: string[] = providers.filter((p) => p === "grok" || p === "codex")
  const painter = (painters.includes(provider) ? provider : painters[0]) as "grok" | "codex" | undefined
  const paintHero = async (hero: Hero) => {
    if (!painter) return
    setPainting(hero.id)
    await invoke({ kind: "paintHero", provider: painter, id: hero.id })
    setPainting(null)
  }
  // A hero made from a party screen is made for that adventure. One made from the Characters page is not.
  const generateHero = async (input: { race: string; archetype: string; gender?: string; hook?: string; people?: string }) =>
    (await invoke({ kind: "heroConcept", provider: provider as "claude", model: pickedModel, ...input, ...(route.kind === "setup" ? { adventure } : {}) }))?.concept
  const draftHero = async ({ hook, voice, ...idea }: HeroIdea, making: HeroMaking) =>
    (
      await invoke({
        kind: "heroDraft",
        provider: provider as "claude",
        model: pickedModel,
        ...idea,
        ...(voice ? { voice } : {}),
        making,
        ...(route.kind === "setup" ? { adventure, ...(hook.trim() ? { hook } : {}) } : {}),
      })
    )?.draft
  const saveHero = async (hero: Omit<Hero, "id"> & { id?: string }, making?: HeroMaking) => {
    const before = new Set(heroes.map((h) => h.id))
    const res = await invoke({ kind: "saveHero", hero, ...(making ? { making } : {}) })
    if (!res || res.error) return false
    closeCreator()
    setCreated(res.heroes?.find((h) => !before.has(h.id))?.id ?? null)
    return true
  }
  // Guests' heroes the worker painted are read from the data folder, as the app shows only local pictures.
  const guestArt = hosted ? Object.keys(hostedArt(hosted)).join() : ""
  useEffect(() => {
    if (working || !guestArt) return
    askArt(guestArt.split(","))
  }, [working, guestArt, askArt])
  // Assigned hero 3D figures are cached locally so the desktop host's 127.0.0.1 file server can serve them.
  const syncedFigures = useRef(new Set<string>())
  const guestFigureFolders = hosted
    ? [...new Set(Object.values(hostedFigures(hosted)).map((f) => f.folder))].sort().join("|")
    : ""
  useEffect(() => {
    if (!guestFigureFolders) return
    const folders = guestFigureFolders.split("|").filter((f) => f && !syncedFigures.current.has(f))
    if (!folders.length) return
    for (const f of folders) syncedFigures.current.add(f)
    void host({ kind: "hostSyncFigures", folders }).catch(() => {})
  }, [guestFigureFolders])
  const [localFigures, setLocalFigures] = useState<LocalFigureOption[]>([])
  const [capabilities, setCapabilities] = useState<HostFigureCapabilities | null>(null)
  const [openaiConfig, setOpenaiConfig] = useState<OpenAiConfigInfo | null>(null)
  const refreshCapabilities = useCallback(() => {
    void host({ kind: "hostFigureCapabilities" })
      .then((r) => r.capabilities && setCapabilities(r.capabilities))
      .catch(() => {})
    void openaiConfigInfo()
      .then((info) => setOpenaiConfig(info))
      .catch(() => {})
  }, [])
  const refreshProviders = useCallback(async () => {
    askedModels.current.delete("lmstudio")
    askedModels.current.delete("ollama")
    askedModels.current.delete("openai")
    await invoke({ kind: "load" }, "quiet")
  }, [invoke])
  const saveOpenAi = async (baseUrl: string, apiKey?: string, model?: string) => {
    const info = await setOpenAiConfig(baseUrl, apiKey, model)
    setOpenaiConfig(info)
    setModels((cur) => {
      const next = { ...cur }
      delete next.openai
      return next
    })
    setPickedModels((cur) => {
      const next = { ...cur }
      if (info.model) next.openai = info.model
      else delete next.openai
      return next
    })
    await refreshProviders()
  }
  const removeOpenAi = async () => {
    const info = await clearOpenAiConfig()
    setOpenaiConfig(info)
    setModels((cur) => {
      const next = { ...cur }
      delete next.openai
      return next
    })
    setPickedModels((cur) => {
      const next = { ...cur }
      delete next.openai
      return next
    })
    await refreshProviders()
  }
  const inLobby = Boolean(hosting && hosted && !hosted.turn && screen === null)
  useEffect(() => {
    if (!inLobby) return
    void host({ kind: "hostLocalFigures" })
      .then((r) => r.localFigures && setLocalFigures(r.localFigures))
      .catch(() => {})
    refreshCapabilities()
  }, [inLobby, refreshCapabilities])
  useEffect(() => {
    if (screen === "settings" || screen === "new") refreshCapabilities()
  }, [screen, refreshCapabilities])
  // The host worker reads the key as it starts, so one waiting in a lobby starts again to use it.
  const saveFalKey = async (key: string) => {
    await setFalKey(key)
    refreshCapabilities()
    if (inLobby && hosting && worker?.adventureId === hosting) await hostStart(hosting, provider, pickedModel).catch((e) => setError(String(e)))
  }
  const removeFalKey = async () => {
    await clearFalKey()
    refreshCapabilities()
  }
  // How many of this app's calls the website is still answering. A second may go out before the first is back.
  const [sent, setSent] = useState(0)
  const sending = sent > 0
  const whileSending = async <T,>(work: () => Promise<T>): Promise<T> => {
    setSent((n) => n + 1)
    try {
      return await work()
    } finally {
      setSent((n) => n - 1)
    }
  }
  const hostingRef = useRef(hosting)
  hostingRef.current = hosting
  const shownFailure = useRef<string | null>(null)
  const linked = acct.state?.linked === true
  useEffect(() => {
    if (!linked || route.kind !== "menu" || (route.page !== "home" && route.page !== "adventures")) return
    void host({ kind: "hostList" })
      .then((r) => r.hosted && setHostedList(r.hosted))
      .catch(() => {})
  }, [linked, acct.site, route.kind, route.kind === "menu" ? route.page : null])
  // Sequential host poll loop: active ONLY when route.kind === "hosted" (stops immediately on acct.gated or route exit).
  useEffect(() => {
    const poller = pollRef.current!
    if (!hosting) {
      poller.stop()
      return
    }
    // A game left open asks the website once a minute. A click, a key or the GM's worker starting on something, which
    // is read from this app and costs nothing, brings it back at once.
    let seen = ""
    const stir = () => poller.stir()
    const watchWorker = setInterval(async () => {
      if (!poller.idling) return
      const now = JSON.stringify(await hostRunning().catch(() => null))
      if (now !== seen) poller.stir()
    }, 3000)
    window.addEventListener("pointerdown", stir)
    window.addEventListener("keydown", stir)
    poller.start(hosting, {
      intervalMs: 3000,
      maxIntervalMs: 15000,
      idle: { afterMs: 10 * 60_000, maxMs: 60_000 },
      busy: hostedPending,
      poll: async (adventureId) => {
        const [res, w] = await Promise.all([host({ kind: "hostState", adventureId }), hostRunning().catch(() => null)])
        seen = JSON.stringify(w)
        return { state: res.state, error: res.error, worker: w }
      },
      onState: setHosted,
      onWorker: setWorker,
      onError: setError,
    })
    return () => {
      poller.stop()
      clearInterval(watchWorker)
      window.removeEventListener("pointerdown", stir)
      window.removeEventListener("keydown", stir)
    }
  }, [hosting])
  useEffect(() => {
    if (hosting && hosted) {
      setDiagnosticSceneContext({
        adventureId: hosted.adventure.planId,
        encounterId: hosted.turn?.encounterId ?? hosted.adventure.currentEncounterId,
        turnOrder: hosted.turn?.order,
      })
      return
    }
    if (!save) clearDiagnosticSceneContext()
  }, [hosting, hosted?.adventure.planId, hosted?.adventure.currentEncounterId, hosted?.turn?.encounterId, hosted?.turn?.order, save])

  // In parallel exploration only the host's own heroes' actions hold up their box.
  const work = hosting && hosted ? hostedWork(hosted, myHeroIds(hosted.turn, hosted.userId)) : null
  useEffect(() => {
    if (work?.failed && shownFailure.current !== work.failed.id) {
      shownFailure.current = work.failed.id
      setError(work.failed.error)
    }
  }, [work?.failed])
  const openHosted = async (adventureId: string) => {
    setHosted(null)
    setUserRoute({ kind: "hosted", adventureId })
    await hostStart(adventureId, provider, pickedModel).catch((e) => setError(String(e)))
  }
  const hostGame = async (
    you: string[],
    invites: string[],
    ais: string[],
    open: number,
    approve: boolean,
    watch: boolean,
    each?: number,
    bring?: number,
    flex = false,
    figurePolicy?: FigurePolicy,
    portraitPolicy?: PortraitPolicy,
    portraitRepaints?: number
  ) => {
    const res = await whileSending(() =>
      host({ kind: "hostCreate", planId: adventure, characterIds: you, invites, ais, open, flex, approve, watch, each, bring, figurePolicy, portraitPolicy, portraitRepaints })
    ).catch(failed)
    if (res.error || !res.created) return setError(res.error ?? "Could not host the game.")
    await openHosted(res.created.adventureId)
  }
  // Deletes a hosted game from the website, after stopping its GM if this app runs it.
  const removeHosted = async (adventureId: string) => {
    if (worker?.adventureId === adventureId) await hostStop().catch(() => {})
    const res = await host({ kind: "hostDelete", adventureId }).catch(failed)
    if (res.hosted) setHostedList(res.hosted)
    if (res.error) setError(res.error)
  }
  // Changes the hosted game on the website and shows what comes back, unless another game has been opened since. It does
  // not mark the GM busy, as an action does.
  const change = async (fn: () => ReturnType<typeof host>) => {
    const at = hosting
    pollRef.current?.beginMutation()
    const res = await fn().catch(failed)
    if (hostingRef.current !== at) return !res.error
    pollRef.current?.beginMutation()
    pollRef.current?.wake()
    if (res.state) setHosted(res.state)
    if (res.error) setError(res.error)
    return !res.error
  }
  const act = (fn: () => ReturnType<typeof host>) => whileSending(() => change(fn))
  // A line in the table chat.
  const say = async (text: string) => (hosting ? change(() => host({ kind: "hostChat", adventureId: hosting, text })) : false)
  // A private question leaves the hero’s action draft and turn alone.
  const askHosted = useHostedAsk(hosting ? hosted : null, async (turnId, characterId, request) => {
    if (!hosting) return undefined
    const res = await host({ kind: "hostAct", adventureId: hosting, turnId, action: { kind: "ask", characterId, request } })
    pollRef.current?.wake()
    return res.jobId
  })
  // Suggested replies for the host's own hero. Asking does not mark the GM busy, as an action does.
  const suggestHosted = useHostedSuggest(hosting ? hosted : null, async (turnId, characterId) => {
    if (!hosting) return undefined
    const res = await host({ kind: "hostAct", adventureId: hosting, turnId, action: { kind: "suggest", characterId } })
    if (res.error) throw new Error(res.error)
    // The replies come with a poll, so it runs now rather than at an idle pace.
    pollRef.current?.wake()
    return res.jobId
  })
  const goHome = () => {
    telemetryRef.current.endSession("navigated_home")
    setHosted(null)
    setReturnRoute(null)
    setUserRoute({ kind: "menu", page: "home" })
  }
  const openSettingsFromGame = () => {
    if (route.kind === "hosted") setReturnRoute({ kind: "hosted", adventureId: route.adventureId })
    else if (route.kind === "local_play") setReturnRoute({ kind: "local_play" })
    setUserRoute({ kind: "menu", page: "settings" })
  }
  const returnToGame = () => {
    const dest = returnRoute
    setReturnRoute(null)
    if (dest) setUserRoute(dest)
  }
  const [switchingGm, setSwitchingGm] = useState(false)
  const switchGm = async (nextProvider: string, nextModel?: string) => {
    setError(null)
    setSwitchingGm(true)
    try {
      const hostedId =
        hosting ??
        (returnRoute?.kind === "hosted"
          ? returnRoute.adventureId
          : worker?.adventureId && worker.event?.type !== "stopped"
            ? worker.adventureId
            : null)
      if (hostedId) {
        await hostStart(hostedId, nextProvider, nextModel)
        if (hosting) pollRef.current?.wake()
      }
      if (!hosting && returnRoute?.kind !== "hosted" && save) {
        const res = await invoke({ kind: "setProvider", provider: nextProvider as "claude", ...(nextModel ? { model: nextModel } : {}) }, "quiet")
        if (!res || res.error) return
      }
      pickGm(nextProvider, nextModel)
      telemetryRef.current.trackSettingsChange({ provider: nextProvider, ...(nextModel ? { model: nextModel } : {}) })
    } catch (e) {
      setError(String(e))
    } finally {
      setSwitchingGm(false)
    }
  }
  const activeStageProvider = !hosting && save ? save.provider : provider
  const activeStageModel = !hosting && save ? save.model : pickedModel
  const gmPicker = {
    providers,
    models,
    provider: activeStageProvider,
    pickedModel: activeStageModel,
    disabled: switchingGm,
    onProvider: switchGm,
    onOpenSettings: openSettingsFromGame,
  }
  const switchModel = (limit?: string) => (
    <GameMasterPicker variant="retry" {...gmPicker} providers={claudeWindowLimited(limit) ? providers.filter((p) => p !== "claude") : providers} />
  )
  const settingsPageProvider = returnRoute?.kind === "local_play" && save ? save.provider : provider
  const settingsPageModel = returnRoute?.kind === "local_play" && save ? save.model : pickedModel
  // Where the story goes after a finished local adventure: the next adventure's party setup, with its heroes.
  const nextId = !hosting && save?.adventure.status === "completed" ? adventures.find((a) => a.id === save.adventure.planId)?.next : null
  const nextUp = nextId ? (adventures.find((a) => a.id === nextId) ?? locked.find((a) => a.id === nextId)) : undefined
  const continueStory = () => {
    if (!save || !nextUp) return
    pickAdventure(nextUp.id)
    setCarried(partyOf(save))
    setUserRoute({ kind: "setup" })
  }
  // Where a finished hosted party goes next: creates the next hosted adventure with the same seats & carried state.
  const hostedNextId = hosting && hosted?.adventure.status === "completed" ? adventures.find((a) => a.id === hosted.adventure.planId)?.next : null
  const hostedNextUp = hostedNextId ? (adventures.find((a) => a.id === hostedNextId) ?? locked.find((a) => a.id === hostedNextId)) : undefined
  const continueHostedStory = async () => {
    if (!hosting || sending) return
    const res = await whileSending(() => host({ kind: "hostContinue", adventureId: hosting })).catch(failed)
    if (res.error || !res.created) return setError(res.error ?? "Could not continue this hosted party.")
    if (worker?.adventureId === hosting) await hostStop().catch(() => {})
    await openHosted(res.created.adventureId)
  }
  const gmLabel = (() => {
    if (!hosting) return ""
    if (worker?.adventureId !== hosting) return "GM stopped"
    const type = worker.event?.type
    return type === "working" ? "GM working" : type === "offline" ? "GM offline" : type === "stopped" ? "GM stopped" : "GM ready"
  })()
  const localTurn = !hosting && save ? (save.turns.find((t) => t._id === save.adventure.currentTurnId) ?? save.turns.at(-1)) : null
  // A player whose own heroes are all dead only watches, as one who plays none does.
  const localPcs = localTurn?.characters.filter((c) => c.type === "pc").filter((c) => !c.dead) ?? []
  const soloWatch = localPcs.length > 0 && localPcs.every((c) => c.controlledBy === "ai")
  // A hosted game's journal, asked for again as each turn comes or the world changes. This app's copy of the adventure
  // makes it, so the website is asked only for the game's turns.
  const [book, setBook] = useState<{ seat: string; journal: JournalData | null; history: Save["turns"] } | null>(null)
  const seat = hosting && hosted?.turn ? JSON.stringify([hosting, hosted.userId, hosted.summary.watching, [...myHeroIds(hosted.turn, hosted.userId)]]) : null
  const journalKey = seat && hosted?.turn ? `${seat}:${hosted.turn._id}:${JSON.stringify(hosted.adventure.worldState ?? {})}` : null
  const hostedBook = book?.seat === seat ? book : null
  const hostedView = hosting && hosted ? hostedSave({ ...hosted, turns: hostedBook?.history }) : null
  useEffect(() => {
    if (!hosting || !seat || !journalKey) return setBook(null)
    let live = true
    void host({ kind: "hostJournal", adventureId: hosting })
      .then((r) => {
        if (live && r.journal !== undefined) setBook({ seat, journal: r.journal, history: r.history ?? [] })
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [hosting, seat, journalKey])
  useHostedVoice(hosting, hosted?.turn)
  // Escape steps back: party setup to Adventures, a page to the title screen, then into play.
  const onEscape = useCallback(() => {
    if (routeRef.current.kind === "menu" && routeRef.current.page === "settings" && returnRouteRef.current) {
      const dest = returnRouteRef.current
      setReturnRoute(null)
      setUserRoute(dest)
      return
    }
    const next = escapeUserRoute(routeRef.current, Boolean(saveRef.current))
    if (next) setUserRoute(next)
  }, [])
  const onError = useCallback((message: string) => setError(message), [])
  // The floor of the encounter on screen, for the Tactics Lens of a fight.
  const [shownEncounter, setShownEncounter] = useState<string | undefined>()
  const playedSave = hosting ? hostedView : save
  const floor = usePackageFloor(playedSave?.adventure.planId, shownEncounter ?? playedSave?.turns.at(-1)?.encounterId)
  return (
    <StagePlay
      floor={floor}
      onEncounterChange={setShownEncounter}
      save={hosting ? hostedView : save}
      journal={hosting ? hostedBook?.journal : journal}
      wayOffers={hosting ? undefined : offers}
      busy={hosting ? sending || Boolean(work?.busy) : busy}
      writing={!hosting && writing}
      art={art}
      // A hosted lobby has no turn yet, so it shows the hosted adventure's opening, not the one picked for a local game.
      fallbackEncounter={hosting ? hosted?.adventure.currentEncounterId ?? adventures.find((a) => a.id === hosted?.adventure.planId)?.start : chosen?.start}
      controls={hosting ? (c) => (c as { userId?: string }).userId === hosted?.userId && (c as { controlledBy?: string }).controlledBy !== "ai" : () => true}
      observing={Boolean(hosting && hosted?.summary.watching)}
      status={
        hosting
          ? work?.queuedBehind
            ? `Waiting for ${work.queuedBehind.targetLabel}…`
            : `Hosting · ${hosted?.summary.watching ? "watching" : `${hosted?.summary.players ?? 1} at the table`} · ${gmLabel}`
          : undefined
      }
      overlay={screen !== null || Boolean(hosting && !hostedView)}
      watchFromStart={hosting ? undefined : watchFromStart}
      home={{ onClick: goHome }}
      chat={hosting ? hosted?.chat : undefined}
      onChat={hosting && hosted?.chat ? say : undefined}
      trailingActions={
        <div className="flex items-center gap-1.5">
          {hosting && hosted && hostedView && (
            <HostedSeatsDrawer
              summary={hosted.summary}
              busy={sending}
              onReassignSeat={(characterId, target) => void act(() => host({ kind: "hostReassignSeat", adventureId: hosting, characterId, target }))}
              onPassSeatToAi={(characterId) => void act(() => host({ kind: "hostPassSeatToAi", adventureId: hosting, characterId }))}
              onAnswer={(userId, approve, note, characterId) => void act(() => host({ kind: "hostAnswer", adventureId: hosting, userId, characterId, approve, note }))}
              onSheet={(userId, characterId) => host({ kind: "hostSheet", adventureId: hosting, userId, characterId }).then((r) => r.sheet ?? null)}
            />
          )}
          <FullscreenButton />
        </div>
      }
      hostSettings={<GameMasterPicker variant="scene" {...gmPicker} status={hosting ? gmLabel : undefined} />}
      suggestionGm={{
        key: JSON.stringify([activeStageProvider, activeStageModel]),
        label: gmDisplayLabel(providers, models, activeStageProvider, activeStageModel),
        picker: switchModel,
        switching: switchingGm,
      }}
      feedbackGate={acct.state && acct.state.linked !== true ? <FeedbackLink account={acct} /> : undefined}
      playtestingSessionId={telemetry.preferences.statsAndDiagnostics ? telemetry.activeSessionId : null}
      diagnosticsSummary={{
        count: diagCount,
        build: () =>
          formatDiagnosticsForFeedback({
            appVersion: telemetry.env.appVersion,
            os: telemetry.env.os,
            osVersion: telemetry.env.osVersion,
            arch: telemetry.env.arch,
            gpuRenderer: telemetry.env.gpuRenderer,
            sessionId: telemetry.preferences.statsAndDiagnostics ? (telemetry.activeSessionId ?? undefined) : undefined,
          }),
      }}
      onSettingsChanged={(settings) => telemetryRef.current.trackSettingsChange(settings)}
      onFeedback={async (draft) => {
        const enriched = hosting ? { ...draft, context: { ...draft.context, hosted: "host" } } : draft
        const err = await sendFeedback(enriched)
        if (!err && telemetryRef.current.preferences.statsAndDiagnostics) {
          telemetryRef.current.trackFeedbackLinked({
            feedbackId: `fb_${Date.now().toString(36)}`,
            kind: draft.kind,
            ...(draft.rating ? { rating: draft.rating } : {}),
          })
        }
        return err
      }}
      endActions={
        <>
          {nextUp && (
            <Pill variant="primary" onClick={continueStory}>
              Continue: {nextUp.title}
            </Pill>
          )}
          {hostedNextUp && (
            <Pill variant="primary" disabled={sending} onClick={() => void continueHostedStory()}>
              {sending ? "Continuing…" : `Continue: ${hostedNextUp.title}`}
            </Pill>
          )}
          <Pill onClick={goHome}>Home</Pill>
        </>
      }
      onReply={async (turnId, characterId, text, target, inputSource, pick) => {
        const activeTurn = (hosting ? hostedView : save)?.turns.find((t) => t._id === turnId)
        telemetryRef.current.trackAction({
          turnOrder: activeTurn?.order ?? 0,
          encounterId: activeTurn?.encounterId,
          actionKind: "reply",
          inputSource: inputSource ?? (target ? "hotspot" : "custom"),
          isCombat: activeTurn?.mode === "combat",
        })
        if (hosting) return act(() => host({ kind: "hostAct", adventureId: hosting, turnId, action: { kind: "reply", characterId, text, ...(target ? { target } : {}) } }))
        const res = await invoke({ kind: "reply", turnId, characterId, text, ...(target ? { target } : {}), ...(pick ? { pick } : {}) })
        return Boolean(res && !res.error)
      }}
      onSkip={async (turnId, characterId) => {
        const activeTurn = (hosting ? hostedView : save)?.turns.find((t) => t._id === turnId)
        telemetryRef.current.trackAction({
          turnOrder: activeTurn?.order ?? 0,
          encounterId: activeTurn?.encounterId,
          actionKind: "skip",
          isCombat: activeTurn?.mode === "combat",
        })
        if (hosting) return act(() => host({ kind: "hostAct", adventureId: hosting, turnId, action: { kind: "skip", characterId } }))
        const res = await invoke({ kind: "skip", turnId, characterId })
        return Boolean(res && !res.error)
      }}
      onAsk={hosting ? askHosted : ask}
      onSuggest={hosting ? suggestHosted : suggest}
      onRoll={async (turnId, characterId, result, second, rerolled, extra) => {
        const activeTurn = (hosting ? hostedView : save)?.turns.find((t) => t._id === turnId)
        telemetryRef.current.trackAction({
          turnOrder: activeTurn?.order ?? 0,
          encounterId: activeTurn?.encounterId,
          actionKind: "roll",
          isCombat: activeTurn?.mode === "combat",
        })
        if (hosting) return act(() => host({ kind: "hostAct", adventureId: hosting, turnId, action: { kind: "roll", characterId, result, second, rerolled } }))
        const res = await invoke({
          kind: "roll",
          turnId,
          characterId,
          result,
          second,
          rerolled,
          ...(extra?.bardicAssist ? { bardicAssist: extra.bardicAssist } : {}),
          ...(extra?.keepInspiration ? { keepInspiration: true } : {}),
        })
        return Boolean(res && !res.error)
      }}
      onAssist={
        hosting
          ? undefined
          : async (turnId, characterId, assistId, remove) => {
              const res = await invoke({ kind: "assist", turnId, characterId, assistId, ...(remove === undefined ? {} : { remove }) }, "quiet")
              return Boolean(res && !res.error)
            }
      }
      onReact={async (turnId, characterId, take) => {
        if (hosting) return act(() => host({ kind: "hostAct", adventureId: hosting, turnId, action: { kind: "react", characterId, take } }))
        const res = await invoke({ kind: "react", turnId, characterId, take })
        return Boolean(res && !res.error)
      }}
      onOrders={async (turnId, characterId, orders) => {
        // A hosted game keeps them on the website, where the host's GM reads them from the turn. No job is queued.
        if (hosting) return change(() => host({ kind: "hostAct", adventureId: hosting, turnId, action: { kind: "orders", characterId, orders } }))
        const res = await invoke({ kind: "orders", turnId, characterId, orders }, "quiet")
        return Boolean(res && !res.error)
      }}
      onHitDice={async (turnId, characterId, count) => {
        // A hosted game rolls them on the website at once. No job is queued.
        if (hosting) return change(() => host({ kind: "hostAct", adventureId: hosting, turnId, action: { kind: "hitDice", characterId, ...(count === undefined ? {} : { count }) } }))
        const res = await invoke({ kind: "hitDice", turnId, characterId, ...(count === undefined ? {} : { count }) }, "quiet")
        return Boolean(res && !res.error)
      }}
      onPrepareSpells={async (turnId, characterId, spells, classId) => {
        if (hosting)
          return change(() => host({ kind: "hostAct", adventureId: hosting, turnId, action: { kind: "prepareSpells", characterId, spells, ...(classId ? { classId } : {}) } }))
        const res = await invoke({ kind: "prepareSpells", turnId, characterId, spells, ...(classId ? { classId } : {}) }, "quiet")
        return Boolean(res && !res.error)
      }}
      viewerUserId={hosting ? hosted?.userId : undefined}
      votes={hosting ? hosted?.votes : undefined}
      publicSuggestions={hosting ? hosted?.publicSuggestions : undefined}
      hostedJobs={hosting ? hosted?.jobs : undefined}
      onVote={
        hosting
          ? (turnId, vote) => change(() => host({ kind: "hostAct", adventureId: hosting, turnId, action: { kind: "vote", ...vote } }))
          : undefined
      }
      onClearVote={
        hosting
          ? (turnId, speakerId) => change(() => host({ kind: "hostAct", adventureId: hosting, turnId, action: { kind: "clearVote", speakerId } }))
          : undefined
      }
      // A hosted game's heroes level on the website, where their players' accounts keep them.
      onLevel={
        hosting
          ? undefined
          : async (turnId, characterId, choices) => {
              const res = await invoke({ kind: "level", turnId, characterId, choices }, "quiet")
              return res ? (res.error ?? undefined) : "The level could not be taken."
            }
      }
      onRespec={
        hosting
          ? undefined
          : async (turnId, characterId, choices) => {
              const res = await invoke({ kind: "respec", turnId, characterId, choices }, "quiet")
              return res ? (res.error ?? undefined) : "The hero could not be rebuilt."
            }
      }
      onNameParty={async (turnId, name) => {
        if (hosting) return act(() => host({ kind: "hostAct", adventureId: hosting, turnId, action: { kind: "nameParty", name } }))
        const res = await invoke({ kind: "nameParty", turnId, name }, "quiet")
        return Boolean(res && !res.error)
      }}
      onStep={async (turnId, characterId, command) => {
        if (hosting) return act(() => host({ kind: "hostAct", adventureId: hosting, turnId, action: { kind: "step", characterId, command } }))
        const res = await invoke({ kind: "step", turnId, characterId, command }, "quiet")
        return Boolean(res && !res.error)
      }}
      onInventory={async (turnId, characterId, action) => {
        if (hosting) return act(() => host({ kind: "hostAct", adventureId: hosting, turnId, action: { kind: "inventory", characterId, action } }))
        const res = await invoke({ kind: "inventory", turnId, characterId, action }, "quiet")
        return Boolean(res && !res.error)
      }}
      merchants={
        (() => {
          const activeSave = hosting ? hostedView : save
          const encId = activeSave?.adventure.currentEncounterId
          const adv = adventures.find((a) => a.id === activeSave?.adventure.planId)
          return encId ? adv?.merchantsByEncounter?.[encId] : undefined
        })()
      }
      onTrade={async (turnId, characterId, action) => {
        if (hosting) return act(() => host({ kind: "hostAct", adventureId: hosting, turnId, action: { kind: "trade", characterId, action } }))
        const res = await invoke({ kind: "trade", turnId, characterId, action }, "quiet")
        return Boolean(res && !res.error)
      }}
      onSummonCommand={
        hosting
          ? undefined
          : async (turnId, summonId, command) => {
              const res = await invoke({ kind: "summonCommand", turnId, summonId, command }, "quiet")
              return Boolean(res && !res.error)
            }
      }
      autoContinue={!hosting}
      pauseEvery={soloWatch ? 10 : undefined}
      onContinue={(turnId) => {
        if (hosting) void act(() => host({ kind: "hostAct", adventureId: hosting, turnId, action: { kind: "continue" } }))
        else void invoke({ kind: "continue", turnId }, "writing")
      }}
      onBanter={
        hosting
          ? undefined
          : async (turnId) => {
              await invoke({ kind: "banter", turnId }, "writing")
            }
      }
      onEscape={onEscape}
      onError={onError}
      onStage={setStageState}
    >
      <Presence show={Boolean(hosting && hosted && !hosted.turn && screen === null)} motion="fade" className="absolute inset-0 z-panel">
        {hosting && hosted && !hosted.turn && screen === null && (
          <HostedLobby
            summary={hosted.summary}
            chat={hosted.chat}
            onChat={say}
            busy={sending}
            jobs={hosted.jobs}
            capabilities={capabilities}
            localFigures={localFigures}
            accountLabel={acct.state?.linked === true ? acct.state.account : undefined}
            onSaveHostProfile={async (input) => {
              pollRef.current?.beginMutation()
              const res = await host({ kind: "hostProfileSave", ...input }).catch(failed)
              if (res.error) return res.error
              if (hostingRef.current !== hosting) return null
              pollRef.current?.beginMutation()
              pollRef.current?.wake()
              if (res.hostProfile?.hostUrl) {
                setHosted((cur) =>
                  cur
                    ? {
                        ...cur,
                        summary: {
                          ...cur.summary,
                          hostHandle: res.hostProfile!.handle,
                          hostUrl: res.hostProfile!.hostUrl,
                        },
                      }
                    : cur
                )
              }
              return null
            }}
            onAnswer={(userId, approve, note, characterId) => void act(() => host({ kind: "hostAnswer", adventureId: hosting, userId, characterId, approve, note }))}
            onSheet={(userId, characterId) => host({ kind: "hostSheet", adventureId: hosting, userId, characterId }).then((r) => r.sheet ?? null)}
            onRemove={(userId, note) => void act(() => host({ kind: "hostRemove", adventureId: hosting, userId, note }))}
            onAssignFigure={(args) => void act(() => host({ kind: "hostAssignFigure", adventureId: hosting, ...args }))}
            onQueueFigure={(args) => void act(() => host({ kind: "hostQueueFigure", adventureId: hosting, ...args }))}
            onSetFigurePolicy={(policy) => void act(() => host({ kind: "hostSetFigurePolicy", adventureId: hosting, policy }))}
            onSetPortraitPolicy={(policy) => void act(() => host({ kind: "hostSetPortraitPolicy", adventureId: hosting, policy }))}
            onSetPortraitRepaints={(repaints) => void act(() => host({ kind: "hostSetPortraitRepaints", adventureId: hosting, repaints }))}
            onSaveFalKey={saveFalKey}
            onStart={(ais) => void act(() => host({ kind: "hostStart", adventureId: hosting, ais }))}
            onHome={goHome}
            gameMaster={
              <GameMasterPicker
                providers={providers}
                models={models}
                provider={provider}
                pickedModel={pickedModel}
                disabled={switchingGm}
                onProvider={(p, m) => void switchGm(p, m)}
                onOpenSettings={openSettingsFromGame}
              />
            }
            devSite={
              acct.canSwitchSite
                ? {
                    otherLabel: siteHostLabel(acct.local ? PROD_SITE_URL : acct.localSite),
                    onSwitch: () => {
                      const planId = hosted.adventure.planId
                      const target = acct.local ? PROD_SITE_URL : acct.localSite
                      void acct.switchSite(target).then((ok) => {
                        if (!ok) return
                        if (planId) pickAdventure(planId)
                        setUserRoute({ kind: "setup" })
                      })
                    },
                  }
                : undefined
            }
          />
        )}
      </Presence>
      {/* Every screen outside play sits under the website's header, which stays put while the screens under it change. */}
      <Presence show={screen !== null} motion="fade" initial={false} asChild>
        {screen !== null && (
          <div className="absolute inset-0 z-panel flex flex-col font-serif text-white">
            {/* Black behind every screen, so the stage loading behind never flashes through before the title screen or
                between two screens. Party setup alone lets the opening scene show. */}
            <div className={cn("absolute inset-0 bg-black transition-opacity duration-150 ease-snap", screen === "new" && "opacity-70")} />
            <AppHeader
              page={screen === "new" ? "adventures" : screen}
              big={screen === "home"}
              notice={ready ? <UpdatePill update={update.update} show={update.visible} onOpen={() => setUpdateOpen(true)} /> : undefined}
              account={<AccountBadge account={acct} />}
              trailing={<FullscreenButton className="text-accent-950 opacity-70 drop-shadow-none" />}
              onNavigate={ready ? navigate : undefined}
            />
            <UpdateDialog
              open={updateOpen && ready && update.visible}
              update={update.update}
              onOpenChange={setUpdateOpen}
              onDismiss={() => {
                update.dismiss()
                setUpdateOpen(false)
              }}
            />
            <div className="relative min-h-0 flex-1">
              <Swap id={ready ? screen : "gate"} motion="rise" exit="fade" className="absolute inset-0">
                {!ready && (
                  <Presence show={acct.gated} motion="fade" className="absolute inset-0 grid place-items-center">
                    <img src="/images/app/backgrounds/d20-hero.webp" alt="" className="absolute inset-0 h-full w-full object-cover opacity-60" />
                    <div className="enter-pop relative">
                      <LinkGate account={acct} />
                    </div>
                  </Presence>
                )}
                {ready && (
                  <>
                    {screen === "home" && (
                      <Home
                        save={save}
                        art={art}
                        busy={working}
                        next={nextUp?.title}
                        onContinue={() => {
                          if (save) telemetryRef.current.beginSession({ save, launchKind: "resume", mode: "solo", settings: currentStageSettings() })
                          setUserRoute({ kind: "local_play" })
                        }}
                        onWatch={() => watch()}
                        onNext={continueStory}
                        onBegin={() => setUserRoute({ kind: "menu", page: "adventures" })}
                      />
                    )}
                    {screen === "adventures" && (
                      <AdventuresPage
                        saves={saves}
                        art={art}
                        adventures={adventures}
                        locked={locked}
                        listPrices={listPrices}
                        busy={working}
                        onContinue={() => {
                          if (save) telemetryRef.current.beginSession({ save, launchKind: "resume", mode: "solo", settings: currentStageSettings() })
                          setUserRoute({ kind: "local_play" })
                        }}
                        onResume={(id) => void resume(id)}
                        onWatch={watch}
                        onRemove={(archiveId) => void invoke({ kind: "remove", archiveId })}
                        onArchive={(archiveId, restore) => void invoke({ kind: "archive", archiveId, restore })}
                        onAdventure={(id) => {
                          pickAdventure(id)
                          setUserRoute({ kind: "setup" })
                        }}
                        hosted={hostedList}
                        hostingNow={worker?.adventureId ?? null}
                        onOpenHosted={(id) => void openHosted(id)}
                        onRemoveHosted={(id) => void removeHosted(id)}
                        realm={realm}
                        onRealm={() => void openSite(`/settings/${realm?.id ?? "realm-of-myr"}`)}
                      />
                    )}
                    {screen === "characters" && (
                      <CharactersPage
                        heroes={heroes}
                        art={art}
                        busy={working}
                        painting={painting}
                        canCreate={providers.length > 0}
                        onCreate={() => openCreator()}
                        onEdit={openCreator}
                        onPaint={painter ? (hero) => void paintHero(hero) : undefined}
                        onDelete={(hero) => void invoke({ kind: "deleteHero", id: hero.id })}
                      />
                    )}
                    {screen === "settings" && (
                      <SettingsPage
                        providers={providers}
                        models={models}
                        provider={settingsPageProvider}
                        pickedModel={settingsPageModel}
                        onProvider={(p, m) => void switchGm(p, m)}
                        returnToGame={
                          returnRoute
                            ? {
                                label:
                                  returnRoute.kind === "hosted"
                                    ? hosted && !hosted.turn
                                      ? "Back to lobby"
                                      : "Back to table"
                                    : "Back to adventure",
                                onReturn: returnToGame,
                              }
                            : undefined
                        }
                        capabilities={capabilities}
                        openaiConfig={openaiConfig}
                        onSaveOpenAiConfig={saveOpenAi}
                        onClearOpenAiConfig={removeOpenAi}
                        onTestProvider={testHttpProvider}
                        onRefreshProviders={() => void refreshProviders()}
                        onSaveFalKey={saveFalKey}
                        onClearFalKey={removeFalKey}
                        onRefreshCapabilities={refreshCapabilities}
                        playtesting={telemetry}
                        site={
                          acct.canSwitchSite
                            ? {
                                current: acct.site,
                                local: acct.local,
                                localSite: acct.localSite,
                                busy: acct.busy,
                                onSwitch: (url) => void acct.switchSite(url),
                              }
                            : undefined
                        }
                      />
                    )}
                    {screen === "new" && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-5 text-center">
                        {!providers.length && (
                          <p>Install Claude Code, Codex, Grok, Antigravity, or OpenCode — or start LM Studio / Ollama or add an OpenAI-compatible endpoint under Settings.</p>
                        )}
                        {adventures.length > 0 && (
                          <NewGame
                            key={carried ? `${adventure}:continued` : adventure}
                            adventures={adventures}
                            adventure={adventure}
                            heroes={heroes}
                            providers={providers}
                            models={models}
                            provider={provider}
                            pickedModel={pickedModel}
                            onProvider={pickGm}
                            onSaveFalKey={saveFalKey}
                            busy={working || sending}
                            waiting={stageState.waiting}
                            stageProgress={stageState.progress}
                            created={created}
                            carried={carried ?? undefined}
                            initialDifficulty={carried ? (save?.difficulty ?? save?.adventure.difficulty) : undefined}
                            onStart={(chosenParty, difficulty) => void start(chosenParty, difficulty)}
                            onCreate={() => openCreator()}
                            onEdit={openCreator}
                            art={art}
                            painting={painting}
                            onPaint={painter ? (hero) => void paintHero(hero) : undefined}
                            onDelete={(hero) => void invoke({ kind: "deleteHero", id: hero.id })}
                            onCancel={() => setUserRoute({ kind: "menu", page: "adventures" })}
                            locked={locked}
                            listPrices={listPrices}
                            linked={acct.state?.linked ?? false}
                            onLink={() => void acct.start()}
                            hostSite={
                              acct.canSwitchSite || acct.local
                                ? {
                                    label: siteHostLabel(acct.site),
                                    local: acct.local,
                                    otherLabel: acct.canSwitchSite ? siteHostLabel(acct.local ? PROD_SITE_URL : acct.localSite) : undefined,
                                    onSwitch: acct.canSwitchSite ? () => void acct.switchSite(acct.local ? PROD_SITE_URL : acct.localSite) : undefined,
                                  }
                                : undefined
                            }
                            capabilities={capabilities}
                            onHost={(you, invites, ais, open, approve, watch, each, bring, flex, figurePolicy, portraitPolicy, portraitRepaints) =>
                              void hostGame(you, invites, ais, open, approve, watch, each, bring, flex, figurePolicy, portraitPolicy, portraitRepaints)
                            }
                          />
                        )}
                      </div>
                    )}
                  </>
                )}
              </Swap>
              <AccountNotice account={acct} />
              <PlaytestingOptInDialog
                open={ready && !autopilot && telemetry.needsPrompt && !updateOpen && (screen === "home" || screen === "adventures")}
                saving={telemetry.savingPrefs}
                onSave={({ statsAndDiagnostics, transcripts }) =>
                  telemetry.updatePreferences({ statsAndDiagnostics, transcripts, markPrompted: true })
                }
                onDecline={() =>
                  telemetry.updatePreferences({ statsAndDiagnostics: false, transcripts: false, markPrompted: true })
                }
              />
            </div>
          </div>
        )}
      </Presence>
      {creator && (
        <HeroCreator
          key={creator.n}
          open={creator.open}
          options={creator.editing || screen !== "new" ? options : (chosen?.options ?? options)}
          adventure={screen === "new" && chosen ? { id: chosen.id, hooks: chosen.hooks, hookPrompt: chosen.hookPrompt } : undefined}
          editing={creator.editing}
          painted={creator.editing ? art[creator.editing.id] : undefined}
          busy={working}
          onGenerate={generateHero}
          onDraft={draftHero}
          onSave={saveHero}
          onClose={closeCreator}
          onClosed={() => setCreator((c) => (c && !c.open ? null : c))}
        />
      )}
      <Presence show={Boolean(error)} motion="drop" asChild>
        <div role="alert" className={`${panel} absolute left-1/2 top-28 z-alert w-[min(600px,90vw)] -translate-x-1/2 p-4 text-sm`}>
          <p>{error}</p>
          {error && isUsageLimit(error) && !screen ? (
            switchModel(error)
          ) : (
            <Pill className="mt-3" disabled={working} onClick={() => void invoke({ kind: "load" })}>
              Reload saved state
            </Pill>
          )}
          <Pill className="ml-3" onClick={() => setError(null)}>
            Dismiss
          </Pill>
        </div>
      </Presence>
    </StagePlay>
  )
}

function blobUrl(dataUrl: string) {
  const bytes = Uint8Array.from(atob(dataUrl.slice(dataUrl.indexOf(",") + 1)), (c) => c.charCodeAt(0))
  return URL.createObjectURL(new Blob([bytes], { type: "image/png" }))
}
