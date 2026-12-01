"use client"

import { SignInButton } from "@clerk/nextjs"
import { useState, useTransition } from "react"
import ReCAPTCHA from "react-google-recaptcha"
import { startSponsorship } from "@/app/_actions/sponsor"
import { Button } from "@d20/ui/button"
import { Input } from "@d20/ui/input"
import { Label } from "@d20/ui/label"
import { Textarea } from "@d20/ui/textarea"
import { useUpdateLook } from "@/components/updates/theme-toggle"
import { budgetUsdOf, centsOf, checkProfile, MESSAGE_MAX, MIN_CENTS, NAME_MAX, PRESET_CENTS, playthroughsOf, usd, validAmount } from "@/lib/sponsors/math"

/**
 * The sponsorship form on /sponsors: an amount, what it covers, who to credit, then Stripe Checkout. A guest passes
 * reCAPTCHA or signs in. The server checks everything again (app/_actions/sponsor.ts).
 */
export function SponsorForm({ signedIn, estPlaythroughUsd }: { signedIn: boolean; estPlaythroughUsd: number }) {
  const [preset, setPreset] = useState<number | "other">(PRESET_CENTS[1])
  const [other, setOther] = useState("")
  const [anonymous, setAnonymous] = useState(false)
  const [displayName, setDisplayName] = useState("")
  const [url, setUrl] = useState("")
  const [message, setMessage] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [going, startGoing] = useTransition()
  // reCAPTCHA is drawn in the page's look, and an answer given in one look is dropped when it changes, as on /contact.
  const look = useUpdateLook() ?? "light"
  const [captcha, setCaptcha] = useState<{ look: string; token: string } | null>(null)
  const captchaToken = captcha?.look === look ? captcha.token : null

  const cents = preset === "other" ? centsOf(other) : preset
  const amountOk = cents !== null && validAmount(cents)
  const budget = amountOk ? budgetUsdOf(cents) : 0
  const plays = amountOk ? playthroughsOf(budget, estPlaythroughUsd) : 0

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    if (!amountOk) return setError(`Choose ${usd(MIN_CENTS / 100)} or more.`)
    const checked = checkProfile({ displayName, url, message, anonymous })
    if (!checked.ok) return setError(checked.error)
    if (!signedIn && !captchaToken) return setError("Please complete the reCAPTCHA check, or sign in.")
    startGoing(async () => {
      const result = await startSponsorship({ cents, displayName, url, message, anonymous, ...(captchaToken && { captchaToken }) })
      // A reCAPTCHA answer works once, so a retry needs a fresh one.
      setCaptcha(null)
      if ("url" in result && result.url) window.location.assign(result.url)
      else setError(("error" in result && result.error) || "Checkout could not start.")
    })
  }

  return (
    <form onSubmit={onSubmit} className="up-form sp-form">
      <fieldset className="up-form-row">
        <legend className="up-label">Amount</legend>
        <div className="sp-amounts">
          {PRESET_CENTS.map((value) => (
            <button key={value} type="button" className={`up-btn is-lg${preset === value ? " is-primary" : ""}`} aria-pressed={preset === value} onClick={() => setPreset(value)}>
              {usd(value / 100).replace(".00", "")}
            </button>
          ))}
          <button type="button" className={`up-btn is-lg${preset === "other" ? " is-primary" : ""}`} aria-pressed={preset === "other"} onClick={() => setPreset("other")}>
            Other
          </button>
        </div>
        {preset === "other" && (
          <div className="sp-other">
            <span className="up-small">$</span>
            <Input plain aria-label="Other Amount in US Dollars" type="number" min={MIN_CENTS / 100} step="0.01" inputMode="decimal" placeholder="5.00" value={other} onChange={(e) => setOther(e.target.value)} className="up-field" autoFocus />
          </div>
        )}
        <p className="sp-covers" aria-live="polite">
          {amountOk ? (
            <>
              Covers about <strong>{plays}</strong> demo {plays === 1 ? "playthrough" : "playthroughs"} ({usd(budget)} of AI play).
            </>
          ) : (
            <>The least is {usd(MIN_CENTS / 100)}.</>
          )}
        </p>
        <p className="up-small">An estimate. Two thirds of what you pay funds demo AI play, and the rest keeps D20 Adventures running and growing.</p>
      </fieldset>

      <label className="sp-check">
        <input type="checkbox" checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)} />
        <span>Sponsor Anonymously</span>
      </label>

      {!anonymous && (
        <>
          <div className="up-form-row">
            <Label plain htmlFor="sp-name" className="up-label">
              Display Name
            </Label>
            <Input plain id="sp-name" required maxLength={NAME_MAX} value={displayName} onChange={(e) => setDisplayName(e.target.value)} className="up-field" />
          </div>
          <div className="up-form-row">
            <Label plain htmlFor="sp-url" className="up-label">
              Link <span className="up-small">(Optional, https:// Only)</span>
            </Label>
            <Input plain id="sp-url" type="url" inputMode="url" placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} className="up-field" />
          </div>
          <div className="up-form-row">
            <Label plain htmlFor="sp-message" className="up-label">
              Message <span className="up-small">(Optional, {message.length}/{MESSAGE_MAX})</span>
            </Label>
            <Textarea plain id="sp-message" rows={2} maxLength={MESSAGE_MAX} value={message} onChange={(e) => setMessage(e.target.value)} className="up-field" />
          </div>
          <p className="up-small">Names, links and messages are checked against Play Fair before they show.</p>
        </>
      )}

      {!signedIn && (
        <div className="sp-guest">
          <ReCAPTCHA key={look} sitekey={process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY || ""} theme={look} onChange={(token) => setCaptcha(token ? { look, token } : null)} />
          <SignInButton mode="modal">
            <button type="button" className="up-btn">
              Sign In Instead
            </button>
          </SignInButton>
        </div>
      )}

      {error && (
        <p className="up-small up-bad" role="alert">
          {error}
        </p>
      )}
      <div>
        <Button type="submit" variant="plain" className="up-btn is-primary is-lg" disabled={going || !amountOk || (!signedIn && !captchaToken)}>
          {going ? "Opening Checkout…" : amountOk ? `Sponsor With ${usd(cents / 100)}` : "Sponsor the Demo"}
        </Button>
      </div>
    </form>
  )
}
