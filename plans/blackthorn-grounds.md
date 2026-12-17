# Blackthorn Grounds

Rebuild the visible estate over the existing floor plan. Give all three encounters one live 3D build. Keep the gates, stair, east balcony and drain in the same places. Change who is there, which lights are burning and what the player can discover.

On arrival, everyone wants in. When we return to the grounds, someone has found a way out. Let the player recognize the escape route as the quiet side garden they could have used to get into the ball.

## What the player sees

| Encounter and opening | Where to look first | What changes |
| --- | --- | --- |
| 27. [Entry to the Ball](../content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/entry-to-the-ball.md), `mansion` | Through open iron gates to a bright stair. Masked guests cross the cobbles. Barok stops the party at the foot of the steps. | Give the service path a smaller pool of light beyond the hedge. Leave the balcony bare. Even on a free orbit, the drain looks ordinary. No rope, glove, blue light or exposed stair below. |
| 39. [The Chase](../content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/the-chase.md), `balcony` | Past the rope knot to a dark hood crossing pale gravel, then to the ivy. | Stop arrivals. Shut the house. Let the grate swing shut behind the assassin. Only then let a faint ward catch the iron. Haul the rope up once the party is down. |
| 40. [The Hunt for the Assassin](../content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/the-hunt-for-the-assassin.md), `grate` | Eamon working the seal on the same ironwork. Warm lantern light on the guards. | Put the discarded glove on the garden trail. Keep its green stain local. The blue seal fades, the lid lifts and the first worn steps descend into darkness. Keep the assassin gone and the powder chamber out of sight. |

Use the [arrival](../public/stage/art/welcome-to-kordavos/entry-to-the-ball.webp), [escape](../public/stage/art/welcome-to-kordavos/the-chase.webp) and [hunt](../public/stage/art/welcome-to-kordavos/the-hunt-for-the-assassin.webp) illustrations for color, silhouette and mood. Their cameras differ from play. The escape illustration looks up at the moon. Our camera looks down, so moonlit gravel has to give the hood that same clean outline.

## First playable pass

1. **Protect the layout.** Save the [plan](../packages/stage/src/plans/sets/realm-of-myr-blackthorn-grounds.json), the three stagings, cast marks, walks, sight lines and lenses. Keep all 24 solids, the 5.4 m gallery and its drop edge. Check the fifth party slot on the balcony. The old `scripts/stage-sets/blackthorn-mansion.ts` still writes Cassia and Yeva and rewrites other rooms. Start from the checked-in [set](../packages/stage/src/sets/realm-of-myr/blackthorn-grounds.json).
2. **Make a switchable preview.** Give `realm-of-myr/blackthorn-grounds` a stable build ID and `play: false` in the Asset Library. Keep Original available. Put the shared structure in a set-specific builder through `playedSet`. Apply crowd, props and lighting by staging ID in `builtPlay` before construction. The current set declares 14 walkers, two porters, the rope and the ward light together. Clear those defaults before adding any back. Keep the same build in Stage, Isometric and desktop.
3. **Prove the three openings together.** Block in the gate, one finished window bay, stair and terrace, then build the rail, hedge edge, gravel run and working drain at full detail. Use the real cast. Capture all three openings before repeating bays or detailing the skyline. Play the transition from the ballroom vault to the grate, then through the unsealing. If the eye loses the runner, change the light, planting or rail profile first.

### Two cues to fix before scoring

The [Chase staging](../packages/stage/src/stagings/welcome-to-kordavos/the-chase.json) waits for “disappears” while the intro says “slips through an old drainage grate”. Align the authored exit with the intro. Show the runner only during the escape.

The Hunt assigns “The grate grinds open” to Astrid, whose beats can be dropped if she died. Give the opening an actor-independent cue after Eamon breaks the ward. Derive the settled state from story progress so skip, replay and reload agree. Test the cues on both builds so the art comparison uses the same instant.

## Build for the cameras

These are the proposed critical features for the three scored frames. Freeze them with the matched targets. The framing notes come from projecting the authored cameras at 16:9, before the director or HUD.

| Frame | Critical features |
| --- | --- |
| `mansion` | Pier lamps and forged leaves frame the view. Twin slate spires break the evening sky. Recessed arched windows show depth and varied candlelight. A broken gold reflection across worn setts leads to the stair. |
| `balcony` | A turned stone rail and taut hemp knot hold up close. The hood stays clear of hedge shadows. A continuous gravel path leads to the ivy wall. The rope's lower end falls below frame, so the knot and the runner must carry the cut. |
| `grate` | Thick rusted bars sit in a rebated stone rim. Hinges connect to a real lid over a recessed stair. Ivy roots grip damp joints without hiding the mechanism. The ward lights nearby iron and the edge of the stone without washing out faces. |

**Court.** The cast stands about 29 to 35 m from the opening camera. Save facial detail for `barok` and `guard`. Aim side light across black armor and the crest. Give the stair real tread edges and contact shadows. Carry the ballroom's marble, black and gilt through the doors. Work both cultures' emblems into the gate. Check the reverse toward the carriage street. Keep the center open for the party and guest traffic.

**Garden.** Repeat the ballroom's east doors, balusters and warm window light across the cut from Death to the Murderer. Keep moon direction consistent. Use clipped yew, gaps between cypresses and a darker old Valkaran wall beneath the new stonework. Keep harbor haze beyond the walls. Check the `garden` shot from the staff route and the `assassin` shot at ground level.

**Drain.** Set the iron in the paving against the foot of the retaining wall. Keep the lid centered at `[23.8, -9.4]`, the exit approach at `[22.4, -9.4]` and the glove at `[18, 0]`. Cut the paving and ground beneath the lid so the stair has depth. Keep the swing clear of Eamon. Use `astrid` and `eamon` for reactions. Astrid's head falls above the nominal grate frame.

Start with the kit's market setts, fieldstone, coarse rust and hemp. Test a single bay in grazing light before instancing repeated parts. Spend geometry on silhouettes and fittings near the lens. Check Patch first for missing assets. Follow the [prop workflow](../asset-library/props/README.md) for the hinged grate. Keep the current illustrated NPCs visible alongside the party figures. Log fallbacks and recheck faces, overlap and performance when their models land.

## First review

Show three matched pairs in the Asset Library, Original and preview, with the cast. Include a short replay of the escape and a still of the opened drain. Check the full estate in Isometric. From the front, the two gate lamps should bracket the stair. From above, the same pale path should connect the service entrance, the rope landing and the drain. From the ground, the hedge should hide the drain until the party comes around it. Fix any failure here before painting targets.

## What counts as finished

- **Art.** Match the [Auction Hall review](../asset-library/scorecards/environment-review.md#black-market-auction-hall-16-december-2026). Make one fixed target from each High opening with cast at device scale 2. Get approval before spending credits. Check alignment, compare whole frames and three native crops per view, then use fresh blind judges. Require **8/10 or better on each opening and every critical feature passing**. Record shape, materials, light, detail and close-up separately. Follow the [dream loop](../.agents/skills/stage-dream-loop/SKILL.md) for preservation, rebuilds and the five-round limit. Track which build plays separately from whether it clears the bar.
- **Story.** Test invitation, bluff, guest and staff routes, the silent guard without Barok, immediate pursuit and staying with Thaddeus. Run the Hunt with and without Astrid. Check the glove and exit hotspots, the sealed and open states, and the cut to the first torchlight in *Into the Catacombs*. Test three and five heroes alongside the default four. Watch actual cuts, midpoint frames, speaker shots and free orbit. Check all three encounters in sequence and after loading directly.
- **Performance.** Run all 23 authored views (8 + 7 + 8) on Balanced and High, still and moving. That gives 92 checks per build. Require at least 12 FPS with cast, at most 300 calls and 2.5 million triangles, cast light at least 45 and no shader errors. Inspect skipped figures. Record the slowest shot and the weakest view.
- **Delivery.** Follow the [comparison checks](../asset-library/README.md#building-a-live-comparison), including candidate layout and sight checks, Stage and Isometric switching, desktop package loads and the ordinary `look=play` route after promotion. Run the Kordavos bridge and desktop tests for the cue changes. Compare one complete build blind against Original. A tie keeps Original. Save the camera sheet, targets, first and best frames, scores and remaining gaps in the environment review. Tick encounters 27, 39 and 40 only after verifying them in play.
