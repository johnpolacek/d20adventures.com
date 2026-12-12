import {
  type ConversationTarget,
  type ConversationVote,
  MAX_VOTE_NUDGE_LENGTH,
  type PublicSuggestionChip,
  VOTE_STANCE_LABELS,
  VOTE_STANCES,
  type VoteStance,
} from "@d20/gm-core/host/conversation-votes"
import { useEffect, useState } from "react"
import { Button } from "@d20/ui/button"
import { Input } from "@d20/ui/input"
import { Pill, eyebrow, panel } from "@d20/ui/stage/hud"
import { Tip } from "@d20/ui/tooltip"
import { cn } from "@d20/ui/utils"

function EarIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="M6 8.5a6.5 6.5 0 1 1 13 0c0 6-6 6-6 10a3.5 3.5 0 1 1-7 0" />
      <path d="M15 8.5a2.5 2.5 0 0 0-5 0v1a2 2 0 1 1 0 4" />
    </svg>
  )
}

/** Compact top-center strip letting a seated player Listen In on other heroes' active non-private conversations when their prompt card isn't showing HeroRing. */
export function ListenStrip({
  heroes,
  compact,
  onListen,
}: {
  heroes: readonly { heroId: string; name: string; portrait?: string; target: ConversationTarget | null }[]
  compact: boolean
  onListen: (heroId: string) => void
}) {
  if (!heroes.length) return null
  return (
    <div
      className={cn(
        panel,
        "enter-drop pointer-events-auto absolute left-1/2 z-raised flex -translate-x-1/2 items-center gap-2 rounded-full px-3 py-1",
        compact ? "top-2" : "top-6"
      )}
    >
      <span className={cn(eyebrow, "flex shrink-0 items-center gap-1")}>
        <EarIcon className="h-3 w-3" />
        Listen In
      </span>
      <div className="flex items-center gap-1.5">
        {heroes.map((h) => {
          const first = h.name.split(" ")[0]
          return (
            <Tip key={h.heroId} label={`Listen in on ${first}${h.target ? ` · ${h.target.label}` : ""}`}>
              <Button
                variant="plain"
                type="button"
                onClick={() => onListen(h.heroId)}
                className="inline-flex items-center gap-1.5 rounded-full border border-foreground/20 bg-black/45 py-0.5 pr-2.5 pl-1 font-sans text-3xs text-foreground/90 transition-[border-color,background-color,color,scale] duration-150 ease-snap hover:border-accent hover:bg-accent/15 hover:text-accent active:scale-95"
              >
                {h.portrait && <img src={h.portrait} alt="" className="h-4 w-4 rounded-full object-cover object-top [filter:sepia(.2)_saturate(.88)]" />}
                <span>{first}</span>
              </Button>
            </Tip>
          )
        })}
      </div>
    </div>
  )
}

/** Compact top-center banner shown while actively listening in on another hero's non-private conversation. */
export function ListenBanner({
  speakerName,
  speakerPortrait,
  target,
  myHeroName,
  canStepIn,
  compact,
  onReturn,
  onStepIn,
}: {
  speakerName: string
  speakerPortrait?: string
  target: ConversationTarget | null
  myHeroName: string
  canStepIn: boolean
  compact: boolean
  onReturn: () => void
  onStepIn: () => void
}) {
  const speakerFirst = speakerName.split(" ")[0]
  const myFirst = myHeroName.split(" ")[0]
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        panel,
        "enter-drop pointer-events-auto absolute left-1/2 z-raised flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center gap-2.5 rounded-full border-accent/40",
        compact ? "top-2 px-2.5 py-1" : "top-6 px-3.5 py-1.5"
      )}
    >
      <span className="flex min-w-0 items-center gap-2">
        <EarIcon className="h-3.5 w-3.5 shrink-0 text-accent" />
        {speakerPortrait && <img src={speakerPortrait} alt="" className="h-5 w-5 shrink-0 rounded-full object-cover object-top [filter:sepia(.2)_saturate(.88)]" />}
        <span className={cn("truncate font-serif text-foreground", compact ? "text-2xs" : "text-xs")}>
          Listening to <span className="text-accent">{speakerFirst}</span>
          {target ? <span className="text-muted-foreground"> · {target.label}</span> : null}
        </span>
      </span>
      <div className="flex shrink-0 items-center gap-1.5">
        <Pill onClick={onReturn}>Return to {myFirst}</Pill>
        {canStepIn && (
          <Pill variant="primary" onClick={onStepIn}>
            Step In
          </Pill>
        )}
      </div>
    </div>
  )
}

/** Bottom-center conversation vote & nudge card for a seated listener watching another hero's non-private conversation. */
export function ListenVoteCard({
  speakerName,
  target,
  votes,
  myVote,
  suggestions,
  voterLookup,
  compact,
  busy,
  onVote,
  onClearVote,
}: {
  speakerName: string
  target: ConversationTarget | null
  votes: readonly ConversationVote[]
  myVote: ConversationVote | undefined
  suggestions: readonly PublicSuggestionChip[]
  voterLookup: (heroId: string) => { name: string; portrait?: string }
  compact: boolean
  busy: boolean
  onVote: (input: { stance?: VoteStance; nudge?: string; suggestionIndex?: number; suggestionLabel?: string }) => Promise<boolean>
  onClearVote: () => Promise<boolean>
}) {
  const [nudgeDraft, setNudgeDraft] = useState(myVote?.nudge ?? "")
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    setNudgeDraft(myVote?.nudge ?? "")
  }, [myVote?.speakerId, myVote?.nudge])

  const speakerFirst = speakerName.split(" ")[0]
  const sendVote = async (next: { stance?: VoteStance; nudge?: string; suggestionIndex?: number; suggestionLabel?: string }) => {
    if (saving || busy) return
    const hasAny = Boolean(next.stance || next.nudge?.trim() || next.suggestionIndex !== undefined)
    setSaving(true)
    try {
      if (!hasAny) await onClearVote()
      else await onVote(next)
    } finally {
      setSaving(false)
    }
  }

  const toggleStance = (stance: VoteStance) => {
    const nextStance = myVote?.stance === stance ? undefined : stance
    void sendVote({
      ...(nextStance ? { stance: nextStance } : {}),
      ...(myVote?.nudge ? { nudge: myVote.nudge } : {}),
      ...(myVote?.suggestionIndex !== undefined ? { suggestionIndex: myVote.suggestionIndex, suggestionLabel: myVote.suggestionLabel } : {}),
    })
  }

  const toggleSuggestion = (index: number, label: string) => {
    const same = myVote?.suggestionIndex === index
    void sendVote({
      ...(myVote?.stance ? { stance: myVote.stance } : {}),
      ...(myVote?.nudge ? { nudge: myVote.nudge } : {}),
      ...(same ? {} : { suggestionIndex: index, suggestionLabel: label }),
    })
  }

  const submitNudge = () => {
    const cleaned = nudgeDraft.replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim().slice(0, MAX_VOTE_NUDGE_LENGTH)
    void sendVote({
      ...(myVote?.stance ? { stance: myVote.stance } : {}),
      ...(cleaned ? { nudge: cleaned } : {}),
      ...(myVote?.suggestionIndex !== undefined ? { suggestionIndex: myVote.suggestionIndex, suggestionLabel: myVote.suggestionLabel } : {}),
    })
  }

  return (
    <section
      aria-label={`Vote on ${speakerName}'s conversation`}
      className={cn(
        panel,
        "enter-rise pointer-events-auto absolute left-1/2 z-raised -translate-x-1/2 text-center",
        compact ? "bottom-[50px] w-[min(440px,calc(100%-24px))] px-3 py-2" : "bottom-[118px] w-[min(520px,calc(100%-40px))] px-5 py-3.5"
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className={eyebrow}>
          Vote on {speakerFirst}&apos;s exchange{target ? ` · ${target.label}` : ""}
        </span>
        {myVote && (
          <Button
            variant="plain"
            type="button"
            disabled={saving}
            onClick={() => void sendVote({})}
            className="font-sans text-4xs tracking-wide text-muted-foreground uppercase transition-colors hover:text-accent disabled:opacity-40"
          >
            Clear vote
          </Button>
        )}
      </div>

      {/* Quick 1-click stance chips */}
      <div className={cn("flex flex-wrap items-center justify-center gap-1.5", compact ? "mt-1.5" : "mt-2.5")} role="group" aria-label="Conversation stance">
        {VOTE_STANCES.map((stance) => {
          const active = myVote?.stance === stance
          const count = votes.filter((v) => v.stance === stance).length
          return (
            <Button
              key={stance}
              variant="plain"
              type="button"
              disabled={saving || busy}
              aria-pressed={active}
              onClick={() => toggleStance(stance)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border font-sans transition-[color,background-color,border-color,scale] duration-150 ease-snap active:scale-[0.97] disabled:opacity-50",
                compact ? "px-2.5 py-0.5 text-4xs" : "px-3 py-1 text-3xs",
                active ? "border-accent bg-accent/20 text-accent" : "border-foreground/20 bg-black/40 text-foreground/85 hover:border-accent/70 hover:text-accent"
              )}
            >
              <span>{VOTE_STANCE_LABELS[stance]}</span>
              {count > 0 && <span className="rounded-full bg-accent/20 px-1.5 text-4xs font-semibold text-accent">{count}</span>}
            </Button>
          )
        })}
      </div>

      {/* Optional suggested-action chip voting (only when speaker's non-private suggestions are available) */}
      {suggestions.length > 0 && (
        <div className={cn("flex flex-wrap items-center justify-center gap-1.5", compact ? "mt-1.5" : "mt-2")} role="group" aria-label="Vote on suggested replies">
          {suggestions.map((s, i) => {
            const active = myVote?.suggestionIndex === i
            const count = votes.filter((v) => v.suggestionIndex === i).length
            return (
              <Tip key={`${i}:${s.label}`} label={s.text}>
                <Button
                  variant="plain"
                  type="button"
                  disabled={saving || busy}
                  aria-pressed={active}
                  onClick={() => toggleSuggestion(i, s.label)}
                  className={cn(
                    "inline-flex max-w-full items-center gap-1.5 truncate rounded-full border font-serif italic transition-[color,background-color,border-color,scale] duration-150 ease-snap active:scale-[0.97] disabled:opacity-50",
                    compact ? "px-2.5 py-0.5 text-2xs" : "px-3 py-1 text-xs",
                    active ? "border-accent bg-accent/15 text-accent" : "border-foreground/20 bg-black/30 text-foreground/80 hover:border-accent/60 hover:text-accent"
                  )}
                >
                  <span className="truncate">{s.label}</span>
                  {count > 0 && <span className="shrink-0 rounded-full bg-accent/20 px-1.5 font-sans text-4xs font-semibold text-accent not-italic">{count}</span>}
                </Button>
              </Tip>
            )
          })}
        </div>
      )}

      {/* Optional 1-line nudge (<= 80 chars) */}
      <form
        className={cn("flex items-center gap-2", compact ? "mt-1.5" : "mt-2.5")}
        onSubmit={(e) => {
          e.preventDefault()
          submitNudge()
        }}
      >
        <Input
          plain
          value={nudgeDraft}
          maxLength={MAX_VOTE_NUDGE_LENGTH}
          onChange={(e) => setNudgeDraft(e.target.value)}
          placeholder={`Nudge ${speakerFirst} (e.g. Ask about the iron seal)…`}
          aria-label={`One-line nudge for ${speakerName}`}
          className={cn(
            "min-w-0 flex-1 rounded-full border border-foreground/20 bg-black/50 px-3 py-1.5 font-serif text-foreground transition-colors placeholder:text-muted-foreground/60 focus:border-accent/70 focus:outline-none focus:ring-2 focus:ring-accent/30",
            compact ? "text-2xs" : "text-xs"
          )}
        />
        <Pill type="submit" disabled={saving || busy || (!nudgeDraft.trim() && !myVote?.nudge)}>
          {myVote?.nudge && nudgeDraft.trim() === myVote.nudge ? "Saved" : "Nudge"}
        </Pill>
      </form>

      {/* Teammate consensus summary */}
      {votes.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5">
          {votes.map((v) => {
            const who = voterLookup(v.voterHeroId)
            const label = [v.stance ? VOTE_STANCE_LABELS[v.stance] : undefined, v.suggestionLabel ? `“${v.suggestionLabel}”` : undefined].filter(Boolean).join(" · ")
            return (
              <span key={v.voterUserId} className="inline-flex max-w-full items-center gap-1 rounded-full border border-foreground/15 bg-black/35 py-0.5 pr-2 pl-1 text-4xs text-soft-foreground">
                {who.portrait && <img src={who.portrait} alt="" className="h-3.5 w-3.5 rounded-full object-cover object-top" />}
                <span className="font-medium text-accent">{who.name.split(" ")[0]}</span>
                {label && <span className="truncate">{label}</span>}
                {v.nudge && <span className="truncate font-serif italic">“{v.nudge}”</span>}
              </span>
            )
          })}
        </div>
      )}
    </section>
  )
}
