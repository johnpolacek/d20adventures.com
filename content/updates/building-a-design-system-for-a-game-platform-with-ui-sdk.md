---
title: "Building a Design System for a Game Platform with UI SDK"
date: 2026-12-27
description: "How we built one React UI package on Vercel's UI SDK and a live /ui catalog to run a 3D game HUD, parchment docs, desktop app and VR."
image: "https://d1dkwd3w4hheqw.cloudfront.net/images/updates/update-12-20-2026/tactics-lens-action-dock.webp"
header: /images/updates/building-a-design-system-for-a-game-platform-with-ui-sdk.webp
draft: true
---

A game needs a lot more UI than a health bar. On [D20Adventures.com](https://d20adventures.com), we’re building three very different UI worlds at the same time:

- **Game UI** for live play: the dark 3D stage HUD, dice, combat overlays, journal, party bar and desktop app.
- **Ledger** for pages you read or use instead of play: warm parchment for Updates and docs, working desks for Admin and the Asset Library, and a Quest Board dress for [D20 Bench](https://d20bench.com).
- **Shared UI** for the interactive primitives, popups, faces and hand-inked icons both worlds rely on.

<img src="https://d1dkwd3w4hheqw.cloudfront.net/images/updates/update-12-20-2026/tactics-lens-action-dock.webp" alt="D20 Adventures 3D stage with the Action Dock, Tactics Lens, Ask the GM panel, and party portrait bar" width="1440" height="900" />

Keeping all of that together gets messy fast. Left alone, the website and admin tools drift into generic white SaaS cards that look like a different product than the game. Worse, the Next.js site and the Tauri desktop app end up copying components back and forth until nothing matches.

So we put all three looks into one plain React package (`@d20/ui`), built it on [UI SDK](https://ui-sdk.dev/docs) from Vercel Labs, wired up a live catalog at [/ui/d20](https://d20adventures.com/ui/d20), and put the open-source starter architecture and copy-paste agent prompts at [/ui](https://d20adventures.com/ui).

### UI SDK Foundation

We moved 22 component modules off Radix UI and Sonner onto `@ui-sdk/react` and `@ui-sdk/core` (currently pinned at `0.1.0-beta.13`). UI SDK ships unstyled primitives, so we skip its default `web.css`, put `@layer ui-sdk;` at the top of both the web and desktop stylesheets, and style every surface ourselves with Tailwind. Composition uses `render={<a />}` in place of `asChild` and `Slot`.

The biggest win for a 3D game is how popups work. Dialogs, tooltips, menus and drawers use the browser top layer with no portals. They sit cleanly over our Three.js canvas with zero z-index fights.

<img src="https://d1dkwd3w4hheqw.cloudfront.net/images/updates/update-12-10-2026/lore-folio-live.webp" alt="Lore Folio overlay sitting cleanly above the 3D Gates of Kordavos Three.js stage" width="1440" height="900" />

One gotcha bit us early: clicks inside top-layer popups still bubble up the React tree. We keep popups outside clickable cards and links so clicking a menu item doesn’t fire the card underneath it.

We also baked a few game-HUD rules right into the wrappers. A button never changes width while it works (`loading` swaps in a short `loadingLabel` centered in the resting label’s space, and `Steady` does the same for non-buttons), so a HUD bar doesn’t jitter mid-turn. To keep the package portable across web, desktop and D20 Bench, a 24-line script ([check-imports.mjs](https://github.com/johnpolacek/d20adventures.com/blob/main/packages/ui/scripts/check-imports.mjs)) runs before both builds and fails if anything in `packages/ui` imports Next, Clerk, Convex or `@/`.

### Live Catalog

Testing HUD changes by booting into a 3D fight every time gets old fast. So [/ui/d20](https://d20adventures.com/ui/d20) ([showcase.tsx](https://github.com/johnpolacek/d20adventures.com/blob/main/app/ui/showcase.tsx)) renders the real components in the browser, split into three tabs: **Game**, **Ledger** and **Shared**.

The **Game** tab isn’t just buttons and inputs. It runs real HUD widgets with live engine math so we can click through states in seconds: the Examine card with live hit odds and wound words, the Tactics Lens, Action Dock, Quest Journal and Lore Book, Party bar, Hero Select and Stage Moments. Every overlay shares one brass-and-black frame kit (`panel`, `dock`, `seal` and upright `Portrait`), and buttons follow a clear rank (`epic`, `ring`, `caps` for big calls, `primary`, `outline`, `ghost` for panels, plus `ai` and `plain`).

<img src="https://d1dkwd3w4hheqw.cloudfront.net/images/updates/update-12-11-2026/examine-creature-ui.webp" alt="Interactive Examine tile on /ui showing The Barrow King with live hit odds, wound state, defenses, and conditions" width="1440" height="900" />

Switch to [**Ledger**](/ui/d20?look=ledger) and the whole catalog flips to parchment, header and all. It shows Reading pages (`LedgerPage`) in light parchment and dark walnut side by side, working Desks (`LedgerDesk` for Admin and the Asset Library), and the Quest Board dress we use on [D20 Bench](https://d20bench.com) with riveted plaques, crimson ribbons, wax seals and SVG charts.

<img src="https://d1dkwd3w4hheqw.cloudfront.net/images/updates/update-12-02-2026/ui-ledger-quest-board.webp" alt="Ledger Quest Board tab on /ui showing parchment plaques, crimson ribbons, wax seals, and ink line marks" width="1440" height="960" />

The [**Shared**](/ui/d20?look=shared) tab holds the popups, faces and our icon set. Instead of dropping raw Lucide icons into a fantasy game, `pnpm icons:draw` redraws 95 Lucide shapes with Ledger’s pen into `pen-icons.tsx`. Every icon sits on `/ui/d20` tagged by where it’s used (`Site`, `App`, `Shared`, `Dev`), and `pnpm icons:check` fails CI if any page draws an icon that isn’t listed there.

<img src="https://d1dkwd3w4hheqw.cloudfront.net/images/updates/update-12-03-2026/ui-hand-drawn-icons.webp" alt="D20 / UI Shared tab showing the Game, Ledger, and Shared tabs above the hand-drawn pen icon set with Site, App, and Shared usage badges" width="1440" height="896" />

### Evolving UI Design System

Having a shared package and a live catalog changed how we iterate on screens. Now almost every UI change runs the same three-step loop.

First comes design exploration. Before we touch a real screen, we lay three or more takes side by side as plain HTML in `lab/*-designs` and pick with our eyes. `pnpm designs:sync` copies them to [/designs](https://d20adventures.com/designs), and `pnpm designs:check` keeps the gallery in sync with the repo so every sketch and shipped pick stays documented.

<img src="https://d1dkwd3w4hheqw.cloudfront.net/images/updates/update-12-22-2026/designs-gallery.webp" alt="Design Explorations gallery on /designs showing side-by-side HTML takes and shipped picks" width="1440" height="900" />

Second, we update the catalog. Once a direction wins, it lands in `@d20/ui` and gets a tile on `/ui`. Our rule is simple: no silent visual changes. Between `icons:check`, `designs:check` and `check-imports.mjs`, the build catches drift before it piles up.

Third, the change cascades into the website, [D20 Bench](https://d20bench.com), the Tauri desktop app, and even VR. When we rebuilt the WebXR headset panel ([vr-board.ts](https://github.com/johnpolacek/d20adventures.com/blob/main/packages/stage/src/vr-board.ts)), it went through the exact same loop: three takes on [/designs](https://d20adventures.com/designs) (Prompt Card, Caption and Dock, Journal Page), we picked the Prompt Card, and the VR panel came out wearing the game’s own fonts, colors, hero portrait and buttons.

<img src="https://d1dkwd3w4hheqw.cloudfront.net/images/updates/update-12-24-2026/vr-page.webp" alt="Play D20 Adventures in VR landing page using the game’s display typography and stone button styling" width="1440" height="900" />

We’re still figuring parts of this out. UI SDK is in beta, so upgrades can shift APIs, and keeping `/ui` honest only works if we actually add a tile every time we build a new component.

Grab the starter prompts at [d20adventures.com/ui](https://d20adventures.com/ui), poke around the live catalog at [/ui/d20](https://d20adventures.com/ui/d20), browse the sketches on [/designs](https://d20adventures.com/designs), or read the code [on Github](https://github.com/johnpolacek/d20adventures.com/tree/main/packages/ui). All of it runs live at [D20Adventures.com](https://d20adventures.com).
