# Game UI Starter Kit (for AI Coding Agents)

Build a custom, cohesive UI design system and live `/ui` component catalog for the user's game.

This guide is based on the open-source architecture of [D20 Adventures](https://d20adventures.com/ui) ([GitHub](https://github.com/johnpolacek/d20adventures.com)), built on [UI SDK](https://ui-sdk.dev/docs) (`@ui-sdk/react`) and Tailwind CSS. **Do not copy D20's fantasy brass-and-parchment theme** unless the user specifically asks for fantasy. Design a custom look tailored to their game.

---

## Step 1: Ask 4 Quick Questions

Before writing any code, ask the user these four questions in one concise message:

1. **Game & vibe:** What kind of game are you building (genre, mood, 2–3 visual references)?
2. **Surfaces:** Besides the in-game HUD, what else will this UI cover (marketing site, docs/devlog, level editor/admin tools, desktop app)?
3. **Stack:** What is your repo setup (Next.js, Vite, Tauri/Electron, monorepo or single app)?
4. **Scope for v1:** Do you want just a **minimal foundation** (tokens, typography, buttons, popups, frame kit, and `/ui` catalog), or should we also build **2–3 specific game HUD widgets** right away (e.g., inventory, dialogue box, health/action bar, target card, minimap)?

Wait for their answers before proceeding.

---

## Step 2: Iterate on Fonts, Colors, and Frame First

Do not jump straight into React components. Lock in the visual direction first:

1. Create a lightweight standalone HTML preview (e.g., `lab/ui-direction/index.html`) showing **2–3 distinct visual takes** tailored to their game:
   - Font pairing (display face, UI/body face, mono face for numbers/stats).
   - Color tokens with clear semantic roles (canvas/ground, panel surface, primary accent, pressable action, danger/foe, muted ink, frame hairline).
   - One sample in-game HUD card/frame and one sample non-game surface (docs/tools) if they need one, so non-game pages feel related without turning into generic SaaS cards.
2. Ask the user to pick a direction (or mix fonts from one and colors from another) and iterate once if needed before writing production components.

---

## Step 3: Build the UI Foundation

Once the look is chosen, set up a clean, framework-agnostic UI layer (e.g., `packages/ui` in a monorepo, or `src/ui` in a single app):

### 1. Primitives on UI SDK
- Install `@ui-sdk/react` and `@ui-sdk/core` (unstyled accessible primitives).
- Declare `@layer ui-sdk;` at the top of the global stylesheet. Skip UI SDK's default `web.css` and style every surface with the game's own tokens.
- Use `render={<a />}` for polymorphic links instead of `asChild`/`Slot`.
- **Top-layer popups over Canvas/WebGL:** Dialogs, tooltips, menus, and drawers use the browser top layer with no portals, avoiding z-index fights with Three.js / WebGL / Canvas layers. Keep popups outside clickable cards and links because React click events still bubble.

### 2. Minimal Foundation Set
Build clean wrappers so the app never uses raw `<button>`, `<input>`, or hand-rolled popups:
- **Tokens & Frame Kit:** CSS variables for colors, typography scale (with a readable floor, e.g. `10px`–`12px`), and one consistent HUD frame kit (panel surface, inset row, input well, close button).
- **Buttons:** Clear hierarchy (primary call-to-action, secondary/outline, quiet/ghost, destructive, plain). Prevent layout shift on async actions by keeping button width fixed while loading (`loading` + short `loadingLabel` centered in the resting label's space).
- **Core Controls & Popups:** `Button`, `Input`, `Textarea`, `Select`, `Switch`, `Dialog`, `Tooltip`, `Toast`, `Menu`, `Drawer`, `Card`, `Badge`.
- **Icons:** Pick one cohesive icon treatment (custom SVGs, styled Lucide wrappers, or a generated icon set) imported from one module rather than scattered across the app.

### 3. Guardrails for Future Agent Sessions
- Write a concise `DESIGN.md` at the repo root documenting the surfaces, tokens, typography, frame kit, and anti-patterns.
- Write a short `AGENTS.md` inside the UI package documenting wrapper rules (`@layer ui-sdk`, `render={<a />}`, no raw form elements, every new component gets a tile on `/ui`).
- If the UI package is shared across web and desktop (e.g., Next.js + Tauri), add a small build script (see D20's `packages/ui/scripts/check-imports.mjs`) that fails if the UI package imports framework-specific code (`next`, auth, database clients, or app-local `@/` paths).

---

## Step 4: Build the Live `/ui` Catalog

Create a `/ui` route in the app that renders the real components live in the browser:

- Split into clean tabs by surface (for example: **Game**, **Docs/Tools** if applicable, **Shared**, **Icons**). Keep the header and tab bar fixed in size so switching tabs causes zero layout shift.
- Start with tiles for **Typography**, **Colors**, **Buttons**, **Frame Kit**, **Forms**, and **Popups**.
- If the user requested specific game HUD widgets in Step 1, build each widget with interactive sample state directly on `/ui` (toggleable states, mock stats, replayable animations) so they can iterate on game UI in seconds without booting into a live match or 3D scene.

---

## Reference Implementation

You can inspect D20 Adventures' working setup on GitHub for concrete patterns (adapt the structure, not the fantasy styling):

- Design rules: `https://github.com/johnpolacek/d20adventures.com/blob/main/DESIGN.md`
- UI SDK wrapper conventions: `https://github.com/johnpolacek/d20adventures.com/blob/main/packages/ui/AGENTS.md`
- Shared UI wrappers: `https://github.com/johnpolacek/d20adventures.com/tree/main/packages/ui/src`
- Import boundary check: `https://github.com/johnpolacek/d20adventures.com/blob/main/packages/ui/scripts/check-imports.mjs`
- Live catalog example: `https://github.com/johnpolacek/d20adventures.com/blob/main/app/ui/showcase.tsx`
