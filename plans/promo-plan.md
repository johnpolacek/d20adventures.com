# D20 Adventures — Promotional Plan & Reusable Campaign Roadmap

Standing plan for video trailers, short clips, community posts, and promotional assets for D20 Adventures.

- **Private asset ledger (S3 archive paths, Buffer IDs, live post links, fetch commands):** `content/queue/promo-assets.md` (gitignored; syncs via `pnpm content:sync`). Never put S3 archive file lists in git.
- **Voice, copy, trailer VO & pronunciation rules:** [docs/writing-voice.md](../docs/writing-voice.md) (`Orus` on `gemini-3.8-flash-tts`, `Cor-DAAH-vohs` `/kɔːrˈdɑːvoʊs/`, subtle SFX, −14 LUFS).
- **Disk cleanup rule:** Archive every finished promo folder with `pnpm media:archive ~/Desktop/"<Folder>" --prune` right after publishing or locking the cut, and pull back any clip on demand with `pnpm media:fetch`.

---

## Active & Completed Flagships

1. **Big Vision Reveal Trailer** ([vision-trailer.md](./vision-trailer.md)) — 85s 16:9 flagship master + 30s 9:16 vertical cut covering *Last Stand in the Forgotten Temple*, Tactics Lens, live 5E combat & d20, WebXR VR Tabletop → Life Size, Owlbear no-dialogue-trees contrast, *Realm of Myr*, *Gates & City of Kordavos*, multiplayer hosting, Asset Library, and plain-markdown adventures.
2. **The Midnight Summons — Solo Demo Trailer** ([midnight-summons-video.md](./midnight-summons-video.md)) — Focused 2-minute playthrough trailer for the free browser solo demo (*Fight / Sneak / Talk* against the Owlbear).
3. **Demo Gameplay Video** ([demo-video.md](./demo-video.md)) — Its replacement, about 2 minutes, with both browser demos on the current look. Shot list ready, waiting on the figure work.

---

## Next Promotional Waves (Prioritized Queue)

### Wave 1 — Launch Follow-Ups (Zero New Capture Needed — Cut From Existing Archived Takes)
1. **30s Vertical Mobile Launch (Day 2–3):** Post the ready-made 30s 9:16 Vision Trailer cut to X (paired with the Owlbear rations hook), YouTube Shorts, Instagram Reels, and TikTok.
2. **15s Standalone VR Match-Cut Clip:** Re-cut `vr-temple.mp4` (`Tabletop Diorama` inside *The Wyvern's Rest* → one-click `Life Size` among the white marble oaks → 3D d20 roll) for VR / Quest communities (`r/OculusQuest`, `r/WebXR`, X `#WebXR` / `#Quest3`).
3. **20s "Kordavos City Tour" Reel:** Stitch the *Realm of Myr* sweep → *Gates of Kordavos* ramparts glide → 60-person *Harvest Festival* → the 4 promoted Opus 5.6 interiors (*Dragonbone Inn*, *Silver Serpent Tavern*, *Blackthorn Ballroom*, *Old Grand Library*) for `#ScreenshotSaturday` and 3D / Three.js communities.
4. **Homepage / Landing Hero Loop (8–10s silent muted loop):** Crisp compressed MP4/WebM cut from `temple-clean`, `vr-temple`, `gates-kordavos`, and `harvest-festival` for the top of `D20Adventures.com` if desired.

### Wave 2 — High-Signal Feature Spotlights (Quick Single-Feature Captures)
5. **Voice Input Live Clip ("Just Speak Your Move", 20–30s):** Record a real player speaking a turn aloud into the mic (using the newly shipped voice input), showing live speech → 5E check → 3D d20 → AI GM response. Huge hook for couch/VR/accessibility players.
6. **"What Would You Do?" Interactive Series (Weekly 20s Clips):** Post a tense 1-turn cliffhanger (Owlbear on the trail, Covenant ambush in the Temple, Sergeant Garlan at the South Gate, pickpocket at the Harvest Festival) and ask replies what they'd try. Run the top community suggestion live in the real engine and post the real dice outcome next day.
7. **Build Your Own Adventure in Plain Markdown (30s Creator Clip):** Show editing one real `.md` encounter file (`temple-skirmish.md` or a brand-new 10-line encounter), running it immediately on the 3D stage with figures from the Asset Library, and sharing it. Aimed at TTRPG DMs, indie devs, and open-source contributors.
8. **Multiplayer "Host a Table, Send a Link" Clip (25s):** Side-by-side split screen showing the desktop host starting a Kordavos table, copying the link, and a friend joining in a phone/laptop browser with zero install.

### Wave 3 — Technical & Builder Deep Dives (Feeds `/updates`, HN, Reddit, Dev X)
9. **D20 Bench / AI GM Rules Honesty Clip (30s):** Show a tricky 5E edge case (cover, concentration, impossible spell suggestion) where the deterministic 5E rules engine catches what an unguarded LLM would hallucinate — links to `D20Bench.com` and `/updates`.
10. **Open-Source 3D Asset Library Showcase (25s):** Tour `/settings/realm-of-myr/assets` showing rigged 3D characters, combat clips, isometric cut-aways, and the Before/After look switcher.
11. **Real Quest 3 Headset POV Capture:** Replace or follow up the emulated VR preview with a native Quest 3 cast/recording showing real hand controllers grabbing the tabletop diorama and tossing the 3D d20.

---

## Channel Cadence & Pairing Rules

- **X:** Native video upload on Post 1 (zero links in Post 1 for reach), `https://D20Adventures.com` in Post 2 reply, CC BY 4.0 music credits (with verified handles from `lib/content-queue/handles.json`) in Post 3 reply.
- **Bluesky:** Same 3-post structure using plain creator names (no X `@handles`); keep MP4 under 100 MB.
- **YouTube:** Full 16:9 masters with chapters, uploaded `.vtt` closed captions, and full CC BY 4.0 music credits in the description; cross-post 30s 9:16 cuts to Shorts.
- **Reddit:** Check `content/queue/scout/` and subreddit creator rules before posting; always copy-paste by hand (never automated).

---

## Reusable Asset Lifecycle

1. **Plan** a clip here or in `plans/<slug>.md`.
2. **Build** modularly in `~/Desktop/<Project Name>/` (separate `takes/`, `vo/`, `cards/`, `build.py`, `make-vo.sh`) so updating VO, captions, or one shot takes seconds.
3. **Verify** visually via contact sheets and acoustically via `gemini-api analyze` + `-14 LUFS` check.
4. **Ship** drafts to Buffer (for John's review) and record draft IDs / live URLs in `content/queue/promo-assets.md`.
5. **Clean up** immediately after locking the cut: delete rebuildable caches, run `pnpm media:archive ~/Desktop/"<Project Name>" --prune`, and run `pnpm content:sync`.
