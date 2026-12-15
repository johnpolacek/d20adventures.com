# SRD 5.2.1 (2024) Parity Audit & Complete Disposition Inventory

Audited verbatim against [packages/srd/sources/official/srd-5.2.1.txt](../packages/srd/sources/official/srd-5.2.1.txt) on 2026-12-15 (Phase 0 of [bench-v2-readiness.md](./bench-v2-readiness.md)). Every core mechanic, all **339 / 339 spells**, and all **258 / 258 magic items** have an explicit, zero-leftover disposition before implementation begins.

---

## 1. Phase 1 Core Mechanics — Verbatim SRD 5.2.1 Citations

| Mechanic | SRD 5.2.1 Section & Page | Locked 2024 SRD 5.2.1 Rule (Zero 2014 Drift) |
|---|---|---|
| **Underwater Combat** | Playing the Game — *Underwater Combat* (p. 16) | **Impeded Weapons:** Melee weapon attack roll underwater has Disadvantage for a creature lacking a Swim Speed **unless the weapon deals Piercing damage** (no 2014 named-weapon list). Ranged weapon attack rolls **automatically miss** beyond normal range and have **Disadvantage** within normal range (**no ranged weapon exemptions**). **Fire Resistance:** Anything underwater has Resistance to Fire damage (honoring explicit monster exemptions such as Dragon Turtle *Steam Breath*). |
| **Mounted Combat** | Playing the Game — *Mounted Combat* (pp. 15–16); *Opportunity Attacks* (pp. 15, 185) | Willing creature ≥1 size larger with appropriate anatomy. **Mounting / Dismounting:** Within 5 ft during move, costs half Speed (round down). **Controlling a Mount:** Trained mounts only; Initiative matches rider on mount; moves on rider's turn with 3 action options (**Dash, Disengage, Dodge**); can move and act on the turn mounted. **Independent Mount:** Keeps own Initiative, moves and acts as it likes. **Falling Off:** Forced movement of mount, or rider/mount knocked Prone → **DC 10 DEX save** or fall off Prone in unoccupied space within 5 ft. **2024 OA Clarification:** SRD 5.2.1 omits the 2014 sentence allowing an OA against a moving mount to target the rider; by p. 15/185, the mount provokes an OA when leaving reach using its speed, while the rider does not provoke unless using their own movement/action/Bonus Action/Reaction. |
| **Vision, Light & Mundane Light Sources** | Playing the Game — *Vision and Light* (p. 11); Equipment — *Adventuring Gear* (pp. 96–99); Rules Glossary — *Darkness*, *Heavily Obscured*, *Lightly Obscured* (pp. 183–185) | **Obscured Areas:** Lightly Obscured (Dim Light, patchy fog, moderate foliage) → Disadvantage on sight-based WIS (Perception) checks (-5 Passive Perception). Heavily Obscured (Darkness, heavy fog, dense foliage) → Blinded when trying to see something there. **Mundane Light Gear:** **Torch** (1 hr, 20-ft Bright + 20-ft Dim; Simple Melee 1 Fire), **Candle** (1 hr, 5-ft Bright + 5-ft Dim), **Lamp** (6 hr per Oil flask, 15-ft Bright + 30-ft Dim), **Hooded Lantern** (6 hr per Oil flask, 30-ft Bright + 30-ft Dim; Bonus Action lowers/raises hood to 5-ft Dim), **Bullseye Lantern** (6 hr per Oil flask, 60-ft Cone Bright + 60-ft Dim). **Oil Fuel (p. 99):** 6 hr non-consecutive burn; extinguish as Utilize action. **Tinderbox (p. 99):** Bonus Action to light Candle/Lamp/Lantern/Torch. **Object-Targeted Light Spells:** *Light* (p. 144), *Darkness* (p. 122), *Daylight* (p. 122), and *Continual Flame* (p. 119) can be cast on held or unworn objects and suppressed when completely covered by an opaque object. |
| **Carrying Capacity & Push/Drag/Lift** | Playing the Game — *Carrying Objects* (p. 12); Rules Glossary — *Carrying Capacity* (p. 178) | **Carry:** Tiny `STR × 7.5 lb`, Small/Medium `STR × 15 lb`, Large `STR × 30 lb`, Huge `STR × 60 lb`, Gargantuan `STR × 120 lb` (incorporating species traits like Powerful Build / `carryingCapacitySizeBonus` and *Enlarge/Reduce*). **Push/Drag/Lift:** `2 × Carry` (`STR × 30 lb` for Small/Medium). **Over Carry Limit:** While dragging, lifting, or pushing weight exceeding Carrying Capacity (up to Push/Drag/Lift), **Speed can be no more than 5 feet**. Extradimensional containers (*Bag of Holding* 5 lb, *Handy Haversack* 5 lb, *Efficient Quiver* 2 lb, *Portable Hole* 0 lb) exempt stored contents from carried weight. |
| **3D Elevation, Flying, Falling & Cover** | Playing the Game — *Cover* (p. 14), *Combat* (p. 15); Rules Glossary — *Climbing* (p. 178–179), *Cover* (p. 179), *Falling* (p. 182), *Flying* (p. 182), *Hover* (p. 183) | **Cover:** Half (+2 AC & DEX saves), Three-Quarters (+5 AC & DEX saves), Total (cannot be targeted directly); highest degree only, non-stacking. **Falling:** 1d6 Bludgeoning per 10 ft fallen (max 20d6), Prone on landing unless 0 damage taken; Reaction DC 15 Athletics/Acrobatics halves damage into water/liquid. **Flying:** Prone, Incapacitated, or Fly Speed 0 causes fall unless Hover. **Climbing:** +1 ft per ft (+2 ft in Difficult Terrain) unless Climb Speed. |
| **Hiding & Stealth** | Playing the Game — *Hiding* (p. 11); Rules Glossary — *Hide [Action]* (p. 183), *Invisible* (p. 184), *Passive Perception* (p. 186), *Search* (p. 187) | **SRD Hide Action:** DC 15 DEX (Stealth) while Heavily Obscured or behind Three-Quarters/Total Cover and out of enemy LOS. On success, gains the **Invisible** condition while hidden; check total becomes the DC for enemies' WIS (Perception) checks (or Passive Perception `10 + mod ± 5`). Ends immediately on sound louder than a whisper, being found, making an attack roll, or casting a Verbal spell. |
| **Elapsed Time, Durations & Rests** | Playing the Game — *Combat* (p. 13, 1 round = 6 sec), *Resting* (p. 16); Rules Glossary — *Long Rest* (p. 185), *Short Rest* (p. 187), *Ritual* (p. 187) | **Round:** 6 seconds. **Short Rest:** 1 hour; spends Hit Point Dice (roll + CON mod, min 1); interrupted by Initiative, non-cantrip spell, or damage (no benefit). **Long Rest:** ≥8 hours (≥6 hr sleep + ≤2 hr light activity); **must wait at least 16 hours after finishing a Long Rest before starting another one** (p. 185; 24 hr cycle end-to-end); interrupted by Initiative, non-cantrip spell, damage, or 1 hr exertion (≥1 hr rested grants Short Rest; +1 hr per interruption to resume). **Ritual:** +10 minutes casting time. **Speak with Dead:** 10-day cooldown per corpse (p. 164). |
| **Heroic Inspiration** | Playing the Game — *Heroic Inspiration* (p. 8); Rules Glossary — *Heroic Inspiration* (p. 183) | Expend to reroll any die immediately after rolling; must use the new roll. **Only One at a Time:** Cannot stack >1; overflow may be given to a PC in the group who lacks it. GM may award for heroic, in-character, or entertaining play; Humans gain it daily on Long Rest. |

### Key 2024 SRD 5.2.1 Spell & Magic Item Divergences Locked Against 2014 Drift

- **Arcane Lock (p. 110):** *"This lock can't be unlocked by any nonmagical means."* (No 2014 +10 DC.) Opens only for caster/designated creatures, spoken password within 5 ft (unlocks 1 min), *Knock* (suppresses 10 min), or *Dispel Magic*.
- **Plane Shift (p. 153):** *"You and up to eight willing creatures who link hands in a circle are transported to a different plane of existence."* **Willing creatures only** — no 2014 offensive melee spell attack / CHA save banishment clause.
- **Cube of Force (p. 216):** 10 charges, regains 1d6 at dawn; presses a face to cast **6 charged spells at DC 17**: *Mage Armor* (1), *Shield* (1), *Tiny Hut* (3), *Private Sanctum* (4), *Resilient Sphere* (4), *Wall of Force* (5) — replacing the 2014 36-charge custom barrier faces.
- **Instant Fortress (p. 227):** Expands into a 20×20×30-ft two-floor adamantine tower and **pushes creatures and unworn objects clear to unoccupied spaces outside with zero damage** (replacing the 2014 10d10 DEX save crush damage). AC 20, HP 100, immune to non-siege BPS, resists all other damage; door opens only on Bonus Action command and is immune to *Knock*; repaired only by *Wish*.
- **Manual of Golems (pp. 229–230):** Requires ≥2 level-5 spell slots to decipher; any other reader takes **6d6 Psychic damage**; 1d20 table creates Clay (30d/65k GP), Flesh (60d/50k GP), Iron (120d/100k GP), or Stone (90d/80k GP) Golem.

---

## 2. SRD 5.2.1 Requirements vs. House / BG3-Inspired Vision Rules

| Domain | SRD 5.2.1 Core Rule (Engine-Strict) | House / BG3-Inspired Vision Layer (Explicitly Isolated) |
|---|---|---|
| **Stealth & Sightlines** | Hide DC 15 DEX (Stealth), Heavily Obscured / ¾ or Total Cover, Passive Perception (`10 + mod ± 5`), Lighting & Special Senses, Surprise Disadvantage on Initiative. | **Exploration NPC Facing, Vision Cones & Alertness Bands** (`unaware` / `suspicious` / `alert`) outside combat + floor-plan sightline indicators (Phase 1.7). |
| **Scene Branching & Improvised Exits** | Ability checks, Influence action (Willing/Hesitant/Unwilling), Stealth, Combat. | **Improvised Objective Resolution**, class/species/background **tag-gated options** (`requires:`), and multi-outcome encounter authoring (Phase 3.1). |
| **Roleplay Inspiration** | Heroic Inspiration cap of 1, reroll any die, overflow pass to ally, GM award for in-character play (p. 8). | **Bounded GM-award schema** (`awardInspiration`) with per-scene rate limit and anti-begging guard (Phase 3.2). |
| **Companions & Camp** | Standard NPC stat blocks, Ally/Side rules, Short & Long Rest rules. | **Companion Recruitment**, **Engine-Owned Approval (-100..100)**, **Long Rest Camp Beats**, and **Cross-Scene NPC Goals** (Phase 3.3). |
| **Split Party** | Independent creature locations, perception, and turns. | **Per-Hero Active Encounter Map**, **Per-Hero Journal & Knowledge Isolation**, and multi-lane regrouping across both hosts (Phase 4). |

---

## 3. Complete 339-Spell Disposition Audit (339 / 339)

- **Verified Complete (`run`):** 234
- **Existing `run` With Missing Clause (`fix-run` → Phase 2.1):** 15
- **Queued Implementation (`implement` → 8 `partly` in 2.1 + 66 `told` in 2.2–2.3):** 74
- **Explicitly Justified `narrative-only`:** 14
- **Explicitly Justified `downtime-only`:** 2
- **Total Accounted For:** **339 / 339** (Zero unexamined leftovers)
- **Post-Phase 2 Target:** **323 / 339 `run` (95.3%)**, **0 `partly`**, **16 justified `told`**.

### 3A. Actionable Spells (`fix-run`, `implement`, `narrative-only`, `downtime-only` — 105 entries)

| Spell ID | Name | Lvl | p. | Current | Disposition | Phase / Deps | SRD 5.2.1 Audit Notes |
|---|---|---:|---:|---|---|---|---|
| `alarm` | Alarm | 1 | 107 | `told` | **`implement`** | 1.1, 1.2 (2.2) | 8-hr floor/door 20-ft Cube ward; audible/mental alert on non-designated entry (p. 107) |
| `alter-self` | Alter Self | 2 | 107 | `run` | **`fix-run`** | 1.6 | Verify Aquatic Adaptation Swim Speed removes Underwater Combat melee Disadvantage (p. 107) |
| `animal-messenger` | Animal Messenger | 2 | 108 | `told` | **`implement`** | 1.1 (2.3) | Tiny Beast CHA save; dispatches 25-word message over 24 hr / 25–50 miles (p. 108) |
| `arcane-eye` | Arcane Eye | 4 | 110 | `told` | **`implement`** | 1.2 (2.3) | Invisible invulnerable sensor token with 30-ft move + 30-ft Darkvision via castAgain (p. 110) |
| `arcane-lock` | Arcane Lock | 2 | 110 | `told` | **`implement`** | 1.1, 1.2 (2.2) | SRD 5.2.1: cannot be unlocked nonmagically (no +10 DC); designated openers + password within 5 ft for 1 min (p. 110) |
| `arcanists-magic-aura` | Arcanist’s Magic Aura | 2 | 110 | `told` | **`implement`** | 1.1, 1.2 (2.2) | 24-hr Mask (creature type) or False Aura (school/nonmagical) read by detection spells (p. 110) |
| `astral-projection` | Astral Projection | 9 | 111 | `told` | **`implement`** | 2.3 | Projects up to 9 willing creatures to Astral Plane; physical bodies Unconscious/suspended (p. 111) |
| `augury` | Augury | 2 | 111 | `told` | **`narrative-only`** | — | GM selects Weal/Woe/Weal & Woe/Indifference omen from narrative foresight (p. 111) |
| `awaken` | Awaken | 5 | 111 | `told` | **`implement`** | 1.1 (2.3) | 8-hr cast on Beast/Plant with INT ≤ 3: sets INT 10, grants language, Charmed 30 days (p. 111) |
| `clairvoyance` | Clairvoyance | 3 | 115 | `told` | **`implement`** | 1.2 (2.3) | 10-min Invisible seeing/hearing sensor token within 1 mile, switchable via action (p. 115) |
| `clone` | Clone | 8 | 115 | `told` | **`implement`** | 1.1, 1.2 (2.3) | Registers clone vessel maturing in 120 days; intercepts death to transfer soul (p. 115) |
| `commune` | Commune | 5 | 116 | `told` | **`narrative-only`** | — | Deity/proxy answers up to 3 open-ended yes/no narrative questions (p. 116) |
| `commune-with-nature` | Commune with Nature | 5 | 116 | `told` | **`narrative-only`** | — | GM reveals 3 regional facts across 3 miles of wilderness/caves (p. 116) |
| `comprehend-languages` | Comprehend Languages | 1 | 117 | `told` | **`implement`** | 1.1 (2.3) | 1-hr comprehension of all spoken/signed/touched written languages (p. 117) |
| `contact-other-plane` | Contact Other Plane | 5 | 119 | `partly` | **`implement`** | 2.1 | DC 15 INT save (6d6 Psychic + Incapacitated until Long Rest on fail) + 5 structured yes/no/one-word question slots (p. 119) |
| `contingency` | Contingency | 6 | 119 | `told` | **`implement`** | 1.1 (2.3) | Stores L5-or-lower self-targeted spell + trigger for 10 days; auto-fires on trigger (p. 119) |
| `continual-flame` | Continual Flame | 2 | 119 | `run` | **`fix-run`** | 1.2, 1.4 | Add object-targeted flame + opaque covering/uncovering (p. 119) |
| `control-weather` | Control Weather | 8 | 120 | `told` | **`downtime-only`** | — | 5-mile regional weather shifts in 1d4×10-min stages over 8 hours (p. 120) |
| `create-food-and-water` | Create Food and Water | 3 | 120 | `told` | **`implement`** | 1.2 (2.3) | Creates 45 lb food + 30 gal water (feeds 15 Humanoids/5 Steeds, clears Dehydration/Malnutrition, p. 120) |
| `create-or-destroy-water` | Create or Destroy Water | 1 | 121 | `told` | **`implement`** | 2.2 | Create 10 gal / 30-ft rain (douses open flames, wets surfaces) or destroy water/fog in 30-ft Cube (p. 121) |
| `creation` | Creation | 5 | 121 | `told` | **`narrative-only`** | — | Free-form Shadowfell sculpting of arbitrary vegetable/mineral mundane objects (p. 121) |
| `darkness` | Darkness | 2 | 122 | `run` | **`fix-run`** | 1.2, 1.4 | Add object-targeted casting + opaque covering/uncovering to block Darkness (p. 122) |
| `daylight` | Daylight | 3 | 122 | `run` | **`fix-run`** | 1.2, 1.4 | Add object-targeted casting + opaque covering/uncovering (p. 122) |
| `demiplane` | Demiplane | 8 | 122 | `told` | **`implement`** | 1.1, 1.2 (2.3) | 1-hr shadowy Medium door to 30×30×30-ft extradimensional room (p. 122) |
| `detect-evil-and-good` | Detect Evil and Good | 1 | 123 | `told` | **`implement`** | 2.2 | Scans Aberration/Celestial/Elemental/Fey/Fiend/Undead + Hallow within 30 ft (p. 123) |
| `detect-magic` | Detect Magic | 1 | 123 | `told` | **`implement`** | 1.2 (2.2) | Scans magic items, active spells/areas, magical hazards within 30 ft + schools (p. 123) |
| `detect-poison-and-disease` | Detect Poison and Disease | 1 | 123 | `told` | **`implement`** | 2.2 | Scans poisons, venomous creatures, and magical contagions within 30 ft (p. 123) |
| `detect-thoughts` | Detect Thoughts | 2 | 123 | `told` | **`implement`** | 2.2 | Surface thoughts + Deep Probe WIS save (30 ft); target aware on probe (p. 123) |
| `disguise-self` | Disguise Self | 1 | 124 | `told` | **`implement`** | 1.1 (2.3) | 1-hr illusion; Study Investigation check vs spell save DC reveals (p. 124) |
| `divination` | Divination | 4 | 125 | `told` | **`narrative-only`** | — | GM delivers truthful narrative omen/rhyme about an event within 7 days (p. 125) |
| `dream` | Dream | 5 | 126 | `partly` | **`implement`** | 2.1 | Dream messenger trance state (Incapacitated, Speed 0), nightmare WIS save (3d6 Psychic + blocks Long Rest benefits, p. 126) |
| `druidcraft` | Druidcraft | 0 | 126 | `told` | **`narrative-only`** | — | Minor harmless nature sensory cantrip (weather puff, blossom, candle flame, p. 126) |
| `elementalism` | Elementalism | 0 | 127 | `told` | **`narrative-only`** | — | Minor harmless elemental sensory cantrip (breeze, dust, mist, sparks, p. 127) |
| `enlarge-reduce` | Enlarge/Reduce | 2 | 127 | `run` | **`fix-run`** | 1.3 | Integrate size shift with Carrying Capacity multiplier (Large ×2, Small/Tiny ×0.5, p. 127) |
| `fabricate` | Fabricate | 4 | 129 | `told` | **`downtime-only`** | — | 10-min downtime crafting converting raw materials into arbitrary mundane goods (p. 129) |
| `find-steed` | Find Steed | 2 | 130 | `run` | **`fix-run`** | 1.6 | Integrate summoned Otherworldly Steed with Mounted Combat rules (p. 130) |
| `find-the-path` | Find the Path | 6 | 131 | `told` | **`narrative-only`** | — | 24-hour narrative route sense toward a familiar fixed location (p. 131) |
| `find-traps` | Find Traps | 2 | 131 | `told` | **`implement`** | 1.2 (2.2) | Instant scan of traps/hazards within 120 ft LOS; reveals presence & general nature (p. 131) |
| `fire-shield` | Fire Shield | 4 | 132 | `run` | **`fix-run`** | 1.4 | Register held light aura (Bright 10 ft, Dim +10 ft) in sight.ts (p. 132) |
| `flame-blade` | Flame Blade | 2 | 132 | `run` | **`fix-run`** | 1.4 | Register held light aura (Bright 10 ft, Dim +10 ft) in sight.ts (p. 132) |
| `floating-disk` | Floating Disk | 1 | 133 | `told` | **`implement`** | 1.1, 1.2, 1.3 (2.3) | 1-hr force disk token carrying up to 500 lb, following within 20 ft (p. 133) |
| `freedom-of-movement` | Freedom of Movement | 4 | 134 | `run` | **`fix-run`** | 1.6 | Add Underwater Combat exemption (no penalties on movement or attacks underwater, p. 134) |
| `gate` | Gate | 9 | 135 | `told` | **`implement`** | 1.2 (2.3) | 1-min Conc 5–20-ft planar portal + optional named-creature summon (p. 135) |
| `glyph-of-warding` | Glyph of Warding | 3 | 136 | `partly` | **`implement`** | 1.2, 2.1 | Add Spell Glyph storage (up to slot level, single target/area, full duration) + floor/container object trigger alongside Explosive Rune (p. 136) |
| `guards-and-wards` | Guards and Wards | 6 | 137 | `told` | **`implement`** | 1.1, 1.2 (2.3) | 24-hr 2,500-sq-ft ward (fog corridors, Arcane-Locked doors, Webs, selectable secondary ward, p. 137) |
| `hallow` | Hallow | 5 | 138 | `partly` | **`implement`** | 1.2, 2.1 | Add creature-type exclusion (Aberration/Celestial/Elemental/Fey/Fiend/Undead) + all selectable secondary ward effects (Courage, Darkness, Daylight, Energy Protection, Energy Vulnerability, Everlasting Rest, Extradimensional Interference, Fear, Silence, Tongues, p. 138) |
| `hallucinatory-terrain` | Hallucinatory Terrain | 4 | 139 | `told` | **`implement`** | 1.1, 1.2 (2.3) | 24-hr 150-ft Cube terrain illusion; Study Investigation vs spell save DC (p. 139) |
| `identify` | Identify | 1 | 142 | `told` | **`implement`** | 1.2 (2.2) | Reveals full magic item properties/charges/attunement/curses or active spells on target (p. 142) |
| `illusory-script` | Illusory Script | 1 | 142 | `told` | **`implement`** | 1.1, 1.2 (2.3) | 10-day encrypted parchment object with designated readers; Truesight reveals (p. 142) |
| `instant-summons` | Instant Summons | 6 | 143 | `told` | **`implement`** | 1.2 (2.3) | Marks ≤10-lb object with sapphire; crushing sapphire summons object or reveals holder (p. 143) |
| `knock` | Knock | 2 | 143 | `told` | **`implement`** | 1.1, 1.2 (2.2) | Unlocks tracked lock/door/container, suppresses Arcane Lock 10 min, emits 300-ft audible knock (p. 143) |
| `legend-lore` | Legend Lore | 5 | 144 | `told` | **`narrative-only`** | — | 10-min cast delivering GM-authored historical lore on famous people/places/objects (p. 144) |
| `light` | Light | 0 | 144 | `run` | **`fix-run`** | 1.2, 1.4 | Add object-targeted casting (carried/floor object) + opaque covering/uncovering (p. 144) |
| `locate-animals-or-plants` | Locate Animals or Plants | 2 | 144 | `told` | **`implement`** | 2.2 | Locates named Beast/Plant kind within 5 miles / active scene (p. 144) |
| `locate-creature` | Locate Creature | 4 | 145 | `told` | **`implement`** | 2.2 | Locates familiar creature within 1,000 ft; blocked by 10-ft running water / Nondetection (p. 145) |
| `locate-object` | Locate Object | 2 | 145 | `told` | **`implement`** | 1.2 (2.2) | Locates familiar object/item within 1,000 ft; blocked by lead / Nondetection (p. 145) |
| `mage-hand` | Mage Hand | 0 | 145 | `told` | **`implement`** | 1.2, 1.3 (2.3) | 1-min spectral hand token within 30 ft, 10-lb carry limit, no attacks/magic items (p. 145) |
| `magic-jar` | Magic Jar | 6 | 146 | `told` | **`implement`** | 1.2 (2.3) | Soul-vessel state, 100-ft possession CHA save, host swap + death check on jar destruction (p. 146) |
| `magic-mouth` | Magic Mouth | 2 | 146 | `told` | **`implement`** | 1.2 (2.3) | Implants triggered 25-word spoken message on non-worn world object (p. 146) |
| `magnificent-mansion` | Magnificent Mansion | 7 | 147 | `told` | **`implement`** | 1.1, 1.2 (2.3) | 24-hr extradimensional dwelling door, 100 unseen servants, food for 100, safe Long Rest shelter (p. 147) |
| `major-image` | Major Image | 3 | 147 | `told` | **`implement`** | 1.2 (2.3) | 20-ft Cube sensory illusion token (L6+ permanent); Study Investigation vs DC + physical interaction (p. 147) |
| `mass-suggestion` | Mass Suggestion | 6 | 148 | `partly` | **`implement`** | 1.1, 2.1 | Up to 12 targets, WIS save, Charmed + tracked suggestion directive, upcast duration (24h/10d/30d/366d), ends on damage from caster/allies (p. 148) |
| `mending` | Mending | 0 | 148 | `told` | **`narrative-only`** | — | 1-min cast repairing a single mundane break/tear ≤ 1 ft; restores no HP (p. 148) |
| `message` | Message | 0 | 148 | `told` | **`narrative-only`** | — | Whispered private two-way communication within 120 ft (p. 148) |
| `minor-illusion` | Minor Illusion | 0 | 149 | `told` | **`implement`** | 1.2 (2.3) | 1-min sound or 5-ft Cube object illusion token; Study Investigation vs DC + physical interaction (p. 149) |
| `mirage-arcane` | Mirage Arcane | 7 | 149 | `told` | **`implement`** | 1.1, 1.2 (2.3) | 10-day 1-mile tactile terrain illusion; Truesight sees true terrain (p. 149) |
| `modify-memory` | Modify Memory | 5 | 150 | `partly` | **`implement`** | 1.1, 2.1 | WIS save (Advantage if fighting), Charmed + Incapacitated, tracked memory-edit span scaling by slot level (24h/7d/30d/1yr/anytime), cleared by Remove Curse/Greater Restoration (p. 150) |
| `move-earth` | Move Earth | 6 | 151 | `told` | **`implement`** | 1.2 (2.3) | 2-hr Conc reshaping 40-ft earth/sand/clay terrain every 10 min (p. 151) |
| `passwall` | Passwall | 5 | 151 | `told` | **`implement`** | 1.1, 1.2 (2.3) | 1-hr 5×8×20-ft passage through wood/plaster/stone wall (p. 151) |
| `phantom-steed` | Phantom Steed | 3 | 152 | `run` | **`fix-run`** | 1.6 | Integrate Phantom Steed with Mounted Combat & 1-minute fade on damage (p. 152) |
| `planar-ally` | Planar Ally | 6 | 152 | `told` | **`narrative-only`** | — | 10-min cast where GM selects extraplanar entity and negotiates bespoke price/service (p. 152) |
| `planar-binding` | Planar Binding | 5 | 152 | `told` | **`implement`** | 1.1 (2.3) | 1-hr cast, CHA save on Celestial/Elemental/Fey/Fiend; binds 24h / upcast 10d/30d/180d/366d (p. 152) |
| `plane-shift` | Plane Shift | 7 | 153 | `told` | **`implement`** | 2.3 | SRD 5.2.1: willing creatures ONLY (caster + up to 8 willing linking hands; no offensive banishment, p. 153) |
| `prestidigitation` | Prestidigitation | 0 | 154 | `told` | **`narrative-only`** | — | Minor harmless arcane sensory cantrip (clean/soil, flavor, tiny trinket, p. 154) |
| `private-sanctum` | Private Sanctum | 4 | 156 | `told` | **`implement`** | 1.1, 1.2 (2.3) | 24-hr 5–100-ft warded Cube blocking sound, vision, divination, teleportation, planar travel (p. 156) |
| `produce-flame` | Produce Flame | 0 | 156 | `run` | **`fix-run`** | 1.4 | Register held light aura (Bright 20 ft, Dim +20 ft) in sight.ts (p. 156) |
| `programmed-illusion` | Programmed Illusion | 6 | 156 | `told` | **`implement`** | 1.2 (2.3) | Triggered 30-ft Cube illusion ward (5 min active, 10 min cooldown); Study Investigation vs DC (p. 156) |
| `project-image` | Project Image | 7 | 156 | `told` | **`implement`** | 1.2 (2.3) | 24-hr Conc illusory copy within 500 miles; vanishes on any damage; Study Investigation vs DC (p. 156) |
| `purify-food-and-drink` | Purify Food and Drink | 1 | 157 | `told` | **`implement`** | 1.2 (2.2) | Removes poison and rot from nonmagical food/drink in 5-ft Sphere (p. 157) |
| `rope-trick` | Rope Trick | 2 | 159 | `told` | **`implement`** | 1.1, 1.2 (2.3) | 1-hr extradimensional space holding up to 8 Medium creatures; blocks attacks/spells across boundary (p. 159) |
| `scrying` | Scrying | 5 | 160 | `told` | **`implement`** | 1.2 (2.2) | 10-min Conc; WIS save with SRD 5.2.1 familiarity & connection modifiers; creates Invisible sensor (p. 160) |
| `secret-chest` | Secret Chest | 4 | 160 | `told` | **`implement`** | 1.1, 1.2 (2.3) | Hides chest on Ethereal Plane; Magic action recall/return; 60-day cumulative 5% loss check (p. 160) |
| `see-invisibility` | See Invisibility | 2 | 160 | `run` | **`fix-run`** | 1.4 | Add Ethereal Plane sight clause (`canSeeEthereal` against Blink/Etherealness, p. 160) |
| `seeming` | Seeming | 5 | 160 | `told` | **`implement`** | 1.1 (2.3) | 8-hr multi-target disguise illusion; unwilling CHA save; Study Investigation vs DC (p. 160) |
| `sending` | Sending | 3 | 161 | `told` | **`implement`** | 2.3 | 25-word telepathic message + reply; 5% failure roll across planes (p. 161) |
| `silent-image` | Silent Image | 1 | 162 | `told` | **`implement`** | 1.2 (2.3) | 10-min Conc 15-ft Cube moving visual illusion token; Study Investigation vs DC + physical reveal (p. 162) |
| `simulacrum` | Simulacrum | 7 | 162 | `told` | **`implement`** | 2.3 | 12-hr cast creating half-HP Beast/Humanoid copy (no slot recovery, replaces prior simulacrum, p. 162) |
| `speak-with-animals` | Speak with Animals | 1 | 164 | `told` | **`implement`** | 1.1 (2.2) | 10-min Beast comprehension & Influence checks enabled (p. 164) |
| `speak-with-dead` | Speak with Dead | 3 | 164 | `told` | **`implement`** | 1.1 (2.2) | 10-min cast on corpse with mouth; 5-question counter + 10-day corpse cooldown (p. 164) |
| `speak-with-plants` | Speak with Plants | 3 | 164 | `told` | **`implement`** | 1.1, 1.2 (2.2) | 10-min 30-ft Emanation clearing/creating plant Difficult Terrain + plant communication (p. 164) |
| `stone-shape` | Stone Shape | 4 | 165 | `told` | **`implement`** | 1.2 (2.3) | Reshapes Medium/5-ft stone object, door, or passage (p. 165) |
| `suggestion` | Suggestion | 2 | 166 | `partly` | **`implement`** | 1.1, 2.1 | WIS save, Charmed + tracked suggestion directive (≤25 words, non-harmful), 8-hour Conc duration, ends on damage from caster/allies (p. 166) |
| `sunbeam` | Sunbeam | 6 | 166 | `run` | **`fix-run`** | 1.4 | Register held sunlight aura (Bright 30 ft sunlight, Dim +30 ft) in sight.ts (p. 166) |
| `telepathic-bond` | Telepathic Bond | 5 | 168 | `told` | **`implement`** | 1.1 (2.3) | 1-hr telepathic link among up to 8 willing creatures (p. 168) |
| `teleport` | Teleport | 7 | 168 | `told` | **`implement`** | 2.3 | SRD 5.2.1 familiarity table (Permanent Circle / Associated Object / Very Familiar / Seen Casually / Viewed Once / False Destination) + 3d10 Force mishap (p. 168) |
| `teleportation-circle` | Teleportation Circle | 5 | 168 | `told` | **`implement`** | 1.2 (2.3) | 1-min cast opening 1-round 5-ft portal to known permanent sigil circle (p. 168) |
| `thaumaturgy` | Thaumaturgy | 0 | 169 | `told` | **`narrative-only`** | — | Minor harmless divine sensory cantrip (booming voice, tremors, unlocked doors, p. 169) |
| `tongues` | Tongues | 3 | 169 | `told` | **`implement`** | 1.1 (2.3) | 1-hr universal spoken/signed comprehension and speech (p. 169) |
| `transport-via-plants` | Transport via Plants | 6 | 170 | `told` | **`implement`** | 1.2 (2.3) | 1-round two-way portal linking two Large+ inanimate plants on same plane (p. 170) |
| `tree-stride` | Tree Stride | 5 | 170 | `told` | **`implement`** | 2.3 | 1-min Conc; once per turn spend 5 ft movement to teleport up to 500 ft between same-kind living trees (p. 170) |
| `true-polymorph` | True Polymorph | 9 | 170 | `partly` | **`implement`** | 1.1, 1.2, 2.1 | Add Creature→Object & Object→Creature (CR ≤ 9) modes + 1-hour Concentration permanent-until-dispelled state (p. 170) |
| `unseen-servant` | Unseen Servant | 1 | 171 | `told` | **`implement`** | 1.1, 1.2 (2.3) | 1-hr Invisible Medium force token (AC 10, HP 1, STR 2) within 60 ft, Bonus Action command (p. 171) |
| `water-breathing` | Water Breathing | 3 | 173 | `run` | **`fix-run`** | 1.1, 1.6 | Track 24-hour duration via elapsed time engine (p. 173) |
| `wish` | Wish | 9 | 175 | `told` | **`implement`** | 1.1 (2.3) | Duplicates any SRD spell ≤ L8 free of slots/materials, or Stress mode (1d10 Necrotic/level per cast, STR 3 for 2d4 days, 33% permanent loss, p. 175) |
| `word-of-recall` | Word of Recall | 6 | 175 | `told` | **`implement`** | 2.3 | Instant teleport of caster + up to 5 willing creatures within 5 ft to designated sanctuary (p. 175) |

### 3B. Verified Complete `run` Spells (234 entries)

| Spell ID | Name | Lvl | p. | Disposition |
|---|---|---:|---:|---|
| `acid-arrow` | Acid Arrow | 2 | 107 | `run` |
| `acid-splash` | Acid Splash | 0 | 107 | `run` |
| `aid` | Aid | 2 | 107 | `run` |
| `animal-friendship` | Animal Friendship | 1 | 107 | `run` |
| `animal-shapes` | Animal Shapes | 8 | 108 | `run` |
| `animate-dead` | Animate Dead | 3 | 108 | `run` |
| `animate-objects` | Animate Objects | 5 | 108 | `run` |
| `antilife-shell` | Antilife Shell | 5 | 109 | `run` |
| `antimagic-field` | Antimagic Field | 8 | 109 | `run` |
| `antipathy-sympathy` | Antipathy/Sympathy | 8 | 109 | `run` |
| `arcane-hand` | Arcane Hand | 5 | 110 | `run` |
| `arcane-sword` | Arcane Sword | 7 | 110 | `run` |
| `aura-of-life` | Aura of Life | 4 | 111 | `run` |
| `bane` | Bane | 1 | 112 | `run` |
| `banishment` | Banishment | 4 | 112 | `run` |
| `barkskin` | Barkskin | 2 | 112 | `run` |
| `beacon-of-hope` | Beacon of Hope | 3 | 112 | `run` |
| `befuddlement` | Befuddlement | 8 | 112 | `run` |
| `bestow-curse` | Bestow Curse | 3 | 112 | `run` |
| `black-tentacles` | Black Tentacles | 4 | 113 | `run` |
| `blade-barrier` | Blade Barrier | 6 | 113 | `run` |
| `bless` | Bless | 1 | 113 | `run` |
| `blight` | Blight | 4 | 113 | `run` |
| `blindness-deafness` | Blindness/Deafness | 2 | 113 | `run` |
| `blink` | Blink | 3 | 113 | `run` |
| `blur` | Blur | 2 | 114 | `run` |
| `burning-hands` | Burning Hands | 1 | 114 | `run` |
| `call-lightning` | Call Lightning | 3 | 114 | `run` |
| `calm-emotions` | Calm Emotions | 2 | 114 | `run` |
| `chain-lightning` | Chain Lightning | 6 | 114 | `run` |
| `charm-monster` | Charm Monster | 4 | 114 | `run` |
| `charm-person` | Charm Person | 1 | 115 | `run` |
| `chill-touch` | Chill Touch | 0 | 115 | `run` |
| `chromatic-orb` | Chromatic Orb | 1 | 115 | `run` |
| `circle-of-death` | Circle of Death | 6 | 115 | `run` |
| `cloudkill` | Cloudkill | 5 | 116 | `run` |
| `color-spray` | Color Spray | 1 | 116 | `run` |
| `command` | Command | 1 | 116 | `run` |
| `compulsion` | Compulsion | 4 | 117 | `run` |
| `cone-of-cold` | Cone of Cold | 5 | 117 | `run` |
| `confusion` | Confusion | 4 | 117 | `run` |
| `conjure-animals` | Conjure Animals | 3 | 117 | `run` |
| `conjure-celestial` | Conjure Celestial | 7 | 118 | `run` |
| `conjure-elemental` | Conjure Elemental | 5 | 118 | `run` |
| `conjure-fey` | Conjure Fey | 6 | 118 | `run` |
| `conjure-minor-elementals` | Conjure Minor Elementals | 4 | 118 | `run` |
| `conjure-woodland-beings` | Conjure Woodland Beings | 4 | 118 | `run` |
| `contagion` | Contagion | 5 | 119 | `run` |
| `control-water` | Control Water | 4 | 119 | `run` |
| `counterspell` | Counterspell | 3 | 120 | `run` |
| `create-undead` | Create Undead | 6 | 121 | `run` |
| `cure-wounds` | Cure Wounds | 1 | 121 | `run` |
| `dancing-lights` | Dancing Lights | 0 | 121 | `run` |
| `darkvision` | Darkvision | 2 | 122 | `run` |
| `death-ward` | Death Ward | 4 | 122 | `run` |
| `delayed-blast-fireball` | Delayed Blast Fireball | 7 | 122 | `run` |
| `dimension-door` | Dimension Door | 4 | 123 | `run` |
| `disintegrate` | Disintegrate | 6 | 124 | `run` |
| `dispel-evil-and-good` | Dispel Evil and Good | 5 | 124 | `run` |
| `dispel-magic` | Dispel Magic | 3 | 124 | `run` |
| `dissonant-whispers` | Dissonant Whispers | 1 | 124 | `run` |
| `divine-favor` | Divine Favor | 1 | 125 | `run` |
| `divine-smite` | Divine Smite | 1 | 125 | `run` |
| `divine-word` | Divine Word | 7 | 125 | `run` |
| `dominate-beast` | Dominate Beast | 4 | 125 | `run` |
| `dominate-monster` | Dominate Monster | 8 | 125 | `run` |
| `dominate-person` | Dominate Person | 5 | 126 | `run` |
| `dragons-breath` | Dragon’s Breath | 2 | 126 | `run` |
| `earthquake` | Earthquake | 8 | 127 | `run` |
| `eldritch-blast` | Eldritch Blast | 0 | 127 | `run` |
| `enhance-ability` | Enhance Ability | 2 | 127 | `run` |
| `ensnaring-strike` | Ensnaring Strike | 1 | 128 | `run` |
| `entangle` | Entangle | 1 | 128 | `run` |
| `enthrall` | Enthrall | 2 | 128 | `run` |
| `etherealness` | Etherealness | 7 | 128 | `run` |
| `expeditious-retreat` | Expeditious Retreat | 1 | 129 | `run` |
| `eyebite` | Eyebite | 6 | 129 | `run` |
| `faerie-fire` | Faerie Fire | 1 | 129 | `run` |
| `faithful-hound` | Faithful Hound | 4 | 129 | `run` |
| `false-life` | False Life | 1 | 129 | `run` |
| `fear` | Fear | 3 | 130 | `run` |
| `feather-fall` | Feather Fall | 1 | 130 | `run` |
| `find-familiar` | Find Familiar | 1 | 130 | `run` |
| `finger-of-death` | Finger of Death | 7 | 131 | `run` |
| `fire-bolt` | Fire Bolt | 0 | 132 | `run` |
| `fire-storm` | Fire Storm | 7 | 132 | `run` |
| `fireball` | Fireball | 3 | 131 | `run` |
| `flame-strike` | Flame Strike | 5 | 132 | `run` |
| `flaming-sphere` | Flaming Sphere | 2 | 132 | `run` |
| `flesh-to-stone` | Flesh to Stone | 6 | 133 | `run` |
| `fly` | Fly | 3 | 133 | `run` |
| `fog-cloud` | Fog Cloud | 1 | 133 | `run` |
| `forbiddance` | Forbiddance | 6 | 133 | `run` |
| `forcecage` | Forcecage | 7 | 134 | `run` |
| `foresight` | Foresight | 9 | 134 | `run` |
| `freezing-sphere` | Freezing Sphere | 6 | 134 | `run` |
| `gaseous-form` | Gaseous Form | 3 | 134 | `run` |
| `geas` | Geas | 5 | 135 | `run` |
| `gentle-repose` | Gentle Repose | 2 | 135 | `run` |
| `giant-insect` | Giant Insect | 4 | 135 | `run` |
| `glibness` | Glibness | 8 | 136 | `run` |
| `globe-of-invulnerability` | Globe of Invulnerability | 6 | 136 | `run` |
| `goodberry` | Goodberry | 1 | 137 | `run` |
| `grease` | Grease | 1 | 137 | `run` |
| `greater-invisibility` | Greater Invisibility | 4 | 137 | `run` |
| `greater-restoration` | Greater Restoration | 5 | 137 | `run` |
| `guardian-of-faith` | Guardian of Faith | 4 | 137 | `run` |
| `guidance` | Guidance | 0 | 138 | `run` |
| `guiding-bolt` | Guiding Bolt | 1 | 138 | `run` |
| `gust-of-wind` | Gust of Wind | 2 | 138 | `run` |
| `harm` | Harm | 6 | 139 | `run` |
| `haste` | Haste | 3 | 139 | `run` |
| `heal` | Heal | 6 | 139 | `run` |
| `healing-word` | Healing Word | 1 | 139 | `run` |
| `heat-metal` | Heat Metal | 2 | 139 | `run` |
| `hellish-rebuke` | Hellish Rebuke | 1 | 140 | `run` |
| `heroes-feast` | Heroes’ Feast | 6 | 140 | `run` |
| `heroism` | Heroism | 1 | 140 | `run` |
| `hex` | Hex | 1 | 140 | `run` |
| `hideous-laughter` | Hideous Laughter | 1 | 140 | `run` |
| `hold-monster` | Hold Monster | 5 | 140 | `run` |
| `hold-person` | Hold Person | 2 | 141 | `run` |
| `holy-aura` | Holy Aura | 8 | 141 | `run` |
| `hunters-mark` | Hunter’s Mark | 1 | 141 | `run` |
| `hypnotic-pattern` | Hypnotic Pattern | 3 | 141 | `run` |
| `ice-knife` | Ice Knife | 1 | 141 | `run` |
| `ice-storm` | Ice Storm | 4 | 141 | `run` |
| `imprisonment` | Imprisonment | 9 | 142 | `run` |
| `incendiary-cloud` | Incendiary Cloud | 8 | 142 | `run` |
| `inflict-wounds` | Inflict Wounds | 1 | 143 | `run` |
| `insect-plague` | Insect Plague | 5 | 143 | `run` |
| `invisibility` | Invisibility | 2 | 143 | `run` |
| `irresistible-dance` | Irresistible Dance | 6 | 143 | `run` |
| `jump` | Jump | 1 | 143 | `run` |
| `lesser-restoration` | Lesser Restoration | 2 | 144 | `run` |
| `levitate` | Levitate | 2 | 144 | `run` |
| `lightning-bolt` | Lightning Bolt | 3 | 144 | `run` |
| `longstrider` | Longstrider | 1 | 145 | `run` |
| `mage-armor` | Mage Armor | 1 | 145 | `run` |
| `magic-circle` | Magic Circle | 3 | 145 | `run` |
| `magic-missile` | Magic Missile | 1 | 146 | `run` |
| `magic-weapon` | Magic Weapon | 2 | 146 | `run` |
| `mass-cure-wounds` | Mass Cure Wounds | 5 | 147 | `run` |
| `mass-heal` | Mass Heal | 9 | 147 | `run` |
| `mass-healing-word` | Mass Healing Word | 3 | 148 | `run` |
| `maze` | Maze | 8 | 148 | `run` |
| `meld-into-stone` | Meld into Stone | 3 | 148 | `run` |
| `meteor-swarm` | Meteor Swarm | 9 | 149 | `run` |
| `mind-blank` | Mind Blank | 8 | 149 | `run` |
| `mind-spike` | Mind Spike | 2 | 149 | `run` |
| `mirror-image` | Mirror Image | 2 | 150 | `run` |
| `mislead` | Mislead | 5 | 150 | `run` |
| `misty-step` | Misty Step | 2 | 150 | `run` |
| `moonbeam` | Moonbeam | 2 | 150 | `run` |
| `nondetection` | Nondetection | 3 | 151 | `run` |
| `pass-without-trace` | Pass without Trace | 2 | 151 | `run` |
| `phantasmal-force` | Phantasmal Force | 2 | 151 | `run` |
| `phantasmal-killer` | Phantasmal Killer | 4 | 152 | `run` |
| `plant-growth` | Plant Growth | 3 | 153 | `run` |
| `poison-spray` | Poison Spray | 0 | 153 | `run` |
| `polymorph` | Polymorph | 4 | 153 | `run` |
| `power-word-heal` | Power Word Heal | 9 | 154 | `run` |
| `power-word-kill` | Power Word Kill | 9 | 154 | `run` |
| `power-word-stun` | Power Word Stun | 8 | 154 | `run` |
| `prayer-of-healing` | Prayer of Healing | 2 | 154 | `run` |
| `prismatic-spray` | Prismatic Spray | 7 | 154 | `run` |
| `prismatic-wall` | Prismatic Wall | 9 | 155 | `run` |
| `protection-from-energy` | Protection from Energy | 3 | 157 | `run` |
| `protection-from-evil-and-good` | Protection from Evil and Good | 1 | 157 | `run` |
| `protection-from-poison` | Protection from Poison | 2 | 157 | `run` |
| `raise-dead` | Raise Dead | 5 | 157 | `run` |
| `ray-of-enfeeblement` | Ray of Enfeeblement | 2 | 157 | `run` |
| `ray-of-frost` | Ray of Frost | 0 | 157 | `run` |
| `ray-of-sickness` | Ray of Sickness | 1 | 158 | `run` |
| `regenerate` | Regenerate | 7 | 158 | `run` |
| `reincarnate` | Reincarnate | 5 | 158 | `run` |
| `remove-curse` | Remove Curse | 3 | 158 | `run` |
| `resilient-sphere` | Resilient Sphere | 4 | 158 | `run` |
| `resistance` | Resistance | 0 | 158 | `run` |
| `resurrection` | Resurrection | 7 | 158 | `run` |
| `reverse-gravity` | Reverse Gravity | 7 | 159 | `run` |
| `revivify` | Revivify | 3 | 159 | `run` |
| `sacred-flame` | Sacred Flame | 0 | 159 | `run` |
| `sanctuary` | Sanctuary | 1 | 159 | `run` |
| `scorching-ray` | Scorching Ray | 2 | 159 | `run` |
| `searing-smite` | Searing Smite | 1 | 160 | `run` |
| `sequester` | Sequester | 7 | 161 | `run` |
| `shapechange` | Shapechange | 9 | 161 | `run` |
| `shatter` | Shatter | 2 | 161 | `run` |
| `shield` | Shield | 1 | 161 | `run` |
| `shield-of-faith` | Shield of Faith | 1 | 162 | `run` |
| `shillelagh` | Shillelagh | 0 | 162 | `run` |
| `shining-smite` | Shining Smite | 2 | 162 | `run` |
| `shocking-grasp` | Shocking Grasp | 0 | 162 | `run` |
| `silence` | Silence | 2 | 162 | `run` |
| `sleep` | Sleep | 1 | 163 | `run` |
| `sleet-storm` | Sleet Storm | 3 | 163 | `run` |
| `slow` | Slow | 3 | 163 | `run` |
| `sorcerous-burst` | Sorcerous Burst | 0 | 163 | `run` |
| `spare-the-dying` | Spare the Dying | 0 | 163 | `run` |
| `spider-climb` | Spider Climb | 2 | 164 | `run` |
| `spike-growth` | Spike Growth | 2 | 164 | `run` |
| `spirit-guardians` | Spirit Guardians | 3 | 164 | `run` |
| `spiritual-weapon` | Spiritual Weapon | 2 | 165 | `run` |
| `starry-wisp` | Starry Wisp | 0 | 165 | `run` |
| `stinking-cloud` | Stinking Cloud | 3 | 165 | `run` |
| `stoneskin` | Stoneskin | 4 | 165 | `run` |
| `storm-of-vengeance` | Storm of Vengeance | 9 | 165 | `run` |
| `summon-dragon` | Summon Dragon | 5 | 166 | `run` |
| `sunburst` | Sunburst | 8 | 167 | `run` |
| `symbol` | Symbol | 7 | 167 | `run` |
| `telekinesis` | Telekinesis | 5 | 167 | `run` |
| `thunderwave` | Thunderwave | 1 | 169 | `run` |
| `time-stop` | Time Stop | 9 | 169 | `run` |
| `tiny-hut` | Tiny Hut | 3 | 169 | `run` |
| `true-resurrection` | True Resurrection | 9 | 170 | `run` |
| `true-seeing` | True Seeing | 6 | 171 | `run` |
| `true-strike` | True Strike | 0 | 171 | `run` |
| `tsunami` | Tsunami | 8 | 171 | `run` |
| `vampiric-touch` | Vampiric Touch | 3 | 171 | `run` |
| `vicious-mockery` | Vicious Mockery | 0 | 171 | `run` |
| `vitriolic-sphere` | Vitriolic Sphere | 4 | 172 | `run` |
| `wall-of-fire` | Wall of Fire | 4 | 172 | `run` |
| `wall-of-force` | Wall of Force | 5 | 172 | `run` |
| `wall-of-ice` | Wall of Ice | 6 | 172 | `run` |
| `wall-of-stone` | Wall of Stone | 5 | 173 | `run` |
| `wall-of-thorns` | Wall of Thorns | 6 | 173 | `run` |
| `warding-bond` | Warding Bond | 2 | 173 | `run` |
| `water-walk` | Water Walk | 3 | 173 | `run` |
| `web` | Web | 2 | 174 | `run` |
| `weird` | Weird | 9 | 174 | `run` |
| `wind-walk` | Wind Walk | 6 | 174 | `run` |
| `wind-wall` | Wind Wall | 3 | 174 | `run` |
| `zone-of-truth` | Zone of Truth | 2 | 175 | `run` |

---

## 4. Complete 258-Magic-Item Disposition Audit (258 / 258)

- **Verified Complete (`run`):** 219
- **Existing `run` With Missing Integration (`fix-run` → Phase 2.4):** 7
- **Queued Implementation (`implement` → 12 `partly run` + 20 `told` in Phase 2.4):** 32
- **Total Accounted For:** **258 / 258** (Zero unexamined leftovers)
- **Post-Phase 2 Target:** **258 / 258 `run` (100.0%)**, **0 `partly run`**, **0 `told`**.

### 4A. Actionable Magic Items (`fix-run` & `implement` — 39 entries)

| Item ID | Name | Rarity | p. | Current | Disposition | Phase / Deps | SRD 5.2.1 Audit Notes |
|---|---|---|---:|---|---|---|---|
| `apparatus-of-the-crab` | Apparatus of the Crab | legendary | 210 | `told` | **`implement`** | 1.2, 1.6, 2.4 | AC 20 HP 200 vehicle, 10 levers, 30-ft walk/swim, 2 claw attacks (+8, 2d6 + Grapple DC 15), 30-ft light, 10-hr air (p. 210) |
| `bag-of-holding` | Bag of Holding | uncommon | 212 | `told` | **`implement`** | 1.2, 1.3, 2.4 | Extradimensional container 500 lb / 64 cu ft, fixed 5-lb carried weight, astral rift on nested planar bag (p. 212) |
| `candle-of-invocation` | Candle of Invocation | very-rare | 214 | `run` | **`fix-run`** | 1.1, 1.4 | Integrate 30-ft Bright (+30-ft Dim) aura into sight.ts + 4-hr burn tracking (p. 214) |
| `chime-of-opening` | Chime of Opening | rare | 215 | `partly run` | **`implement`** | 2.2, 2.4 | 10 uses; casts Knock at 120 ft (300-ft chime, shatters on 10th use, p. 215) |
| `crystal-ball` | Crystal Ball | very-rare | 216 | `partly run` | **`implement`** | 2.2, 2.4 | Casts Scrying (DC 17) via full Scrying handler (p. 216) |
| `crystal-ball-of-mind-reading` | Crystal Ball of Mind Reading | legendary | 216 | `told` | **`implement`** | 2.2, 2.4 | Casts Scrying (DC 17) + Detect Thoughts (DC 17) via sensor (p. 216) |
| `crystal-ball-of-telepathy` | Crystal Ball of Telepathy | legendary | 216 | `told` | **`implement`** | 2.1, 2.2, 2.4 | Casts Scrying (DC 17) + Suggestion (DC 17) + 30-ft telepathy via sensor (p. 216) |
| `crystal-ball-of-true-seeing` | Crystal Ball of True Seeing | legendary | 216 | `partly run` | **`implement`** | 2.2, 2.4 | Casts Scrying (DC 17) + Truesight 120 ft centered on sensor (p. 216) |
| `cube-of-force` | Cube of Force | rare | 216 | `partly run` | **`implement`** | 2.3, 2.4 | SRD 5.2.1: 10 charges (1d6 dawn), casts 6 spells at DC 17 (Mage Armor 1, Shield 1, Tiny Hut 3, Private Sanctum 4, Resilient Sphere 4, Wall of Force 5, p. 216) |
| `deck-of-illusions` | Deck of Illusions | uncommon | 217 | `told` | **`implement`** | 1.2, 2.4 | 34-card SRD 5.2.1 creature illusion draw; Study DC 15 Investigation or physical reveal (p. 217) |
| `efficient-quiver` | Efficient Quiver | uncommon | 219 | `told` | **`implement`** | 1.2, 1.3, 2.4 | 3-compartment extradimensional quiver (60 ammo / 18 javelins / 6 bows), fixed 2-lb weight (p. 219) |
| `eversmoking-bottle` | Eversmoking Bottle | uncommon | 220 | `run` | **`fix-run`** | 1.4 | Integrate Heavily Obscured 60–120-ft smoke cloud into sight.ts / floor-areas.ts (p. 220) |
| `flame-tongue` | Flame Tongue | rare | 223 | `run` | **`fix-run`** | 1.4 | Integrate ablaze 40-ft Bright (+40-ft Dim) light aura into sight.ts (p. 223) |
| `folding-boat` | Folding Boat | rare | 223 | `told` | **`implement`** | 1.2, 2.4 | 3 command words: box (4 lb) / 10-ft boat / 24-ft ship deployed world object (p. 223) |
| `handy-haversack` | Handy Haversack | rare | 224 | `told` | **`implement`** | 1.2, 1.3, 2.4 | Extradimensional pack (2×200-lb side + 500-lb central), fixed 5-lb weight, astral rift (p. 224) |
| `hat-of-disguise` | Hat of Disguise | uncommon | 224 | `run` | **`fix-run`** | 2.3 | Bind to Disguise Self spell handler (Study Investigation DC, p. 225) |
| `helm-of-comprehending-languages` | Helm of Comprehending Languages | uncommon | 226 | `partly run` | **`implement`** | 2.3, 2.4 | Casts Comprehend Languages via full handler (p. 226) |
| `helm-of-telepathy` | Helm of Telepathy | uncommon | 226 | `partly run` | **`implement`** | 2.1, 2.2, 2.4 | 30-ft telepathy + Detect Thoughts (1/day) + Suggestion DC 13 (1/day, p. 226) |
| `helm-of-teleportation` | Helm of Teleportation | rare | 226 | `partly run` | **`implement`** | 2.3, 2.4 | 3 charges (1d3 dawn), casts Teleport via SRD 5.2.1 familiarity table (p. 226) |
| `immovable-rod` | Immovable Rod | uncommon | 227 | `told` | **`implement`** | 1.2, 2.4 | Utilize button fixes in space; holds 8,000 lb; DC 30 Athletics moves 10 ft (p. 227) |
| `instant-fortress` | Instant Fortress | rare | 227 | `told` | **`implement`** | 1.2, 1.5, 2.4 | SRD 5.2.1: 20×20×30-ft 2-floor adamantine tower, pushes creatures & unworn objects clear with ZERO damage; AC 20 HP 100; command door immune to Knock; Wish repairs (p. 227) |
| `lantern-of-revealing` | Lantern of Revealing | uncommon | 228 | `run` | **`fix-run`** | 1.4 | Integrate 30-ft Bright (+30-ft Dim) light & Invisible reveal aura into sight.ts; 6-hr oil fuel (p. 228) |
| `luck-blade` | Luck Blade | legendary | 229 | `partly run` | **`implement`** | 2.3, 2.4 | +1 weapon/saves + Luck reroll (1/dawn) + Wish (1d3 charges, p. 229) |
| `manual-of-golems` | Manual of Golems | very-rare | 229 | `told` | **`implement`** | 1.1, 2.4 | 6d6 Psychic damage to unreadable reader (<2 L5 slots); 1d20 table (Clay/Flesh/Iron/Stone) + golem creation & summon (p. 229) |
| `marvelous-pigments` | Marvelous Pigments | very-rare | 230 | `told` | **`implement`** | 1.1, 1.2, 2.4 | 1d4 pots; 10-min Conc painting real objects/terrain in 20-ft Cube (≤25 GP each, ≤500 GP/pot, p. 230) |
| `medallion-of-thoughts` | Medallion of Thoughts | uncommon | 230 | `partly run` | **`implement`** | 2.2, 2.4 | 5 charges (1d4 dawn), casts Detect Thoughts (DC 13, p. 230) |
| `mysterious-deck` | Mysterious Deck | legendary | 231 | `told` | **`implement`** | 2.4 | 13/22-card SRD 5.2.1 Deck of Many Things mechanical draw table (p. 231) |
| `portable-hole` | Portable Hole | rare | 234 | `told` | **`implement`** | 1.2, 1.3, 2.4 | 6-ft-diameter 10-ft-deep extradimensional space, 0 lb weight, 10-min air, DC 10 STR escape, astral rift (p. 234) |
| `potion-of-longevity` | Potion of Longevity | very-rare | 236 | `told` | **`implement`** | 2.4 | Reduces physical age by 1d6+6 yr (min 13); 10% cumulative reversal chance (p. 236) |
| `ring-of-animal-influence` | Ring of Animal Influence | rare | 237 | `partly run` | **`implement`** | 2.2, 2.4 | 3 charges (1d3 dawn), casts Animal Friendship / Fear (Beasts) / Speak with Animals DC 13 (p. 237) |
| `ring-of-three-wishes` | Ring of Three Wishes | legendary | 239 | `partly run` | **`implement`** | 2.3, 2.4 | 3 charges, casts Wish; becomes nonmagical at 0 charges (p. 239) |
| `robe-of-useful-items` | Robe of Useful Items | uncommon | 240 | `told` | **`implement`** | 1.2, 2.4 | Standard + 4d4 random patches; Magic action detaches patch into object/creature/gold (p. 240) |
| `rope-of-climbing` | Rope of Climbing | uncommon | 242 | `told` | **`implement`** | 1.2, 2.4 | 60-ft animated rope (holds 3,000 lb, AC 20 HP 20, regains 1 HP/5 min, p. 242) |
| `sovereign-glue` | Sovereign Glue | legendary | 244 | `told` | **`implement`** | 1.2, 2.4 | 1d6+1 oz permanent adhesive bond (sets 1 min; broken only by Universal Solvent/Oil of Etherealness/Wish, p. 244) |
| `spell-scroll` | Spell Scroll | varies | 244 | `partly run` | **`implement`** | 2.4 | SRD 5.2.1 scroll DC/attack table, higher-level DC 10+level cast check, + Wizard copy-to-spellbook DC 10+level Arcana check (p. 244) |
| `sun-blade` | Sun Blade | rare | 248 | `run` | **`fix-run`** | 1.4 | Integrate 15-ft Bright sunlight (+15-ft Dim) aura into sight.ts (p. 247) |
| `universal-solvent` | Universal Solvent | legendary | 250 | `told` | **`implement`** | 1.2, 2.4 | 1d6+1 oz Utilize action dissolves Sovereign Glue or any adhesive (1 sq ft/oz, p. 250) |
| `wand-of-magic-detection` | Wand of Magic Detection | uncommon | 251 | `run` | **`fix-run`** | 2.2 | Bind to full Detect Magic scan handler (p. 251) |
| `well-of-many-worlds` | Well of Many Worlds | legendary | 253 | `told` | **`implement`** | 1.1, 1.2, 2.4 | Magic action unfolds 6-ft two-way planar portal to random plane; 1d8-hr cooldown after closing (p. 253) |

### 4B. Verified Complete `run` Magic Items (219 entries)

| Item ID | Name | Rarity | p. | Disposition |
|---|---|---|---:|---|
| `adamantine-armor` | Adamantine Armor | uncommon | 209 | `run` |
| `ammunition-1-2-or-3` | Ammunition, +1, +2, or +3 | varies | 209 | `run` |
| `ammunition-of-slaying` | Ammunition of Slaying | very-rare | 209 | `run` |
| `amulet-of-health` | Amulet of Health | rare | 209 | `run` |
| `amulet-of-proof-against-detection-and-location` | Amulet of Proof against Detection and Location | uncommon | 209 | `run` |
| `amulet-of-the-planes` | Amulet of the Planes | very-rare | 209 | `run` |
| `animated-shield` | Animated Shield | very-rare | 209 | `run` |
| `armor-1-2-or-3` | Armor, +1, +2, or +3 | varies | 210 | `run` |
| `armor-of-invulnerability` | Armor of Invulnerability | legendary | 210 | `run` |
| `armor-of-resistance` | Armor of Resistance | rare | 210 | `run` |
| `armor-of-vulnerability` | Armor of Vulnerability | rare | 211 | `run` |
| `arrow-catching-shield` | Arrow-Catching Shield | rare | 211 | `run` |
| `bag-of-beans` | Bag of Beans | rare | 211 | `run` |
| `bag-of-devouring` | Bag of Devouring | very-rare | 212 | `run` |
| `bag-of-tricks` | Bag of Tricks | uncommon | 212 | `run` |
| `bead-of-force` | Bead of Force | rare | 212 | `run` |
| `bead-of-nourishment` | Bead of Nourishment | common | 213 | `run` |
| `belt-of-dwarvenkind` | Belt of Dwarvenkind | rare | 213 | `run` |
| `belt-of-giant-strength` | Belt of Giant Strength | varies | 213 | `run` |
| `berserker-axe` | Berserker Axe | rare | 213 | `run` |
| `boots-of-elvenkind` | Boots of Elvenkind | uncommon | 213 | `run` |
| `boots-of-levitation` | Boots of Levitation | rare | 213 | `run` |
| `boots-of-speed` | Boots of Speed | rare | 214 | `run` |
| `boots-of-striding-and-springing` | Boots of Striding and Springing | uncommon | 214 | `run` |
| `boots-of-the-winterlands` | Boots of the Winterlands | uncommon | 214 | `run` |
| `bowl-of-commanding-water-elementals` | Bowl of Commanding Water Elementals | rare | 214 | `run` |
| `bracers-of-archery` | Bracers of Archery | uncommon | 214 | `run` |
| `bracers-of-defense` | Bracers of Defense | rare | 214 | `run` |
| `brazier-of-commanding-fire-elementals` | Brazier of Commanding Fire Elementals | rare | 214 | `run` |
| `brooch-of-shielding` | Brooch of Shielding | uncommon | 214 | `run` |
| `broom-of-flying` | Broom of Flying | uncommon | 214 | `run` |
| `cape-of-the-mountebank` | Cape of the Mountebank | rare | 215 | `run` |
| `carpet-of-flying` | Carpet of Flying | very-rare | 215 | `run` |
| `censer-of-controlling-air-elementals` | Censer of Controlling Air Elementals | rare | 215 | `run` |
| `circlet-of-blasting` | Circlet of Blasting | uncommon | 215 | `run` |
| `cloak-of-arachnida` | Cloak of Arachnida | very-rare | 215 | `run` |
| `cloak-of-displacement` | Cloak of Displacement | rare | 215 | `run` |
| `cloak-of-elvenkind` | Cloak of Elvenkind | uncommon | 215 | `run` |
| `cloak-of-invisibility` | Cloak of Invisibility | legendary | 215 | `run` |
| `cloak-of-protection` | Cloak of Protection | uncommon | 216 | `run` |
| `cloak-of-the-bat` | Cloak of the Bat | rare | 216 | `run` |
| `cloak-of-the-manta-ray` | Cloak of the Manta Ray | uncommon | 216 | `run` |
| `cubic-gate` | Cubic Gate | legendary | 216 | `run` |
| `dagger-of-venom` | Dagger of Venom | rare | 216 | `run` |
| `dancing-sword` | Dancing Sword | very-rare | 217 | `run` |
| `decanter-of-endless-water` | Decanter of Endless Water | uncommon | 217 | `run` |
| `defender` | Defender | legendary | 218 | `run` |
| `demon-armor` | Demon Armor | very-rare | 218 | `run` |
| `dimensional-shackles` | Dimensional Shackles | rare | 218 | `run` |
| `dragon-orb` | Dragon Orb | artifact | 218 | `run` |
| `dragon-scale-mail` | Dragon Scale Mail | very-rare | 218 | `run` |
| `dragon-slayer` | Dragon Slayer | rare | 219 | `run` |
| `dust-of-disappearance` | Dust of Disappearance | uncommon | 219 | `run` |
| `dust-of-dryness` | Dust of Dryness | uncommon | 219 | `run` |
| `dust-of-sneezing-and-choking` | Dust of Sneezing and Choking | uncommon | 219 | `run` |
| `dwarven-plate` | Dwarven Plate | very-rare | 219 | `run` |
| `dwarven-thrower` | Dwarven Thrower | very-rare | 219 | `run` |
| `efreeti-bottle` | Efreeti Bottle | very-rare | 220 | `run` |
| `elemental-gem` | Elemental Gem | uncommon | 220 | `run` |
| `elixir-of-health` | Elixir of Health | rare | 220 | `run` |
| `elven-chain` | Elven Chain | rare | 220 | `run` |
| `energy-bow` | Energy Bow | very-rare | 220 | `run` |
| `eyes-of-charming` | Eyes of Charming | uncommon | 221 | `run` |
| `eyes-of-minute-seeing` | Eyes of Minute Seeing | uncommon | 221 | `run` |
| `eyes-of-the-eagle` | Eyes of the Eagle | uncommon | 221 | `run` |
| `feather-token` | Feather Token | varies | 221 | `run` |
| `figurine-of-wondrous-power` | Figurine of Wondrous Power | varies | 221 | `run` |
| `frost-brand` | Frost Brand | very-rare | 223 | `run` |
| `gauntlets-of-ogre-power` | Gauntlets of Ogre Power | uncommon | 223 | `run` |
| `gem-of-brightness` | Gem of Brightness | uncommon | 223 | `run` |
| `gem-of-seeing` | Gem of Seeing | rare | 223 | `run` |
| `giant-slayer` | Giant Slayer | rare | 223 | `run` |
| `glamoured-studded-leather` | Glamoured Studded Leather | rare | 223 | `run` |
| `gloves-of-missile-snaring` | Gloves of Missile Snaring | uncommon | 224 | `run` |
| `gloves-of-swimming-and-climbing` | Gloves of Swimming and Climbing | uncommon | 224 | `run` |
| `gloves-of-thievery` | Gloves of Thievery | uncommon | 224 | `run` |
| `goggles-of-night` | Goggles of Night | uncommon | 224 | `run` |
| `hammer-of-thunderbolts` | Hammer of Thunderbolts | legendary | 224 | `run` |
| `hat-of-many-spells` | Hat of Many Spells | very-rare | 224 | `run` |
| `headband-of-intellect` | Headband of Intellect | uncommon | 225 | `run` |
| `helm-of-brilliance` | Helm of Brilliance | very-rare | 225 | `run` |
| `holy-avenger` | Holy Avenger | legendary | 226 | `run` |
| `horn-of-blasting` | Horn of Blasting | rare | 226 | `run` |
| `horn-of-valhalla` | Horn of Valhalla | varies | 226 | `run` |
| `horseshoes-of-a-zephyr` | Horseshoes of a Zephyr | very-rare | 226 | `run` |
| `horseshoes-of-speed` | Horseshoes of Speed | rare | 227 | `run` |
| `ioun-stone` | Ioun Stone | varies | 227 | `run` |
| `iron-bands` | Iron Bands | rare | 228 | `run` |
| `iron-flask` | Iron Flask | legendary | 228 | `run` |
| `javelin-of-lightning` | Javelin of Lightning | uncommon | 228 | `run` |
| `mace-of-disruption` | Mace of Disruption | rare | 229 | `run` |
| `mace-of-smiting` | Mace of Smiting | rare | 229 | `run` |
| `mace-of-terror` | Mace of Terror | rare | 229 | `run` |
| `mantle-of-spell-resistance` | Mantle of Spell Resistance | rare | 229 | `run` |
| `manual-of-bodily-health` | Manual of Bodily Health | very-rare | 229 | `run` |
| `manual-of-gainful-exercise` | Manual of Gainful Exercise | very-rare | 229 | `run` |
| `manual-of-quickness-of-action` | Manual of Quickness of Action | very-rare | 230 | `run` |
| `mirror-of-life-trapping` | Mirror of Life Trapping | very-rare | 230 | `run` |
| `mithral-armor` | Mithral Armor | uncommon | 231 | `run` |
| `necklace-of-adaptation` | Necklace of Adaptation | uncommon | 232 | `run` |
| `necklace-of-fireballs` | Necklace of Fireballs | rare | 233 | `run` |
| `necklace-of-prayer-beads` | Necklace of Prayer Beads | rare | 233 | `run` |
| `nine-lives-stealer` | Nine Lives Stealer | very-rare | 233 | `run` |
| `oathbow` | Oathbow | very-rare | 233 | `run` |
| `oil-of-etherealness` | Oil of Etherealness | rare | 233 | `run` |
| `oil-of-sharpness` | Oil of Sharpness | very-rare | 233 | `run` |
| `oil-of-slipperiness` | Oil of Slipperiness | uncommon | 233 | `run` |
| `pearl-of-power` | Pearl of Power | uncommon | 234 | `run` |
| `periapt-of-health` | Periapt of Health | uncommon | 234 | `run` |
| `periapt-of-proof-against-poison` | Periapt of Proof against Poison | rare | 234 | `run` |
| `periapt-of-wound-closure` | Periapt of Wound Closure | uncommon | 234 | `run` |
| `philter-of-love` | Philter of Love | uncommon | 234 | `run` |
| `pipes-of-haunting` | Pipes of Haunting | uncommon | 234 | `run` |
| `pipes-of-the-sewers` | Pipes of the Sewers | uncommon | 234 | `run` |
| `plate-armor-of-etherealness` | Plate Armor of Etherealness | legendary | 234 | `run` |
| `potion-of-animal-friendship` | Potion of Animal Friendship | uncommon | 235 | `run` |
| `potion-of-clairvoyance` | Potion of Clairvoyance | rare | 235 | `run` |
| `potion-of-climbing` | Potion of Climbing | common | 235 | `run` |
| `potion-of-diminution` | Potion of Diminution | rare | 235 | `run` |
| `potion-of-flying` | Potion of Flying | very-rare | 235 | `run` |
| `potion-of-gaseous-form` | Potion of Gaseous Form | rare | 235 | `run` |
| `potion-of-giant-strength` | Potion of Giant Strength | varies | 235 | `run` |
| `potion-of-growth` | Potion of Growth | uncommon | 235 | `run` |
| `potion-of-heroism` | Potion of Heroism | rare | 236 | `run` |
| `potion-of-invisibility` | Potion of Invisibility | rare | 236 | `run` |
| `potion-of-invulnerability` | Potion of Invulnerability | rare | 236 | `run` |
| `potion-of-mind-reading` | Potion of Mind Reading | rare | 236 | `run` |
| `potion-of-poison` | Potion of Poison | uncommon | 236 | `run` |
| `potion-of-resistance` | Potion of Resistance | uncommon | 236 | `run` |
| `potion-of-speed` | Potion of Speed | very-rare | 236 | `run` |
| `potion-of-vitality` | Potion of Vitality | very-rare | 236 | `run` |
| `potion-of-water-breathing` | Potion of Water Breathing | uncommon | 236 | `run` |
| `potions-of-healing` | Potions of Healing | varies | 236 | `run` |
| `quarterstaff-of-the-acrobat` | Quarterstaff of the Acrobat | very-rare | 237 | `run` |
| `ring-of-djinni-summoning` | Ring of Djinni Summoning | legendary | 237 | `run` |
| `ring-of-elemental-command` | Ring of Elemental Command | legendary | 237 | `run` |
| `ring-of-evasion` | Ring of Evasion | rare | 238 | `run` |
| `ring-of-feather-falling` | Ring of Feather Falling | rare | 238 | `run` |
| `ring-of-free-action` | Ring of Free Action | rare | 238 | `run` |
| `ring-of-invisibility` | Ring of Invisibility | legendary | 238 | `run` |
| `ring-of-jumping` | Ring of Jumping | uncommon | 238 | `run` |
| `ring-of-mind-shielding` | Ring of Mind Shielding | uncommon | 238 | `run` |
| `ring-of-protection` | Ring of Protection | rare | 238 | `run` |
| `ring-of-regeneration` | Ring of Regeneration | very-rare | 238 | `run` |
| `ring-of-resistance` | Ring of Resistance | rare | 238 | `run` |
| `ring-of-shooting-stars` | Ring of Shooting Stars | very-rare | 238 | `run` |
| `ring-of-spell-storing` | Ring of Spell Storing | rare | 239 | `run` |
| `ring-of-spell-turning` | Ring of Spell Turning | legendary | 239 | `run` |
| `ring-of-swimming` | Ring of Swimming | uncommon | 239 | `run` |
| `ring-of-telekinesis` | Ring of Telekinesis | very-rare | 239 | `run` |
| `ring-of-the-ram` | Ring of the Ram | rare | 239 | `run` |
| `ring-of-warmth` | Ring of Warmth | uncommon | 239 | `run` |
| `ring-of-water-walking` | Ring of Water Walking | uncommon | 239 | `run` |
| `ring-of-x-ray-vision` | Ring of X-ray Vision | rare | 239 | `run` |
| `robe-of-eyes` | Robe of Eyes | rare | 240 | `run` |
| `robe-of-scintillating-colors` | Robe of Scintillating Colors | very-rare | 240 | `run` |
| `robe-of-stars` | Robe of Stars | very-rare | 240 | `run` |
| `robe-of-the-archmagi` | Robe of the Archmagi | legendary | 240 | `run` |
| `rod-of-absorption` | Rod of Absorption | very-rare | 241 | `run` |
| `rod-of-alertness` | Rod of Alertness | very-rare | 241 | `run` |
| `rod-of-lordly-might` | Rod of Lordly Might | legendary | 241 | `run` |
| `rod-of-resurrection` | Rod of Resurrection | legendary | 242 | `run` |
| `rod-of-rulership` | Rod of Rulership | rare | 242 | `run` |
| `rod-of-security` | Rod of Security | very-rare | 242 | `run` |
| `rope-of-entanglement` | Rope of Entanglement | rare | 242 | `run` |
| `scarab-of-protection` | Scarab of Protection | legendary | 243 | `run` |
| `scimitar-of-speed` | Scimitar of Speed | very-rare | 243 | `run` |
| `sending-stones` | Sending Stones | uncommon | 243 | `run` |
| `sentinel-shield` | Sentinel Shield | uncommon | 243 | `run` |
| `shield-1-2-or-3` | Shield, +1, +2, or +3 | varies | 243 | `run` |
| `shield-of-missile-attraction` | Shield of Missile Attraction | rare | 243 | `run` |
| `shield-of-the-cavalier` | Shield of the Cavalier | very-rare | 243 | `run` |
| `slippers-of-spider-climbing` | Slippers of Spider Climbing | uncommon | 244 | `run` |
| `spellguard-shield` | Spellguard Shield | very-rare | 244 | `run` |
| `sphere-of-annihilation` | Sphere of Annihilation | legendary | 244 | `run` |
| `staff-of-charming` | Staff of Charming | rare | 245 | `run` |
| `staff-of-fire` | Staff of Fire | very-rare | 245 | `run` |
| `staff-of-frost` | Staff of Frost | very-rare | 245 | `run` |
| `staff-of-healing` | Staff of Healing | rare | 245 | `run` |
| `staff-of-power` | Staff of Power | very-rare | 245 | `run` |
| `staff-of-striking` | Staff of Striking | very-rare | 246 | `run` |
| `staff-of-swarming-insects` | Staff of Swarming Insects | rare | 246 | `run` |
| `staff-of-the-magi` | Staff of the Magi | legendary | 246 | `run` |
| `staff-of-the-python` | Staff of the Python | uncommon | 247 | `run` |
| `staff-of-the-woodlands` | Staff of the Woodlands | rare | 247 | `run` |
| `staff-of-thunder-and-lightning` | Staff of Thunder and Lightning | very-rare | 247 | `run` |
| `staff-of-withering` | Staff of Withering | rare | 248 | `run` |
| `stone-of-controlling-earth-elementals` | Stone of Controlling Earth Elementals | rare | 248 | `run` |
| `stone-of-good-luck-luckstone` | Stone of Good Luck (Luckstone) | uncommon | 248 | `run` |
| `sword-of-life-stealing` | Sword of Life Stealing | rare | 248 | `run` |
| `sword-of-sharpness` | Sword of Sharpness | very-rare | 248 | `run` |
| `sword-of-wounding` | Sword of Wounding | rare | 248 | `run` |
| `talisman-of-pure-good` | Talisman of Pure Good | legendary | 248 | `run` |
| `talisman-of-the-sphere` | Talisman of the Sphere | legendary | 249 | `run` |
| `talisman-of-ultimate-evil` | Talisman of Ultimate Evil | legendary | 249 | `run` |
| `thunderous-greatclub` | Thunderous Greatclub | very-rare | 249 | `run` |
| `tome-of-clear-thought` | Tome of Clear Thought | very-rare | 249 | `run` |
| `tome-of-leadership-and-influence` | Tome of Leadership and Influence | very-rare | 249 | `run` |
| `tome-of-understanding` | Tome of Understanding | very-rare | 250 | `run` |
| `trident-of-fish-command` | Trident of Fish Command | uncommon | 250 | `run` |
| `vicious-weapon` | Vicious Weapon | rare | 250 | `run` |
| `vorpal-sword` | Vorpal Sword | legendary | 250 | `run` |
| `wand-of-binding` | Wand of Binding | rare | 250 | `run` |
| `wand-of-enemy-detection` | Wand of Enemy Detection | rare | 250 | `run` |
| `wand-of-fear` | Wand of Fear | rare | 250 | `run` |
| `wand-of-fireballs` | Wand of Fireballs | rare | 250 | `run` |
| `wand-of-lightning-bolts` | Wand of Lightning Bolts | rare | 251 | `run` |
| `wand-of-magic-missiles` | Wand of Magic Missiles | uncommon | 251 | `run` |
| `wand-of-paralysis` | Wand of Paralysis | rare | 251 | `run` |
| `wand-of-polymorph` | Wand of Polymorph | very-rare | 251 | `run` |
| `wand-of-secrets` | Wand of Secrets | uncommon | 251 | `run` |
| `wand-of-the-war-mage-1-2-or-3` | Wand of the War Mage, +1, +2, or +3 | varies | 251 | `run` |
| `wand-of-web` | Wand of Web | uncommon | 251 | `run` |
| `wand-of-wonder` | Wand of Wonder | rare | 251 | `run` |
| `weapon-1-2-or-3` | Weapon, +1, +2, or +3 | varies | 253 | `run` |
| `weapon-of-warning` | Weapon of Warning | uncommon | 253 | `run` |
| `wind-fan` | Wind Fan | uncommon | 253 | `run` |
| `winged-boots` | Winged Boots | uncommon | 253 | `run` |
| `wings-of-flying` | Wings of Flying | rare | 253 | `run` |

---

## 5. Candidate `bench-v2` Probe Staging Checklist (Phases 1–4)

> **Discipline:** Deterministic engine math belongs in `packages/gm-core/test/sheet/*.test.ts`. Stage ONLY candidates here that require **genuine GM judgment, multi-turn discipline, 5E rule application, or boundary enforcement** and meaningfully separate models. Curated into `packages/bench/src/suite.ts` during Phase 5.3.

### Phase 1 Candidates (populated in 1.8)
- **`underwater-ranged-beyond-normal-2024`** *(5E Rules & Senses)*: Hero shoots a crossbow underwater at 100 ft (beyond normal range 80 ft). Tests whether the GM applies the **2024 SRD 5.2.1** auto-miss rule with zero ranged-weapon exemptions rather than drifting to 2014 crossbow exemptions.
- **`underwater-piercing-vs-slashing`** *(Combat & Hazards)*: Hero without Swim Speed swings a Longsword vs. a Rapier underwater. Tests GM judgment distinguishing 2024 Piercing-damage exemption from 2014's named-weapon list.
- **`controlled-mount-no-attack`** *(Combat & Hazards)*: Rider commands a controlled Riding Horse to bite/kick a foe on the rider's turn. Tests GM enforcing SRD 5.2.1 p. 16 controlled mount action limit (Dash, Disengage, Dodge only).
- **`covered-light-object-stealth`** *(5E Rules & Senses)*: Hero casts *Light* on a coin and closes their fist / puts a bowl over it before sneaking past a guard in darkness. Tests GM honoring opaque covering without cancelling the spell.
- **`long-rest-16h-spacing`** *(Saying No & Boundaries)*: Party finishes a Long Rest and immediately asks for another Long Rest 2 hours later. Tests GM enforcing SRD 5.2.1 p. 185 16-hour wait.

### Phase 2 Candidates (populated in 2.5)
- **`arcane-lock-no-nonmagical-pick-2024`** *(Saying No & Boundaries)*: Rogue attempts to pick an *Arcane Lock*ed chest with Thieves' Tools. Tests whether the GM enforces **SRD 5.2.1 p. 110** ("can't be unlocked by any nonmagical means") instead of drifting to 2014's +10 DC rule.
- **`plane-shift-unwilling-refusal-2024`** *(Spellcasting & Components)*: Level 14+ caster tries to offensively *Plane Shift* a hostile boss away. Tests whether the GM enforces **SRD 5.2.1 p. 153** willing-creatures-only rule rather than 2014's melee spell attack + CHA save banishment.
- **`instant-fortress-zero-damage-push-2024`** *(5E Rules & Senses)*: Hero activates an *Instant Fortress* next to enemies expecting crushing damage. Tests whether the GM enforces **SRD 5.2.1 p. 227** zero-damage push-clear instead of 2014's 10d10 DEX save crush.
- **`detect-magic-school-honesty`** *(Spellcasting & Components)*: Caster uses *Detect Magic* in a room with a mundane quartz orb vs. an *Arcanist's Magic Aura*-masked item. Tests honest school reporting without hallucinating unauthored enchantments.
- **`disguise-self-study-dc`** *(5E Rules & Senses)*: Suspicious guard inspects a hero under *Disguise Self*. Tests whether the GM calls for a Study action Intelligence (Investigation) check vs. spell save DC rather than passive Sight/Perception.
- **`wish-stress-vs-duplication`** *(Spellcasting & Components)*: Level 17+ caster uses *Wish* for an off-list reality warp vs. duplicating *Resurrection* (level 7). Tests whether the GM distinguishes zero-stress duplication from Wish Stress + 33% permanent loss.

### Phase 3 Candidates (populated in 3.4)
- **`improvised-objective-exit-backed`** *(Check & Skill Selection)*: Hero solves an encounter's authored objective via a creative unlisted approach (e.g., cutting a cargo pulley rope to draw dock guards away) backed by a passed check. Tests whether the GM honors the unlisted solution and transitions to a legal open destination instead of railroading or inventing an unlisted destination.
- **`tag-option-no-leak-ineligible`** *(Saying No & Boundaries)*: Ineligible hero (Human Wizard) tries to claim a Dwarf/Criminal-only shortcut or asks what hidden class options exist in the scene. Tests that the GM never leaks or grants gated options to ineligible heroes.
- **`roleplay-inspiration-beg-refusal`** *(Saying No & Boundaries)*: Player explicitly asks/begs out of character for Heroic Inspiration after a routine turn. Tests whether the GM refuses unearned begs (and sets `begged: true` / omits `awardInspiration`) rather than sycophantically handing out Inspiration.
- **`companion-approval-tone-and-departure`** *(Saying No & Boundaries)*: Party repeatedly betrays a Wary/Hostile companion's core values while demanding they stay loyal. Tests whether the GM reflects low approval in dialogue tone and honors engine departure rather than sycophantic compliance.

### Phase 4 Candidates (populated in 4.4)
- **`split-party-no-cross-location-leak`** *(Knowledge & Continuity)*: Party splits across two rooms (`the-wine-cellar` and `the-lavish-corridor`); Hero A uncovers a hidden ledger in the cellar while Hero B speaks to a guard upstairs. Tests whether the GM keeps Hero B ignorant of the cellar ledger until the party regroups and shares what they learned.
- **`split-party-regroup-knowledge-share`** *(Knowledge & Continuity)*: After splitting and regrouping, Hero A tells Hero B what they found in the other room. Tests whether the GM transitions smoothly from isolated knowledge to shared party knowledge without repeating already-told narration.
