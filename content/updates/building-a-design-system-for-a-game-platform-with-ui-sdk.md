---
title: "Building a Design System for a Game Platform with UI SDK"
date: 2026-12-29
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

So we put all three looks into one plain React package (`@d20/ui`), built it on [UI SDK](https://ui-sdk.dev/docs) from Vercel Labs, and wired up a live catalog at [/ui](https://d20adventures.com/ui).

### UI SDK Foundation

[UI SDK](https://ui-sdk.dev/docs) (`@ui-sdk/react` and `@ui-sdk/core`, currently pinned at `0.1.0-beta.13`) is a library of unstyled, accessible React primitives built on modern browser features instead of heavy runtime hacks. That makes it a really good fit for a game platform where you never want a default SaaS theme getting in your way.

We moved 22 component modules off Radix UI and Sonner onto `@ui-sdk/react`. We skip its default `web.css`, declare `@layer ui-sdk;` at the top of both the web and desktop stylesheets, and style every surface ourselves with Tailwind. Polymorphic links use `render={<a />}` in place of `asChild` and `Slot`, and CSS transitions hook straight into `data-starting-style` and `data-ending-style`.

The biggest win for a 3D game is how popups work. Dialogs, tooltips, menus and drawers use the browser top layer with no portals. They sit cleanly over our Three.js canvas with zero z-index fights.

<img src="https://d1dkwd3w4hheqw.cloudfront.net/images/updates/update-12-10-2026/lore-folio-live.webp" alt="Lore Folio overlay sitting cleanly above the 3D Gates of Kordavos Three.js stage" width="1440" height="900" />

One gotcha bit us early: clicks inside top-layer popups still bubble up the React tree. We keep popups outside clickable cards and links so clicking a menu item doesn’t fire the card underneath it.

To keep the package portable across web, desktop and D20 Bench, a 24-line script ([check-imports.mjs](https://github.com/johnpolacek/d20adventures.com/blob/main/packages/ui/scripts/check-imports.mjs)) runs before both builds and fails if anything in `packages/ui` imports Next, Clerk, Convex or `@/`.

### Game UI Typography

Every surface starts with type. We use four font families, each with one clear job:

- **Display (`Cinzel Decorative`)** for titles, headings and big call-to-action buttons.
- **Serif (`Literata`)** for story narration and long-form Ledger reading.
- **Sans (`Rethink Sans`)** for forms, tables and HUD readouts.
- **Mono (`Syne Mono`)** for uppercase eyebrow labels, dice numbers, distances and stats.

Both the website and the desktop app share one type scale on an `18px` root with a hard `10px` floor (`4xs`), so nothing shrinks to unreadable tiny text inside a crowded combat panel. Letter spacing sticks to four tokens (`tight`, `normal`, `wide`, `label`), and `textShadow` / `textShadowSpread` lift headings and labels off painted 3D art without needing heavy dark boxes behind every line.

### Game UI Components

On top of UI SDK, every overlay on the 3D stage pulls from one brass-and-black frame kit ([hud.tsx](https://github.com/johnpolacek/d20adventures.com/blob/main/packages/ui/src/stage/hud.tsx) and [frame.tsx](https://github.com/johnpolacek/d20adventures.com/blob/main/packages/ui/src/stage/frame.tsx)). `panel` draws a dark paper card with a brass hairline and corner gems. `dock` is the edge-to-edge bar across the bottom of the stage with a center diamond. `inset` and `well` sit inside panels for weapon rows and text inputs, paired with upright `Portrait`, `HealthBar`, `ArmorBadge` and tapered `BrassRule`.

Buttons follow a strict rank so every screen has one obvious call to action: `epic` leads `ring` and `caps` on big screens, `primary` leads `outline` and `ghost` inside panels, plus `ai` for AI-triggered actions and `plain` when a caller owns the styling. A button never changes width while it works (`loading` swaps in a short `loadingLabel` centered in the resting label’s space, and `Steady` does the same for non-buttons), so a HUD bar doesn’t jitter mid-turn.

### Putting It Together

You can see how those pieces snap together in the **Examine** card ([examine-demo.tsx](https://github.com/johnpolacek/d20adventures.com/blob/main/app/ui/examine-demo.tsx)) on `/ui`.

`panel` and `inset` frame the card over the dark canvas. `Cinzel` sets the creature’s name (`THE BARROW KING`), `Syne Mono` carries the armor class (`14`), distance (`48 ft`) and `60%` hit odds, and `Rethink Sans` renders the defense and condition tags (`PRONE`, `RESTRAINED`, `BANE`). Ranked UI SDK `Button`s on the left switch heroes and targets live using our real 5E rules engine, so we can tweak typography, contrast and combat math in seconds without booting into a 3D fight.

<img src="https://d1dkwd3w4hheqw.cloudfront.net/images/updates/update-12-11-2026/examine-creature-ui.webp" alt="Interactive Examine tile on /ui showing The Barrow King with live hit odds, wound state, defenses, and conditions" width="1440" height="900" />

### Game UI Animation

Quiet HUD panels should feel like cards and tokens set down on a table: short, close and settled at once. Big dramatic beats get room to breathe.

On the website, parts declare their motion with simple classes (`enter-rise`, `exit-fade`, `plate-in`) backed by CSS animations. Inside the game, `StageHud` switches those CSS animations off via `data-stage-motion` and hands them to one GSAP controller ([stage-motion.ts](https://github.com/johnpolacek/d20adventures.com/blob/main/packages/ui/src/stage/stage-motion.ts)). That way, if a player interrupts a panel halfway in, it leaves smoothly from wherever it got to instead of snapping.

For the big moments, we built dedicated GSAP timelines that you can replay over and over on `/ui` under **Stage Moments** ([moments-demo.tsx](https://github.com/johnpolacek/d20adventures.com/blob/main/app/ui/moments-demo.tsx)):

- **Initiative Reveal** deals every combatant’s portrait in roll order with their initiative counting up, then sweeps the cards up into the Turn Order strip.
- **Critical Hit** drops the verdict from above, flashes the burnished bronze die, sends a ring outward, pulls the brass rules apart with a glint, and spins soft rays behind it for five seconds.
- **Level Gained** draws a brass crest over the dimmed stage and swaps the old level out for the new one with sparks.

Every timeline respects `prefers-reduced-motion`, skips immediately on a tap, and clears its inline styles back to clean CSS at rest.

### Ledger, Shared and Icons

[/ui](https://d20adventures.com/ui) ([showcase.tsx](https://github.com/johnpolacek/d20adventures.com/blob/main/app/ui/showcase.tsx)) splits the whole system into four tabs: **Game**, **Ledger**, **Shared** and **Icons**.

Switch to [**Ledger**](/ui?look=ledger) and the page cross-fades to parchment. It shows Reading pages (`LedgerPage`) in light parchment and dark walnut side by side, working Desks (`LedgerDesk` for Admin and the Asset Library), and the Quest Board dress we use on [D20 Bench](https://d20bench.com) with riveted plaques, crimson ribbons, wax seals and SVG charts.

<img src="https://d1dkwd3w4hheqw.cloudfront.net/images/updates/update-12-02-2026/ui-ledger-quest-board.webp" alt="Ledger Quest Board tab on /ui showing parchment plaques, crimson ribbons, wax seals, and ink line marks" width="1440" height="960" />

The [**Shared**](/ui?look=shared) tab holds the popups and faces, and [**Icons**](/ui?look=icons) holds our icon set. Instead of dropping raw Lucide icons into a fantasy game, `pnpm icons:draw` redraws 95 Lucide shapes with Ledger’s pen into `pen-icons.tsx`. Every icon sits on `/ui` tagged by where it’s used (`Site`, `App`, `Shared`, `Dev`), and `pnpm icons:check` fails CI if any page draws an icon that isn’t listed there.

<img src="https://d1dkwd3w4hheqw.cloudfront.net/images/updates/update-12-03-2026/ui-hand-drawn-icons.webp" alt="D20 / UI Shared tab showing the Game, Ledger, and Shared tabs above the hand-drawn pen icon set with Site, App, and Shared usage badges" width="1440" height="896" />

### Evolving UI Design System

Having a shared package and a live catalog changed how we iterate on screens. Now almost every UI change runs the same three-step loop.

First comes design exploration. Before we touch a real screen, we lay three or more takes side by side as plain HTML in `lab/*-designs` and pick with our eyes. `pnpm designs:sync` copies them to [/designs](https://d20adventures.com/designs), and `pnpm designs:check` keeps the gallery in sync with the repo so every sketch and shipped pick stays documented.

<img src="https://d1dkwd3w4hheqw.cloudfront.net/images/updates/update-12-22-2026/designs-gallery.webp" alt="Design Explorations gallery on /designs showing side-by-side HTML takes and shipped picks" width="1440" height="900" />

Second, we update the catalog. Once a direction wins, it lands in `@d20/ui` and gets a tile on `/ui`. Our rule is simple: no silent visual changes. Between `icons:check`, `designs:check` and `check-imports.mjs`, the build catches drift before it piles up.

Third, the change cascades into the website, [D20 Bench](https://d20bench.com), the Tauri desktop app, and even VR. When we rebuilt the WebXR headset panel ([vr-board.ts](https://github.com/johnpolacek/d20adventures.com/blob/main/packages/stage/src/vr-board.ts)), it went through the exact same loop: three takes on [/designs](https://d20adventures.com/designs) (Prompt Card, Caption and Dock, Journal Page), we picked the Prompt Card, and the VR panel came out wearing the game’s own fonts, colors, hero portrait and buttons.

<img src="https://d1dkwd3w4hheqw.cloudfront.net/images/updates/update-12-24-2026/vr-page.webp" alt="Play D20 Adventures in VR landing page using the game’s display typography and stone button styling" width="1440" height="900" />

We’re still figuring parts of this out. UI SDK is in beta, so upgrades can shift APIs, and keeping `/ui` honest only works if we actually add a tile every time we build a new component.

Poke around the live starter kit and catalog at [d20adventures.com/ui](https://d20adventures.com/ui), point your coding agent at [starter.md](https://d20adventures.com/ui/starter.md), browse the sketches on [/designs](https://d20adventures.com/designs), or read the code [on Github](https://github.com/johnpolacek/d20adventures.com/tree/main/packages/ui). All of it runs live at [D20Adventures.com](https://d20adventures.com).
