# Environmental Traversal Authoring Guide

D20 Adventures combines **deterministic SRD 5.2.1 movement mechanics** with **flexible AI GM adjudication** over a single shared physical representation of every encounter's environment.

This guide explains how adventure authors and 3D set builders configure, inspect, and validate environmental traversal — windows, doors, railings, ladders, ropes, stairs, crawlspaces, rooftops, drops, water, and dynamic obstacles — **without touching engine code**.

---

## Architecture Overview (Single Source of Truth)

Every encounter's playable geometry (`effectiveFloor`) merges four layers in order:

1. **3D Set Geometry (`SetSpec` -> `SetPlan`)**
   - Parametric builders automatically emit footprints, doorways (`ctx.anchor("door", ...)`), open/closed windows (`ctx.anchor("window", ..., meta)`), water rings, static hazards, elevated `gallery`/`ringGallery` levels, and `stairs` connectors.
   - Run `pnpm stage:plans` to regenerate `packages/stage/src/plans/` from `packages/stage/src/sets/`.
2. **Authored Set Traversal (`SetSpec.traversal`)**
   - Optional declarative `traversal` block in any set JSON (`packages/stage/src/sets/<setting>/<set>.json`) for elevated walkable polygons, ropes, grates, cell doors, drops, or water depth that primitive builders alone cannot infer.
3. **Authored Encounter Rules (`traversal:` in encounter `.md` frontmatter)**
   - Encounter-specific overrides and bindings: linking a doorway to a `lockId`/`propId`, hiding a passage behind a `secretId`, toggling a rope with `flag`/`absentWhenFlag`, marking a doorway `guardBlockable: true`, or overriding traversal cost/checks (e.g., Battle on the Boat's open cabin windows using `all-movement` with `check: null`).
4. **Live Runtime State (`hazards`, `worldObjects`, `worldState`)**
   - Locks picked or broken, props opened or smashed, secrets discovered, flags flipped, spells cast (`Arcane Lock`, `Passwall`, `Web`, `Grease`), and persistent GM-adjudicated improvised routes (`worldObjects` with `kind: "traversal"` — stacked crates, tied ropes, frozen crossings, broken floorboards).

The rules engine (`solveTraversal` + `previewMovementAction`), Ask the GM (`askGM`), FloorPlan UI (`components/floorplan/`), NPC/AI movement planning, and 3D `Stage` choreography all read this same projection.

---

## 1. Declaring Set-Level Traversal (`SetSpec.traversal`)

Add an optional `traversal` object to any `SetSpec` JSON (units in **metres**, `y` up, matching `marks` and `shots`):

```json
"traversal": {
  "waterDepth": 2.5,
  "levels": [
    {
      "id": "east-rooftop",
      "label": "East Alley Rooftop",
      "elevation": 12,
      "polygon": [
        { "x": 2.8, "z": -18 },
        { "x": 8.5, "z": -18 },
        { "x": 8.5, "z": -6 },
        { "x": 2.8, "z": -6 }
      ],
      "dropEdge": true
    }
  ],
  "links": [
    {
      "id": "balcony-rope",
      "label": "Balcony Hanging Rope",
      "kind": "rope",
      "from": { "x": 15.6, "z": -15.5, "y": 5.4 },
      "to": { "x": 16.4, "z": -13.6, "y": 0 },
      "height": 5.4,
      "methods": ["climb"],
      "cost": { "kind": "climb" },
      "state": "open",
      "animation": "climb",
      "source": "authored"
    }
  ],
  "drops": [
    {
      "id": "pier-water-edge",
      "label": "Pier Edge into the River",
      "shape": { "kind": "rect", "x": 2.85, "z": 5.6, "hw": 0.4, "hd": 2.2, "ry": 0 },
      "height": 1.5,
      "water": true
    }
  ]
}
```

### Key Rules for Set-Level Endpoints
- **Ground endpoints (`y` omitted or `0`)** must stand clear of full-height solid footprints (`solids` with `top === undefined`).
- **Elevated endpoints (`y > 0.5`)** must stand on or within `0.6 m` of a matching `FloorLevel` polygon at that elevation.
- **Raised cast & party slots (`raised >= 0.5`)** must always have a supporting `FloorLevel` polygon and a way up/down (`stairs`, `ladder`, `rope`, or climbable `ledge`).
- After editing a set JSON, regenerate plans with:
  ```bash
  pnpm stage:plans
  ```

---

## 2. Declaring Encounter-Level Traversal (`traversal:` in Markdown)

Add a `traversal:` array to any encounter's YAML frontmatter to override set links, bind dynamic state, or add encounter-local crossings (coordinates in **metres** or named `place` IDs from the set's `marks`):

```yaml
traversal:
  # Override all geometry-extracted windows on this set
  - matchKind: window
    cost:
      kind: all-movement
    check: null
    cover: half
    note: "Wide open, unglazed windows: climbing through uses all movement with no check."

  # Make the main cabin doorway blockable by a guard standing in it (blocks even Halfling Nimbleness)
  - linkId: door-1
    label: "Main Cabin Door"
    guardBlockable: true

  # Bind a set door to an authored lock and a hidden crawlspace to an authored secret
  - linkId: iron-cell-door
    lockId: cell-door-lock
  - linkId: sewer-drain-grate
    secretId: loose-drain-grate

  # Define an encounter-local crawlspace using named set marks
  - id: pier-undercrawl
    label: "Beneath the Pier Planks"
    kind: crawlspace
    from: reeds
    to: pierEnd
    maxSize: Small
    methods: [crawl, squeeze]
    cost:
      kind: crawl
    state: open
    cover: three-quarters
    animation: crawl
```

### Supported `TraversalLink` Fields

| Field | Values / Meaning |
|---|---|
| `kind` | `door`, `gate`, `window`, `railing`, `barricade`, `ladder`, `rope`, `stairs`, `ramp`, `furniture`, `crawlspace`, `ledge`, `gap`, `water-edge`, `secret`, `improvised` |
| `methods` | `walk`, `climb`, `vault`, `jump`, `drop`, `crawl`, `squeeze`, `swim`, `open`, `break`, `fly`, `teleport` |
| `cost` | `{ kind: "distance" \| "climb" \| "swim" \| "difficult" \| "crawl" \| "jump" \| "all-movement" \| "half-movement" }` or `{ kind: "flat", feet: number }` |
| `actionCost` | `none`, `free-object`, `bonus`, `action` |
| `maxSize` | `Tiny`, `Small`, `Medium`, `Large`, `Huge`, `Gargantuan` (creatures 1 size larger squeeze at +1 ft/ft + Disadvantage; 2+ sizes larger cannot pass) |
| `check` | `{ skill: "athletics" \| "acrobatics" \| "stealth" \| "sleight-of-hand" \| "str" \| "dex", dc: 5..30, onlyWhen?: "always" \| "no-climb-speed" \| "no-swim-speed" \| "squeezing" \| "hurried" }` or `null` to clear a default check |
| `onFail` | `{ stopBefore?, prone?, fallFeet?, intoWater?, harmDice?, harmType?, note? }` |
| `state` | `open`, `closed`, `locked`, `barred`, `blocked`, `broken`, `hidden`, `removed` |
| `lockId` / `propId` / `secretId` | Automatically syncs link `state` from `adventure.hazards` (hidden until discovered, locked until unlocked/broken, closed until opened) |
| `flag` / `absentWhenFlag` | Toggles link availability from `adventure.worldState.flags` |
| `guardBlockable` | When `true`, a hostile conscious creature in the doorway blocks passage (including Halfling Nimbleness) until shoved/moved/downed |
| `cover` | `none`, `half`, `three-quarters`, `total` |
| `animation` | `walk`, `climb`, `vault`, `jump`, `drop`, `crawl`, `squeeze`, `swim`, `fly`, `door` |

---

## 3. A Boat That Casts Off (`vessel` and `drift`)

A moored boat can leave its berth during an encounter and go down the river, about a move a round. The scene stays with the boat, so the deck, the cabin and everyone aboard keep their places, and the bank slides past with whoever stands on it. A walk, a jump or a swim across the water is measured from where the bank is now.

**The set** names the boat once (metres, `down` along the current and `out` away from the bank, both of length 1):

```json
"vessel": { "name": "the tug", "outline": [[2.4, -9.4], [8, -9.4], [8, 7.4], [2.4, 7.4]], "down": [0, 1], "out": [1, 0] }
```

- An object placed inside the outline is aboard and any other is ashore. Name it (`"vessel": "aboard"` or `"ashore"`) where that guess is wrong. A lamp on the bank takes `"ashore": true`.
- `"moored"` is a rope that holds the boat. `"cut"` is what is left of it, drawn only once the boat has gone.
- `pnpm stage:plans` fails when a footprint and the outline disagree about which side it is on.

**The encounter** says when it goes, in its frontmatter:

```yaml
settableFlags:
  - cargo.adrift
drift:
  flag: cargo.adrift
  feet: 10
  out: [6, 4, 3]
```

- The GM sets the flag at the end of a round, when the story casts the boat off. The flag is a boolean in `adventure.md`. GM Notes say what sets it.
- `feet` is how far it goes each round. `out` is how much of that is away from the bank, round by round, and then it runs straight down the current.
- It stops after 12 rounds. `pnpm stage:plans` sails all of them and fails when the hull would touch a bank or a pier.
- An optional shot named `cast-off` in the staging is held from the bank while the boat leaves.
- The next scene finds the boat at its berth, unless that scene has a set of its own.

The rules are in `packages/gm-core/src/sheet/drift.ts`. Try it at `/dev/pointing` with “Drift a Round”.

---

## 4. Creative Movement (AI GM Adjudication)

Authors do **not** need to pre-author every creative improvisation. When a player proposes a novel traversal (stacking crates, throwing a rope over a beam, breaking weak boards, getting a boost from an ally, freezing water, using *Mage Hand* to unlatch a window, or transforming to fit a gap), the AI GM emits a structured `creativeTraversal` proposal.

The rules engine (`packages/gm-core/src/sheet/traversal-adjudication.ts`) deterministically validates:
- Required equipment is carried by the hero or in the shared party pack
- Required spells are prepared/known and have an available slot
- Helper allies are nearby and conscious
- Target surfaces are not solid unbreakable masonry walls
- Landing destination is physically standable and reachable within action/movement economy

Validated environmental modifications persist automatically into `adventure.worldObjects` (`kind: "traversal"`) or `adventure.hazards.surfaces`, surviving across turns, encounter revisits, hosted multiplayer sync, and save/reload.

---

## 5. Validating Your Adventure

Run these checks before committing any set or encounter traversal change:

```bash
pnpm stage:plans            # Regenerate SetPlan & EncounterPlan JSONs
pnpm stage:plans:check      # Verify plans are up to date
pnpm traversal:check        # Validate all set links, elevated levels, raised cast, encounter refs & contradictions
pnpm packages:check         # Verify all adventure packages compile cleanly
```

`pnpm traversal:check` catches:
- Ground link endpoints placed inside full-height walls
- Elevated endpoints or `raised` cast/party members lacking a supporting `FloorLevel`
- Orphaned vertical `connectors` with no upper `FloorLevel`
- Encounter `traversal:` rules targeting unknown `linkId`, `from`/`to` place IDs, `lockId`, `propId`, `secretId`, or undeclared `worldFlags`
- Contradictions such as a locked door/cell on a set with zero doors or traversal links
- Character sheet prose contradicting SRD level-gated movement features
