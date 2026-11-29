# Hosting D20 Adventures (Setup Guide for Humans & AI Agents)

When you host an adventure from the **D20 Adventures desktop app**, your computer runs the Game Master and supplies 3D figures for friends who join in their browser. Guests need **nothing installed** — only a web browser and your invite link.

You can host immediately with **zero extra 3D tools** and add optional tiers whenever you want richer custom 3D figures for your party.

---

## The 3 Hosting Tiers at a Glance

| Tier | What joining players get | Cost per hero | Tools required on host |
|---|---|---:|---|
| **Tier 1 · Stock & Local 3D** | Instant auto-matched 3D figure from the published shelf (or any local GLB you upload from disk) | **$0** | Desktop app + Node.js 24+ + 1 signed-in GM CLI (`claude`, `codex`, `grok`, or `antigravity`) + linked account |
| **Tier 2 · $0 Blender Variants** | Custom outfit colors (from the hero's description or your color note) + custom face projection on a verified rigged body (~15–30s) | **$0** | Tier 1 + **Blender** *(optional: Codex or Grok CLI for custom painted faces)* |
| **Tier 3 · Custom 3D Sculpts** | Bespoke 3D model + Hyper3D rig from a two-step A-pose sheet you preview before paying | **~$0.40** (Low Poly) or **~$2.30** (Hi3D) | Tier 2 + your own **fal.ai API key** (stored privately at `0600` on your device) |

---

## Quick Start for Humans

### 1. Host right now (Tier 1 — $0, instant)
1. Install **Node.js 24+** ([nodejs.org](https://nodejs.org)).
2. Install and sign in to at least one supported AI CLI: **Claude Code** (`claude`), **Codex** (`codex`), **Grok** (`grok`), or **Antigravity** (`antigravity`).
3. Open the **D20 Adventures** desktop app, link your account, pick an adventure, and open seats for guests.
4. When a friend joins with their own hero, they automatically get a matching 3D figure from the shelf (or keep the 3D figure they already earned in an earlier game). Click **3D · …** on any guest row in the lobby to pick a different stock figure, upload a local GLB, or revert to a 2D standee.

### 2. Unlock $0 custom variants (Tier 2 — free)
1. Install **Blender** ([blender.org/download](https://www.blender.org/download/) — macOS, Windows, or Linux).
2. Open **D20 Adventures → Settings → 3D Figure Tools (Hosting)** and click **Re-check**. Blender should show **Detected**.
3. In any hosted lobby, click a guest's **3D Figure** button → optionally type a color preference (e.g. `emerald cloak, dark leather`) → click **Build $0 variant**. Your guest can start playing immediately while Blender runs in the background.

### 3. Unlock bespoke 3D sculpts (Tier 3 — pay-as-you-go via fal.ai)
1. Create an API key at [fal.ai/dashboard/keys](https://fal.ai/dashboard/keys).
2. In **D20 Adventures → Settings → 3D Figure Tools (Hosting)**, paste your key into **fal API key** and click **Save key**.
   - The key is stored privately on your computer (`0600` permissions) and is **never sent to D20 Adventures servers**.
3. In a hosted lobby, open a guest's **3D Figure** picker:
   - Click **Preview sheet** first ($0 with Codex/Grok CLI, or ~$0.04 on fal) to inspect the front + back A-pose reference image right in the lobby.
   - Check that arms are away from the body, hands are empty and open, and eyes are clear. Click **Repaint sheet** if needed.
   - Once it looks good, click **Low Poly (~$0.40)** or **Hi3D (~$2.30)** to sculpt, rig, optimize, and attach it automatically.

> **Using an AI agent to set this up?** Open **D20 Adventures → Settings → 3D Figure Tools (Hosting)** and click **Copy agent setup prompt** — it copies a tailored setup prompt with your machine's exact current status.

---

## Machine-Actionable Runbook for AI Agents

If you are an AI agent setting up a user's computer to host D20 Adventures with 3D figures, follow this exact checklist.

### Step 1 — Ask the user which tier they want
Confirm before installing heavy tools:
- **Tier 1:** Hosting + instant $0 stock 3D figures (needs Node 24+ and 1 signed-in GM CLI).
- **Tier 2:** Add $0 Blender recolor + face variants (adds Blender).
- **Tier 3:** Add bespoke 3D sculpts via fal.ai (adds Blender + user's `fal.ai` API key).

### Step 2 — Check current state
If inside the D20 Adventures repository, run:
```bash
pnpm host:doctor --json
```
Exit code `0` means Tier 1 (basic hosting) is ready. Inspect `tiers.variant` and `tiers.sculpt` and `nextSteps` in the JSON output.

Outside the repository, check manually:
```bash
node -v                          # requires >= v24
which claude codex grok antigravity
blender --version                # or /Applications/Blender.app/Contents/MacOS/Blender --version
```

### Step 3 — Install missing prerequisites (per OS)

#### Node.js 24+
- **macOS:** `brew install node@24` (or `fnm install 24 && fnm default 24`)
- **Windows:** `winget install OpenJS.NodeJS.LTS`
- **Linux (Debian/Ubuntu):** install Node 24 via `fnm`, `nvm`, or NodeSource

#### Blender (for Tier 2 & Tier 3)
- **macOS:** `brew install --cask blender`
  - App probes: `/Applications/Blender.app/Contents/MacOS/Blender`, `~/Applications/Blender.app/Contents/MacOS/Blender`, `/opt/homebrew/bin/blender`, `/usr/local/bin/blender`, `PATH`, and `BLENDER` env var.
- **Windows:** `winget install BlenderFoundation.Blender`
  - App probes: `%ProgramFiles%\Blender Foundation\Blender *\blender.exe`, `PATH`, and `BLENDER` env var.
- **Linux:** `sudo apt install blender` or `sudo snap install blender --classic`
  - App probes: `/usr/bin/blender`, `/usr/local/bin/blender`, `/snap/bin/blender`, `PATH`, and `BLENDER` env var.

Verify headless execution works without a GUI:
```bash
/Applications/Blender.app/Contents/MacOS/Blender -b --version   # macOS
blender -b --version                                             # Linux / Windows PATH
```

#### Optional Image CLI (for $0 custom portraits & A-pose sheets)
- Install and sign in to **Codex CLI** (`codex`) or **Grok CLI** (`grok`). Without one, Tier 2 still recolors outfits cleanly and Tier 3 automatically falls back to fal for A-pose sheets (~$0.04).

### Step 4 — Security rules for `fal.ai` API keys (Tier 3)
- **NEVER** ask the user to paste their `fal.ai` API key into chat.
- **NEVER** echo the key to stdout, shell history, `.env` tracked by git, or log files.
- Direct the user to paste the key into **D20 Adventures → Settings → 3D Figure Tools (Hosting) → fal API key → Save key**.
- The app writes it atomically with `0600` permissions to its app data folder (`fal-key` in release builds, `fal-key.dev` in dev builds) and only passes it over private stdin to the local host worker.

### Step 5 — Verify
1. Re-run `pnpm host:doctor --json` (if in the repo) and confirm desired `tiers.*` are `true`.
2. Ask the user to click **Re-check** in **D20 Adventures → Settings → 3D Figure Tools (Hosting)** and confirm every expected tool shows **Detected / Saved**.
3. Optional local custom 3D figures can also be dropped into `<app-data-dir>/creator/figures/<id>/` containing `lod0.glb`, `lod1.glb`, `figure.json`, and optional `thumb.webp` — they appear automatically under **Your local 3D figures** in the hosted lobby.
