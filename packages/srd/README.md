# @d20/srd

The System Reference Document 5.2.1 as typed data. Pure TypeScript and JSON. Zod is the only dependency.

This work includes material from the System Reference Document 5.2.1 (“SRD 5.2.1”) by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.

Any work that ships this data must show that statement. It is exported as `srdAttribution`.

## Use

```ts
import { spellById } from "@d20/srd/spells"
import { monsters } from "@d20/srd/monsters"
import { type AbilityId, srdAttribution } from "@d20/srd"
```

Import data by category, so a host bundles only what it uses. `@d20/srd` itself holds shared ids, types and the attribution line, and no data. A host that type-checks this package's source needs `resolveJsonModule`.

## What is in it

| File | Entries | Holds |
|---|---|---|
| `abilities` | 6 | The six abilities and their skills |
| `skills` | 18 | Each skill and its ability |
| `conditions` | 15 | Full rules text, with Exhaustion’s numbers typed |
| `damage-types` | 13 |  |
| `languages` | 19 | Standard and rare |
| `alignments` | 10 | The nine, and Unaligned |
| `magic-schools` | 8 |  |
| `species` | 9 | Traits, lineages and ancestries, with typed mechanics |
| `backgrounds` | 4 | Ability scores, feat, proficiencies, equipment |
| `feats` | 17 | Origin, general, fighting style and epic boon |
| `origin-rules` | 10 | The shared rules of backgrounds, species and feats |
| `classes` | 12 | Core traits, 20 level rows with every column, spell lists |
| `class-features` | 231 | Every class and subclass feature, with options |
| `subclasses` | 12 | The SRD subclass of each class |
| `spells` | 339 | Header fields, typed mechanics, tables and stat blocks |
| `monsters` | 330 | Every stat block, with typed actions |
| `monster-rules` | 5 | XP by CR, Proficiency Bonus by CR, Hit Dice by size, limited usage, legendary actions |
| `equipment` | 249 | Weapons, armor, tools, gear, mounts, vehicles, services |
| `weapon-properties` | 10 |  |
| `weapon-masteries` | 8 |  |
| `poisons` | 14 |  |
| `poison-types` | 4 | Contact, ingested, inhaled, injury |
| `coins` | 5 |  |
| `equipment-rules` | 31 | Selling, armor training, proficiency, crafting, scroll costs, mounts and vehicles |
| `magic-items` | 258 | One entry per official heading, with variants |
| `magic-item-rules` | 52 | Rarity values, categories, attunement, crafting, sentient items |

Not in this package:

- The rules of play themselves: the "Playing the Game" chapter, the Rules Glossary beyond conditions, and the "Gameplay Toolbox" beyond poisons. The engine stages encode those.
- The Wizard's spellbook as an item. The SRD describes it in the Wizard's Spellcasting feature (p. 78), not in Equipment, so `spellbook` in the Wizard's starting equipment and focus names no equipment entry.
- The prose that introduces a chapter or a list without stating a rule.

## Layout

- `data/<file>.json`: the generated data. Never edit by hand.
- `src/schema/<category>.ts`: the Zod schemas and types.
- `src/<file>.ts`: the typed data and a lookup by id.
- `src/house.ts`: what the game leaves out, applied as the data loads. It has no firearms, so the captains with a Pistol carry a Hand Crossbow.
- `src/schema/common.ts`: ids and shapes every category shares.
- `scripts/builders/<category>.ts`: reads the pinned sources and writes the data.
- `scripts/overrides/<category>.ts`: recorded corrections, each citing the official page.
- `scripts/verify/<category>.ts`: checks the data against the official text.
- `scripts/verify/fixtures/*.json`: independent readings of spell and magic item effects. Never edited to make a check pass.
- `READING.md`: how a sentence becomes a typed value.
- `scripts/verify/package.ts` and `references.ts`: checks across the whole package.
- `scripts/lib/registry.ts`: the list of every data file and its schema.
- `sources/sources.lock.json`: every source, pinned by commit and hash.
- `sources/official/srd-5.2.1.txt`: the text of the official PDF, which the checks read.

## Sources

| Source | Role |
|---|---|
| Official SRD 5.2.1 PDF | Settles every question. Its text is committed. |
| `5e-bits/5e-database`, `src/2024/en` | Structured starting point where it is reliable. MIT. |
| Open5e, `srd-2024` | Second opinion in checks. Nothing is copied from it. |

Both upstream sources hold errors: wrong prices, wrong dice, missing items. So builders take wording, tables and anything the upstream gets wrong from the official text. Origins, equipment and magic items are built from the official text alone. The checks record each upstream error they meet.

Upstream files are downloaded to `.cache`, which Git ignores. A build refuses a file that does not match its locked hash. `NOTICE.md` carries the notices these sources require.

The website's type check covers this package's scripts at an ES2017 target, and the package's own `tsconfig` files use the same target. So a regular expression with the `s` flag or a named group fails `check` here before it can fail a deploy.

## Commands

Run from the repo root.

- `pnpm test:srd`: type check, then every check. The checks against the official text need nothing but the repo. The cross-checks against the upstream sources need the cache, and are skipped with a printed notice when it is absent.
- `pnpm --filter @d20/srd verify [name…] [--verbose]`: run checks. `--verbose` lists every waiver and upstream error.
- `pnpm --filter @d20/srd sources`: download the pinned upstream files.
- `pnpm --filter @d20/srd build [name…]`: regenerate data.
- `pnpm --filter @d20/srd fresh`: rebuild without writing, and fail if the committed data differs.
- `pnpm --filter @d20/srd mutate [file…]`: test the checks themselves. It takes about thirty minutes for every file.

## How the checks work

A check reads `data/*.json` and the official text. Cross-checks also read the cached upstream sources, as a second opinion only.

Each category checks:

- every official name is in the data, and every data name is official
- every mechanical field, entry by entry, against that entry's own block of official text
- every sentence of prose against the official wording
- each entry's page

### Printed values and read values

A printed value is one the text states in a fixed place: a price in a table, a stat block's Armor Class, a spell's range. A check can find it by position, and the builder has no say in what it finds.

A read value is one somebody had to read a sentence to get: which save a condition depends on, whether a damage roll needs a hit, when a bonus applies. A check that derives these with the builder's own patterns agrees with the builder even when both are wrong. So read values are checked by a second reading that owes nothing to the builder:

- **Spells and magic items.** Readers who never saw the builders, the checks or the data read all 339 spells and all 258 magic items in the official text and wrote down the typed effects they found. Their files are `scripts/verify/fixtures/*.json`. The checks compare the data with them field by field. A builder never edits a fixture. The files were then read again by new readers who took no part in the first reading or its disputes. A difference between a reader and a builder is never settled by either of them: the lead rules on it against the official text and `READING.md`, and where the rules did not settle it, the rule was written first and both sides reread.
- **Classes, origins, equipment and monsters.** The irregular entries have hand-kept tables of expected values in the checks, each row read against the text. The monsters table was drafted from the data and then read row by row, so it is weaker than a reading made blind.
- **Blind readings of every category.** Auditors who had not seen the builders, the checks or the fixtures read every entry's typed fields beside its official text, and asked one question of each: would an engine that reads only the typed fields resolve this entry wrongly? Spells and magic items were read this way twice, the other four categories at least twice with the conditions read again after the fixes. The last reading found no wrong printed number. Every fault it found was a read value, and each was fixed with its siblings.

A read value says what it does not hold:

- `appliesWhen`, `unless`, `timing` and `usableWhen` carry the official words of a condition, an exception, a moment or a precondition. A package check proves each is one unbroken span of its own entry's text, so none is paraphrased or joined from fragments.
- `untyped` on a spell or a magic item lists each kind of effect (`saves`, `damage`, `conditions`, `healing`, `spells`, `bonuses`, `charges`, `uses`) the text states and the typed fields do not fully hold. An engine that sees a kind there reads the prose for it. A kind that is absent means the typed fields hold everything of that kind.
- A typed value read alone never claims more than the text: it carries its condition, its cost (`charges`), its alternative (`alternativeTo`), how often (`oncePerTurn`) and whom it falls on (`target`, `selfOnly`), or it is left out and named in `untyped`.
- Origins, monsters and equipment have no `untyped`. A class feature has one, for the kinds it types in part (a save it types whose repeat it does not). In all four, the typed fields are right as far as they go and never claim to be the whole entry: an engine reads a feature's text for what its typed fields do not say. Rage's effects, Martial Arts, Multiattack, Pack Tactics, most weapon properties and how long a condition lasts are prose by design. Spell `untyped` names four kinds only (`saves`, `damage`, `conditions`, `healing`), so a bonus or an unusual area a spell states is prose too.

`READING.md` holds the rules for turning a sentence into a typed value. The builders, the readers and the auditors all work to it.

The package checks:

- every entry parses with its strict schema
- every id that points at another entry resolves, and no reference field goes unlisted
- every word in the data is a word the official text prints, which catches words broken or fused at a PDF line end
- no stray marks from PDF extraction
- every `appliesWhen`, `unless`, `timing` and `usableWhen` is one unbroken span of another text of the same entry

### Testing the checks

A check that passes proves little unless it can fail. `mutate` takes the first value at every distinct typed field of every data file, changes it, runs the checks, then deletes it and runs them again. It also adds an item to every list and deletes every group of fields. It works on copies in a temp folder. A check run that does not finish in five minutes is tried again, up to three times. A mutation that no check catches is printed as `MISSED` and fails the run.

It reports three counts: mutations caught by a content check, mutations caught only because the schema requires the field, and misses. Run it after changing a schema, a builder or a check. A new typed field with no check shows up as a miss.

What it does not show:

- It takes one sample per field, so it shows that a field is guarded, not that every entry is right.
- It cannot see a wrong reading that a builder and its check share. Both agree, and moving the data away from the shared reading still fails the check. The second readings above exist for that.
- It skips long text, which the sentence and spelling checks cover.

A check line reads `(passed/total, N waived, M upstream errors)`.

- A **failure** is fixed in a builder or by an override. A check is never loosened to pass.
- A **waiver** is one named difference that is real and explained. Each is printed with `--verbose`.
- An **upstream error** is a value where a third-party source disagrees with the official text. The data follows the official text. It is kept on record, not counted as a waiver.

## Where the official text disagrees with itself

The rule: an entry's own block wins, and the data is made consistent with it.

| Entry | The text says | The data holds |
|---|---|---|
| Flaming Sphere | Its header (p. 132) reads Conjuration. Three class lists read Evocation. | Conjuration |
| Phantasmal Force | Its header (p. 151) names Bard, Sorcerer, Wizard. No class list prints it. | On all three class lists |
| Mind Spike | Its header (p. 149) names Sorcerer. The Sorcerer list omits it. | On the Sorcerer list |
| Archmage | XP 8,000 at CR 12 (p. 305). The table gives 8,400. | 8,000, as printed |
| Gray Ooze | Initiative −2 (13) (p. 293). | As printed |
| Invisible Stalker | Initiative +7 (22) (p. 301). | As printed |
| Young White Dragon | Intelligence save "2" with no sign (p. 340), the only unsigned save in the chapter. Its modifier is −2 and it has no proficiency. | −2, a corrected misprint |
| Befuddlement | The first save's "half as much damage" is printed after the repeated save (p. 112). | Half damage on the first save |

Printed values that only look odd are kept as printed. A value that cannot be right by the book's own rules, as with the dragon's save, is corrected by an override that cites the page.

## What is typed and what stays prose

Every entry keeps the official wording in full, with the official paragraph breaks. On top of that, values an engine computes with are typed where the text states them plainly: numbers, dice, damage types, save abilities and DCs, ranges, areas, uses and what restores them, level scaling.

Three rules keep the typed fields honest:

- A typed value means one thing. If it holds only under a condition the text states, the condition sits beside it, in a typed field or in the official words. A Rakshasa's vulnerability to Piercing damage is in `conditionalDefenses` with its condition, not in `vulnerabilities`.
- A typed value is checked both ways: the data's value is stated in the entry's own text, and every statement of that form in the text is in the data. The aim is that no value can be changed, dropped or invented without a check failing, and `mutate` tests that.
- What a field cannot hold honestly stays in the prose.

A stated condition has one name in every category: `appliesWhen`, one unbroken span of the official words. A value that carries it is never read as always applying. Its mirror is `unless`: the official words of a condition under which the value does not hold. The printed name of an option or a table row is a `label`.

An effect falls on the target unless it is marked. The mark differs by category, because the shapes differ: `target: "caster"` and `casterConditions` on a spell, `self: true` on a monster's roll or condition, `selfCondition` beside `targetCondition` on a species trait or feat, `selfOnly` on a class feature's free casting.

One concept has one shape across categories, from `src/schema/common.ts`: what restores a use (`rechargeSchema`), how a thing is used (`activationSchema`), a save and its DC (`forcedSaveShape`, `saveDcSchema`), money (`costSchema`), starting equipment (`equipmentOptionSchema`), a count of uses (`usesCountSchema`), a damage roll (`damageRollShape`), and slowing a target (`targetSpeedReductionSchema`).

Left as prose for the engine stages to encode, among others: what each condition does, monster Multiattack and reaction triggers, features that cast a named spell outside a spell list, durations, and effects that depend on a trigger with no fixed number.

A few fields are readings of a sentence rather than a printed value:

- Conditions an action or spell applies, and the trigger of a damage roll, are linked by meaning: an effect that depends on a failed save or a hit carries that link even when the save or hit was stated a sentence earlier. Where the text gives no tie to a hit or a save, the roll carries none.
- `appliesWhen` is the official words, not a typed test. An engine must treat a value that has it as conditional and read the words.
- Magic items: `consumable` is set from the item's category and from wording that says it is used up.
- Equipment: the food, drink and lodging table has no group heading on its second half, so those rows are matched to their tier by order.

## Rules for the data

- Our shape, not an upstream one. Cross references are ids.
- Ids are lowercase words joined by hyphens, made from the official name.
- Every entry has `id`, `name` and `page`, the official PDF page where its text begins.
- Objects are strict. A field the schema does not name is an error.
- Numbers are numbers. Distances are feet. Dice read `2d6 + 3`.
- Prose is the SRD's own wording with its typographic quotes, and one newline between paragraphs.
- A field that does not apply is left out. There is no `null` and no empty string.

## Updating a source

Change the commit in the lock, download the files, record their new hashes, rebuild, and run the checks. An override that no longer changes anything fails the build, so a stale correction cannot stay. A new data file must be added to `scripts/lib/registry.ts`, and a new reference field to `scripts/verify/references.ts`. The package checks fail until they are.
