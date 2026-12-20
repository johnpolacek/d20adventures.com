"use client"

import { topics, type Question } from "@d20/gm-core/ask"
import { type ReactNode, useLayoutEffect, useRef, useState } from "react"
import { Button } from "../button"
import { ArrowUp, ArrowUpRight, BookOpen, ChevronDown, ChevronRight, Compass, Eye, MessageSquare, RotateCcw, Sparkles, X } from "../pen-icons"
import { Presence } from "../presence"
import { Textarea } from "../textarea"
import { Tip } from "../tooltip"
import { cn, staggered } from "../utils"
import { Pill } from "./hud"
import type { CardCharacter, CardListenable, CardMode, PromptCardProps, RecentLine } from "./prompt-card"
import { standingWords } from "./standing"

function Heading({ children }: { children: ReactNode }) {
  return (
    <h3 className="flex items-center gap-2 font-sans text-4xs font-semibold tracking-label text-roll-critical uppercase xl:text-3xs">
      {children}
      <span
        aria-hidden
        className="h-px flex-1 bg-linear-to-r from-roll-critical/40 to-transparent before:block before:size-1 before:-translate-y-0.5 before:rotate-45 before:bg-roll-critical"
      />
    </h3>
  )
}

function RecentStory({ lines, compact, review }: { lines: readonly RecentLine[]; compact: boolean; review?: () => void }) {
  const log = useRef<HTMLDivElement>(null)
  const [earlier, setEarlier] = useState(false)
  const [away, setAway] = useState(false)
  const visible = earlier ? lines : lines.slice(-4)
  const latest = visible.at(-1)?.text
  // Keep the closing paragraph in view when the dock appears and when the type wraps.
  // Editing a draft must never pull a reader away from a line they scrolled back to.
  useLayoutEffect(() => {
    const el = log.current!
    const bottom = () => {
      el.scrollTop = el.scrollHeight
      setAway(false)
    }
    bottom()
    const observer = new ResizeObserver(bottom)
    observer.observe(el.firstElementChild!)
    return () => observer.disconnect()
  }, [latest, lines.length, earlier, compact])
  return (
    <aside aria-label="Recent story" className={cn("min-w-0 self-center", compact ? "w-[28%]" : "w-[30%]")}>
      <div className="flex items-center gap-2 [&>h3]:flex-1">
        <Heading>
          <BookOpen className="size-4" />
          Recent story
        </Heading>
        {review && (
          <Button type="button" variant="plain" onClick={review} className="text-2xs text-soft-foreground underline hover:text-accent">
            Review story
          </Button>
        )}
        {(lines.length > 4 || away) && (
          <Button
            variant="plain"
            type="button"
            className="flex items-center gap-1 py-1 text-2xs text-soft-foreground hover:text-accent"
            onClick={() => {
              if (away) log.current!.scrollTop = log.current!.scrollHeight
              else setEarlier(!earlier)
            }}
          >
            {away ? "Latest" : earlier ? "Less" : "Earlier"} <ChevronDown className={cn("size-3", !away && !earlier && "rotate-180")} />
          </Button>
        )}
      </div>
      <div
        ref={log}
        tabIndex={0}
        onScroll={(e) => {
          const el = e.currentTarget
          setAway(el.scrollHeight - el.scrollTop - el.clientHeight > 8)
        }}
        className={cn(
          "mt-1 overflow-y-auto overscroll-contain text-left font-serif text-soft-foreground [scrollbar-width:thin] focus-visible:outline-accent",
          compact ? "max-h-[28vh] text-2xs" : "max-h-[min(30vh,14rem)] text-sm [@media(min-width:1520px)_and_(min-height:900px)]:text-base",
          earlier && "max-h-[38vh]"
        )}
      >
        <div className={cn("pr-2 leading-[1.45] [overflow-wrap:anywhere]", compact ? "space-y-1" : "space-y-1.5")}>
          {visible.map(({ text, speaker }, i) => (
            <div key={i} className="flex items-start gap-2.5 last:text-accent-soft">
              {speaker?.portrait && !compact && (
                <img
                  alt=""
                  src={speaker.portrait}
                  className="my-1 ml-1 size-7 shrink-0 rounded-full object-cover object-top shadow-[0_0_0_2px_black,0_0_0_3px_var(--color-roll-critical)]"
                />
              )}
              <p className={speaker ? "text-foreground italic" : undefined}>
                {speaker && (
                  <strong className="mr-2 font-sans text-4xs font-semibold tracking-label text-accent uppercase not-italic xl:text-3xs">{speaker.name}</strong>
                )}
                {text}
              </p>
            </div>
          ))}
        </div>
      </div>
    </aside>
  )
}

function HeroRing({
  party,
  actor,
  compact,
  onPick,
  listenable,
  onListen,
}: {
  party: CardCharacter[]
  actor: CardCharacter
  compact: boolean
  onPick: (id: string) => void
  listenable?: Record<string, CardListenable>
  onListen?: (id: string) => void
}) {
  const ring = (c: CardCharacter, big: boolean) => {
    const canListen = !big && Boolean(onListen && listenable?.[c.id])
    const listenInfo = canListen ? listenable?.[c.id] : undefined
    const first = c.name.split(" ")[0]
    const btn = (
      <Button
        variant="plain"
        key={c.id}
        type="button"
        onClick={() => onPick(c.id)}
        aria-label={c.standing ? `${c.name}, ${standingWords(c.standing)}` : c.name}
        aria-current={big || undefined}
        className={cn(
          "m-0 shrink-0 overflow-hidden rounded-full bg-background transition-[opacity,scale] duration-150 ease-snap active:scale-95",
          big
            ? "shadow-[0_0_0_2px_#000,0_0_0_3px_var(--color-accent),0_0_36px_color-mix(in_srgb,var(--color-accent)_27%,transparent)]"
            : "opacity-60 shadow-[0_0_0_2px_#000,0_0_0_3px_color-mix(in_srgb,var(--color-accent)_40%,transparent)] hover:opacity-90",
          big ? (compact ? "size-7" : "size-9") : compact ? "size-5" : "size-6"
        )}
      >
        {c.portrait && <img src={c.portrait} alt="" className="block h-full w-full object-cover object-top [filter:sepia(.2)_saturate(.88)]" />}
      </Button>
    )
    if (!canListen) return btn
    return (
      <div key={c.id} className="relative shrink-0">
        {btn}
        <Tip label={listenInfo?.listening ? `Listening to ${first}` : `Listen in on ${first}${listenInfo?.label ? ` · ${listenInfo.label}` : ""}`}>
          <Button
            variant="plain"
            type="button"
            aria-label={`Listen in on ${c.name}`}
            aria-pressed={Boolean(listenInfo?.listening)}
            onClick={(e) => {
              e.stopPropagation()
              onListen?.(c.id)
            }}
            className={cn(
              "absolute -right-1 -bottom-1 grid place-items-center rounded-full border bg-panel/95 text-accent shadow-[0_2px_8px_#000c] transition-[transform,border-color,background-color] duration-150 ease-snap hover:scale-110 hover:border-accent hover:bg-accent/20 active:scale-95",
              listenInfo?.listening ? "border-accent bg-accent/25" : "border-accent/55",
              compact ? "h-4 w-4" : "h-5 w-5"
            )}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className={compact ? "h-2.5 w-2.5" : "h-3 w-3"}
            >
              <path d="M6 8.5a6.5 6.5 0 1 1 13 0c0 6-6 6-6 10a3.5 3.5 0 1 1-7 0" />
              <path d="M15 8.5a2.5 2.5 0 0 0-5 0v1a2 2 0 1 1 0 4" />
            </svg>
          </Button>
        </Tip>
      </div>
    )
  }
  return (
    <div className="flex min-w-0 shrink-0 items-center gap-2.5 pl-1">
      {ring(actor, true)}
      {party.length > 1 && (
        <div className="flex max-w-[14vw] gap-2.5 overflow-x-auto p-1.5 [scrollbar-width:thin]">
          {party.filter((c) => c.id !== actor.id).map((c) => ring(c, false))}
        </div>
      )}
    </div>
  )
}

function Questions({ ask, close, compact, open }: { ask: NonNullable<PromptCardProps["onAsk"]>; close: () => void; compact: boolean; open: boolean }) {
  const [draft, setDraft] = useState("")
  const [history, setHistory] = useState<{ question: string; answer: string }[]>([])
  const [pending, setPending] = useState("")
  const [failed, setFailed] = useState<Question | null>(null)
  const field = useRef<HTMLTextAreaElement>(null)
  const latest = useRef<HTMLDivElement>(null)
  const busy = useRef(false)
  useLayoutEffect(() => {
    if (open) field.current?.focus({ preventScroll: true })
  }, [open])
  useLayoutEffect(() => {
    // Show the beginning of a long answer, keeping older exchanges above it.
    const log = latest.current
    if (!open || !log) return
    const reveal = () => {
      const row = log.lastElementChild
      if (row instanceof HTMLElement) log.scrollTop = row.offsetTop
    }
    reveal()
    window.addEventListener("resize", reveal)
    return () => window.removeEventListener("resize", reveal)
  }, [open, history, pending, failed])

  const send = async (request: Question) => {
    if (busy.current || ("question" in request && !request.question)) return
    busy.current = true
    const question = "topic" in request ? topics[request.topic] : request.question
    setPending(question)
    setFailed(null)
    try {
      const answer = await ask(request)
      if (!answer.trim()) throw new Error()
      setHistory((rows) => [...rows.slice(-11), { question, answer }])
      if ("question" in request) setDraft((value) => (value.trim() === question ? "" : value))
    } catch {
      setFailed(request)
    } finally {
      busy.current = false
      setPending("")
    }
  }
  const submit = () => send({ question: draft.trim(), history: history.slice(-4) })
  if (!open) return null
  return (
    <aside
      aria-label="Private GM questions"
      onKeyDown={(e) => {
        if (e.key === "Escape" && !e.nativeEvent.isComposing) {
          e.stopPropagation()
          close()
        }
      }}
      className={cn(
        "min-w-0 self-center border-l border-roll-critical/30 text-left",
        compact ? "w-[34%] pl-2 text-2xs" : "w-[32%] pl-[1.6vw] text-xs xl:text-sm"
      )}
    >
      <div className="flex items-center gap-2 [&>h3]:flex-1">
        <Heading>
          <MessageSquare className="size-4" />
          Ask the GM
        </Heading>
        <Button type="button" variant="plain" aria-label="Close Ask the GM" className="p-1 text-soft-foreground hover:text-accent" onClick={close}>
          <X className="size-4" />
        </Button>
      </div>
      <p className="mb-1.5 text-2xs text-soft-foreground">Private · Doesn’t use your turn</p>
      <div
        ref={latest}
        role="log"
        aria-label="Your questions and answers"
        tabIndex={0}
        className={cn(
          "relative overflow-y-auto overscroll-contain space-y-2 [scrollbar-width:thin] [overflow-wrap:anywhere]",
          compact ? "max-h-[20dvh]" : "max-h-[min(22dvh,13rem)]"
        )}
      >
        {history.map(({ question, answer }, i) => (
          <div key={i} className="space-y-1 pr-1">
            <p className="font-medium text-accent">{question}</p>
            <p className="font-serif leading-snug whitespace-pre-wrap text-foreground">{answer}</p>
          </div>
        ))}
        {pending && (
          <div role="status">
            <p className="text-accent">{pending}</p>Checking with the GM…
          </div>
        )}
        {failed && (
          <div role="alert">
            No answer yet.{" "}
            <Button type="button" variant="plain" className="text-accent underline" onClick={() => send(failed)}>
              Try again
            </Button>
          </div>
        )}
      </div>
      <div className="flex flex-wrap gap-1 py-1.5">
        {(Object.keys(topics) as (keyof typeof topics)[]).map((topic) => (
          <Button
            key={topic}
            variant="plain"
            type="button"
            disabled={!!pending}
            onClick={() => send({ topic })}
            className="rounded-hud border border-roll-critical/30 bg-black/25 px-2 py-1 text-2xs capitalize text-accent-soft hover:border-accent disabled:opacity-50"
          >
            {topic}
          </Button>
        ))}
      </div>
      <div className="flex items-end gap-1 rounded-hud border border-roll-critical/40 bg-black/60 p-1 focus-within:border-accent">
        <Textarea
          ref={field}
          plain
          rows={2}
          maxLength={600}
          value={draft}
          aria-label="Private question"
          placeholder={history.length ? "Ask a follow-up…" : "Would I need a check to…"}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              e.stopPropagation()
              if (!e.repeat) void submit()
            }
          }}
          className="min-w-0 flex-1 resize-none bg-transparent px-2 py-1 font-serif text-foreground placeholder:text-muted-foreground focus:outline-none"
        />
        <Button type="button" size="xs" disabled={!draft.trim() || !!pending} onClick={submit}>
          Ask
        </Button>
      </div>
    </aside>
  )
}

type ActionProps = Pick<
  PromptCardProps,
  | "party"
  | "onPick"
  | "onListen"
  | "listenable"
  | "onReply"
  | "onAsk"
  | "onReviewStory"
  | "onSkip"
  | "demo"
  | "draft"
  | "onDraft"
  | "target"
  | "onClearTarget"
  | "votes"
  | "unworkable"
> & {
  actor: CardCharacter
  mode: Extract<CardMode, { kind: "hold" }>
  compact: boolean
}

export function ActionDock({
  mode,
  actor,
  party,
  compact,
  onReply,
  onAsk,
  onReviewStory,
  onSkip,
  onPick,
  listenable,
  onListen,
  votes,
  draft: draftProp,
  onDraft,
  target,
  onClearTarget,
  demo,
  unworkable,
}: ActionProps) {
  const [questionsOpen, setQuestionsOpen] = useState(false)
  const [ownDraft, setOwnDraft] = useState("")
  const draft = onDraft ? (draftProp ?? "") : ownDraft
  const setDraft = onDraft ?? setOwnDraft
  const box = useRef<HTMLTextAreaElement>(null)
  const { suggestions, recent } = mode
  const [backup, setBackup] = useState<{ before: string; after: string } | null>(null)
  const choose = (text: string) => {
    if (draft !== text) setBackup({ before: backup?.after === draft ? backup.before : draft, after: text })
    setDraft(text)
    box.current?.focus()
  }
  // The spell a reply names that has no one here to work on, held until the player edits the reply or sends it anyway.
  const [asking, setAsking] = useState<{ draft: string; why: string } | null>(null)
  const warning = asking?.draft === draft ? asking.why : null
  const send = (anyway = false) => {
    const text = draft.trim()
    if (!text) return
    const said = text.toLowerCase()
    const named = anyway ? undefined : unworkable?.find((entry) => said.includes(entry.spell.toLowerCase()))
    if (named) return setAsking({ draft, why: named.why })
    setAsking(null)
    onReply(text)
  }
  return (
    <div
      className={cn(
        "mx-auto flex max-h-[65dvh] max-w-[2100px] items-start overflow-y-auto bg-linear-to-br from-roll-critical/10 via-black/30 to-black/60 font-sans [scrollbar-width:thin]",
        compact ? "gap-2 px-3 py-1.5" : "gap-[1.7vw] px-[2.5vw] py-3 xl:py-4"
      )}
    >
      {!!recent?.length && <RecentStory lines={recent} compact={compact} review={questionsOpen ? onReviewStory : undefined} />}
      <div className="min-w-0 flex-1 self-center">
        <div className={cn("flex items-center gap-3", compact ? "mb-1.5" : "mb-2.5")}>
          <HeroRing party={party} actor={actor} compact={compact} onPick={onPick} listenable={listenable} onListen={onListen} />
          <h2
            className={cn(
              mode.prompt.length <= 60 ? "font-display text-accent" : "font-serif text-foreground",
              compact ? "text-xs" : mode.prompt.length <= 60 ? (questionsOpen ? "text-base xl:text-lg" : "text-lg xl:text-xl") : "text-sm"
            )}
          >
            {mode.prompt}
          </h2>
          {onReviewStory && (!questionsOpen || !recent?.length) && (
            <Button
              variant="plain"
              type="button"
              className="ml-auto shrink-0 py-1 text-2xs text-soft-foreground underline underline-offset-4 hover:text-accent"
              onClick={onReviewStory}
            >
              Review story
            </Button>
          )}
        </div>
        {votes && votes.length > 0 && (
          <div
            className={cn("flex items-center gap-1.5 overflow-x-auto [scrollbar-width:thin]", compact ? "mb-1" : "mb-2")}
            aria-label="Teammate conversation votes"
          >
            {votes.map((v) => {
              const first = v.voterName.split(" ")[0]
              const summary = [v.stanceLabel, v.suggestionLabel ? `“${v.suggestionLabel}”` : undefined].filter(Boolean).join(" · ")
              const content = (
                <>
                  {v.voterPortrait && (
                    <img src={v.voterPortrait} alt="" className="h-4 w-4 shrink-0 rounded-full object-cover object-top [filter:sepia(.2)_saturate(.88)]" />
                  )}
                  <span className="shrink-0 font-sans text-4xs font-medium tracking-wide text-accent uppercase">{first}</span>
                  {summary && <span className="truncate font-sans text-4xs text-foreground/80">{summary}</span>}
                  {v.nudge && <span className="truncate font-serif text-2xs text-foreground italic">“{v.nudge}”</span>}
                </>
              )
              if (v.nudge) {
                return (
                  <Tip key={v.voterHeroId} label="Click to drop this nudge into your reply">
                    <Button
                      variant="plain"
                      type="button"
                      onClick={() => choose(v.nudge!)}
                      className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-accent/40 bg-accent/10 py-0.5 pr-2.5 pl-1 text-left transition-[border-color,background-color,scale] duration-150 ease-snap hover:border-accent hover:bg-accent/20 active:scale-[0.98]"
                    >
                      {content}
                    </Button>
                  </Tip>
                )
              }
              return (
                <span
                  key={v.voterHeroId}
                  className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-foreground/20 bg-black/45 py-0.5 pr-2.5 pl-1"
                >
                  {content}
                </span>
              )
            })}
          </div>
        )}
        {target && (
          <div className={cn("flex items-center justify-start", compact ? "mb-1" : "mb-2")}>
            <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-accent/45 bg-accent/12 py-0.5 pr-1.5 pl-2.5 font-sans text-2xs tracking-wide text-accent shadow-[0_2px_10px_#0006]">
              {target.kind === "exit" ? (
                <ArrowUpRight className="h-3 w-3 shrink-0" aria-hidden="true" />
              ) : target.kind === "npc" ? (
                <MessageSquare className="h-3 w-3 shrink-0" aria-hidden="true" />
              ) : target.kind === "place" ? (
                <Compass className="h-3 w-3 shrink-0" aria-hidden="true" />
              ) : (
                <Eye className="h-3 w-3 shrink-0" aria-hidden="true" />
              )}
              <span className="truncate">{target.label}</span>
              {onClearTarget && (
                <Button
                  variant="plain"
                  type="button"
                  aria-label={`Remove target ${target.label}`}
                  onClick={() => {
                    onClearTarget()
                    box.current?.focus()
                  }}
                  className="grid h-4 w-4 shrink-0 place-items-center rounded-full text-accent/75 transition-colors hover:bg-accent/20 hover:text-accent"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </Button>
              )}
            </span>
          </div>
        )}
        <Textarea
          plain
          ref={box}
          value={draft}
          aria-label={mode.prompt}
          onChange={(e) => {
            const next = e.target.value
            setDraft(next)
            if (!next.trim() && target) onClearTarget?.()
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !e.nativeEvent.isComposing) {
              e.preventDefault()
              if (!e.repeat) send()
            }
          }}
          disabled={demo && !draft}
          readOnly={demo}
          rows={compact ? 2 : 4}
          placeholder={demo ? "Demo only · Click Suggest for a reply" : `What does ${actor.name.split(" ")[0]} say and do?`}
          className={cn(
            "block w-full min-w-0 resize-none field-sizing-content overflow-y-auto overscroll-contain rounded-hud border border-roll-critical/35 bg-black/60 text-left font-serif leading-[1.5] text-foreground shadow-[inset_0_2px_16px_#0009] placeholder:text-muted-foreground placeholder:italic focus:border-accent focus:outline-none disabled:cursor-not-allowed",
            compact
              ? "max-h-[24dvh] min-h-[calc(2lh+12px)] px-2 py-1 text-xs"
              : "max-h-[min(31dvh,calc(9lh+26px))] min-h-[calc(4lh+26px)] px-4 py-2.5 text-sm [@media(min-width:1520px)_and_(min-height:900px)]:text-base"
          )}
        />
        <div className={cn("flex flex-wrap items-center gap-2 text-xs text-soft-foreground", compact ? "mt-1" : "mt-2")}>
          {onAsk && (
            <Button
              variant="plain"
              type="button"
              aria-expanded={questionsOpen}
              onClick={() => setQuestionsOpen(!questionsOpen)}
              className="inline-flex shrink-0 items-center gap-1.5 py-1 font-medium text-accent hover:text-accent-soft"
            >
              <MessageSquare className="size-4" /> Ask the GM
            </Button>
          )}
          {backup?.before && !demo ? (
            <Button
              variant="plain"
              type="button"
              className="inline-flex items-center gap-1 py-1 hover:text-accent"
              onClick={() => {
                setDraft(backup.before)
                setBackup(null)
                box.current?.focus()
              }}
            >
              <RotateCcw className="size-3" />
              Restore draft
            </Button>
          ) : (
            !demo && !compact && <span className="hidden text-2xs text-muted-foreground 2xl:inline">Ctrl / ⌘ + Enter to act</span>
          )}
          <div className="ml-auto flex items-center gap-3">
            {mode.suggestion && (
              <Pill variant="ai" onClick={() => mode.suggestion && choose(mode.suggestion)}>
                Suggest
              </Pill>
            )}
            {onSkip && (
              <Button variant="plain" type="button" onClick={onSkip} className="px-1 py-1 hover:text-foreground">
                Skip
              </Button>
            )}
            <Button
              type="button"
              size={compact ? "xs" : "default"}
              aria-keyshortcuts="Control+Enter Meta+Enter"
              disabled={!draft.trim()}
              onClick={() => send()}
              className={compact ? "" : "min-w-22"}
            >
              Act <ArrowUp className={compact ? "size-3" : "size-4"} />
            </Button>
          </div>
        </div>
        <Presence show={Boolean(warning)} motion="rise" asChild>
          {warning && (
            <div
              role="alert"
              className={cn(
                "rounded-lg border border-accent/30 bg-black/50 text-left font-serif text-foreground",
                compact ? "mt-1.5 px-3 py-2 text-2xs" : "mt-2.5 px-4 py-3 text-sm"
              )}
            >
              <p>
                {warning}. {actor.name.split(" ")[0]} would spend a spell slot for nothing.
              </p>
              <div className="mt-2 flex justify-end gap-2">
                <Pill
                  onClick={() => {
                    setAsking(null)
                    box.current?.focus()
                  }}
                >
                  Edit Reply
                </Pill>
                <Pill onClick={() => send(true)}>Send Anyway</Pill>
              </div>
            </div>
          )}
        </Presence>
      </div>
      {onAsk && (
        <Questions
          ask={onAsk}
          open={questionsOpen}
          compact={compact}
          close={() => {
            setQuestionsOpen(false)
            box.current?.focus({ preventScroll: true })
          }}
        />
      )}
      {!questionsOpen && suggestions && (!Array.isArray(suggestions) || suggestions.length > 0) && (
        <aside
          aria-label="Suggestions"
          className={cn("min-w-0 self-center border-l border-roll-critical/25 text-left", compact ? "w-[22%] pl-2" : "w-[20%] pl-[1.6vw]")}
        >
          <Heading>
            <Sparkles className="size-3.5" />
            Suggestions
          </Heading>
          <div className={cn("overflow-y-auto overscroll-contain [scrollbar-width:thin]", compact ? "max-h-[27vh]" : "mt-2 max-h-[30vh]")}>
            {suggestions === "loading" ? (
              <div role="status" aria-label="Loading suggestions" className="motion-safe:animate-pulse">
                {[0, 1, 2].map((i) => (
                  <div key={i} className={cn("flex items-center", compact ? "h-7" : "h-10")}>
                    <span className="h-1.5 w-3/4 rounded-full bg-foreground/15" />
                  </div>
                ))}
              </div>
            ) : !Array.isArray(suggestions) ? (
              <div className="space-y-1.5">{suggestions.notice}</div>
            ) : (
              suggestions.map((s, i) => {
                const supporters = votes?.filter((v) => v.suggestionIndex === i) ?? []
                return (
                  <Tip
                    key={s.text}
                    side="left"
                    label={supporters.length ? `${s.text} (${supporters.map((v) => v.voterName.split(" ")[0]).join(", ")})` : s.text}
                  >
                    <Button
                      variant="plain"
                      type="button"
                      aria-pressed={draft === s.text}
                      style={staggered(i)}
                      onClick={() => choose(s.text)}
                      className={cn(
                        "enter-rise flex w-full items-center gap-2 border-b border-foreground/15 text-left font-medium text-soft-foreground transition-colors last:border-0 hover:text-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent aria-pressed:text-accent",
                        compact ? "min-h-7 py-1 text-2xs" : "min-h-10 py-1.5 text-xs xl:text-sm"
                      )}
                    >
                      <span className="line-clamp-2 flex-1 [overflow-wrap:anywhere]">{s.label}</span>
                      {supporters.length > 0 && (
                        <span className="rounded-full border border-accent/45 bg-accent/15 px-1.5 text-3xs text-accent">{supporters.length}</span>
                      )}
                      <ChevronRight className="size-3 shrink-0 text-roll-critical" />
                    </Button>
                  </Tip>
                )
              })
            )}
          </div>
        </aside>
      )}
    </div>
  )
}
