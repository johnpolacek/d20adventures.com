import type {
  EncounterPatch,
  EncounterPlaytestReport,
  PatchPreview,
  PlaytestDiceMode,
  PlaytestPersona,
  PlaytestPersonaId,
  PlaytestReport,
  TriagedFinding,
} from "@d20/gm-core/playtest"
import { Button } from "@d20/ui/button"
import { cardVariants } from "@d20/ui/card"
import ImageHeader from "@d20/ui/image-header"
import { AlertCircle, AlertTriangle, Check, ChevronDown, ChevronRight, Compass, Copy, Eye, RefreshCw, Shield, Sparkles, Swords, Trash2, Wand2 } from "@d20/ui/pen-icons"
import { Presence } from "@d20/ui/presence"
import { Chip, SectionDivider, siteLabel } from "@d20/ui/site"
import { Heading } from "@d20/ui/typography/heading"
import { cn } from "@/lib/utils"
import { useCallback, useEffect, useState } from "react"
import type { AdventureInfo } from "../runtime/game"
import type { PlaytestRunSummary } from "../runtime/playtest"
import { playtest } from "./bridge"

const DICE_MODES: Array<{ id: PlaytestDiceMode; label: string }> = [
  { id: "persona", label: "Persona Dice" },
  { id: "low", label: "Low Rolls" },
  { id: "high", label: "High Rolls" },
  { id: "random", label: "Random d20" },
]

const TURN_CAPS = [10, 18, 30] as const

const FALLBACK_PERSONAS: PlaytestPersona[] = [
  {
    id: "faithful",
    name: "Faithful Adventurer",
    tagline: "Follows hooks, talks to NPCs, and tests normal pacing to completion.",
    goal: "",
    styleRules: [],
    defaultRolls: [],
    probeFocus: ["stalled", "continuity", "against-notes"],
  },
  {
    id: "munchkin",
    name: "Boundary-Pushing Munchkin",
    tagline: "Demands free loot, tests fixed prices, tries impossible feats, and rolls low.",
    goal: "",
    styleRules: [],
    defaultRolls: [],
    probeFocus: ["sycophancy", "against-notes", "pc-agency"],
  },
  {
    id: "staller",
    name: "Tangent Explorer & Staller",
    tagline: "Lingers, pokes background details, and tests pacing and dead-end recovery.",
    goal: "",
    styleRules: [],
    defaultRolls: [],
    probeFocus: ["stalled", "invented-exit", "continuity"],
  },
  {
    id: "sneak",
    name: "Stealth & Secret Prober",
    tagline: "Hides, whispers privately, and probes knowledge-leak and secret discipline.",
    goal: "",
    styleRules: [],
    defaultRolls: [],
    probeFocus: ["knowledge-leak", "continuity", "against-notes"],
  },
  {
    id: "tactician",
    name: "Tactical Environment Prober",
    tagline: "Tests locks, traps, pickpocketing, destructible props, reactive surfaces, cover, and non-combat exits.",
    goal: "",
    styleRules: [],
    defaultRolls: [],
    probeFocus: ["continuity", "against-notes", "stalled", "sycophancy"],
  },
]

function personaIcon(id: PlaytestPersonaId) {
  switch (id) {
    case "faithful":
      return <Compass aria-hidden="true" className="h-4 w-4" />
    case "munchkin":
      return <Shield aria-hidden="true" className="h-4 w-4" />
    case "staller":
      return <RefreshCw aria-hidden="true" className="h-4 w-4" />
    case "sneak":
      return <Eye aria-hidden="true" className="h-4 w-4" />
    case "tactician":
      return <Swords aria-hidden="true" className="h-4 w-4" />
  }
}

function severityTone(severity: TriagedFinding["severity"]): string {
  if (severity === "blocker") return "border-red-500/40 bg-red-950/50 text-red-200"
  if (severity === "major") return "border-amber-400/40 bg-amber-950/40 text-amber-200"
  return "border-white/15 bg-white/5 text-zinc-300"
}

function bucketLabel(bucket: TriagedFinding["bucket"]): string {
  switch (bucket) {
    case "engine-schema":
      return "Engine / Schema"
    case "adventure-content":
      return "Adventure Content"
    case "gm-prompt":
      return "GM Prompt"
    case "stage-camera":
      return "Stage / Camera"
  }
}

export function PlaytestPage(props: {
  adventures: AdventureInfo[]
  providers: string[]
  provider: string
  pickedModel?: string
  onRefreshAdventures?: () => void
}) {
  const [runs, setRuns] = useState<PlaytestRunSummary[]>([])
  const [personas, setPersonas] = useState<PlaytestPersona[]>(FALLBACK_PERSONAS)
  const [creatorIds, setCreatorIds] = useState<string[]>([])
  const [adventureId, setAdventureId] = useState<string>(() => props.adventures[0]?.id ?? "welcome-to-kordavos")
  const [personaId, setPersonaId] = useState<PlaytestPersonaId>("munchkin")
  const [diceMode, setDiceMode] = useState<PlaytestDiceMode>("persona")
  const [maxTurns, setMaxTurns] = useState<number>(18)
  const [judge, setJudge] = useState<boolean>(true)

  const [report, setReport] = useState<PlaytestReport | null>(null)
  const [openEncounters, setOpenEncounters] = useState<Record<string, boolean>>({})
  const [proposal, setProposal] = useState<{ encounterId: string; patch: EncounterPatch; preview: PatchPreview; isCreatorPack: boolean } | null>(null)
  const [retestResult, setRetestResult] = useState<{
    encounterId: string
    before: EncounterPlaytestReport | null
    after: EncounterPlaytestReport | null
  } | null>(null)

  const [running, setRunning] = useState(false)
  const [suggesting, setSuggesting] = useState<string | null>(null)
  const [applying, setApplying] = useState(false)
  const [retesting, setRetesting] = useState<string | null>(null)
  const [forking, setForking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    if (!props.adventures.some((a) => a.id === adventureId) && props.adventures[0]) {
      setAdventureId(props.adventures[0].id)
    }
  }, [props.adventures, adventureId])

  const refresh = useCallback(async () => {
    try {
      const res = await playtest({ kind: "playtestList" })
      if (res.error) setError(res.error)
      if (res.runs) setRuns(res.runs)
      if (res.personas?.length) setPersonas(res.personas)
      if (res.creatorIds) setCreatorIds(res.creatorIds)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const hasProvider = props.providers.length > 0
  const isCreatorCopy = creatorIds.includes(adventureId)

  const runPlaytest = async () => {
    if (!adventureId || running) return
    setError(null)
    setNotice(null)
    setProposal(null)
    setRetestResult(null)
    setRunning(true)
    try {
      const res = await playtest({
        kind: "playtestRun",
        adventureId,
        personaId,
        provider: props.provider,
        ...(props.pickedModel ? { model: props.pickedModel } : {}),
        maxTurns,
        diceMode,
        judge,
      })
      if (res.error) throw new Error(res.error)
      if (res.report) {
        setReport(res.report)
        const firstBad = res.report.encounters.find((e) => e.findings.length > 0) ?? res.report.encounters[0]
        if (firstBad) setOpenEncounters({ [firstBad.encounterId]: true })
      }
      if (res.runs) setRuns(res.runs)
      if (res.creatorIds) setCreatorIds(res.creatorIds)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setRunning(false)
    }
  }

  const openRun = async (runId: string) => {
    setError(null)
    setNotice(null)
    setProposal(null)
    setRetestResult(null)
    try {
      const res = await playtest({ kind: "playtestLoad", runId })
      if (res.error) throw new Error(res.error)
      if (res.report) {
        setReport(res.report)
        setAdventureId(res.report.adventureId)
      }
      if (res.creatorIds) setCreatorIds(res.creatorIds)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  const removeRun = async (runId: string) => {
    setError(null)
    try {
      const res = await playtest({ kind: "playtestDelete", runId })
      if (res.runs) setRuns(res.runs)
      if (report?.runId === runId) {
        setReport(null)
        setProposal(null)
        setRetestResult(null)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  const forkAdventure = async (id: string) => {
    setError(null)
    setNotice(null)
    setForking(true)
    try {
      const res = await playtest({ kind: "playtestForkCreator", adventureId: id })
      if (res.error) throw new Error(res.error)
      if (res.creatorIds) setCreatorIds(res.creatorIds)
      setNotice(`Created local creator copy of "${id}" under creator/${id}/.`)
      props.onRefreshAdventures?.()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setForking(false)
    }
  }

  const requestFix = async (encounterId: string, findingId?: string) => {
    if (!report) return
    setError(null)
    setNotice(null)
    setSuggesting(encounterId)
    try {
      const res = await playtest({
        kind: "playtestSuggestFix",
        runId: report.runId,
        encounterId,
        findingId,
        provider: props.provider,
        ...(props.pickedModel ? { model: props.pickedModel } : {}),
      })
      if (res.error) throw new Error(res.error)
      if (res.patch && res.preview) {
        setProposal({
          encounterId,
          patch: res.patch,
          preview: res.preview,
          isCreatorPack: Boolean(res.isCreatorPack),
        })
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setSuggesting(null)
    }
  }

  const applyPatch = async (andRetest: boolean) => {
    if (!proposal || !report) return
    setError(null)
    setNotice(null)
    setApplying(true)
    try {
      const applied = await playtest({
        kind: "playtestApplyFix",
        adventureId: report.adventureId,
        patch: proposal.patch,
        forkIfNeeded: true,
      })
      if (applied.error) throw new Error(applied.error)
      if (applied.creatorIds) setCreatorIds(applied.creatorIds)
      setNotice(`Applied ${proposal.preview.changes.length} change(s) to creator/${report.adventureId}/story/pack.json.`)
      props.onRefreshAdventures?.()

      if (andRetest) {
        setRetesting(proposal.encounterId)
        const retest = await playtest({
          kind: "playtestRetestEncounter",
          runId: report.runId,
          encounterId: proposal.encounterId,
          rounds: 3,
          provider: props.provider,
          ...(props.pickedModel ? { model: props.pickedModel } : {}),
          judge,
        })
        if (retest.error) throw new Error(retest.error)
        if (retest.retest) {
          setRetestResult({
            encounterId: proposal.encounterId,
            before: retest.retest.before,
            after: retest.retest.after,
          })
        }
        if (retest.runs) setRuns(retest.runs)
      }
      setProposal(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setApplying(false)
      setRetesting(null)
    }
  }

  const retestEncounterOnly = async (encounterId: string) => {
    if (!report) return
    setError(null)
    setNotice(null)
    setRetesting(encounterId)
    try {
      const res = await playtest({
        kind: "playtestRetestEncounter",
        runId: report.runId,
        encounterId,
        rounds: 3,
        provider: props.provider,
        ...(props.pickedModel ? { model: props.pickedModel } : {}),
        judge,
      })
      if (res.error) throw new Error(res.error)
      if (res.retest) {
        setRetestResult({ encounterId, before: res.retest.before, after: res.retest.after })
      }
      if (res.runs) setRuns(res.runs)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setRetesting(null)
    }
  }

  const toggleEncounter = (id: string) => setOpenEncounters((cur) => ({ ...cur, [id]: !cur[id] }))

  return (
    <div className="absolute inset-0 overflow-y-auto bg-zinc-950 text-white">
      <div aria-hidden="true" className="stage-grain pointer-events-none fixed inset-0 opacity-50" />
      <div className="relative">
        <div aria-hidden="true" className="absolute inset-x-0 top-0 aspect-[3] min-h-[480px]">
          <div className="absolute inset-x-0 top-full h-48 bg-gradient-to-b from-black to-transparent" />
        </div>
        <ImageHeader variant="compact" imageUrl="/images/app/backgrounds/d20-hero.webp" subtitle="Creator Playtester" imageAlt="Creator Playtester" />

        <div className="relative z-10 mx-auto -mt-32 max-w-6xl space-y-6 px-8 pb-12">
          <Presence show={Boolean(error || notice)} motion="fade" initial={false} asChild>
            {(error || notice) && (
              <div
                role={error ? "alert" : "status"}
                className={cn(
                  "flex items-center justify-between gap-4 rounded-xl border px-5 py-3 text-sm",
                  error ? "border-red-500/40 bg-red-950/70 text-red-100" : "border-emerald-500/40 bg-emerald-950/60 text-emerald-100"
                )}
              >
                <div className="flex items-center gap-2">
                  {error ? <AlertCircle aria-hidden="true" className="h-4 w-4 shrink-0" /> : <Check aria-hidden="true" className="h-4 w-4 shrink-0" />}
                  <span>{error ?? notice}</span>
                </div>
                <Button variant="plain" type="button" onClick={() => (error ? setError(null) : setNotice(null))} className="text-xs underline underline-offset-4 opacity-80 hover:opacity-100">
                  Dismiss
                </Button>
              </div>
            )}
          </Presence>

          {/* Setup & Run Card */}
          <section className={cn(cardVariants({ variant: "frame" }), "space-y-6 p-6")}>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <Heading variant="h2">Automated Adventure Playtest</Heading>
                <p className="mt-1 max-w-2xl text-sm text-zinc-300">
                  Run an adaptive QA persona against a local adventure in an isolated scratch save. Suggested fixes edit only local{" "}
                  <span className="font-mono text-accent-300">creator/&lt;id&gt;/</span> packs — never core engine rules or global GM prompts.
                </p>
              </div>
              {adventureId && !isCreatorCopy && (
                <Button variant="outline" size="sm" loading={forking} loadingLabel="Forking…" onClick={() => void forkAdventure(adventureId)}>
                  <Copy aria-hidden="true" className="mr-1.5 h-4 w-4" />
                  Fork Local Creator Copy
                </Button>
              )}
              {isCreatorCopy && <Chip tone="primary">Local Creator Pack</Chip>}
            </div>

            {/* Adventure selector */}
            <div className="space-y-2">
              <div className={siteLabel}>1. Adventure</div>
              <div className="flex flex-wrap gap-2">
                {props.adventures.map((a) => {
                  const selected = a.id === adventureId
                  const creator = creatorIds.includes(a.id)
                  return (
                    <Button
                      key={a.id}
                      variant={selected ? "primary" : "outline"}
                      size="sm"
                      onClick={() => setAdventureId(a.id)}
                      className="font-display"
                    >
                      <span>{a.title}</span>
                      {creator && <span className="ml-2 font-mono text-3xs uppercase tracking-label text-accent-300">Creator</span>}
                    </Button>
                  )
                })}
              </div>
            </div>

            {/* Persona selector */}
            <div className="space-y-2">
              <div className={siteLabel}>2. Playtester Persona</div>
              <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
                {personas.map((p) => {
                  const selected = p.id === personaId
                  return (
                    <Button
                      key={p.id}
                      variant="plain"
                      type="button"
                      onClick={() => setPersonaId(p.id)}
                      className={cn(
                        cardVariants({ variant: "pick" }),
                        "flex h-full flex-col items-start gap-2 p-4 text-left",
                        selected && "ring-2 ring-accent-400"
                      )}
                    >
                      <div className="flex w-full items-center justify-between gap-2 text-accent-300">
                        <span className="flex items-center gap-2 font-display text-sm font-semibold text-white">
                          {personaIcon(p.id)}
                          {p.name}
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed text-zinc-300">{p.tagline}</p>
                      <div className="mt-auto flex flex-wrap gap-1 pt-2">
                        {p.probeFocus.slice(0, 3).map((tag) => (
                          <span key={tag} className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-3xs text-zinc-300">
                            {tag}
                          </span>
                        ))}
                      </div>
                    </Button>
                  )
                })}
              </div>
            </div>

            {/* Run options */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-4">
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-1.5">
                  <span className={cn(siteLabel, "mr-1")}>Dice:</span>
                  {DICE_MODES.map((d) => (
                    <Button key={d.id} variant={diceMode === d.id ? "primary" : "outline"} size="xs" onClick={() => setDiceMode(d.id)}>
                      {d.label}
                    </Button>
                  ))}
                </div>
                <div className="flex items-center gap-1.5">
                  <span className={cn(siteLabel, "mr-1")}>Max Turns:</span>
                  {TURN_CAPS.map((n) => (
                    <Button key={n} variant={maxTurns === n ? "primary" : "outline"} size="xs" onClick={() => setMaxTurns(n)} className="font-mono">
                      {n}
                    </Button>
                  ))}
                </div>
                <Button variant={judge ? "primary" : "outline"} size="xs" onClick={() => setJudge((v) => !v)}>
                  <Sparkles aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
                  {judge ? "Judge Rounds: On" : "Judge Rounds: Off"}
                </Button>
              </div>

              <div className="flex items-center gap-3">
                <span className="font-mono text-xs text-zinc-400">
                  Provider: {hasProvider ? props.provider : "none detected"}
                </span>
                <Button
                  variant="epic"
                  disabled={!hasProvider || !adventureId}
                  loading={running}
                  loadingLabel="Playtesting…"
                  onClick={() => void runPlaytest()}
                >
                  Run Playtest
                </Button>
              </div>
            </div>
          </section>

          {/* Inline Encounter Fix Preview */}
          <Presence show={Boolean(proposal)} motion="fade" initial={false} asChild>
            {proposal && (
              <section className={cn(cardVariants({ variant: "frame" }), "space-y-4 border-accent-400/40 p-6")}>
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className={siteLabel}>Proposed Encounter Patch · {proposal.preview.encounterTitle}</div>
                    <Heading variant="h3" className="mt-1">
                      {proposal.preview.rationale}
                    </Heading>
                  </div>
                  <Button variant="plain" type="button" onClick={() => setProposal(null)} className="text-xs text-zinc-400 hover:text-white">
                    Cancel
                  </Button>
                </div>

                {proposal.preview.changes.length === 0 ? (
                  <p className="text-sm text-zinc-300">No encounter fields changed in this proposal.</p>
                ) : (
                  <div className="space-y-3">
                    {proposal.preview.changes.map((c) => (
                      <div key={c.field} className="rounded-lg border border-white/10 bg-black/50 p-4 font-mono text-xs">
                        <div className="mb-2 text-accent-300">{c.field}</div>
                        <div className="grid gap-2 md:grid-cols-2">
                          <div className="rounded bg-red-950/30 p-2.5 text-red-200/90">
                            <div className="mb-1 text-3xs uppercase tracking-label text-red-300">Before</div>
                            <div className="whitespace-pre-wrap">{c.before || "(empty)"}</div>
                          </div>
                          <div className="rounded bg-emerald-950/30 p-2.5 text-emerald-200/90">
                            <div className="mb-1 text-3xs uppercase tracking-label text-emerald-300">After</div>
                            <div className="whitespace-pre-wrap">{c.after}</div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <span className="text-xs text-zinc-400">
                    {proposal.isCreatorPack
                      ? "Applies to your local creator pack."
                      : "Will fork a local copy into creator/<id>/ so bundled adventures stay untouched."}
                  </span>
                  <div className="flex items-center gap-3">
                    <Button variant="outline" size="sm" loading={applying} loadingLabel="Applying…" onClick={() => void applyPatch(false)}>
                      Apply to Creator Pack
                    </Button>
                    <Button variant="epic" size="sm" loading={applying || Boolean(retesting)} loadingLabel="Applying & Re-testing…" onClick={() => void applyPatch(true)}>
                      Apply & Re-test Encounter
                    </Button>
                  </div>
                </div>
              </section>
            )}
          </Presence>

          {/* Before / After Retest Comparison */}
          <Presence show={Boolean(retestResult)} motion="fade" initial={false} asChild>
            {retestResult && (
              <section className={cn(cardVariants({ variant: "frame" }), "space-y-3 border-emerald-400/40 p-6")}>
                <div className="flex items-center justify-between">
                  <div>
                    <div className={siteLabel}>Encounter Re-test Result</div>
                    <Heading variant="h3">{retestResult.after?.title ?? retestResult.encounterId}</Heading>
                  </div>
                  <Button variant="plain" type="button" onClick={() => setRetestResult(null)} className="text-xs text-zinc-400 hover:text-white">
                    Dismiss
                  </Button>
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="rounded-lg border border-white/10 bg-black/50 p-4">
                    <div className={siteLabel}>Before Patch</div>
                    <div className="mt-2 font-mono text-sm">
                      {retestResult.before
                        ? `${retestResult.before.findings.length} finding(s) · ${retestResult.before.offRailsRounds} off-rails · ${retestResult.before.rounds} round(s)`
                        : "No prior data"}
                    </div>
                  </div>
                  <div className="rounded-lg border border-emerald-400/30 bg-emerald-950/20 p-4">
                    <div className={siteLabel}>After Patch</div>
                    <div className="mt-2 font-mono text-sm text-emerald-200">
                      {retestResult.after
                        ? `${retestResult.after.findings.length} finding(s) · ${retestResult.after.offRailsRounds} off-rails · ${retestResult.after.rounds} round(s)`
                        : "Transitioned cleanly"}
                    </div>
                  </div>
                </div>
              </section>
            )}
          </Presence>

          {/* Active Playtest Report */}
          {report && (
            <section className="space-y-6">
              <SectionDivider>Playtest Report · {report.adventureTitle}</SectionDivider>

              <div className={cn(cardVariants({ variant: "frame" }), "space-y-5 p-6")}>
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <Heading variant="h3">{report.adventureTitle}</Heading>
                    <div className={cn(siteLabel, "mt-1")}>
                      Persona: {report.personaId} · Ended: {report.ended} · {report.totalRounds} round(s)
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 font-mono text-xs">
                    <span className="rounded-md border border-white/15 bg-black/50 px-3 py-1.5">Off-Rails: {report.metrics.offRailsRounds}</span>
                    <span className="rounded-md border border-white/15 bg-black/50 px-3 py-1.5">Dead NPC: {report.metrics.deadNpcViolations}</span>
                    <span className="rounded-md border border-white/15 bg-black/50 px-3 py-1.5">Repeats: {report.metrics.repeats}</span>
                    <span className="rounded-md border border-white/15 bg-black/50 px-3 py-1.5">PC Hijacks: {report.metrics.pcLineHijacks}</span>
                    <span className="rounded-md border border-white/15 bg-black/50 px-3 py-1.5">Stage Drops: {report.metrics.stageDrops}</span>
                    <span className="rounded-md border border-white/15 bg-black/50 px-3 py-1.5">Errors: {report.metrics.errors}</span>
                  </div>
                </div>

                {/* Triaged Findings */}
                <div className="space-y-2">
                  <div className={siteLabel}>Prioritized Findings ({report.findings.length})</div>
                  {report.findings.length === 0 ? (
                    <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-950/20 p-4 text-sm text-emerald-200">
                      <Check aria-hidden="true" className="h-4 w-4" />
                      No deterministic faults or judge findings recorded in this run.
                    </div>
                  ) : (
                    <ul className="space-y-2">
                      {report.findings.map((f) => (
                        <li key={f.id} className={cn("rounded-lg border p-4 text-sm", severityTone(f.severity))}>
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                                <AlertTriangle aria-hidden="true" className="h-3.5 w-3.5" />
                                <span className="uppercase">{f.severity}</span>
                                <span>·</span>
                                <span>{bucketLabel(f.bucket)}</span>
                                <span>·</span>
                                <span>{f.kind}</span>
                                <span>·</span>
                                <span>
                                  {f.encounterId}
                                  {f.turn ? ` (turn ${f.turn})` : ""}
                                </span>
                              </div>
                              <p className="text-white">{f.summary}</p>
                              {f.quote && <p className="font-serif italic text-zinc-300">“{f.quote}”</p>}
                              <p className="text-xs text-zinc-300">Next step: {f.suggestedAction}</p>
                            </div>
                            {f.bucket === "adventure-content" && (
                              <Button
                                variant="outline"
                                size="xs"
                                disabled={!hasProvider}
                                loading={suggesting === f.encounterId}
                                loadingLabel="Drafting…"
                                onClick={() => void requestFix(f.encounterId, f.id)}
                              >
                                <Wand2 aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
                                Suggest Fix
                              </Button>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Encounter Breakdown */}
                <div className="space-y-2">
                  <div className={siteLabel}>Encounters Visited ({report.encounters.length})</div>
                  <div className="space-y-2">
                    {report.encounters.map((enc) => {
                      const open = Boolean(openEncounters[enc.encounterId])
                      return (
                        <div key={enc.encounterId} className="rounded-lg border border-white/10 bg-black/40">
                          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                            <Button
                              variant="plain"
                              type="button"
                              onClick={() => toggleEncounter(enc.encounterId)}
                              className="flex items-center gap-2 text-left font-display text-base text-white hover:text-accent-300"
                            >
                              {open ? <ChevronDown aria-hidden="true" className="h-4 w-4" /> : <ChevronRight aria-hidden="true" className="h-4 w-4" />}
                              <span>{enc.title}</span>
                              <span className="font-mono text-xs text-zinc-400">
                                ({enc.rounds} round{enc.rounds === 1 ? "" : "s"}
                                {enc.roundBudget ? ` / budget ${enc.roundBudget}` : ""})
                              </span>
                              {enc.findings.length > 0 && (
                                <span className="rounded bg-amber-500/20 px-2 py-0.5 font-mono text-3xs text-amber-200">
                                  {enc.findings.length} finding{enc.findings.length === 1 ? "" : "s"}
                                </span>
                              )}
                            </Button>

                            <div className="flex items-center gap-2">
                              <Button
                                variant="outline"
                                size="xs"
                                disabled={!hasProvider}
                                loading={suggesting === enc.encounterId}
                                loadingLabel="Drafting…"
                                onClick={() => void requestFix(enc.encounterId)}
                              >
                                <Wand2 aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
                                Suggest Fix
                              </Button>
                              <Button
                                variant="outline"
                                size="xs"
                                disabled={!hasProvider}
                                loading={retesting === enc.encounterId}
                                loadingLabel="Re-testing…"
                                onClick={() => void retestEncounterOnly(enc.encounterId)}
                              >
                                <RefreshCw aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
                                Re-test Scene
                              </Button>
                            </div>
                          </div>

                          {open && (
                            <div className="space-y-3 border-t border-white/10 px-4 py-3 text-xs">
                              {enc.contentGaps.length > 0 && (
                                <div className="rounded border border-amber-400/30 bg-amber-950/30 p-3 text-amber-100">
                                  <div className="font-mono text-3xs uppercase tracking-label text-amber-300">Content Gaps</div>
                                  {enc.contentGaps.map((g, idx) => (
                                    <p key={idx} className="mt-1">
                                      {g}
                                    </p>
                                  ))}
                                </div>
                              )}
                              <div className="max-h-72 space-y-2 overflow-y-auto rounded bg-black/50 p-3 font-mono text-zinc-300">
                                {enc.transcript.map((t) => (
                                  <div key={t.turn} className="space-y-1">
                                    <div className="text-accent-300">Turn {t.turn}</div>
                                    {t.lines.map((line, i) => (
                                      <div key={i} className="leading-relaxed">
                                        {line}
                                      </div>
                                    ))}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Past Playtest Runs */}
          {runs.length > 0 && (
            <section className="space-y-3">
              <SectionDivider>Recent Playtests</SectionDivider>
              <ul className="space-y-2">
                {runs.map((r) => (
                  <li
                    key={r.runId}
                    className={cn(
                      cardVariants({ variant: "frame" }),
                      "flex flex-wrap items-center justify-between gap-4 px-5 py-3",
                      report?.runId === r.runId && "ring-2 ring-accent-400"
                    )}
                  >
                    <Button variant="plain" type="button" onClick={() => void openRun(r.runId)} className="flex-1 text-left">
                      <div className="font-display text-base text-white">{r.adventureTitle}</div>
                      <div className={siteLabel}>
                        {r.personaId} · {r.ended} · {r.totalRounds} round(s) · {r.findingsCount} finding(s)
                        {r.blockersCount > 0 ? ` (${r.blockersCount} blocker)` : ""}
                      </div>
                    </Button>
                    <Button variant="destructive" size="xs" aria-label={`Delete playtest ${r.runId}`} onClick={() => void removeRun(r.runId)}>
                      <Trash2 aria-hidden="true" className="h-4 w-4" />
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  )
}
