---
name: d20-combat-effects
description: Build, tune or debug D20 Adventures spell and weapon effects, hit reactions, deflections and combat sound timing in Stage or Asset Library Combat preview. Use for presentation and replay checks. Combat rules belong in gm-core.
---

# D20 combat effects

Start with the outcome a player should recognize, such as “the guard blocks the bolt and stays standing.” Read [Stage guidance](../../../packages/stage/AGENTS.md). Reproduce the case in [Combat preview](../../../asset-library/README.md#combat-preview) and save its URL. For a playback bug also keep the original turn and paragraph. The preview supplies outcomes and skips the roll.

## Follow one attack

1. Check the resolved roll, spell id, target, point, darts and harm in the story beats. Preserve the rules result. A bolt may reflect off a puddle. Only show damage to creatures the rules say it hit. Use authored fields for creature traits and spell behavior.
2. In `apps/desktop/src/stage-effects.ts`, check the effect key, paragraph and recipients. In `stage-choreographer.ts`, check deduplication, cast ids, the shot wait and replay cancellation. A reply and its roll can describe the same blow. Keep separate rolls for separate rays.
3. Follow `Stage.effect` and `fire` in `packages/stage/src/stage.ts`. Track the actor's move, release, travel, contact and recovery. Use contact for the fall. In `effects.ts`, check the visual impact, figure hit and event sent to `packages/ui/src/sound/fx.ts`. A projectile can land on scenery. A beam or slash can sound at the start. A block can spark without a damage reaction.
4. For a wrong origin or grip, inspect the [played pose](../build-rigged-game-assets/SKILL.md#check-contacts-in-d20). For a persistent ward, wall or field, follow `apps/desktop/src/stage-conditions.ts` and `packages/stage/src/lasting-magic.ts` through removal.
5. For a killing blow or a hit-stop, start with `packages/stage/src/figures/contact.ts`. A host that calls `Stage.setDown` inside `onContact` gets the finish for that blow's element. The figure is down for targeting at once, and only its fall waits. Heavy melee blows and crits stop the two figures, never the particles or the camera.

## Shape the effect

For a spell, start with its direction in `packages/gm-core/src/story/spell-visual.ts`. Use `spell-traces.ts` and `spell-marks.ts` for the signature, `effects.ts` for timing and `spell-vfx.ts` for shared geometry and materials. Check the silhouette with sound muted before adding light or particles.

| Case | What should read at game distance |
| --- | --- |
| Fire Bolt | A bright tip leads a fading wake. Let embers rise behind the hit. Keep the defender visible at peak light. |
| Ray of Frost | A straight lance breaks into facets at contact. Keep the cast distinct from a lingering frozen condition. |
| Lightning | Hold the main path between its endpoints. Keep decorative forks short enough to avoid suggesting another hit. |
| Shield or weapon block | Center the ring on contact and throw sparks sideways. Check the shield side from the reverse angle. |
| Creature hit | Match recoil to weight and stance. Check the staged voice and body sounds. Reserve a beast's hurt cry for a real strike. |

## Verify

Run from the repo root. The first command runs the contact audit included in the Stage suite. The second checks preview coverage and desktop choreography.

```sh
pnpm exec tsx --test packages/stage/src/combat-effects.test.ts
pnpm exec tsx --test asset-library/combat.test.ts asset-library/effects.test.ts apps/desktop/src/stage-choreographer.test.ts
```

Extend [the audit](../../../packages/stage/src/combat-effects.test.ts) for new behavior. Specify the expected frame and recipients independently of the callbacks. Step the clock through cleanup. A miss may flash on the ground. A cancelled flight must never land. Magic Missile shows every dart and reacts once per distinct target per volley. Check that the light, live effects and scene children return to baseline.

For visible changes, compare the same cast with a fixed camera, then play the cinematic shot at normal speed. Try split darts in the cabin, a block at the Stones or a beast hit on the forest trail. Repeat the affected case on mobile and with reduced motion. Check a second unchanged attack and interrupt a replay. For gallery changes follow the [capture instructions](../../../asset-library/scorecards/spell-effects.md#reproduce).

Report the preview URL, outcome and first impact frame. Distinguish event timing from visible pixels and audible onset. For sync complaints compare the recorded flash, sound and reaction on one timeline. Report any unverified channel.

Adapted from [Meng To's Game VFX](https://github.com/MengTo/Skills/tree/main/agent-skills/game-development/game-vfx), [MIT](LICENSE).
