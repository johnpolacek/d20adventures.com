# D20 Adventures Design System

D20 Adventures is a tabletop fantasy craft product, not a generic SaaS app. Read this before changing UI, CSS, layout, or visual components, alongside [packages/ui/AGENTS.md](packages/ui/AGENTS.md) and [plans/stage-motion.md](plans/stage-motion.md).

`/ui` (`app/ui/showcase.tsx`) is the live catalog of the game look, Ledger, and what both share.

---

## Four Surfaces

Pick the surface that matches what the page is doing. Never mix their palettes on one screen.

| Surface | Used for | Root tokens & styles | Character |
| :--- | :--- | :--- | :--- |
| **Stage & Game UI** | Live play, 3D stage HUD, dice, journal, turn flow, desktop app | `components/theme.css` | Dark theatrical canvas (`#000`), crisp `3px` HUD corners (`--radius-hud`), brand purple (`--color-primary: #7067b7`), pressable blue (`--color-action-*`), gold highlight (`--color-accent: #fcd34d`), warm roll tones (`--color-roll-success` `#b7d38a`, `--color-roll-failure` `#e39a7c`, `--color-roll-critical` `#ffd88a`). |
| **Ledger** | Reading pages (`LedgerPage`: Updates, Terms, Contact) and working desks (`LedgerDesk`: Admin, Asset Library) | `packages/ui/src/ledger/ledger.css` (`up-*` classes) | Quiet warm parchment (`#fff7eb`, raised `#f8eee0`) with faint paper grain, warm sepia ink (`#4a2800` / `#2f1000`), cobalt accent (`#2b4a7e`), brass (`#b7832c`), crimson (`#7a1f1c`), and engraved SVG frames. Dark Ledger (`data-update-theme="dark"`) uses dark walnut paper (`#15110d` / `#1f1a14`) with warm cream ink (`#e3d6be`). |
| **Quest Board** | D20 Bench (`apps/bench`) | `apps/bench/app/quest-board.css` over Ledger | Ledger dressed as a guild board: crimson cloth ribbons (`--q-crimson` / `--q-crimson-hi`), brass-riveted SVG plaque frames, burned page edges, and the site name over the title in place of a header strip. |
| **Wiki Adventure Editor** | Authoring adventures | `--color-editor-ink-*` and `--color-editor-gold-*` in `app/globals.css` | Dark ink grounds (`#0d0c0b`–`#24211d`) with brass gold lines and warm light panels (`#fff5dd`–`#b9a77f`). Only the editor uses these tokens. |

---

## Typography & Scale

- **Families:**
  - Display headings: `--font-display` (`Cinzel`, serif)
  - Long-form / Ledger reading prose: `--font-serif` (`Literata`, serif)
  - UI & body copy: `--font-body` / `--font-sans` (`Rethink Sans`, sans-serif)
  - Monospace / dice / technical values: `--font-mono` (`Syne Mono`, monospace)
- **Type scale (`components/theme.css`):** Both the site and desktop app use an `18px` root. Use only the defined scale (`4xs` = `10px` floor through `9xl`). Nothing may be set smaller than `10px`.
- **Letter spacing:** Use only the four tokens: `--tracking-tight` (`-0.02em`, large display), `--tracking-normal` (`0em`), `--tracking-wide` (`0.06em`, buttons and small display), and `--tracking-label` (`0.16em`, small uppercase eyebrows/labels).
- **Color semantics (Stage & Game):** Purple is the brand and the chosen one of a set (`primary`), blue is what you press (`action`), gold is whoever or whatever is lit (`accent`), brass is every frame line (`brass`), and iron red frames a foe (`foe`).

---

## The Stage Frame

Every overlay on the stage is one kit. Build from it and do not restyle a border, a portrait or a close button by hand. `/ui` shows it under Stage Chrome.

- **Surfaces (`@d20/ui/stage/hud`):** `panel` for a card, drawer or modal: black paper, brass hairline, a gem at each corner. `dock` for a bar across the stage. `seal` for a round button. Within a panel, `inset` is a row or a group, `well` is where the player writes, and `chip` is a small tag (`chipLit` when chosen, `chipPress` when it is a button). A panel brings its own shadow, so add no `shadow-*` to it.
- **Parts (`@d20/ui/stage/frame`):** `Portrait` (`lit` for whose turn it is, `foe`, `dead`), `HealthBar`, `ArmorBadge`, `TurnDie`, `BrassRule` and `PanelClose`. A face on the stage is an upright `Portrait`, never a circle.
- **Lines:** `border-brass` at 25% to 60%, `brass-rule` for a line that tapers at both ends and `brass-rule-start` for one that leaves a heading. Never a grey or white hairline. `text-brass-pale` is a name set in the frame, and `umber` is the dark seat under brass.
- **Room:** The frame is all background and shadow. It adds no element, moves nothing on hover, and leaves the middle of the picture clear.

---

## Component & Icon Rules

- **Shared primitives (`@d20/ui`):** Always use our `@ui-sdk/react` wrappers in `packages/ui/src`—never raw `<button>`, `<input>`, `<textarea>`, or `<label>`, and never hand-built popups (use `toast`, `Tip` tooltip, `menu`, `drawer`, `file-input`). Use `Button variant="plain"` or `plain` on inputs when a caller owns the styling.
- **Popups & links:** Use `render={<a />}` instead of `asChild`/`Slot`. Keep popups outside clickable cards and links so clicks do not bubble.
- **No layout shift on actions:** A button never changes width while working. Pass `loading` and a short `loadingLabel` (`"Saving…"`), or wrap non-button controls in `Steady`.
- **Hand-drawn pen icons only:** Import icons from `@d20/ui/pen-icons`, never directly from `lucide-react`. Any Lucide icon name works after running `pnpm icons:draw`, listing it on `/ui`, and passing `pnpm icons:check` (part of `pnpm typecheck`). Never edit `pen-icons.tsx` by hand.
- **Package boundary:** `packages/ui` imports nothing from Next, Clerk, Convex, or `@/` (enforced by `node packages/ui/scripts/check-imports.mjs`).
- **Stage motion:** Follow [plans/stage-motion.md](plans/stage-motion.md) for `enter-*` transitions.
- **Images & textures:** Use `picture()` / `pictureAt()` (`lib/images.ts`) and `served()` (`lib/served.ts`), not `next/image`. CSS background textures read `--tex-*` set on `<html>`.

---

## Anti-Patterns (Never Do This)

- **No generic SaaS aesthetic:** Avoid bright white Tailwind SaaS cards on dark backgrounds, cold slate/indigo startup gradients, pill-soup toolbars, or dense, cramped enterprise grids on `/admin`.
- **No raw Lucide icons or raw HTML form elements** where `@d20/ui` provides a pen icon or wrapper.
- **No arbitrary font sizes or ad-hoc hex colors** when a `--text-*`, `--up-*`, or `--color-*` token already exists.
- **No silent visual changes:** Every new shared component gets a tile on `/ui`.

---

## Visual Verification

1. Run `pnpm typecheck` (runs `icons:check` + root `tsc`) and `node packages/ui/scripts/check-imports.mjs`.
2. Inspect affected pages and `/ui` in both light and dark Ledger themes. Inside `cmux`, prefer the built-in browser split before heavier Playwright runs:
   - `cmux browser open-split http://localhost:3000/ui`
   - `cmux browser screenshot --out /tmp/ui-check.png`
   - `cmux browser errors list` and `cmux browser console list`
3. For 3D stage looks, verify cast readability and sight lines with `pnpm stage:plans:check`, `pnpm stage:director`, and `scripts/stage-verify.ts --look=play`.
