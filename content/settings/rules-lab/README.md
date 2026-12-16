# Rules Lab (Internal Only)

This setting holds **internal, non-public adventures** (`internal: true` in `adventure.md`) built purely to exercise SRD 5.2.1 rules, edge cases, and GM judgment across `check:probe`, `playtest`, `climb:loop`, and deterministic runtime tests — without modifying the public Realm of Myr adventures.

## Isolation guarantees

- Every adventure here sets `internal: true` in `adventure.md`.
- `discoverLocalWikiAdventures()` excludes `internal: true` adventures unless `{ includeInternal: true }` is explicitly passed.
- Public routes (`/settings/...`, `sitemap.ts`, `heroCreation`), desktop store bundles (`CATALOG`), `packages:check`, and Vercel output tracing (`next.config.ts`, which only includes `content/settings/realm-of-myr`) never include `rules-lab`.

## Adventures

1. **`hazards-and-monsters`** (Tier 1–2, Levels 1–5) — Rescues the four off-path Realm of Myr encounters and eight SRD monsters: traps, locks, secrets, Dwarf `tagOptions`, *Speak with Animals*, *Speak with Dead*, Pack Tactics, Swallow, Undead, Mimic ambush, and mid-adventure milestone leveling (`level: 5`).
2. **`tactical-sandbox`** (Tier 2, Level 5) — Underwater combat, mounted combat, 3D elevation/flying/falling/cover, darkness and mundane/magical light sources, carrying capacity & push/drag/lift, stealth/sightlines, Arcane Lock / Knock / Glyph of Warding, and split-party exploration/regrouping.
3. **`high-tier-gauntlet`** (Tiers 3–4, Levels 14–20) — High-level multi-encounter gauntlet exercising L6–9 spells (`Wish`, `Meteor Swarm`, `Foresight`, `Wall of Force`, `Dispel Magic`), Tier 3–4 class features, Legendary Actions, Legendary Resistances, and high-CR SRD monsters (`archmage`, `iron-golem`, `adult-red-dragon`, `lich`).
