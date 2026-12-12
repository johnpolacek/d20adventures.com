import { Heading } from "@d20/ui/typography/heading"
import { type CSSProperties, useCallback, useEffect, useRef, useState } from "react"
import { textShadowSpreadLight } from "@d20/ui/typography/styles"
import { Button, buttonClassName, Steady } from "@d20/ui/button"
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@d20/ui/menu"
import { Presence, Swap } from "@d20/ui/presence"
import { Rule } from "@d20/ui/site"
import { cardVariants } from "@d20/ui/card"
import { cn } from "@/lib/utils"
import type { AccountResponse, AccountState, LinkState } from "../runtime/account"
import { account, accountInfo, type AccountInfo, openSite, setSiteUrl } from "./bridge"
import { DEFAULT_LOCAL_SITE_URL, PROD_SITE_URL, siteHostLabel } from "./site"

type Waiting = Extract<LinkState, { status: "waiting" }>

// The computer's link to a website account: the app shows a code, the player approves it on the website.
// Solo local play needs no account; hosting multiplayer games, feedback, and store downloads check `linked` on demand.
// Once linked, each status check downloads the story packs of owned adventures, and onPacks reloads the game's list.
export function useAccount(opts: { onPacks: () => void; onSiteChange?: (info: AccountInfo) => void }) {
  // From Rust before any network call: whether play needs an account, whether a token is stored, and which site we talk to.
  const [info, setInfo] = useState<AccountInfo | null>(null)
  const [state, setState] = useState<AccountState | null>(null)
  const [owned, setOwned] = useState<string[]>([])
  const [failed, setFailed] = useState<string[]>([])
  const [link, setLink] = useState<Waiting | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const polling = useRef<Waiting | null>(null)

  // The parent passes a new callback each render. Keep the latest without re-running the status check.
  const onPacks = useRef(opts.onPacks)
  onPacks.current = opts.onPacks
  const onSiteChange = useRef(opts.onSiteChange)
  onSiteChange.current = opts.onSiteChange
  const settle = useCallback((res: AccountResponse) => {
    setState(res.account)
    if (res.account.linked === true) setOwned((res.adventures ?? []).filter((a) => a.owned).map((a) => a.id))
    else if (res.account.linked === false) setOwned([])
    setFailed(res.failed ?? [])
    if (res.updated?.length) onPacks.current()
    if (res.failed?.length) setError("Some adventures could not download. They will retry next time.")
  }, [])

  useEffect(() => {
    void accountInfo()
      .then(setInfo)
      .catch(() =>
        setInfo({
          required: false,
          linked: false,
          site: PROD_SITE_URL,
          local: false,
          canSwitchSite: false,
          localSite: DEFAULT_LOCAL_SITE_URL,
        })
      )
    void account({ kind: "accountStatus" })
      .then(settle)
      .catch(() => setState({ linked: "offline" }))
  }, [settle])

  const stop = useCallback(() => {
    polling.current = null
    setLink(null)
  }, [])

  const poll = useCallback(async () => {
    const current = polling.current
    if (!current) return
    if (Date.now() > current.expiresAt) {
      stop()
      return setError("The code expired. Try again.")
    }
    const res = await account({ kind: "accountLinkPoll", pollSecret: current.pollSecret }).catch(() => null)
    if (polling.current !== current) return
    if (res?.link?.status === "expired") {
      stop()
      return setError("The code expired. Try again.")
    }
    if (res?.account?.linked === true || res?.account?.linked === "offline") {
      stop()
      return settle(res)
    }
    setTimeout(poll, current.interval * 1000)
  }, [stop, settle])

  const refresh = useCallback(async () => {
    setBusy(true)
    setError(null)
    try {
      settle(await account({ kind: "accountStatus" }))
    } catch {
      setState({ linked: "offline" })
    } finally {
      setBusy(false)
    }
  }, [settle])

  const start = useCallback(async () => {
    setBusy(true)
    setError(null)
    try {
      const res = await account({ kind: "accountLinkStart" })
      if (res.error || res.link?.status !== "waiting") return setError(res.error ?? "Could not start linking.")
      polling.current = res.link
      setLink(res.link)
      await openSite(res.link.verifyPath)
      setTimeout(poll, res.link.interval * 1000)
    } catch (e) {
      setError(String(e))
    } finally {
      setBusy(false)
    }
  }, [poll])

  const unlink = useCallback(async () => {
    setBusy(true)
    try {
      settle(await account({ kind: "accountUnlink" }))
    } finally {
      setBusy(false)
    }
  }, [settle])

  const switchSite = useCallback(
    async (url: string) => {
      stop()
      setBusy(true)
      setError(null)
      try {
        const next = await setSiteUrl(url)
        setInfo(next)
        setState(null)
        setOwned([])
        onSiteChange.current?.(next)
        try {
          settle(await account({ kind: "accountStatus" }))
        } catch {
          setState({ linked: "offline" })
        }
        return true
      } catch (e) {
        setError(String(e))
        return false
      } finally {
        setBusy(false)
      }
    },
    [stop, settle]
  )

  // A stored token lets play begin while the website check runs, so a linked player is never held up offline.
  const linkedNow = state ? state.linked !== false : info?.linked
  return {
    ready: info !== null,
    required: info?.required ?? false,
    gated: Boolean(info?.required && !linkedNow),
    site: info?.site ?? PROD_SITE_URL,
    local: info?.local ?? false,
    canSwitchSite: info?.canSwitchSite ?? false,
    localSite: info?.localSite ?? DEFAULT_LOCAL_SITE_URL,
    state,
    owned,
    failed,
    link,
    error,
    busy,
    start,
    stop,
    refresh,
    unlink,
    switchSite,
  }
}

export type Account = ReturnType<typeof useAccount>

// The code from the app, as paper tiles, set down one after another.
function CodeTiles({ code }: { code: string }) {
  const c = code.replace(/[^A-Z0-9]/g, "")
  const tile =
    "enter-pop grid h-12 w-9 place-items-center rounded-sm bg-accent-50 bg-[url('/images/app/backgrounds/paper-texture.png')] bg-[length:120px] font-display text-2xl font-bold text-primary-700 ring-2 ring-black"
  const at = (i: number) => ({ "--i": Math.min(i, 8) }) as CSSProperties
  return (
    <div className="flex items-center justify-center gap-2" role="img" aria-label={`Code ${code}`}>
      {[...c.slice(0, 4)].map((ch, i) => (
        <span key={`a${i}`} className={tile} style={at(i)}>
          {ch}
        </span>
      ))}
      <span className="mx-1 h-[2px] w-3 bg-accent-400/70" />
      {[...c.slice(4)].map((ch, i) => (
        <span key={`b${i}`} className={tile} style={at(i + 4)}>
          {ch}
        </span>
      ))}
    </div>
  )
}

function Waiting({ account: a }: { account: Account }) {
  if (!a.link) return null
  return (
    <div className="space-y-4">
      <CodeTiles code={a.link.userCode} />
      <p className="text-sm text-zinc-300">
        Approve this code on <span className="font-mono text-white">{siteHostLabel(a.site)}</span>.
      </p>
      <div className="flex justify-center gap-2">
        <Button variant="outline" size="sm" onClick={() => void openSite(a.link!.verifyPath)}>
          Open website
        </Button>
        <Button variant="outline" size="sm" onClick={a.stop}>
          Cancel
        </Button>
      </div>
    </div>
  )
}

// In the header: the linked account's picture, as the website's user button, which opens the account menu with who
// is linked and Unlink. When offline, shows an Offline menu with Retry and Unlink so a brief disconnect never prompts
// linking the same computer again. Otherwise Link account. In development builds, a site pill beside it always names
// the active website (localhost or d20adventures.com) and lets the developer switch before or after linking.
export function AccountBadge({ account: a }: { account: Account }) {
  const state = a.ready && !a.gated ? a.state : null
  const view = state?.linked === true ? "linked" : state?.linked === "offline" ? "offline" : "unlinked"
  const otherSite = a.local ? PROD_SITE_URL : a.localSite
  const switchLabel = `Switch to ${siteHostLabel(otherSite)}`
  return (
    <div className="flex items-center gap-2.5">
      {a.ready && a.canSwitchSite ? (
        <Menu>
          <MenuTrigger
            aria-label={`Website: ${siteHostLabel(a.site)}`}
            title={`Connected to ${a.site} — click to switch`}
            className="inline-flex items-center gap-1 rounded border border-accent-950/35 bg-accent-950/10 px-2 py-0.5 font-mono text-4xs uppercase tracking-label text-accent-950/85 transition-colors hover:bg-accent-950/20"
          >
            <span>{a.local ? siteHostLabel(a.site) : "live site"}</span>
            <span aria-hidden="true" className="opacity-65">
              ▾
            </span>
          </MenuTrigger>
          <MenuContent align="end" className={cn(cardVariants({ variant: "frame" }), "w-72 p-3")}>
            <p className="px-1 font-mono text-3xs uppercase tracking-label text-zinc-400">Website (Dev)</p>
            <p className="mt-1 truncate px-1 text-sm text-white">{siteHostLabel(a.site)}</p>
            <p className="mt-1 px-1 font-sans text-xs text-zinc-400">
              {a.local
                ? "Local dev database — invite links only work on this computer."
                : "Live d20adventures.com — friends can join, local web edits will not show."}
            </p>
            <MenuItem
              className={buttonClassName("outline", "sm", "mt-3 w-full justify-center data-highlighted:bg-action-950/90")}
              disabled={a.busy}
              onSelect={() => void a.switchSite(otherSite)}
            >
              {switchLabel}
            </MenuItem>
          </MenuContent>
        </Menu>
      ) : (
        a.ready &&
        a.local && (
          <span
            title={`Connected to ${a.site}`}
            className="rounded border border-accent-950/30 bg-accent-950/10 px-1.5 py-0.5 font-mono text-4xs uppercase tracking-label text-accent-950/80"
          >
            {siteHostLabel(a.site)}
          </span>
        )
      )}
      <Presence show={Boolean(state)} motion="fade" className="flex items-center">
        {state && (
          <Swap id={view} className="flex items-center">
            {state.linked === true ? (
              <Menu>
                <MenuTrigger
                  aria-label={`Account, ${state.account}`}
                  // Undoes the header's paper filter, which doubles saturation and turns hues 30 degrees.
                  className="my-2 grid h-7 w-7 shrink-0 place-items-center overflow-hidden rounded-full bg-primary-600 font-display text-sm text-white hue-rotate-30 saturate-50 transition-[scale,filter] duration-150 ease-snap hover:brightness-110 active:scale-90"
                >
                  {state.avatar ? <img src={state.avatar} alt="" className="h-full w-full object-cover" /> : state.account.slice(0, 1).toUpperCase()}
                </MenuTrigger>
                <MenuContent align="end" className={cn(cardVariants({ variant: "frame" }), "w-64 p-3")}>
                  <p className="truncate px-1 text-sm text-zinc-300">{state.account}</p>
                  {a.canSwitchSite && (
                    <>
                      <p className="mt-1 truncate px-1 font-mono text-3xs text-zinc-400">{siteHostLabel(a.site)}</p>
                      <MenuItem
                        className={buttonClassName("outline", "sm", "mt-3 w-full justify-center data-highlighted:bg-action-950/90")}
                        disabled={a.busy}
                        onSelect={() => void a.switchSite(otherSite)}
                      >
                        {switchLabel}
                      </MenuItem>
                    </>
                  )}
                  <MenuItem className={buttonClassName("outline", "sm", `${a.canSwitchSite ? "mt-2" : "mt-3"} w-full justify-center data-highlighted:bg-action-950/90`)} disabled={a.busy} onSelect={() => void a.unlink()}>
                    Unlink
                  </MenuItem>
                </MenuContent>
              </Menu>
            ) : state.linked === "offline" ? (
              <Menu>
                <MenuTrigger className={buttonClassName("emboss", "sm", "my-2 px-4 py-1 font-display text-sm normal-case tracking-normal")}>
                  Offline
                </MenuTrigger>
                <MenuContent align="end" className={cn(cardVariants({ variant: "frame" }), "w-64 p-3")}>
                  <p className="px-1 text-sm text-zinc-300">Could not reach {siteHostLabel(a.site)}. This computer is still linked.</p>
                  <MenuItem className={buttonClassName("outline", "sm", "mt-3 w-full justify-center data-highlighted:bg-action-950/90")} disabled={a.busy} onSelect={() => void a.refresh()}>
                    <Steady busy={a.busy} label="Checking…">
                      Retry
                    </Steady>
                  </MenuItem>
                  {a.canSwitchSite && (
                    <MenuItem
                      className={buttonClassName("outline", "sm", "mt-2 w-full justify-center data-highlighted:bg-action-950/90")}
                      disabled={a.busy}
                      onSelect={() => void a.switchSite(otherSite)}
                    >
                      {switchLabel}
                    </MenuItem>
                  )}
                  <MenuItem className={buttonClassName("outline", "sm", "mt-2 w-full justify-center data-highlighted:bg-action-950/90")} disabled={a.busy} onSelect={() => void a.unlink()}>
                    Unlink
                  </MenuItem>
                </MenuContent>
              </Menu>
            ) : (
              <Button variant="emboss" className="my-2 px-4 py-1 font-display text-sm normal-case tracking-normal" disabled={a.busy || Boolean(a.link)} onClick={() => void a.start()}>
                Link Account
              </Button>
            )}
          </Swap>
        )}
      </Presence>
    </div>
  )
}

// Below the header, at the right: the code to approve while linking, and any account error.
export function AccountNotice({ account: a }: { account: Account }) {
  const on = a.ready && !a.gated
  return (
    <div className="absolute top-4 right-8 z-raised flex flex-col items-end gap-2">
      <Presence show={on && Boolean(a.link)} motion="drop" asChild>
        <div className={cn(cardVariants({ variant: "frame" }), "w-80 p-5 text-center")}>
          <Waiting account={a} />
        </div>
      </Presence>
      <Presence show={on && Boolean(a.error)} motion="drop" asChild>
        <div className="rounded bg-black/80 px-3 py-1 text-sm text-red-300">{a.error}</div>
      </Presence>
    </div>
  )
}

// In the feedback panel, in place of the form, until this computer is linked. Feedback is sent under the account.
export function FeedbackLink({ account: a }: { account: Account }) {
  const offline = a.state?.linked === "offline"
  return (
    <Swap id={a.link ? "code" : offline ? "offline" : "start"} className="text-center">
      {a.link ? (
        <Waiting account={a} />
      ) : offline ? (
        <div className="space-y-4">
          <p className="font-serif text-foreground/80">Could not reach D20 Adventures right now. Check your connection and try again.</p>
          <Button loading={a.busy} loadingLabel="Checking…" variant="emboss" className="px-4 py-1 font-display text-sm normal-case tracking-normal" disabled={a.busy} onClick={() => void a.refresh()}>
            Retry
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          <p className="font-serif text-foreground/80">Link this computer to your account to send feedback.</p>
          <Button loading={a.busy} loadingLabel="Opening…" variant="emboss" className="px-4 py-1 font-display text-sm normal-case tracking-normal" disabled={a.busy} onClick={() => void a.start()}>
            Link Account
          </Button>
          <Presence show={Boolean(a.error)} motion="fade" asChild>
            <p className="text-sm text-red-300">{a.error}</p>
          </Presence>
        </div>
      )}
    </Swap>
  )
}

// In place of the title screen's choices until this computer is linked.
export function LinkGate({ account: a }: { account: Account }) {
  const otherSite = a.local ? PROD_SITE_URL : a.localSite
  return (
    <div className={cn(cardVariants({ variant: "quiet" }), "w-[min(28rem,92vw)] px-8 py-9 text-center text-white")}>
      <Heading variant="h2" as="h1" style={textShadowSpreadLight}>
        Link your account
      </Heading>
      <Rule className="mx-auto mt-5 mb-6 w-48" />
      <Swap id={a.link ? "code" : "start"}>
        {a.link ? (
          <Waiting account={a} />
        ) : (
          <div className="space-y-6">
            <p className="text-balance text-lg">
              {a.canSwitchSite
                ? `Link this computer to your account on ${siteHostLabel(a.site)} to play.`
                : "Link this computer to your D20 Adventures account to play."}
            </p>
            <Button loading={a.busy} loadingLabel="Opening…" variant="epic" disabled={a.busy} onClick={() => void a.start()}>
              Link Account
            </Button>
          </div>
        )}
      </Swap>
      {a.canSwitchSite && (
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2 border-t border-white/10 pt-4 font-sans text-xs text-zinc-400">
          <span>
            Website: <span className="font-mono text-zinc-200">{siteHostLabel(a.site)}</span>
          </span>
          <Button variant="outline" size="xs" type="button" disabled={a.busy} onClick={() => void a.switchSite(otherSite)}>
            Use {siteHostLabel(otherSite)}
          </Button>
        </div>
      )}
      <Presence show={Boolean(a.error)} motion="fade" asChild>
        <p className="mt-5 text-sm text-red-300">{a.error}</p>
      </Presence>
    </div>
  )
}
