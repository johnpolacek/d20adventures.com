"use client"

import { useUser } from "@clerk/nextjs"
import { useEffect, useState } from "react"
import Link from "next/link"
import { Button } from "@d20/ui/button"
import { Input } from "@d20/ui/input"
import { Label } from "@d20/ui/label"
import { Swap } from "@d20/ui/presence"
import { Textarea } from "@d20/ui/textarea"
import { Heading } from "@d20/ui/typography/heading"
import { Check, Copy, ExternalLink } from "@d20/ui/pen-icons"
import { loadMyHostProfile, saveMyHostProfile } from "@/app/_actions/host-profile"

export function HostPageSection() {
  const { user } = useUser()
  const [loaded, setLoaded] = useState(false)
  const [savedHandle, setSavedHandle] = useState<string | null>(null)

  const [handle, setHandle] = useState("")
  const [displayName, setDisplayName] = useState("")
  const [bio, setBio] = useState("")
  const [schedule, setSchedule] = useState("")
  const [heroPolicy, setHeroPolicy] = useState("Custom or pre-gen")
  const [voicePolicy, setVoicePolicy] = useState("Optional")

  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [savedNotice, setSavedNotice] = useState(false)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    let active = true
    void loadMyHostProfile()
      .then((profile) => {
        if (!active) return
        if (profile) {
          setSavedHandle(profile.handle)
          setHandle(profile.handle)
          setDisplayName(profile.displayName)
          setBio(profile.bio ?? "")
          setSchedule(profile.schedule ?? "")
          setHeroPolicy(profile.heroPolicy ?? "")
          setVoicePolicy(profile.voicePolicy ?? "")
        } else if (user) {
          const fallbackHandle = (user.username ?? "")
            .toLowerCase()
            .replace(/[^a-z0-9_-]/g, "")
            .slice(0, 32)
          setHandle(fallbackHandle)
          setDisplayName(user.fullName || user.firstName || user.username || "")
          setBio((user.unsafeMetadata?.bio as string) || "")
        }
        setLoaded(true)
      })
      .catch(() => {
        if (active) setLoaded(true)
      })
    return () => {
      active = false
    }
  }, [user])

  const onSave = async () => {
    setSaving(true)
    setError(null)
    setSavedNotice(false)
    try {
      const res = await saveMyHostProfile({
        handle,
        displayName,
        bio,
        schedule,
        heroPolicy,
        voicePolicy,
      })
      if (!res.ok) {
        setError(res.error)
      } else {
        setSavedHandle(res.profile.handle)
        setHandle(res.profile.handle)
        setDisplayName(res.profile.displayName)
        setSavedNotice(true)
        setTimeout(() => setSavedNotice(false), 2500)
      }
    } catch {
      setError("Could not save your host page. Try again.")
    } finally {
      setSaving(false)
    }
  }

  const cleanPreview = handle.trim().replace(/^@+/, "").toLowerCase()
  const sharePath = savedHandle ? `/@${savedHandle}` : null

  const copyLink = () => {
    if (!savedHandle) return
    const url = typeof window !== "undefined" ? `${window.location.origin}/@${savedHandle}` : `https://d20adventures.com/@${savedHandle}`
    void navigator.clipboard.writeText(url).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    })
  }

  return (
    <div className="space-y-5 rounded-lg border p-5">
      <div>
        <Heading variant="h4" as="h2">
          Your Host Page
        </Heading>
        <p className="mt-1 text-sm text-white/65">
          Claim a permanent link to share with players. When you host a table from the desktop app, it shows your live game; when offline, it acts as your landing page.
        </p>
      </div>

      {sharePath && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-accent-300/30 bg-accent-300/10 px-3.5 py-2.5 text-xs">
          <span className="font-mono text-accent-200">d20adventures.com{sharePath}</span>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="xs" onClick={copyLink}>
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <Swap id={copied ? "copied" : "copy"} motion="pop" as="span">
                {copied ? "Copied" : "Copy"}
              </Swap>
            </Button>
            <Button variant="outline" size="xs" render={<Link href={sharePath} target="_blank" />}>
              <ExternalLink className="h-3.5 w-3.5" />
              <span>View</span>
            </Button>
          </div>
        </div>
      )}

      {!loaded ? (
        <p className="text-sm text-white/55">Loading host page settings…</p>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="host-handle">Handle</Label>
              <div className="flex items-center rounded-md border border-white/15 bg-black/30 px-3">
                <span className="font-mono text-xs text-white/50">@</span>
                <Input
                  id="host-handle"
                  plain
                  value={handle}
                  onChange={(e) => setHandle(e.target.value)}
                  placeholder="yourname"
                  className="h-9 w-full bg-transparent pl-1 font-mono text-sm text-white outline-none"
                />
              </div>
              <p className="font-mono text-4xs text-white/50">
                d20adventures.com/@{cleanPreview || "yourname"}
              </p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="host-display-name">Display Name</Label>
              <Input
                id="host-display-name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="How players know you"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="host-bio">About Your Table</Label>
            <Textarea
              id="host-bio"
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Friday-night 5e tables in the Realm of Myr. Story-first, friendly to newcomers."
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="host-schedule">Usual Time</Label>
              <Input
                id="host-schedule"
                value={schedule}
                onChange={(e) => setSchedule(e.target.value)}
                placeholder="Fridays · 8 PM CT"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="host-heroes">Heroes</Label>
              <Input
                id="host-heroes"
                value={heroPolicy}
                onChange={(e) => setHeroPolicy(e.target.value)}
                placeholder="Custom or pre-gen"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="host-voice">Voice</Label>
              <Input
                id="host-voice"
                value={voicePolicy}
                onChange={(e) => setVoicePolicy(e.target.value)}
                placeholder="Optional"
              />
            </div>
          </div>

          {error && <p className="text-sm text-roll-failure">{error}</p>}

          <div className="flex items-center gap-3">
            <Button loading={saving} loadingLabel="Saving…" onClick={onSave} disabled={saving}>
              Save Host Page
            </Button>
            {savedNotice && <span className="text-xs text-roll-success">Saved.</span>}
          </div>
        </div>
      )}
    </div>
  )
}
