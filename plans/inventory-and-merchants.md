# Inventory, Gear, Coin & Merchants

Goal: give heroes a complete, rules-faithful SRD 5.2.1 equipment loop — carrying spare gear and coin, equipping/swapping/attuning items in the UI, pooling loot in a shared Party Pack, using Spell Scrolls and weapon poisons, and buying/selling/haggling with authored merchants without burning LLM calls. Opened 2026-11-29.

## Vision Milestones Addressed

- **Inventory, Gear and Merchants** (`lib/vision.ts`):
  - Equip, swap and attune weapons, armor and magic items in the UI (size 3)
  - Gold and coin tracked on every hero, with a shared party pack (size 3)
  - Merchants with stock to buy, sell and haggle with (size 3)
  - Cast spells from scrolls and coat weapons with poisons (size 3)
- **Hero Creator / SRD Rules** (`plans/srd-rules.md` Stage 8 follow-up):
  - Starting coin fitted from the hero's SRD background.

## What Already Exists (Build On, Never Duplicate)

- **SRD 5.2.1 data (`packages/srd/src/`):**
  - `coins.ts` (coin conversion rates: CP, SP, EP, GP, PP).
  - `equipment.ts` (`weapon`, `armor`, `shield`, `tool`, `ammunition`, `focus`, `gear` — every entry carries typed `cost`, `weight`, `donMinutes`, `doffMinutes`, `donDoffAction`, `strengthRequired`, `stealthDisadvantage`).
  - `poisons.ts` (14 SRD poisons with injury/inhaled/ingested/contact type, save DC, damage, conditions, and cost).
  - `magic-items.ts` (Spell Scrolls, Potions, Weapons/Armor/Shields +1/+2/+3, Attunement prerequisites, charges, rarity).
- **Rules engine (`packages/gm-core/src/sheet/`):**
  - `sheet.ts`: `armor`, `shield`, `weapons` (equipped slots), `items: OwnedItem[]` (magic items with `attuned`, `count`, `spent`, `used`), `stock: Stock` (ammo & thrown counts).
  - `items.ts`: `ATTUNEMENT_LIMIT` (3, or 4 with Thief's Use Magic Device), `prerequisiteProblem()`, `isWorn()`, `isActive()`, `endAttunement()`, `itemBonus()`, `magicWeaponOf()`.
  - `loot.ts`: `lootDue()` and `giveLoot()` (currently drops unassignable items into `left: string[]`!).
  - `derive.ts`: derives AC, attack bonuses, Speed penalties, and Stealth disadvantage purely from `Sheet`.
- **Shared UI (`packages/ui/src/stage/`):**
  - `character-card.tsx` and `magic-items.tsx` (zero Next/Clerk/Convex imports, shared by desktop and hosted web).

## Architectural Constraints & Principles

1. **One canonical currency unit: integer copper (`copper: number`).** Avoids mixed-coin change-making bugs across buy/sell/split (`1 gp = 100 cp`, `1 sp = 10 cp`, `1 ep = 50 cp`, `1 pp = 1000 cp` via `@d20/srd/coins`). Display helpers format cleanly (`14 gp 5 sp`, `40 gp`, `2 cp`).
2. **Equipped slots stay where `deriveSheet()` already reads them.** Keep `Sheet.armor`, `Sheet.shield`, and `Sheet.weapons` as the equipped slots; add `Sheet.pack` for unequipped carried mundane gear. Zero rewrite of `deriveSheet()`!
3. **Deterministic inventory & trade commands (zero LLM calls).** Equipping, attuning, transferring to/from the Party Pack, and buying/selling execute directly in `packages/gm-core/src/sheet/` and commit atomically through `Store`, optionally recording one concise engine narration beat so the GM knows what changed without spending inference tokens.
   - **Coins paid in the story** (`payments.ts`): a toll, bribe or gift no command took. The round-end GM lists who paid whom, and the game takes it from the purse, then the Party Pack. It never hands coins out: those come from loot, sales and other heroes.
   - **Open: a bought item is kept twice.** A stall puts it in `sheet.pack`, and the round-end GM often adds it to the written `equipment` list too, which is the only gear list its prompts show. A hero who sells it back keeps the written line. Showing the GM the pack, and dropping the second record, would fix both.
4. **Respect authored NPC limits.** Merchants like Bram (*"Never changes a price and never haggles"*) and Karim (*"The price is fixed, and no roll lowers it"*) set `haggle: false`, enforced in code so the UI hides/locks haggling.
5. **Backwards-compatible saves.** Desktop SQLite `Save.version` stays `1`; all new fields on `Sheet` and `AdventureRecord` are optional and normalize cleanly on read.

## Data Model

### 1. Hero `Sheet` Additions (`packages/gm-core/src/sheet/sheet.ts`)

```ts
export const packEntrySchema = z.strictObject({
  /** SRD equipment id ("chain-shirt", "longsword", "thieves-tools") or poison id ("basic-poison"). */
  id: idSchema,
  kind: z.enum(["equipment", "poison", "custom"]).default("equipment"),
  /** Count when > 1 (omitted for 1). */
  count: z.number().int().min(2).optional(),
  /** Only for kind: "custom" (e.g. a non-SRD festival trinket or Asterian sapphire). */
  name: z.string().min(1).max(80).optional(),
  description: z.string().max(240).optional(),
  valueCp: z.number().int().min(0).optional(),
})
export type PackEntry = z.infer<typeof packEntrySchema>

export const weaponCoatingSchema = z.strictObject({
  poisonId: idSchema,
  /** Remaining coated strikes (1 for standard injury poison; 3 pieces of ammo for Basic Poison). */
  hitsLeft: z.number().int().min(1),
  /** Turn order when the 1-minute coating dries out (Basic Poison). */
  expiresAtOrder: z.number().int().min(1).optional(),
})
```

Add to `sheetSchema`:
- `copper: z.number().int().min(0).optional()` — hero's purse in copper pieces.
- `pack: z.array(packEntrySchema).optional()` — unequipped carried equipment, poisons, tools, and custom valuables.
- `coated: z.record(idSchema, weaponCoatingSchema).optional()` — active poison coatings keyed by weapon/ammo equipment id.

### 2. Shared Party Pack (`AdventureRecord` & `SavedAdventure`)

```ts
export const partyPackSchema = z.strictObject({
  copper: z.number().int().min(0),
  gear: z.array(packEntrySchema),
  items: z.array(ownedItemSchema),
})
export type PartyPack = z.infer<typeof partyPackSchema>
```

- Stored once per adventure on `AdventureRecord.partyPack` (Convex `adventures.partyPack`, SQLite `save.adventure.partyPack`).
- When `giveLoot()` in `loot.ts` encounters an item no hero can immediately equip (`left`), it deposits the item into `partyPack.items` instead of discarding it, and adds coin rewards (`loot` entries with `copper`) to `partyPack.copper` or splits evenly across living heroes.
- Carried across chained adventures alongside hero gear in `apps/desktop/runtime/story.ts:carryGear()`.

### 3. Authored Merchants (`lib/wiki-adventures/compiler.ts` & `packages/gm-core/src/sheet/merchants.ts`)

**In encounter markdown frontmatter:**

```yaml
merchants:
  - id: "karim-jewels"
    npcId: "karim-the-jewel-merchant"
    name: "Karim's Jewel Stall"
    buys: ["custom", "magic", "equipment"]
    buyRate: 0.5 # SRD default: merchants buy at 50% of base value
    haggle: false # honors Karim's fixed-price rule
    stock:
      - kind: "custom"
        id: "asterian-blue-sapphire"
        name: "Asterian-Cut Blue Sapphire"
        description: "A deep blue sapphire cut in the modern Asterian style."
        priceCp: 4000
        qty: 1
  - id: "vesk-fence"
    npcId: "vesk-the-fence"
    name: "Vesk's Contraband Table"
    buys: ["equipment", "poison", "magic", "custom"]
    haggle: { dc: 15, maxDiscountPct: 15 }
    stock:
      - kind: "equipment"
        id: "thieves-tools"
        qty: 2
      - kind: "poison"
        id: "basic-poison"
        qty: 3
      - kind: "magic"
        id: "potions-of-healing"
        variant: "Potion of Healing"
        qty: 2
```

- **Auto-pricing:** Omitting `priceCp` derives exact SRD cost from `@d20/srd/equipment`, `@d20/srd/poisons`, or the SRD 5.2.1 magic item rarity table (`common: 100 gp`, `uncommon: 400 gp`, `rare: 4000 gp`, `very-rare: 40000 gp`, `legendary: 200000 gp`; halved for consumables).
- **Per-adventure merchant state (`AdventureRecord.merchants`):**
  ```ts
  export type MerchantRuntimeState = {
    /** Remaining stock count by stock entry key (`kind:id[:variant[:base]]`). */
    stock: Record<string, number>
    /** Items sold by the party, available for buyback during the adventure. */
    buyback: Array<PackEntry | { kind: "magic"; item: OwnedItem; priceCp: number }>
    /** Percentage price adjustment from a completed haggle roll (-maxDiscountPct..0), locked after one attempt. */
    hagglePct?: number
  }
  ```

## Pure Engine Modules (`packages/gm-core/src/sheet/`)

### 1. `inventory.ts` — Equip, Swap, Attune & Transfer
Pure functions returning `{ ok: true; sheet: Sheet; summary: string } | { ok: false; reason: string }`:
- `equipArmor(sheet, equipmentId | null, ctx: { inCombat: boolean })`:
  - Rejects during `inCombat` (`donMinutes`/`doffMinutes` > 0).
  - Moves previously worn `sheet.armor` into `sheet.pack` and removes the newly worn armor from `sheet.pack` (or verifies ownership).
  - Warns (without blocking, per SRD) if lacking armor training or Strength requirement.
- `toggleShield(sheet, equip: boolean, ctx: { inCombat: boolean; actionAvailable: boolean })`:
  - Free in `exploration`; consumes Action (`Utilize`) in `combat`. Moves Shield between `sheet.shield` and `sheet.pack`.
- `equipWeapon(sheet, equipmentId)` / `unequipWeapon(sheet, equipmentId)`:
  - Moves between `sheet.weapons` and `sheet.pack`. Keeps magic base bindings in `sheet.items` automatically (since `isWorn()` checks `sheet.weapons.includes(owned.base)`).
- `attuneItem(sheet, itemIndex, ctx: { inCombat: boolean })` / `unattuneItem(sheet, itemIndex)`:
  - Rejects `attuneItem` during `inCombat` (requires Short Rest or out-of-combat downtime).
  - Checks `prerequisiteProblem()` and `attunementLimitOf(sheet)` (3, or 4 for Thief).
  - Re-validates with `itemProblems()` before committing.
- `transferBetweenHeroAndPack(hero, partyPack, op)`:
  - Moves `PackEntry`, `OwnedItem` (clearing `attuned` on transfer out!), or `copper` atomically between a hero and `partyPack`, or between two living heroes in the same scene.

### 2. `scrolls.ts` — Spell Scrolls (SRD 5.2.1)
- Identifies scroll entries in `sheet.items` (`id: "spell-scroll"`, `variant: "<spell-id>"`).
- `canCastScroll(sheet, owned)`:
  - Checks whether `<spell-id>` is on the hero's class spell list (or Thief's *Use Magic Device* feature).
  - If the spell's level ≤ highest slot level the hero can cast: succeeds automatically (no slot consumed).
  - If higher: requires a spellcasting ability check, `DC = 10 + spellLevel` (on failure, scroll disintegrates with no effect, per SRD).
- Wires into `roll-requirement-service.ts` and `spells.ts` so casting a scroll uses the exact same spell attack / save / damage / concentration / visual FX pipeline as a normal cast, then decrements `count` (or removes the entry).

### 3. `poisons.ts` — Coating Weapons & Triggering Poison Riders
- `coatWeapon(sheet, weaponId, poisonId, ctx: { inCombat: boolean; currentOrder: number })`:
  - Verifies the hero carries `poisonId` in `sheet.pack` and owns `weaponId` (slashing/piercing weapon or up to 3 pieces of ammunition per SRD).
  - In combat: spends the hero's Bonus Action (Basic Poison) or Action (other injury poisons).
  - Decrements poison count in `sheet.pack` and writes `sheet.coated[weaponId]`.
- In `attack.ts`:
  - On a hit with a coated weapon/ammo, applies the poison's SRD Constitution saving throw and poison damage/condition from `@d20/srd/poisons`, decrements `hitsLeft`, and clears the coating at `0` or when `expiresAtOrder` passes.

### 4. `merchants.ts` — Buy, Sell & Haggle
- `merchantView(merchant, state, heroes, partyPack)`: computes effective prices (applying `hagglePct`), affordability against hero + party copper, and sellable items.
- `buyItem(merchant, state, hero, partyPack, stockKey, payFrom: "hero" | "party")`:
  - Blocks during `combat`. Validates `qty > 0` and sufficient copper.
  - Deducts copper, decrements `state.stock[stockKey]`, adds item to hero's `pack`/`items` (or `partyPack`), returns deterministic story beat (`"Branka buys Thieves' Tools from Vesk for 25 gp."`).
- `sellItem(merchant, state, hero, partyPack, itemRef)`:
  - Validates item is in `merchant.buys` (and not a cursed/quest-locked item), unattunes/unequips if needed, credits `Math.floor(basePriceCp * buyRate)` copper, and pushes to `state.buyback`.
- `applyHaggleRoll(merchant, state, rollTotal)`:
  - Locks after one attempt per merchant; on `rollTotal >= merchant.haggle.dc`, sets `hagglePct = -merchant.haggle.maxDiscountPct` (scaled on margin).

## Host & UI Integration

### Store & Command Layer
- Add two atomic store commands (desktop `apps/desktop/runtime/game.ts`, hosted `lib/host/server.ts`, Convex `convex/adventure.ts`):
  - `inventory`: `{ kind: "equipArmor" | "toggleShield" | "equipWeapon" | "unequipWeapon" | "attune" | "unattune" | "transfer" | "coatWeapon", characterId, ... }`
  - `trade`: `{ kind: "buy" | "sell", merchantId, characterId, ... }`
- Both validate turn ownership (in hosted multiplayer, only a player controlling `characterId` — or the host for AI companions — may mutate that hero's gear; any player may move items from `partyPack` to their own hero).
- Both re-persist the updated hero sheet via `keepHero` so gear and coin carry into the next adventure!

### Shared Stage UI (`packages/ui/src/stage/`)
All components live in `@d20/ui` (zero Next/Convex/Clerk imports, following `packages/ui/AGENTS.md`):
- **Character Card (`character-card.tsx`):**
  - Add a **Gear** section alongside stats/spells: Equipped Armor, Shield, Weapons (with live AC / damage preview and Equip/Unequip controls), **Attunement** bar (`2 / 3 Attuned`, click to attune/unattune out of combat), **Backpack** (use potion, coat weapon, move to Party Pack), and **Coin** badge (`gp / sp / cp`).
- **Party Pack Drawer (`party-pack.tsx`):**
  - Accessible from the HUD / Character Card. Lists shared coin, overflow loot, and party gear with one-click `"Take"` / `"Deposit"` actions.
- **Merchant Sheet (`merchant-sheet.tsx`):**
  - Triggered from a merchant NPC's card or hotspot (`"Browse Wares"`) when `mode === "exploration"`.
  - Two tabs (`Buy` / `Sell`), displays hero & party coin, fixed-price or `"Haggle (Persuasion)"` button (wired to the existing 3D dice roll flow), and instant buy/sell feedback.

## Phased Rollout

Land one small, independently verifiable phase at a time:

1. **Phase 1 — Coin, Backpack & Party Pack Foundation:**
   - Add `copper`, `pack`, `coated` to `sheetSchema` and `partyPack` to `AdventureRecord`, `LocalStore`, and `convex/schema.ts`.
   - Seed starting coin from SRD backgrounds in `sheet/create.ts` and premade sheets; route `giveLoot()` overflow into `partyPack`; carry `copper` + `pack` + `partyPack` in `story.ts:carryGear()`.
2. **Phase 2 — Equip, Swap & Attune Engine + UI:**
   - Implement `packages/gm-core/src/sheet/inventory.ts` + unit tests.
   - Add `inventory` command to desktop runtime, hosted API, and Convex.
   - Upgrade `packages/ui/src/stage/character-card.tsx` and add `party-pack.tsx` (closes *"Equip, swap and attune"* and *"Gold and coin + shared party pack"*).
3. **Phase 3 — Spell Scrolls & Weapon Poisons:**
   - Implement `scrolls.ts` and `poisons.ts`, wire into `spells.ts`, `attack.ts`, and `roll-requirement-service.ts` + tests (closes *"Cast spells from scrolls and coat weapons with poisons"*).
4. **Phase 4 — Merchant Engine & UI:**
   - Add `merchants` frontmatter schema to `lib/wiki-adventures/compiler.ts` and `types.ts`.
   - Implement `packages/gm-core/src/sheet/merchants.ts` + `trade` command + `packages/ui/src/stage/merchant-sheet.tsx`.
5. **Phase 5 — Welcome to Kordavos Merchant Pilot:**
   - Author merchant inventories for Bram (`the-dragonbone-inn`), Karim & Liora (`the-harvest-festival`), and Vesk the Fence / Rae the Scarred (`labyrinthine-stalls`) (closes *"Merchants with stock to buy, sell and haggle with"*).

## Verification

- `pnpm test:gm-core && pnpm --filter @d20/gm-core test && pnpm --filter @d20/gm-core check`
- `pnpm --filter @d20/ui check && pnpm --filter @d20/ui test`
- `pnpm --filter @d20/desktop test && pnpm --filter @d20/desktop check`
- Unit tests covering: armor swap blocked in combat; attunement cap (3 vs Thief 4) and prerequisite checks; overflow loot landing in `partyPack`; Spell Scroll level check & consumption; Basic Poison coating hit/expiry; merchant fixed-price (`haggle: false`) enforcement, buy/sell coin conservation, and buyback integrity.
