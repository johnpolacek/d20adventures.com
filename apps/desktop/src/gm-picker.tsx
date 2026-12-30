import { useEffect, useMemo, useState } from "react"
import { Button, buttonClassName } from "@d20/ui/button"
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@d20/ui/collapsible"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@d20/ui/dialog"
import { Input } from "@d20/ui/input"
import { Check, ChevronDown, ChevronRight, Search } from "@d20/ui/pen-icons"
import { siteLabel } from "@d20/ui/site"
import { Pill } from "@d20/ui/stage/hud"
import { Tip } from "@d20/ui/tooltip"
import { Heading } from "@d20/ui/typography/heading"
import { cn } from "@/lib/utils"
import type { GmModel } from "./bridge"
import {
  formatBenchCents,
  formatBenchSeconds,
  type GmBenchMetrics,
  isSlowGm,
  matchBenchMetrics,
  type OrganizedChoice,
  organizeGmChoices,
  type ProviderGroup,
  type RecommendationBadge,
} from "./gm-bench"

// A CLI or local/HTTP provider by name, until its model is known and when it will not say.
export const CLI: Record<string, string> = {
  claude: "Claude",
  codex: "Codex",
  grok: "Grok",
  antigravity: "Antigravity",
  opencode: "OpenCode",
  lmstudio: "LM Studio",
  ollama: "Ollama",
  openai: "OpenAI-Compatible",
}

export type GmChoice = {
  key: string
  provider: string
  model?: string
  /** The model an alias such as `opus` stands for today. */
  resolved?: string
  name: string
  effort?: string
  source?: string
}

/** Flattens detected providers and their reported model options into selectable GM choices. */
export function gmChoices(providers: readonly string[], models: Record<string, GmModel>): GmChoice[] {
  return providers.flatMap((p): GmChoice[] => {
    const effort = models[p]?.effort
    const source = models[p]?.source
    const options = models[p]?.options
    if (options?.length) return options.map((o) => ({ key: `${p}:${o.value}`, provider: p, model: o.value, resolved: o.resolved, name: o.name, effort, source }))
    return [{ key: p, provider: p, model: undefined, name: models[p]?.name ?? CLI[p] ?? p, effort, source }]
  })
}

/** Resolves the currently active choice from `choices`, matching provider and explicit or CLI-default model. */
export function currentGmChoice(
  choices: readonly GmChoice[],
  models: Record<string, GmModel>,
  provider: string,
  pickedModel?: string
): GmChoice | undefined {
  const providerDefault = models[provider]?.options?.find((o) => o.name === models[provider]?.name)?.value
  return (
    choices.find((c) => c.provider === provider && (!c.model || c.model === (pickedModel ?? providerDefault))) ??
    choices.find((c) => c.provider === provider)
  )
}

/** Human-readable name for the active provider/model, even before `providers` finishes probing. */
export function gmDisplayLabel(
  providers: readonly string[],
  models: Record<string, GmModel>,
  provider: string,
  pickedModel?: string
): string {
  const choices = gmChoices(providers, models)
  const current = currentGmChoice(choices, models, provider, pickedModel)
  if (current) return current.name
  const optionName = pickedModel ? models[provider]?.options?.find((o) => o.value === pickedModel)?.name : undefined
  return optionName ?? pickedModel ?? models[provider]?.name ?? CLI[provider] ?? provider
}

const badgeTone: Record<RecommendationBadge, string> = {
  "Best Overall": "border-accent-400/40 bg-accent-400/15 text-accent-300",
  "Best Installed": "border-accent-400/35 bg-accent-400/12 text-accent-200",
  "Fast & Balanced": "border-primary-300/40 bg-primary-500/20 text-primary-100",
  "Fast & Smart": "border-primary-300/35 bg-primary-500/15 text-primary-100",
  "Best Value": "border-roll-success/40 bg-roll-success/12 text-roll-success",
  "Highest Score": "border-accent-300/30 bg-white/[0.06] text-accent-200",
}

const scoreTone = (s: number) => (s >= 90 ? "text-accent-300" : s >= 80 ? "text-white" : "text-white/60")
const scoreBarTone = (s: number) => (s >= 90 ? "bg-accent-400" : s >= 80 ? "bg-primary-300" : "bg-white/35")

const STATS_GRID = "grid shrink-0 grid-cols-[2.75rem_2.85rem_2.4rem] items-center gap-1.5 text-right sm:grid-cols-[3.25rem_3.25rem_2.75rem] sm:gap-2"

function providerMeta(choice: OrganizedChoice): string {
  const source = choice.source ?? CLI[choice.provider] ?? choice.provider
  return [source, choice.effort && `${choice.effort} effort`, choice.bench?.carried && `${choice.bench.name}’s score`].filter(Boolean).join(" · ")
}

function BenchColumnsHeader() {
  return (
    <div className={cn(STATS_GRID, "pr-3.5 font-mono text-4xs uppercase tracking-label text-white/45")}>
      <Tip label="GM Intelligence (0–100) on D20 Bench: 5E rules rulings and full playthroughs.">
        <span className="cursor-help justify-self-end border-b border-dotted border-white/25">Score</span>
      </Tip>
      <Tip label="Median seconds per GM turn on D20 Bench.">
        <span className="cursor-help justify-self-end border-b border-dotted border-white/25">Speed</span>
      </Tip>
      <Tip label="Estimated API cost per GM task at public list price.">
        <span className="cursor-help justify-self-end border-b border-dotted border-white/25">Cost</span>
      </Tip>
    </div>
  )
}

function BenchStats({ metrics, compact = false }: { metrics: GmBenchMetrics; compact?: boolean }) {
  const slow = isSlowGm(metrics)
  return (
    <div className={STATS_GRID}>
      <div className="flex flex-col items-end">
        <span className={cn("font-mono tabular-nums leading-none", compact ? "text-xs font-medium" : "text-sm font-semibold", scoreTone(metrics.roundedScore))}>
          {metrics.roundedScore}
        </span>
        <span aria-hidden="true" className="mt-1 h-[3px] w-full overflow-hidden rounded-full bg-white/10">
          <span className={cn("block h-full rounded-full", scoreBarTone(metrics.roundedScore))} style={{ width: `${Math.min(100, Math.max(0, metrics.score))}%` }} />
        </span>
      </div>
      <div className="flex flex-col items-end">
        <span className={cn("font-mono text-xs tabular-nums leading-none", slow ? "text-accent-300" : "text-white/75")}>
          {formatBenchSeconds(metrics.medianSec)}
        </span>
        {slow && !compact && <span className="mt-0.5 font-mono text-4xs uppercase tracking-label text-accent-300/75 leading-none">slow</span>}
      </div>
      <span className="font-mono text-xs tabular-nums leading-none text-white/60">{formatBenchCents(metrics.centsPerTask)}</span>
    </div>
  )
}

function RecommendedRow({ choice, active, onSelect }: { choice: OrganizedChoice; active: boolean; onSelect: () => void }) {
  return (
    <Button
      variant="plain"
      type="button"
      aria-pressed={active}
      onClick={onSelect}
      className={cn(
        "group grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-lg border px-3.5 py-2.5 text-left transition-[border-color,background-color,box-shadow,scale] duration-150 ease-snap active:scale-[0.99]",
        active
          ? "border-primary-400 bg-primary-600/35 ring-1 ring-primary-400/70"
          : "border-accent-400/25 bg-action-950/35 hover:border-accent-300/50 hover:bg-action-950/65"
      )}
    >
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {active && <Check aria-hidden="true" className="size-3.5 shrink-0 text-accent-300" />}
          <span className="truncate font-sans text-base font-semibold text-white">{choice.name}</span>
          {choice.badge && (
            <span className={cn("shrink-0 rounded border px-1.5 py-0.5 font-mono text-4xs uppercase tracking-label leading-none", badgeTone[choice.badge])}>
              {choice.badge}
            </span>
          )}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-sans text-2xs leading-snug">
          {choice.reason && <span className="text-white/70">{choice.reason}</span>}
          <span className="text-white/45">{providerMeta(choice)}</span>
        </div>
      </div>
      {choice.bench && <BenchStats metrics={choice.bench} />}
    </Button>
  )
}

function BenchmarkedRow({ choice, active, onSelect }: { choice: OrganizedChoice; active: boolean; onSelect: () => void }) {
  return (
    <Button
      variant="plain"
      type="button"
      aria-pressed={active}
      onClick={onSelect}
      className={cn(
        "grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-md border px-3.5 py-2 text-left transition-[border-color,background-color,box-shadow,scale] duration-150 ease-snap active:scale-[0.99]",
        active
          ? "border-primary-400 bg-primary-600/35 ring-1 ring-primary-400/70"
          : "border-white/10 bg-white/[0.02] hover:border-white/30 hover:bg-action-950/50"
      )}
    >
      <div className="flex min-w-0 items-baseline gap-2">
        {active && <Check aria-hidden="true" className="size-3.5 shrink-0 self-center text-accent-300" />}
        <span className="truncate font-sans text-sm font-medium text-white">{choice.name}</span>
        <span className="truncate font-sans text-2xs text-white/45">{providerMeta(choice)}</span>
      </div>
      {choice.bench && <BenchStats metrics={choice.bench} compact />}
    </Button>
  )
}

function OtherGroups({
  groups,
  currentKey,
  filter,
  onFilter,
  showFilter,
  onSelect,
}: {
  groups: readonly ProviderGroup[]
  currentKey?: string
  filter: string
  onFilter: (v: string) => void
  showFilter: boolean
  onSelect: (c: OrganizedChoice) => void
}) {
  const query = filter.trim().toLowerCase()
  const visibleGroups = useMemo(() => {
    if (!query) return groups
    return groups
      .map((g) => ({
        ...g,
        choices: g.choices.filter((c) => c.name.toLowerCase().includes(query) || (c.model?.toLowerCase().includes(query) ?? false) || g.label.toLowerCase().includes(query)),
      }))
      .filter((g) => g.choices.length > 0)
  }, [groups, query])

  return (
    <div className="grid gap-3 pt-2">
      {showFilter && (
        <div className="relative">
          <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-white/40" />
          <Input
            type="search"
            value={filter}
            onChange={(e) => onFilter(e.target.value)}
            placeholder="Filter models…"
            aria-label="Filter other models"
            className="h-8 pl-8 text-xs"
          />
        </div>
      )}
      {visibleGroups.length === 0 ? (
        <p className="py-2 text-center font-sans text-xs text-white/50">No models match “{filter.trim()}”.</p>
      ) : (
        visibleGroups.map((group) => (
          <div key={`${group.provider}:${group.label}`} className="grid gap-1">
            <div className="flex items-center justify-between px-1">
              <span className="font-mono text-3xs uppercase tracking-label text-white/45">{group.label}</span>
              <span className="font-mono text-4xs tabular-nums text-white/35">{group.choices.length}</span>
            </div>
            <fieldset className="grid gap-1" aria-label={`${group.label} models`}>
              {group.choices.map((c) => {
                const active = c.key === currentKey
                return (
                  <Button
                    key={c.key}
                    variant="plain"
                    type="button"
                    aria-pressed={active}
                    onClick={() => onSelect(c)}
                    className={cn(
                      "flex w-full items-center justify-between gap-2 rounded-md border px-3 py-1.5 text-left transition-[border-color,background-color,scale] duration-150 ease-snap active:scale-[0.99]",
                      active
                        ? "border-primary-400 bg-primary-600/35 ring-1 ring-primary-400/70"
                        : "border-white/10 bg-white/[0.02] hover:border-white/30 hover:bg-action-950/50"
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      {active && <Check aria-hidden="true" className="size-3.5 shrink-0 text-accent-300" />}
                      <span className="truncate font-sans text-sm text-white/90">{c.name}</span>
                    </span>
                    {c.effort && <span className="shrink-0 font-sans text-2xs text-white/45">{c.effort} effort</span>}
                  </Button>
                )
              })}
            </fieldset>
          </div>
        ))
      )}
    </div>
  )
}

// Which CLI or endpoint runs the GM, organized by D20 Bench performance (GM Intelligence, turn speed, and cost).
// Used in party setup, Scene Settings, Hosted Lobby, and Settings.
export function GameMasterPicker(props: {
  providers: string[]
  models: Record<string, GmModel>
  provider: string
  pickedModel?: string
  onProvider: (p: string, model?: string) => void
  onOpenSettings?: () => void
  /** "bar" for NewGame/Settings/Lobby, "scene" for the HUD, "retry" for a failed GM request. */
  variant?: "bar" | "scene" | "retry"
  disabled?: boolean
  status?: string
}) {
  const [open, setOpen] = useState(false)
  const [filter, setFilter] = useState("")
  const variant = props.variant ?? "bar"
  const choices = useMemo(() => gmChoices(props.providers, props.models), [props.providers, props.models])
  const current = useMemo(() => currentGmChoice(choices, props.models, props.provider, props.pickedModel), [choices, props.models, props.provider, props.pickedModel])
  // The closed picker shows only a score the model earned itself, since it has no room to say whose it is.
  const currentBench = useMemo(() => {
    const found = current && matchBenchMetrics(current)
    return found?.carried ? undefined : found
  }, [current])
  const label = current?.name ?? gmDisplayLabel(props.providers, props.models, props.provider, props.pickedModel)

  const organized = useMemo(() => organizeGmChoices(choices, CLI, { currentKey: current?.key }), [choices, current?.key])
  const currentInOther = useMemo(
    () => Boolean(current?.key && organized.other.some((g) => g.choices.some((c) => c.key === current.key))),
    [organized.other, current?.key]
  )
  const [otherOpen, setOtherOpen] = useState(currentInOther)

  useEffect(() => {
    if (open) {
      setOtherOpen(currentInOther)
      setFilter("")
    }
  }, [open, currentInOther])

  if (variant === "bar" && !props.providers.length && !props.onOpenSettings) return null

  const selectChoice = (c: GmChoice) => {
    props.onProvider(c.provider, c.model)
    setOpen(false)
  }

  const dialogContent = (
    <DialogContent className="flex max-h-[84vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
      <DialogHeader className="border-b border-white/10 px-6 pt-6 pb-4">
        <DialogTitle>Game Master</DialogTitle>
        <DialogDescription>The AI that runs this adventure: it tells the story and plays everyone else.</DialogDescription>
      </DialogHeader>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-4">
        {organized.hasBenchmarked ? (
          <>
            {organized.recommended.length > 0 && (
              <section className="grid gap-2" aria-label="Recommended models">
                <div className="flex items-end justify-between gap-2">
                  <span className={siteLabel}>Recommended</span>
                  <BenchColumnsHeader />
                </div>
                <fieldset className="grid gap-2" aria-label="Recommended Game Master models">
                  {organized.recommended.map((c) => (
                    <RecommendedRow key={c.key} choice={c} active={c.key === current?.key} onSelect={() => selectChoice(c)} />
                  ))}
                </fieldset>
              </section>
            )}

            {organized.benchmarked.length > 0 && (
              <section className="grid gap-1.5" aria-label="Also tested on D20 Bench">
                <div className="flex items-end justify-between gap-2">
                  <span className={siteLabel}>Also Tested on D20 Bench</span>
                  {organized.recommended.length === 0 && <BenchColumnsHeader />}
                </div>
                <fieldset className="grid gap-1.5" aria-label="Other benchmarked Game Master models">
                  {organized.benchmarked.map((c) => (
                    <BenchmarkedRow key={c.key} choice={c} active={c.key === current?.key} onSelect={() => selectChoice(c)} />
                  ))}
                </fieldset>
              </section>
            )}

            {organized.otherCount > 0 && (
              <section className="border-t border-white/10 pt-3" aria-label="Other available models">
                <Collapsible open={otherOpen} onOpenChange={setOtherOpen}>
                  <CollapsibleTrigger
                    render={
                      <Button
                        variant="plain"
                        type="button"
                        className="flex w-full items-center justify-between gap-2 rounded-md px-1 py-1 text-left transition-colors hover:bg-white/[0.04]"
                      />
                    }
                  >
                    <span className="flex items-center gap-1.5">
                      <ChevronRight
                        aria-hidden="true"
                        className={cn("size-3.5 text-white/55 transition-transform duration-150 ease-snap", otherOpen && "rotate-90")}
                      />
                      <span className={siteLabel}>Other Models ({organized.otherCount})</span>
                    </span>
                    <span className="font-sans text-2xs text-white/45">Not ranked on D20 Bench</span>
                  </CollapsibleTrigger>
                  <CollapsiblePanel>
                    <OtherGroups
                      groups={organized.other}
                      currentKey={current?.key}
                      filter={filter}
                      onFilter={setFilter}
                      showFilter={organized.otherCount > 8}
                      onSelect={selectChoice}
                    />
                  </CollapsiblePanel>
                </Collapsible>
              </section>
            )}
          </>
        ) : (
          <section className="grid gap-2" aria-label="Available models">
            <p className="font-sans text-xs text-white/55">
              These local or custom models are not ranked on D20 Bench.
            </p>
            <OtherGroups
              groups={organized.other}
              currentKey={current?.key}
              filter={filter}
              onFilter={setFilter}
              showFilter={organized.otherCount > 8}
              onSelect={selectChoice}
            />
          </section>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-black/60 px-6 py-3">
        <span className="font-mono text-4xs uppercase tracking-label text-white/45">
          {organized.hasBenchmarked ? `Ranked by D20 Bench · ${organized.suite}` : "Need a local server or API key?"}
        </span>
        {props.onOpenSettings && (
          <Button
            variant="outline"
            size="xs"
            type="button"
            onClick={() => {
              setOpen(false)
              props.onOpenSettings?.()
            }}
          >
            Settings
          </Button>
        )}
      </div>
    </DialogContent>
  )

  if (variant === "retry") {
    if (!choices.some((c) => c.key !== current?.key)) {
      return <Pill disabled={props.disabled} onClick={props.onOpenSettings}>App Settings</Pill>
    }
    return (
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger disabled={props.disabled} className={buttonClassName("outline", "xs")}>
          Switch model
        </DialogTrigger>
        {dialogContent}
      </Dialog>
    )
  }

  if (variant === "scene") {
    return (
      <div className="mb-4">
        <div className="mb-2 flex items-center justify-between gap-2">
          <Heading variant="h6" as="h3" className="text-muted-foreground">
            Game Master
          </Heading>
          {props.status && <span className="font-mono text-4xs uppercase tracking-label text-white/55">{props.status}</span>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {choices.length > 1 ? (
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger
                aria-label="Game Master"
                disabled={props.disabled}
                className={buttonClassName("outline", "xs", "max-w-full justify-start border-primary-300/60 bg-primary-500/20 text-white hover:bg-primary-500/30")}
              >
                <span className="truncate">{label}</span>
                {currentBench && (
                  <span className={cn("shrink-0 font-mono text-3xs tabular-nums", scoreTone(currentBench.roundedScore))}>
                    {currentBench.roundedScore}
                  </span>
                )}
                <span className="shrink-0 text-white/60">· Switch</span>
              </DialogTrigger>
              {dialogContent}
            </Dialog>
          ) : (
            <Pill active disabled className="max-w-full">
              <span className="truncate">{props.providers.length ? label : "None detected"}</span>
            </Pill>
          )}
          {props.onOpenSettings && (
            <Pill disabled={props.disabled} onClick={props.onOpenSettings}>
              App Settings
            </Pill>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <span className={siteLabel}>Game Master</span>
      {choices.length === 0 ? (
        <span className="text-sm text-white/60">None detected</span>
      ) : choices.length === 1 ? (
        <span className="flex items-center gap-2 text-base">
          <span>{choices[0].name}</span>
          {currentBench && (
            <span className={cn("rounded border border-white/15 bg-white/[0.04] px-1.5 py-0.5 font-mono text-3xs tabular-nums leading-none", scoreTone(currentBench.roundedScore))}>
              {currentBench.roundedScore}
            </span>
          )}
        </span>
      ) : (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger
            aria-label="Game Master"
            disabled={props.disabled}
            className={buttonClassName("outline", "sm", "h-auto gap-2 py-2 text-base shadow-none")}
          >
            <span className="truncate">{label}</span>
            {currentBench && (
              <span className={cn("rounded border border-white/15 bg-black/40 px-1.5 py-0.5 font-mono text-3xs tabular-nums leading-none", scoreTone(currentBench.roundedScore))}>
                {currentBench.roundedScore}
              </span>
            )}
            <ChevronDown aria-hidden="true" className="size-3.5 shrink-0 text-white/55" />
          </DialogTrigger>
          {dialogContent}
        </Dialog>
      )}
      {props.onOpenSettings && choices.length <= 1 && (
        <Button variant="outline" size="xs" type="button" disabled={props.disabled} onClick={props.onOpenSettings}>
          Settings
        </Button>
      )}
    </div>
  )
}
