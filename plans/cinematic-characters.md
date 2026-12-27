# Cinematic characters

Finish the nine open character milestones in [Cinematic Graphics](../lib/vision.ts#L604). Start with the cast already in play. Prove the face and equipment work on a few different bodies before making the rest of the cast.

## First implementation, 2026-12-17

[Watch Thalbern and Lyra speak](https://d1dkwd3w4hheqw.cloudfront.net/lab/stage-art/results/cinematic-dialogue.mp4). This is a close-up test with the Stage figures and local Kokoro voices. It uses a studio background and two test lines. The desktop player now drives mouth opening and rounding from each spoken audio chunk. Thalbern, Lyra and Poppen have fitted eyes, brows and mouths. Lip closures for specific speech sounds and a modeled mouth interior are still open.

Run `pnpm assets:coverage` against the local asset library. Add `--json` for each role, encounter, card, figure and clip. The four adventures use 26 models. Including the 23 stock choices gives 31 distinct models and 99 exports. A role below is one character sheet or a staged extra within an adventure. The public character count uses a different measure.

| Adventure | Sheets mapped | Extras mapped |
| --- | ---: | ---: |
| Welcome to Kordavos | 8 of 64 | 1 of 51 |
| The Midnight Summons | 3 of 3 | None |
| Covert Cargo | 7 of 7 | None |
| The Road to Kordavos | 7 of 7 | 7 of 7 |

Run `pnpm assets:playback` to repeat the Chrome check. All 31 figures loaded at level 1, all 25 people played the four gaits, and 100 mapped moves played and recovered. All 25 people have a dodge. The drake and owlbear attack. The four horses can take a hit and fall. This checks playback and timing bounds. Check individual story actions and contact on screen next.

- Nine figures gained missing motion on the existing exports. The 27 updated GLBs live outside git and need asset sync before release. Clip checks passed. Mesh checks found folds on all nine, and weight checks flagged Borina and Oskar. The original mesh and skin data match the updated exports. Revisit Poppen’s sliding crouch.
- Walking follows the sampled ground height. Two-legged figures adjust their legs on uneven ground. Tests cover a flight in both directions, a slope and a split stance. Review Blackthorn in play for clipping and sliding, then check four-legged figures.
- [Equipment and weapon previews](../asset-library/README.md#equipment) now cover the stock cast. Keep wearable layers in the library until the original clothing can be replaced cleanly. The trial armor obscured Thalbern’s sculpted chest and doubled his belt. Verify equipment changes across guest reconnect and replay in a full encounter before closing the milestone.

## Starting point, 2026-12-17

The four adventure [cast maps](../packages/stage/src/stagings) reference 26 distinct models, 20 people and six beasts. I compared their local `figure.json` files with the animation tracks in all 78 regular GLBs at levels 0, 1 and 2. These counts measure available assets. Playback still needs checking.

| What the game can select through the figure's settings | Coverage |
| --- | ---: |
| All four measured gaits with matching clips | 11 of 20 people |
| Any entry in `motion.moves`, including dodge alone | 9 of 26 models |
| At least one mapped attack or spell with a matching clip | 8 of 26 models |

The vision counts **23 of 150 characters**. A character can appear in multiple adventures or under multiple cast IDs. A model can play several parts. Keep a separate count for each.

## First playable change

- [x] Make a coverage report from the compiled adventure rosters, staged cast, figure overrides and stock heroes. Match aliases to character identities. List missing models, card fallbacks, missing clips and usable clips that the game never selects. Check each detail level, including optimized files used in play. Keep individual character rows even when they share a model.
- [ ] Start with Branka and Milos. Both have Swing, Shoot, Sidestep and Cast clips. Map only the moves their actual abilities and weapons need. Play a hit and a miss through the game's action path. Verify the right weapon, impact timing, reaction and return to idle.
- [ ] Give caravan guard A the three missing gaits and map the existing Swing and Sidestep. Compare the two guards at the same speed. Check the result in a played scene before applying the recipe to the others.

Keep the report alongside the package checks. Flag regressions on current figures and list outstanding gaps by adventure. Use the same report to update the vision count.

## Movement and combat

1. **Four gaits per person (3).** Follow the [chosen clips and pacing](gaits.md). Finish both guards, Dmitri, Elaraen, Sister Mira, Borina, the teamster, Oskar and the townsman. Measure each stride, preserve existing gestures and seated clips, and revisit Poppen's sliding crouch. Play sneak, walk, hurry and sprint through story beats. Pass when all 20 people change gait without jumping phase, their steps sound in time and the known crouch issue has been reviewed on screen.
2. **Combat on every figure (1).** Compare each role's legal actions with [move selection](../packages/stage/src/figures/uses.ts) and [playback](../packages/stage/src/figures/models.ts). Wire existing clips first. Wollandora has Cast but maps only dodge. Supply missing moves by body type. Require a suitable attack or cast for each offensive action, a miss response, a hit and a fall. Give noncombatants defensive reactions. Check the owlbear, drake and horses separately. Pass when every applicable action plays through the game and lands with its effect. Track missing animation work separately from the small mapping change.
3. **Feet on stairs and slopes (3).** Extend the [footstep floor index](../packages/stage/src/surface.ts) to return walkable height and normal near the actor's current level. Follow the path with the body, then adjust hips, knees and ankles with the [leg solver](../packages/stage/src/figures/ik.ts). Hold a planted foot steady and clear the next tread during the swing. Preserve authored falls, seating and airborne frames. Test Thalbern and Poppen climbing and descending Blackthorn's stair hall, crossing a slope and stopping halfway. Check a four-legged rig separately. Measure slide, gaps, penetration and frame time against flat ground.

## Faces and voices

Start this trial alongside movement. Use the current Thalbern hand sculpt, then repeat on Lyra and Poppen. Compare to the [alternate Thalbern head](../asset-library/characters/thalbern-new/README.md) for its keyed brow and mouth motion. Keep the current hands and the detailed painted faces already marked done.

4. **Moving face rig (8).** First prove independent eyelids, eye direction, brows, jaw, lip seal and lip rounding on the current head. Fit movable eyes and lids where eyes are painted on. Check whether the lips separate cleanly and build a mouth interior where needed. Give the game named controls independent of the particular bones or shape keys. Test each control alone and over speech, idle and combat. Review front, profile and three-quarter views at the game's camera distance. Repeat on the second and third faces before adopting the process.
5. **Blinks and idle life (3).** Thalbern already has lid tracks in seven clips at all three detail levels. Preserve deliberate closures in Hit and Fall. Give idle blinks varied timing per actor, with small eye shifts and brow motion. Prevent two blink systems from adding together. Watch a group for a minute, including transitions to movement and back. No synchronized blinks, visible eye gaps or blinking after death.
6. **Heads and eyes follow the speaker (3).** Keep the [listener choices](../apps/desktop/src/stage-facing.ts) and [head, neck and chest turns](../packages/stage/src/figures/gaze.ts). Aim the eyes first, then let the head catch up. Test a seated listener, a tall speaker facing Poppen, a change of speaker and someone leaving the room. Respect hidden characters and combat aim. Verify neutral gaze returns when the target disappears.
7. **Lip sync (8).** Carry the speaking cast ID and timed speech sounds with each voiced line. Test which voice paths supply timings. Align the final audio when timings are missing. Drive mouth poses from the [audio playback clock](../packages/ui/src/sound/narrator.ts), including pauses and streamed chunks. Start with lip closure for M, B and P, open vowels and rounded vowels. Verify close-ups at normal and half speed on desktop, hosted guest and web demo. Only the speaker moves. Narration, skipped lines, interruptions and silence leave mouths at rest.

## Equipment and the remaining cast

8. **Visible equipment (8).** Start the fitting trial before building more bodies. Read worn armor, shield and carried weapon IDs from the [sheet](../packages/gm-core/src/sheet/sheet.ts). Use the ready, stow and attack events to decide what's in hand. Reuse the existing grips. Prove a sword and shield, a two-handed bow and a staff, then fit removable armor to different proportions. Identify baked-in weapons and clothing that must be separated. Test swaps, unequipping, reload and guest reconnect. Check each supported combination through movement, attack and fall for doubled gear, clipping and lost grips.
9. **Every adventure character in 3D (8).** Use the roster report to queue recurring speakers and party members first, then each adventure's remaining cast. Group similar bodies for production. Track beasts separately. Measure time, cost and package size on the first batch before forecasting the rest. Follow [hand review](../asset-library/pipeline/hero-hands.md) and [package sharing](adventure-packages.md). Each batch must pass the applicable movement, face, speech and gear checks. Finish when every in-scope character loads in a played encounter across all four adventures with zero unintended card fallbacks.

## Before marking a milestone done

- Compare the old and new versions in the Asset Library. Inspect the actual game default in a directed close-up and a busy wide shot. Check detail switches, load time and frame time on the M1 target.
- Run the affected asset checks for clips, legs, arms, weapons, mesh and weights. Run Stage and desktop tests and typechecks for runtime changes. Run `pnpm packages:check` for cast changes and the stage checks for changed stagings or camera work.
- Keep a short before and after recording and the coverage report. Update [the public asset guide](../app/assets/page.tsx) when production steps or costs change. Mark [vision milestones](../lib/vision.ts#L604) complete only when the default game demonstrates them.
