# Spell effects, 17 December 2026

All 339 SRD spells have an authored cast and a playable card in **Asset Library → Effects**. Previously 14 had explicit directions and 325 used a rule based on damage, healing or school. The 11 base effects are still available separately.

A spell combines a base effect, palette, movement, drawing and stroke count. Magic Missile, Detect Magic, Identify and Fireball have dedicated animations. The studio cards show the instant of casting. [Combat preview](../README.md#combat-preview) also shows lasting walls, wards, fields and summoning marks. In play the rules decide when each one ends. Summons use a floating spell emblem, including when no figure is available.

## Visual review

The working bar was 8/10 for each spell, using Magic Missile and Identify as references. Two points each for a distinct identity, visual clarity, composition, legibility at card size and fit to the spell. A 7 has a visible flaw, an 8 looks polished with minor nits, and a 9 is excellent.

An independent reviewer checked the rendered cards and revisited the weakest ones after revisions. All finished in the 8 or better band. These are judgments about the artwork. Exact scores were recorded for the revisions below. The rest were assessed in bands. The early scores are from the first independent review, after the initial framing and glare fixes.

| Spell | Earlier | Final | Change |
|---|---|---|---|
| Seeming | 6 | 8 | Spread the masks apart. |
| Weird | 7 | 9 | Separated the skulls in the mist. |
| Animal Shapes | 7 | 8 | Fanned out the paw prints. |
| Major Image | 7 | 8 | Gave each reflection space. |
| Earthquake | 6 to 7 | 9 | Added ground cracks, dust and stone debris. |
| Wall of Stone | 6 to 7 | 9 | Built a wall of separate rising slabs. |
| Phantasmal Killer | 7 | 9 | Cut claw marks across the apparition. |
| Acid Arrow | 7 | 8 | Left an acid trail along the flight path. |
| Fire Bolt | 7 | 8 | Kept a hot wake visible at impact. |
| Guiding Bolt | 7 | 9 | Carried the light from the caster to the mark. |
| Ice Knife | 7 | 9 | Linked the flight to the shower of shards. |
| Storm of Vengeance | 7 | 8 | Staggered the forks of lightning. |
| Detect Magic | Small target ring | 9 | Captured the wave and the revealed ring together at 1.08 seconds. |

The comparison sheets pair the former mapping on the left with the final gallery frame on the right. The camera and capture time also changed. For motion, open a card and use Replay or Loop. Next and Previous follow the filtered list.

| School | Before and after |
|---|---|
| Abjuration | [49 spells](spells-abjuration.webp) |
| Conjuration | [54 spells](spells-conjuration.webp) |
| Divination | [31 spells](spells-divination.webp) |
| Enchantment | [34 spells](spells-enchantment.webp) |
| Evocation | [54 spells](spells-evocation.webp) |
| Illusion | [29 spells](spells-illusion.webp) |
| Necromancy | [27 spells](spells-necromancy.webp) |
| Transmutation | [61 spells](spells-transmutation.webp) |

## Playback checks

- Opened all 339 spell URLs in one live viewer with no browser errors. Checked search, the coverage table, replay, navigation and a phone-sized preview.
- Captured 2,034 frames on the mobile tier. Compared five samples per spell with its resting frame at 2.7 seconds. At 160 by 90 pixels, every spell changed at least 558 pixels at peak by more than 24 in an RGB channel. This checks visibility, not artistic quality.
- Played every spell on the high and mobile tiers in the automated tests. Checked finite geometry, completion, cancellation and cleanup. Each spell has a unique combination of directions and a distinct WebP.
- Checked casts on figures at the [Old Standing Stones](spell-ray-of-frost.webp) and in the [boat cabin](spell-shield.webp). Raised seals to clear faces and widened the near camera when the cabin walls limit the shot.

## Fireball, 19 December 2026

[Fireball](../../public/effects/fireball.webp) launches from the casting hand. Its bright streak ends at the chosen point. The low roar and reactions start together on arrival. The outer flame reaches 20 feet while the center rolls upward into smoke. In the studio, the wooden strongbox catches fire. The gallery frame is at 0.53 seconds.

In Combat preview, try the riverboat cabin to see the strongbox and both figures in range. Aim away from the pair to leave them untouched. In play, only the people who took damage react. The small fires use `flammable` anchors on scenery. They clear with the effect and never change a saved game.

## Reproduce

Run from the repository root with the local strongbox and stage textures available. The capture script steps the live preview clock, renders at 960 by 540, and writes 480 by 270 WebPs. Omit the spell IDs to capture the whole catalogue.

```sh
node scripts/heavy-lock.mjs spells -- node scripts/spell-frames.mjs public/effects shield ray-of-frost
TIER=mobile FRAMES=.18,.48,.86,1.2,1.8,2.7 node scripts/heavy-lock.mjs spells -- node scripts/spell-frames.mjs /tmp/spell-motion
pnpm exec tsx --test asset-library/effects.test.ts apps/desktop/src/stage-choreographer.test.ts
pnpm stage:director
```
