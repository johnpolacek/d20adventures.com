# Environment review

Aim for **8/10 in every judged view** and a pass on each critical visual feature. The strongest playable build goes into the game. Record the [comparison and verification](../../.agents/skills/stage-dream-loop/SKILL.md#verify-the-build) separately from the visual target. Keep the last measured scores attached to the version that earned them.

## Covert Cargo’s last scene by the river, Opus 5.6, 1 January 2027

[The new riverside](/settings/realm-of-myr/assets?env=valkarr-riverside&view=stage&scene=covert-cargo/the-end-riverside) is a preview. The game still ends on [the old forest path](/settings/realm-of-myr/assets?env=old-forest-path&view=stage&scene=covert-cargo/the-end). The targets are paintings John chose, [into the forest](/stage-lab/valkarr-riverside-opus-5.6-target-onward.png) and [back to the river](/stage-lab/valkarr-riverside-opus-5.6-target-river.png).

| Camera | Round 0 | Round 1 | Round 2 | Round 3 | Round 4 | Round 5, kept | Next fix |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Into the forest | 5.0 | 5.4 | 6.2 | 6.1 | 6.0 | 6.4 | Separate the great oak’s roots, with dark gaps, and raise the moss in clearer hummocks. |
| Back to the river | 4.9 | 5.8 | 5.9 | 5.9 | 6.4 | 6.1 | Give the far bank real crowns and depth, and blend the river from grey to pink. |

No view reached 8 in the five rounds allowed. The great oak’s roots fail in both views, the moss in the first, and the far bank and river in the second. Round 5 beat every earlier round side by side. In a blind choice it beat the ending in play on all three questions: the same forest as The Midnight Summons, dawn, and finish. [Full scorecard](valkarr-riverside-opus-5.6.md).

All six cameras pass on Balanced and High with motion and three heroes. The slowest is 34.4 fps on High, the most is 142 draws and 2.03 million triangles, and the darkest hero measures 65 against a minimum of 45. The heroes stand at `lod1` on High too (`lean`), since three at full detail took it to 3.0 million. That leaves about 450,000 triangles for the next fixes.

## Mordava’s river pier, Opus 5.6, 22 December 2026

[With the tug](/settings/realm-of-myr/assets?env=mordava-river-pier&view=stage&scene=covert-cargo/the-shipment&look=current) and [after it has gone](/settings/realm-of-myr/assets?env=mordava-river-pier-empty&view=stage&scene=covert-cargo/overboard&look=current). John chose this build for the game after comparing both. Press B to compare with Opus 5.5. The target is the adventure’s own first picture of the shipment.

| Camera | Round 1 | Round 4 | Final | Opus 5.5 | Next fix |
| --- | ---: | ---: | ---: | ---: | --- |
| River | 6.3 | 6.4 | 7.0 | 4.5 | The bow is a large plain slab, and the cabin’s reflection is patchy. |
| Pier | 6.7 | 6.3 | 7.0 | 5.0 | The rail steps near the bow, and the ivied trunk is dark. |
| Tug | 6.3 | 6.5 | 7.5 | 5.0 | The trim lifts near the bow. |
| Crate | 5.0 | 6.1 | 6.5 | 5.0 | The light is even where the target has a pool of it, and the chain ends float. |
| Empty river | | | 7.5 | 5.0 | A bare length of bank shows behind the pier. |

No view reached 8. The final and Opus 5.5 scores come from one blind comparison with the versions shuffled, which the new build won in all five views. Afterwards the hanging moss was darkened, and far trees, rushes and willow limbs were lightened to bring the empty river from 3.0 to 2.47 million triangles with motion. The final scores were taken before that change.

The empty set passed every camera on Balanced and High with motion, 19.7 fps at its slowest. With the tug, Balanced passed throughout. On High, two far glimpses of Poppen in the reeds are under the light bar of 45: 29 in the shipment’s exchange, where Opus 5.5 measures 24, and 37 in the fake’s view of Aelar. The crate scene draws up to 3.1 million triangles against 2.5, as Opus 5.5 does, because a cast of three loads heroes at full detail. Its cabin ran at 11.6 fps. Other High views that fell under 12 fps in the long run passed when repeated on a quieter machine.

The first floor plan read water between the deck and pier boards, so a hero aboard counted as swimming. A sheet under each now makes them solid, and rushes and ropes are marked `floor: false`. Every rules test passes on the new plan.

## The Kordavos riverfront, 19 December 2026

[The Eastern Quay](/settings/realm-of-myr/assets?env=kordavos-riverfront&scene=welcome-to-kordavos/the-eastern-quay&view=stage&look=current) and [The Fugitives](/settings/realm-of-myr/assets?env=kordavos-riverfront&scene=welcome-to-kordavos/the-fugitives&view=stage&look=current) play Codex 6. Press B for the original. The Road to Kordavos package uses the same landing in sunlight and keeps the glide from quay to city.

The references are existing paintings of the [docks](/stage-lab/kordavos-docks-target-quay.png) and [river pier](/stage-lab/barge-target-pier.png). The compositions differ. These scores judge finish only. Rounds 1 and 2 tested the layout. Those rounds, the remaining views and the final roof and reverse view repairs are unscored.

| Camera | Round 0 | Round 3 | Round 4 | Next fix |
| --- | ---: | ---: | ---: | --- |
| City by day | 4.7 | 6.2 | 6.1 | Bring out the keep through the haze and vary the tiled roofs. Canvas and crane passed. |
| Eastern Quay | 5.0 | 5.5 | 6.5 | The shared wagon bench clips its canvas. Refine the sack and barrel grain. Paving and figures passed. |
| Fugitives | 6.5 | 6.9 | 8.1 | Postern, lit barge and figures passed. Pick out the hull edges against the water. |

Round 3 won all four blind comparisons with the original. Round 4 won all four against round 3. Replacing the masonry paving shifted the procedural roof tiles. Keeping the old paving on the stairs and using a separate material for the quay restored the pattern. Added the downriver warehouses behind the speakers. All four preservation checks passed after the repairs. The finished build won all four blind comparisons with the original.

The road, both quay marks and the ships remain reachable from every party slot. The tower mark sits inside masonry as in the original. The four Welcome heroes use figures on both tiers. The Road test party used Lyra, Poppen and Thalbern.

All 15 cameras passed with motion and cast. The slowest view was the Fugitives party on both tiers, 50.8 fps on Balanced and 28.1 on High. The River Approach quay peaked at 195 draws and 2.10 million triangles on High. The lowest cast light was 66 against a minimum of 45.

## Thalbern’s Forest Home, 19 December 2026

[Back Home](/settings/realm-of-myr/assets?env=thalberns-forest-home&view=stage&scene=the-midnight-summons/back-home&look=current&shot=home) and [Preparing for the City](/settings/realm-of-myr/assets?env=thalberns-forest-home&view=stage&scene=the-midnight-summons/preparing-for-the-city&look=current&shot=woods) play Astra 6.3 with the weathered finish. The previous look is dated 2026-12-19. Both endings already include the overnight rest. Check them with the story clock advanced eight hours. A preview with a fresh clock hid the bug.

| View and target | First pass | Second | Third | Fourth | Played |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Cottage](/stage-lab/forest-home-astra-6.3-target-home.png) | 6.7 | 7.2 | 7.2 | 7.6 | 7.2 |
| [Woods](/stage-lab/forest-home-astra-6.3-target-woods.png) | 5.9 | 6.4 | 6.6 | 7.2 | 6.8 |

The fourth pass scored higher in isolation but lost the blind comparison to the third. Broad pools of light washed out the steps and drew the eye down the path. Narrower patches won the fifth pass against the third. The ranger, door and lamp, gear, canopy layers, path and cottage all passed. Porch and ranger close-up were checked for continuity only. Next, crease the canvas pack, break up the paving joints and roughen the foreground bark.

Both endings passed all four cameras on Balanced and High. The slowest view was the High porch in Preparing for the City at 34.7 fps. Peak cost was 161 draws and 1.67 million triangles. Thalbern measured 96 to 109 against a minimum of 45.

## Welcome to Kordavos story props, 18 December 2026

[Six in-game views](kordavos-story-props.jpg) from the Balanced renderer. The padlock reveals the Oath Stone only if the shipment arrived. The journal appears when the shelf moves. Its open model shows the Key and the star. The auction case keeps its chain at the lectern and travels to Silverhand’s table. Joran lowers his empty hand when he gives up the Key.

## Next art passes

The game has played Opus 5.6’s build of every Kordavos and Blackthorn place since 27 December 2026. The Codex rows for those places are for the versions kept in the Asset Library.

Opus 5.6 rebuilt the Gates, the square and the clan conflict as one place on 21 December 2026. Recheck the same views after a change. Keep a row open until all its views and critical features meet the target.

| Place and reviewed version | Last scores out of 10 | Next work |
| --- | --- | --- |
| [Grand Square](#grand-square-17-december-2026), Codex 6 | Unscored | Check the rail glare behind Joran’s hand and the funeral candle glow against matched paintings. Recheck the speakers when their figures are ready. |
| [Catacombs](#catacombs-and-forgotten-temple-17-december-2026), Codex 6 | Unscored | Give the listening crystals depth, weather the hall walls and replace the illustrated cast, especially Joran holding the Key. |
| [Kordavos Watchhouse Cell](#kordavos-watchhouse-cell-17-december-2026), Codex 6.1 | Cell 6.0, captain 5.1 | Cast stronger bar shadows across broken reflections. Give Kral a distinct head and armor. |
| [Blackthorn Mansion](#blackthorn-mansion-interiors-17-december-2026), Masquerade | 6.0 to 8.3, mean 7.37 | Give the balcony a deeper skyline. Refit chair studs, paper edges, barrel seams and the cellar lintel. |
| [Face-to-Face with Silverhand](#face-to-face-with-silverhand-17-december-2026), Codex 6 | Unscored | Keep the light on the guard and near end of the table below the candle. Recheck with matched paintings. |
| [The Ambush](#the-ambush-17-december-2026), Codex 6 | Unscored | Soften the reflection on the near parapet. Check both archers when their figures are ready. |
| [Shadowing Silverhand](#silverhands-trail-16-december-2026), Codex 6 | Unscored | Break up the gutter reflection at the crossing. Check the scout and guards again when they have figures. |
| [The Hideout](#silverhands-trail-16-december-2026), Codex 6 | Unscored | Compare the lantern spill and paving against matched paintings. Vary the size and shape of the stones near the door. |
| [Clan Conflict](gates-fair-opus-5.6.md), Opus 5.6 | Standoff 5.4, party 5.2, crowd 6.5 | Give the door’s iron thickness and worn edges, lighten the shutters, mend the round patch in the setts and put sun on the walls. |
| [Harvest Festival](harvest-fair-opus-5.6.md), Opus 5.6 | Jewels 6.1, party 6.3, square 6.6 | Match the gate wall in shade to its sunlit side. Give the house behind the jewel stall its dark studs and lattice windows. |
| [Gates of Kordavos](gates-fair-opus-5.6.md), Opus 5.6 | Unscored | Calm the masonry at a distance, thicken the oak crowns and soften the pedlars’ cloth. |
| [Dragonbone Inn](dragonbone-inn-opus-5.6.md), Opus 5.6, to compare | Room 5.9, hearth 5.6, table 6.2 | Rebuild the fire with layered flames and deep embers that light the firebox. Close up the chimney's stones in rough mortar. |
| [Old Standing Stones](old-standing-stones-opus-5.6.md), Opus 5.6, to compare | Stones 5.8, river 5.8, meeting 5.6 | Give the oaks forked trunks, visible limbs and sky between their leaves. Fill the turf between tufts with short fine blades. |
| [Forest Home](thalberns-forest-home-opus-5.6.md), Opus 5.6, to compare | Home 6.3, porch 5.9, woods 5.4 | Build the tree crowns from layered sprays with gaps between. Run the oak's roots out of its trunk. Break the sun on the front into smaller flecks. |
| [Marquis Road](marquis-road-opus-5.6.md), Opus 5.6, to compare | Caravan 7.1, fortune-teller 6.5 | Give the near spruces even, drooping tiers and cool the leaves in shade. Furrow the trunks behind Borina and melt the lights into the gaps. |
| [Old forest path](old-forest-path-opus-5.6.md), Opus 5.6, to compare | The path 5.7, looking back 5.2 | Break the moss into ragged clumps over near black bark. Remodel the blunt front root, wet and break up the trail, and darken the far trunks with bright slits between. |
| [Kordavos riverfront](kordavos-riverfront-opus-5.6.md), Opus 5.6 | City 6.9, quay 7.3 | Lay a gold path of sun on the river with broken ripples, close the view upriver with a bridge, and clean up the gilding on the near stern. |
| [Silver Serpent Tavern](silver-serpent-tavern-opus-5.6.md), Opus 5.6 | Hall 7.7, bar 7.4 | Draw the near table’s candlelight into one tight pool with long mug shadows. Dull the foam in the mugs people hold. Break the moonlight on the floor with rigging shadows. |
| [Blackthorn Ballroom](blackthorn-ballroom-opus-5.6.md), Opus 5.6 | Ballroom 6.9, Astrid 5.9, stage 5.6 | Give the guests’ cloaks real falling folds and satin sheen. Shape their arms and masks. Add gold haze and a strong light from the far windows. |
| [Blackthorn stair hall](blackthorn-stair-hall-opus-5.6.md), Opus 5.6 | Hall 7.4 | Mirror the candles in the floor as long sharp streaks broken by the marble. Pattern the stair carpet and carve the balusters. |
| [Blackthorn corridor](blackthorn-corridor-opus-5.6.md), Opus 5.6 | Astrid’s door 6.9, Thaddeus’s door 7.2 | Give the candles by Astrid’s door a near white core and ragged spill. Break the haze into drifts. Lift the near walls in the long view. |
| [Blackthorn study](blackthorn-study-opus-5.6.md), Opus 5.6 | Study 7.7, desk 7.5 | Break the daylight on the floor into hard shapes. Let the walls between the candles go near black. Give the desk’s crest a solid shield. |
| [Blackthorn wine cellar](blackthorn-wine-cellar-opus-5.6.md), Opus 5.6 | Cellar 7.2, party 7.1 | Set the hot gold against slate blue and near black. Fill the far arch with kegs, bottles and candles. Vary the bottles and make them sparkle. |
| [Blackthorn grounds](blackthorn-grounds-opus-5.6.md), Opus 5.6 | House 7.7, garden 7.3, hunt 7.5 | Give the dusk a bright amber horizon with haze over the towers. Round the hedges and break their edges with leaves. Soften the paving’s relief and fill its joints with moss. |
| [Blackthorn catacombs](blackthorn-catacombs-opus-5.6.md), four places, Opus 5.6 | Powder vault 6.2, labyrinth 6.6, sealed door 6.2, great hall 6.0 | Open the powder vault past its flat wall and give its floor mirror pools. Melt the labyrinth’s bright mouth into the rock. Drop the bar at the door’s sill. Raise mounds on the hall’s floor. |
| [Kordavos docks](kordavos-docks-opus-5.6.md), Opus 5.6 | Quay 7.2, standoff 6.5, hatch 6.5 | Ease the rake of the bow and carve its gilding deep. Give the far city windows, roofs and shade. Wet the standoff’s planks so they catch the gold light. |
| [Great square of Kordavos](kordavos-square-opus-5.6.md), Opus 5.6 | Funeral 8.4, dawn 8.2 | Dawn: carve the balcony’s brackets into scrolls, darken its curtains and pale the castle’s foot with haze. Funeral: tidy the balcony’s ragged edges and smooth out the pall at the coffin’s foot. |
| [Lower city of Kordavos](kordavos-streets-opus-5.6.md), four streets, Opus 5.6 | Waterfront 7.9, ambush 6.8, night 8.0, lower districts 6.5, the marked stone 4.7 | Night: break up the gutter with wet stones and draw in the amber on the right of the road. Waterfront: round the arches along the harbour wall. Ambush: shape the arrow’s vanes and nock. |
| [Watchhouse cell](kordavos-watchhouse-cell-opus-5.6.md), Opus 5.6 | Cell 8.1, captain 8.1 | Calm the blue-white glints on the flags and give the lamp’s flame its tongues. Warm the undersides of the beams. Deepen the desk’s grain. |
| [Silverhand’s hideout](kordavos-silverhand-hideout-opus-5.6.md), Opus 5.6 | Silverhand 6.2, room 8.1, table 7.5 | Splinter the thick plank ends of the table. Give the chart a clear edge, the cartridges stepped rings and the coins their relief. |
| [Black Market](kordavos-black-market-opus-5.6.md), Opus 5.6 | Gate 7.2, stalls 7.3, treasure counter 7.1 | Stain and fade the gate’s gold curtain. Brighten the sky over the lane and fill its middle with people. Weave the gold cloth on the counter finely and crumple it. |
| [Auction house](kordavos-black-market-auction-opus-5.6.md), Opus 5.6 | Hall 6.9, gallery 7.2, lectern 6.9 | Dim the people at the back and the upper walls. Cut the gallery’s carving deeper. Break up the split in the slab and let its top go near black. |
| [Old Grand Library](old-grand-library-opus-5.6.md), Opus 5.6 | Hall 7.5, stacks 7.7 | Give each lamp in the stacks a hot core and a short pool. Bow the balcony over the far doors and carve it deeply. Turn the navy vaults and columns to black brown. |
| [Forgotten Temple](forgotten-temple-opus-5.6.md), Opus 5.6 | Hall 7.9, oak pillar 7.0, altar 8.1 | Carve deep furrows up the near trunk and take off its wet shine. Thin the boughs so the painted vault shows from the door. Score it again in its darker light. |
| [Morning at the Dragonbone](dragonbone-morning-look.md), round 2c | Hearth 5.0, room 5.5, table 6.0 | Give the embers the color and texture of banked coals. Check the firebox in daylight. |
| [Black Market](#black-market-16-december-2026), Codex 6 | Entrance 8.2, Grendar 7.7 | Separate the coin rims and join the cloth trim at the corner. Check amber spill on the pleats. |
| [Lower Districts](#lower-districts-16-december-2026), Codex 6 | Unscored | Paint matched targets for the street, Mara and the dagger stone. Shape the laundry and recheck Mara against the crowd with figures. |
| [Wrecked docks](#wrecked-docks-16-december-2026), Codex 6 | Unscored | Paint matched targets for standoff, Astrid and hatch. Pit the corroded steel and check the ends of the broken bars. |
| [Kordavos Docks](kordavos-waterfront.md), Codex 6 | Quay 6.0, Warehouse 14 6.4 | Model overlapping sail folds. Break up water reflections and improve contact shadows and warehouse wood. |
| [Silver Serpent Tavern](kordavos-waterfront.md), Codex 6 | Bar 6.2, hall 6.3 | Vary floor wear. Improve the brass, candle pools, serpent relief and shadows under boots and posts. |

The Gates used an isometric rubric. The two square scenes now use the same rubric, each with its own cast and painted viewpoints. These scores guide the next review of each place. They measure different things across places.

## Grand Square, 17 December 2026

[Openings, balcony and bier](kordavos-endings.jpg) · [All 11 cameras, original through played](kordavos-endings-cameras.jpg)

| Encounter | Played | Earlier |
| --- | --- | --- |
| 47. The New Dawn | [Codex 6](/settings/realm-of-myr/assets?env=kordavos-square-dawn&view=stage&scene=welcome-to-kordavos/the-new-dawn&look=current) | [Original](/settings/realm-of-myr/assets?env=kordavos-square-dawn&view=stage&scene=welcome-to-kordavos/the-new-dawn&look=original) |
| 48. Vengeance of the Blackthorn | [Codex 6](/settings/realm-of-myr/assets?env=kordavos-square-funeral&view=stage&scene=welcome-to-kordavos/vengeance-of-the-blackthorn&look=current) | [Original](/settings/realm-of-myr/assets?env=kordavos-square-funeral&view=stage&scene=welcome-to-kordavos/vengeance-of-the-blackthorn&look=original) |

The Grand Square shares Harvest Square’s setts and lime render. The fanlights, gables and iron balcony face the same crowd marks in both endings. Dawn picks out the Valkaran banners and Joran’s raised Key. Cold daylight and four candle stands frame Astrid and the gilded bier at the funeral.

The first pass left the paving slabs fighting for the same surface. Recessing the flags and trimming the approach cleared the party views. The door rings now have mounts and the pall clears the lid. All 11 views passed preservation and won the blind comparison with Original. A final repair carried two chimney shafts up to their caps in the crowd reverse. That view won its repeat comparison and passed preservation. No matched paintings were commissioned. All views remain unscored against painted targets.

Chrome at device scale 2, with the cast and adaptive resolution. The still run used ordinary play. The motion run used the preview of the same build, with a repeat of the repaired crowd view. Light is the lowest measured cast value. Both openings keep the four party figures. Joran, Seraphina and Astrid use illustrated cards.

| Tier | Slowest camera | FPS | Peak calls | Peak triangles | Light |
| --- | --- | ---: | ---: | ---: | ---: |
| Balanced, still | Funeral square | 46.0 | 71 | 0.23M | 103 |
| High, still | Dawn square | 38.1 | 76 | 0.23M | 103 |
| Balanced, motion | Dawn crowd | 49.6 | 84 | 0.31M | 102 |
| High, motion | Dawn square | 31.4 | 89 | 0.31M | 103 |

Both looks kept the camera position, aim and lens through eight switches in Stage and Isometric. All 86 sight lines were clear. The solid bier still blocks direct walks through it. The four packages contain 42 distinct played sets, including the Riverfront in The Road to Kordavos, which carries its own plan.

## Catacombs and Forgotten Temple, 17 December 2026

[Six openings](kordavos-catacombs-route.jpg) · [44 cameras and four state changes](kordavos-catacombs-cameras.jpg) · [18 matched pairs](kordavos-catacombs-comparison.jpg) · [Route map](../../plans/kordavos-catacombs.svg)

Opus 5.6’s [Forgotten Temple](forgotten-temple-opus-5.6.md) took this one’s place in the game on 26 December 2026. The measurements below are of Codex 6’s.

Build `523035c5` makes `codex-6` the default. Each cut keeps a shared landmark. The labyrinth and seal use the same fork and bends. The iron leaf reappears open behind the party in the hall. The priest’s stair skips the hall. Both paths reach the same temple arch. The altar stays fixed for Joran’s entrance.

| Encounter | Played | Earlier |
| --- | --- | --- |
| 41. Into the Catacombs | [Codex 6](/settings/realm-of-myr/assets?env=catacombs-powder&view=stage&scene=welcome-to-kordavos/into-the-catacombs&look=current) | [Original](/settings/realm-of-myr/assets?env=catacombs-powder&view=stage&scene=welcome-to-kordavos/into-the-catacombs&look=original) |
| 42. Through the Labyrinth | [Codex 6](/settings/realm-of-myr/assets?env=catacombs-labyrinth&view=stage&scene=welcome-to-kordavos/through-the-labyrinth&look=current) | [Original](/settings/realm-of-myr/assets?env=catacombs-labyrinth&view=stage&scene=welcome-to-kordavos/through-the-labyrinth&look=original) |
| 43. The Sealed Door | [Codex 6](/settings/realm-of-myr/assets?env=catacombs-sealed-door&view=stage&scene=welcome-to-kordavos/the-sealed-door&look=current) | [Original](/settings/realm-of-myr/assets?env=catacombs-sealed-door&view=stage&scene=welcome-to-kordavos/the-sealed-door&look=original) |
| 44. Big Empty | [Codex 6](/settings/realm-of-myr/assets?env=catacombs-hall&view=stage&scene=welcome-to-kordavos/big-empty&look=current) | [Original](/settings/realm-of-myr/assets?env=catacombs-hall&view=stage&scene=welcome-to-kordavos/big-empty&look=original) |
| 45. Forgotten Temple | [Opus 5.6](/settings/realm-of-myr/assets?env=forgotten-temple&view=stage&scene=welcome-to-kordavos/forgotten-temple&look=current) | [Codex 6](/settings/realm-of-myr/assets?env=forgotten-temple&view=stage&scene=welcome-to-kordavos/forgotten-temple&look=codex-6), [Original](/settings/realm-of-myr/assets?env=forgotten-temple&view=stage&scene=welcome-to-kordavos/forgotten-temple&look=original) |
| 46. Final Confrontation | [Opus 5.6](/settings/realm-of-myr/assets?env=forgotten-temple&view=stage&scene=welcome-to-kordavos/final-confrontation&look=current) | [Codex 6](/settings/realm-of-myr/assets?env=forgotten-temple&view=stage&scene=welcome-to-kordavos/final-confrontation&look=codex-6), [Original](/settings/realm-of-myr/assets?env=forgotten-temple&view=stage&scene=welcome-to-kordavos/final-confrontation&look=original) |

### Visual checks

The first blind review chose the rebuild in 17 of 18 views. Eamon lost half his face in shadow. The first correction restored his face but washed out Lyra’s hair and hid her trim. Moving the lights apart restored both figures. The six seal and hall views then won their comparison and passed preservation, as did the other twelve. All shots remain unscored against painted targets. No paid generation ran.

The sheets show the hall before the rise and a populated view for the fight. The top of the service stair and the reverse at the landing use the discovered route. The library shows a full reference cast. In desktop play the displayed turn controls the reveal.

### Measurements

Chrome, device scale 2, game renderer with cast. Each row covers 44 camera positions. Figures are the slowest sample, peak calls and triangles across the row, and the lowest measured cast light. The still sweep includes the earlier hall scuffs and brazier placement. The motion sweep covers the final geometry. Reruns replace the affected maze and seal samples.

| Tier | Motion | Slowest view | FPS | Peak calls | Peak triangles | Light |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| Balanced | Off | 43 sigils | 56.1 | 60 | 0.24M | 52 |
| High | Off | 43 sigils | 41.2 | 65 | 0.24M | 51 |
| Balanced | On | 42 Astrid | 16.8 | 96 | 0.49M | 52 |
| High | On | 43 door | 37.2 | 101 | 0.49M | 51 |

The isolated Balanced rerun of Astrid measured 59.9 FPS. Every view exceeded 12 FPS and stayed below 300 calls and 2.5M triangles. All active rooms passed shadow, bounce and reflection checks. The Asset Library loaded all six encounters. Switching twice with B after moving the camera preserved the seal and temple lenses and returned within 1 cm of the starting positions.

### Play checks and remaining work

A scripted desktop test starts at the hunt, follows both legal paths through the confrontation and reopens each save. It checks encounter order, arrival positions, Joran’s absence before 46 and the landing after the bypass. Other tests cover the map trail, fuse states, seal results, dormant guardians, altar offering and movement through waypoints. The local package includes all five played looks. The plan generator changed two set plans and three encounter descriptions.

Stage plans, geometry, director, package checks, Asset Library tests, desktop, Stage and GM core unit tests and typechecks passed. The GM replay differs at the earlier Oskar Venn gate prompt. The remaining GM checks, server adapter and Convex typecheck passed separately. Map validation still reports stale Dawn and Valkarr Woods references and an outdated encounter index.

The rooms connect by camera cuts. Direct walk checks still encounter walls around bends and the dais. The story controls the fuse timing and the opening of the seal. The snuff and detonation are settled states. The four saboteurs, Astrid, Eamon, the dead and Joran use illustrated fallbacks. Joran now switches to an empty-handed card after placement or transfer. The Key on the altar is a separate model. A rigged Joran is still outstanding. Check combat cover around the low pillar footprints, the full choice matrix, hosted join, and a live narrated playthrough separately.

## Kordavos Watchhouse Cell, 17 December 2026

[Codex 6.1](/settings/realm-of-myr/assets?env=kordavos-watchhouse-cell&view=stage&scene=welcome-to-kordavos/kordavos-watchhouse-cell&look=current&shot=cell) plays. Press B for [the first build](/settings/realm-of-myr/assets?env=kordavos-watchhouse-cell&view=stage&scene=welcome-to-kordavos/kordavos-watchhouse-cell&look=codex-6&shot=cell). The final pass restored the iron highlights and kept the brass keyhole, layered ledger and dressed stone. All five cameras passed preservation.

Two matched paintings set the 8/10 target. The opening scored 6.0. The grille, lock and five silhouettes passed. Concentrate the light at the wick and break up the glare along the wet joints. The captain scored 5.1. Kral sits on the watch stool using Garlan's rig. His face and armor, the ledger, quill and desk, and the lantern spill and shadow on the stone still need work. The lock, pallet, party and five speaker views are unscored.

All 43 sight lines cleared. All 20 walks inside the cell cleared. The ten routes to or from Kral cross the bars. The slowest High view with cast was the opening at 44.4 FPS, or 50.2 with motion. Balanced held at least 59.8 FPS. Peak cost with motion was 90 calls and 0.29M triangles. The lowest measured light was 49 on Lyra.

## Blackthorn Mansion interiors, 17 December 2026

[Masquerade](/settings/realm-of-myr/assets?env=blackthorn-ballroom&view=stage&scene=welcome-to-kordavos/inside-the-ball&look=masquerade) · [Original](/settings/realm-of-myr/assets?env=blackthorn-ballroom&view=stage&scene=welcome-to-kordavos/inside-the-ball&look=original) · [Build plan](../../plans/blackthorn-interiors.md)

[All 75 cameras](blackthorn-interiors-cameras.jpg) · [Adventure art, first and selected views](blackthorn-interiors-review.jpg) · [Curtain, quarters, drawer, cot and archive](blackthorn-interiors-reveals.jpg)

Masquerade won the blind comparison in all six sets. The final mean is 7.37/10. Four of 18 views reached 8. The house still falls short of the target of 8 in every view and a pass on every critical feature. The other 57 authored views and the discovery views are unscored. The adventure illustrations give art direction at different camera angles. This review used those existing pictures and live frames with the cast, without commissioning matched paintings. No generation credits spent.

### Art and reversions

The six groups follow the rows below. Each group has three shots. Round 0 established the first frames. Round 1 replaced the wall finish, fixed the banner, added the tree seal and turned the drake to fit the bars. It beat Original in all six groups. Round 2 won all six comparisons against round 1 but lost the earlier chair leather, barrel staves and tower profile. Round 3 restored those details, lit the room in smaller pools, shaded the moving curtain and rebuilt the cabinet and gallery. Reviewers chose it in all six groups against round 1 and all six against Original. Preservation passed.

Round 4 turned the bottle shoulders, rims and necks, added corks, framed the balcony and lit the towers. Those two groups won. Shortened the threshold stripes after the preservation review and rechecked the stairs at full size. The study lost the blind review and the chair lost its ornament. Restored the entire round 3 study. The ordinary game uses the same balcony in both ballrooms. The scores for the final cellar and balcony come from a fresh judge. Independent scores vary even for a nearly identical view.

| Encounter and shot | R1 | R2 | R3 | Selected | Shape / materials / light / detail / close-up | Critical review and next fix |
| --- | ---: | ---: | ---: | ---: | --- | --- |
| 28 ballroom | 7 | 7 | 7.9 | 7.9 | 1.8 / 1.5 / 1.6 / 1.6 / 1.4 | Pass. Round the blunt arch joints and finish their undersides. |
| 29 astrid | 8 | 8 | 8.3 | 8.3 | 1.8 / 1.6 / 1.4 / 1.8 / 1.7 | Pass. Add light to the hair and soften the polygonal floor shadow. |
| 31 stage | 6 | 6 | 7.6 | 7.6 | 1.7 / 1.4 / 1.4 / 1.6 / 1.5 | Pass. Break up the regular pleats behind the instrument. |
| 32 hall | 7 | 7 | 7.2 | 7.2 | 1.8 / 1.4 / 1.2 / 1.5 / 1.3 | Pass. Strengthen the reflection across the marble. |
| 32 down | 3 | 7 | 7.0 | 7.0 | 1.5 / 1.4 / 1.6 / 1.2 / 1.3 | Pass. Vary the angular plaster cracks beside the sconce. |
| 32 gallery | 6 | 6 | 7.2 | 7.2 | 1.8 / 1.4 / 1.2 / 1.4 / 1.4 | Pass. Spread the window light across the upper steps. |
| 33 astridDoor | 8 | 8 | 8.2 | 8.2 | 1.8 / 1.6 / 1.7 / 1.6 / 1.5 | Pass. Smooth the joints of the branching oak. |
| 34 thaddeusDoor | 6 | 8 | 7.5 | 7.5 | 1.6 / 1.5 / 1.6 / 1.5 / 1.3 | Pass. Join the brass strips beneath the handles. |
| 34 guards | 9 | 9 | 8.0 | 8.0 | 1.7 / 1.6 / 1.6 / 1.6 / 1.5 | Pass. Recover grain in the shaded paneling. |
| 35 study | 6 | 6 | 7.2 | 7.2 | 1.6 / 1.4 / 1.5 / 1.5 / 1.2 | Pass. Shape the chair and deepen the harbor view. |
| 35 desk | 6 | 6 | 6.5 | 6.5 | 1.4 / 1.3 / 1.4 / 1.4 / 1.0 | **Miss.** Seat the studs in the wings and separate the sheets of paper. |
| 35 cabinet | 5 | 5 | 7.0 | 7.0 | 1.5 / 1.3 / 1.5 / 1.5 / 1.2 | Pass. Give the blue orb a more dimensional highlight. |
| 36 cellar | 8 | 8 | 8.6 | 7.2 | 1.7 / 1.3 / 1.6 / 1.4 / 1.2 | **Miss.** Reduce the deep black gaps between staves. |
| 36 farRack | 6 | 5 | 6.3 | 8.1 | 1.7 / 1.6 / 1.7 / 1.6 / 1.5 | Pass. Carry the glass detail into the candle stand and post. |
| 36 stair | 7 | 8 | 8.4 | 7.2 | 1.6 / 1.3 / 1.7 / 1.4 / 1.2 | **Miss.** Correct barrel ribs and stretched lintel grain. |
| 37 stage | 6 | 6 | 7.4 | 7.4 | 1.7 / 1.4 / 1.5 / 1.5 / 1.3 | Pass. Separate the dark guests from the curtain. |
| 38 fall | 4 | 6 | 7.1 | 7.1 | 1.6 / 1.4 / 1.5 / 1.3 / 1.3 | Pass. Vary the nap of the carpet behind the speaker. |
| 38 balcony | 6 | 6 | 5.2 | 6.0 | 1.4 / 1.0 / 1.3 / 1.3 / 1.0 | **Miss.** Give the blue highlights a source. Add depth to the tower faces, rail and landing. |

### Play and coverage

The six looks share five layouts. The tests compare every mark, starting camera and collision footprint with the source set. The side rooms are views through the existing thresholds. They add no routes. The two new cameras open on discovery. Desk and rack reuse their close-ups.

The closed ballroom suppresses the cage. The Speech keeps the drake offstage until the curtain cue, including when the beast was lost at the docks. Seraphina has a way out. In the murder scene, the crowd scatters and the rope follows the escape cue. The Bishop and Seraphina have alternate fronts. Astrid keeps the illustrated ball costume. The murder staging supplies the fall and pursuit. Static camera sheets show the underlying staging before the desktop plays its cues.

The desktop and Convex stores snapshot the public results of each search. Only the matching room and turn can show them. Finding a latch, disarming a ward and opening a door are distinct. A sprung ward leaves a scorch. Astrid’s door, the niche and the staff rely on authored scene facts. Missing facts leave the room closed or the staff out of view. The Kordavos bridge and scripted state tests cover transitions and replay. A live model-driven adventure through every branch remains untested.

The package test used the desktop loader in a fresh browser context, with package files and the shared kit and figure library. All 11 scenes rendered at Balanced with four heroes and no missing files. Built the same scenes with three and five heroes. Replayed the curtain, the lowering of the masks and the scattering guests in both directions. Switched twice after moving the camera in both Stage and Isometric for all six sets. The ballroom orbit stays above the floor on both sides of the comparison.


### Runtime

Measured with cast on local Chrome at device scale 2. Each row covers 75 camera positions. Calls and triangles are independent peaks. Cast light is the minimum for subjects the verifier could measure. The limits are 12 FPS, 300 calls, 2.5M triangles and light 45.

| Build | Tier | Slowest shot | FPS | Median FPS | Calls | Triangles | Light |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| Original still | Balanced | thaddeus-blackthorns-private-chambers / study | 10.0 | 59.9 | 77 | 0.22M | 13 |
| Original still | High | the-lavish-corridor / corridor | 15.4 | 58.0 | 94 | 0.22M | 8 |
| Preview R1 still | Balanced | the-speech / drake | 40.7 | 59.9 | 97 | 0.59M | 62 |
| Preview R1 still | High | the-rangers-quarters / corridor | 33.5 | 56.8 | 102 | 0.59M | 63 |
| Preview R2 motion | Balanced | the-wine-cellar / casks | 40.8 | 59.8 | 165 | 0.88M | 63 |
| Preview R2 motion | High | through-the-halls / down | 36.3 | 58.8 | 170 | 0.88M | 62 |
| Masquerade still | Balanced | a-distraction / ballroom | 33.6 | 59.8 | 103 | 0.62M | 54 |
| Masquerade still | High | the-lady-and-the-bishop / colonnade | 14.5 | 59.7 | 108 | 0.62M | 53 |
| Masquerade motion | Balanced | the-lady-and-the-bishop / colonnade | 59.6 | 59.8 | 157 | 0.79M | 54 |
| Masquerade motion | High | the-speech / party | 44.4 | 59.3 | 162 | 0.79M | 53 |

Original had 65 dark cast samples and one shot below 12 FPS. The preview sweeps straddled two iterations. Both complete sweeps on the selected game build used ordinary `look=play` with no override. The High colonnade dipped to 14.5 FPS in the first still sweep. Two fresh runs measured 48.9 and 48.7 FPS. The camera checks cover reflections, bounce, shadow spots, light count and shader compilation. Hidden subjects such as Poppen, Branka and the covered drake are excluded from the light samples. The drake measured 67 to 76 in the open murder scene. The first moving sweep on the game default reported two dark subjects in the murder scene’s High party shot. The crops showed the curtain. A resize or camera move during PNG encoding could change the crop coordinates. The verifier now saves camera, actor positions and pixel size with the frame and uses that same frame for the sheet and light check. It keeps the original cutoff of 45. The motion rows combine the 114 unaffected checks with all 36 new measurements from The Speech and Death to the Murderer on both tiers. There is no moving Original baseline.

The fresh Balanced desktop package measured 59.9 to 60.9 FPS with cast and 59.8 to 60.8 with the cast and crowd hidden. These are one-second samples at the same 11 opening cameras, each near the display refresh rate. Inside the Ball used 94 calls with the cast and 62 without.

Stage plans, sight lines, director, Stage, desktop, Asset Library, Kordavos bridge, package, type and GM rules tests passed. The combined GM check stops on an unrelated prompt fixture for Oskar Venn at the city gate. The server adapter and Convex checks passed separately.

## Blackthorn Grounds, 17 December 2026

[Entry to the Ball](/settings/realm-of-myr/assets?env=blackthorn-grounds&view=stage&scene=welcome-to-kordavos/entry-to-the-ball&look=codex-6&shot=mansion), [The Chase](/settings/realm-of-myr/assets?env=blackthorn-grounds&view=stage&scene=welcome-to-kordavos/the-chase&look=codex-6&shot=balcony) and [The Hunt for the Assassin](/settings/realm-of-myr/assets?env=blackthorn-grounds&view=stage&scene=welcome-to-kordavos/the-hunt-for-the-assassin&look=codex-6&shot=grate) share one played build, `codex-6`. Press B to see [Original](/settings/realm-of-myr/assets?env=blackthorn-grounds&view=stage&scene=welcome-to-kordavos/entry-to-the-ball&look=original&shot=mansion). The [overhead view](/settings/realm-of-myr/assets?env=blackthorn-grounds&view=iso&scene=welcome-to-kordavos/the-chase&look=codex-6&shot=overhead) shows the service walk turning toward the drain.

[Targets, first and selected frames](blackthorn-grounds-targets.jpg) · [All 23 game cameras and the open drain](blackthorn-grounds-cameras.jpg) · [Build plan](../../plans/blackthorn-grounds.md)

### Art review

Three local vector studies used the first High frames with cast at 2700 × 1800, device scale 2. Each retained 99% of the measured edges within eight pixels. The studies share much of the first render, so scores measure fidelity to these studies. A separate blind comparison against the previous game build chose round 4 over Original for all three openings. The other 20 cameras and the moving shots are unscored.

| Round | Mansion | Balcony | Grate | Decision |
| --- | --- | --- | --- | --- |
| 0 | 8.1 | 6.5 | 7.0 | Missing pier lamps and reflections. Smooth rope, obscured runner, dark shaft. |
| 1 | 6.0 | 9.0 | 8.0 | Rejected. All three lost to round 0. Gate glare changed the sky. The far wall lost detail. Restored the rail and paving. |
| 2 | 9.0 | 9.0 | 9.0 | All features and preservation passed. Only the grate won against round 0. Rebuilt the lamp brackets and eaves, removed the new skyline. |
| 3 | 8.9 | 8.6 | 8.8 | Mansion and grate won. The balcony lost. The moss interrupted the path and some shrubs changed shape. |
| 4 | 9.1 | 9.2 | 9.0 | All 11 features and all three preservation checks passed. Mansion and grate won. The pairing favored round 0’s darker path and softer rope silhouette. Kept the light strip so players can follow the runner to the ivy. |

Each review used the full frames and three native crops per view. The reviewer also saw the hinged lid open.

| Opening | Shape | Materials | Light | Detail | Close up | What passed and what remains |
| --- | --- | --- | --- | --- | --- | --- |
| Mansion | 2 | 1.8 | 1.6 | 1.9 | 1.8 | Lamps and forged leaves frame the twin spires. Recessed arches vary in brightness. Gold glints lead to the steps. The lamps still compete with the portico. |
| Balcony | 1.9 | 1.8 | 1.8 | 1.9 | 1.8 | Twisted hemp wraps the turned rail. The hood stands clear of the hedge. The light path runs to the ivy. Soften the moss edge and deepen the knot’s contact shadow. |
| Grate | 1.9 | 1.7 | 1.7 | 1.9 | 1.8 | Rusted iron sits in a stone rim. Hinges lift the lid over three visible treads. Ivy leaves the mechanism free. The blue light reaches the bars and rim without losing Eamon’s face. Weather the bright bars and taper the vine ends. |

### Play and delivery

The open gate, lit doors and 16 background guests and porters belong to Entry. The Chase closes the gate, clears the crowd and adds the rope. The illustrated runner changes position under the game's camera dip. The lid swings shut and the ward lights up. The rope comes up after the last hero leaves the balcony. The Hunt adds the poisoned glove and opens the drain on a narration beat that survives Astrid’s death. Replaying before that line closes it. Skipping or reloading after it leaves it open.

The three visits have 1,262, 1,262 and 1,269 placed objects with no unsupported parts. The hinged lid adds 2,236 triangles. The 24 footprints, marks, paths and grounds cameras match Original. All 216 sight lines cleared. The same 104 of 112, 5 of 7 and 96 of 112 straight walks cleared. The fifth party slot now stands on the 5.4 m gallery. The preceding ballroom exit camera moved between two columns after a replay caught the near column filling the frame.

The desktop loader read all three scenes from a fresh Kordavos package. Each first download lists the lid and the Balanced party models. Verified parties of three, four and five. The default four use models. Four, one and four NPCs respectively still use illustrated cards. Recheck light and overlap when those figures arrive.

Both the candidate and ordinary `look=play` passed 92 checks each, with the expected build ID and no shader errors. Each row below covers 23 shots with cast on the ordinary route. The last three columns give the highest draw calls, highest triangle count and lowest measured cast light across the row.

| Tier | Motion | Slowest view | FPS | Calls | Triangles | Light |
| --- | --- | --- | --- | --- | --- | --- |
| Balanced | Off | Hunt, grate | 42.6 | 111 | 0.41M | 50 |
| High | Off | Hunt, grate | 29.0 | 119 | 0.45M | 65 |
| Balanced | On | Hunt, garden | 50.4 | 126 | 0.49M | 50 |
| High | On | Hunt, grate | 27.2 | 134 | 0.53M | 66 |

Branka in Astrid’s reverse was the dimmest measured party member. Original fell below 45 on 45 cast samples, down to 16 on the raven guest. Two of its moving views dropped below 12 FPS during a busy run. The Hunt was retested separately after that run was interrupted.

Stage and Isometric kept position, target and lens through all 12 switches with the controls hidden. Direct Original links also loaded. The preceding doorway, service walk, guard without Barok, open stair without Astrid and the first torchlit tunnel were checked on the local stage. This was scripted playback and compiled encounter testing. The alternate ways past the guard and the choice to stay with Thaddeus were not played as separate live GM conversations. From a free camera close to the ground the glove is still angular. The garden wall has little scenery beyond it.

The prop, Kordavos bridge, Stage and desktop tests and typechecks, Asset Library tests, plans, sight lines, director and packages passed. Root typecheck still reports two pre-existing reads of `StageSceneEntry.patch` in `scripts/adventure-packages.ts`. No paid generation or model playthrough was run.

## Face-to-Face with Silverhand, 17 December 2026

[Codex 6](/settings/realm-of-myr/assets?env=silverhand-hideout&view=stage&scene=welcome-to-kordavos/face-to-face-with-silverhand&look=codex-6&shot=room) plays inside the warehouse. Press B for [Original](/settings/realm-of-myr/assets?env=silverhand-hideout&view=stage&scene=welcome-to-kordavos/face-to-face-with-silverhand&look=original&shot=room). The waterfront exterior has its own look. Four party figures enter the room. Silverhand and Varchk retain their illustrated cards.

The encounter illustration guided the light on the silver fingers, the small candle and the blue shadows. The seated captain wears a hood in the game. The illustration uses a different pose and camera, so all six views remain unscored.

- **Room and table.** The entry lamp lights the party from behind. Light through shutter gaps crosses the empty chairs and meets the candle reflection on the oak. Reducing the lantern bloom and darkening the sailcloth helped the captain stand out.
- **Silverhand.** The auction's closed leather case rests on its brass caps. The whiskey bottle has a continuous shoulder, open mouth and loose cork. The candle picks out both objects. Keep the silver hand cool when adjusting this light.
- **Crates and guard.** Iron straps and bolts break up the stack under the shutter. One knee brace diverted Varchk's camera. Clearing the rear bay restored its original angle. The second pass left Varchk and Lyra too dark in three views. Redirecting two lights brought both above the visibility threshold.

The final pass won all four blind comparisons against the first lighting pass and against Original. Preservation passed on all four. The guard and the near end of the table still compete with the candle. Check those highlights against matched paintings next.

All 57 sight lines cleared. The same 35 of 60 straight walks cleared in both builds. Each camera used ten lights including three shadow spots and a probe with bounce and reflections. The verifier skips the cropped body in Varchk’s portrait. His face and armor were checked in the render.

| Pass | Slowest Balanced FPS | Slowest High FPS | Peak calls | Peak triangles | Lowest cast light |
| --- | ---: | ---: | ---: | ---: | ---: |
| Game | 50.4 room | 39.9 room | 65 | 0.11M | 56 |
| Motion | 58.9 room | 45.3 room | 92 | 0.25M | 55 |

## The Ambush, 17 December 2026

[Codex 6](/settings/realm-of-myr/assets?env=kordavos-ambush-lanes&view=stage&scene=welcome-to-kordavos/the-ambush&look=codex-6&shot=lanes) opens above the street. Press B for [Original](/settings/realm-of-myr/assets?env=kordavos-ambush-lanes&view=stage&scene=welcome-to-kordavos/the-ambush&look=original&shot=lanes). Both keep four party figures and two illustrated archers. The encounter art has a different camera and an extra silhouette. All nine views are unscored.

- **Rooftops and archers.** Cold light separates the hood, bow and quiver from the slate. The first stone caps looked pale and flat. Weathering them and connecting the chimney to the ridge helped the roof read in silhouette. The first motion check found Liora too dark on Balanced, at 34. Tightening the light over her shoulder brought her to 51. The near parapet still draws the eye. Soften its brightest reflection while keeping her readable.
- **Warning shot.** The top hinge crossed the black feathers in close-up. Lowering it separated the vanes from the iron. The split in the door marks the original impact.
- **Blind comparisons.** The dressed roofs, archer and arrow beat the first lighting pass. The last light change won the opening and Liora, with the other archer and arrow even. All four beat Original. Both preservation checks passed.

All 48 walks and 57 sight lines cleared in both builds. The automatic camera adjusted one additional party two-shot. The authored cameras, exits and both arrow shafts stayed in place.

| Pass | Slowest Balanced FPS | Slowest High FPS | Peak calls | Peak triangles | Lowest cast light |
| --- | ---: | ---: | ---: | ---: | ---: |
| Game | 46.2 lanes | 28.1 lanes | 78 | 0.24M | 48 |
| Motion | 43.5 lanes | 35.4 lanes | 93 | 0.32M | 51 |

## Silverhand's trail, 16 December 2026

[Shadowing Silverhand](/settings/realm-of-myr/assets?env=kordavos-night-lanes&view=stage&scene=welcome-to-kordavos/shadowing-silverhand&look=codex-6&shot=lanes) and [The Hideout](/settings/realm-of-myr/assets?env=kordavos-waterfront&view=stage&scene=welcome-to-kordavos/the-hideout&look=codex-6&shot=hideout) play in `codex-6`. Press B for Original. Both use the four party figures. Silverhand, his representative and the guards still use cards where present.

The two encounter illustrations guided the comparisons. Their cameras differ from the game's, so all views remain unscored. Independent reviewers checked the changes against the previous pass and found no damage to the rest of each frame.

- **Lanes.** The first revision restored the stonework and finished the blind alley. The original opening still read better in silhouette. Darkening the party and reducing the moon's reflection won the opening and party views and kept the crossing level. The final build won all three against Original.
- **Waterfront.** The first revision framed the boarded windows, added a relieving arch and brought the spars above the quay. A native crop showed the lantern cap crossing the glass. Reseating it and reducing the red spill won the lantern and entrance views and kept the opening level. The final build won all three against Original.

Each pass covers all nine cameras with the cast on both tiers. The game rows show still scenes. The motion rows include weather and movement.

| Set and pass | Slowest Balanced FPS | Slowest High FPS | Peak calls | Peak triangles | Lowest cast light |
| --- | ---: | ---: | ---: | ---: | ---: |
| Lanes, game | 46.3 lanes | 22.4 lanes | 84 | 0.25M | 55 |
| Lanes, motion | 47.2 lanes | 19.9 lanes | 102 | 0.33M | 56 |
| Waterfront, game | 43.4 waterfront | 19.9 waterfront | 129 | 0.21M | 49 |
| Waterfront, motion | 44.4 lantern | 32.6 Varchk | 168 | 0.30M | 49 |

All 197 walks and 114 sight lines cleared. The floor plans, cast marks, exits and camera settings stayed the same. The desktop package includes the party's Balanced models in both opening downloads. The rust maps travel with the Stage textures.

## Black Market Auction Hall, 16 December 2026

[The Auction Begins](/settings/realm-of-myr/assets?env=black-market-auction&view=stage&scene=welcome-to-kordavos/the-auction-begins&look=codex-6&shot=auction), [A Relic of Old Valkara](/settings/realm-of-myr/assets?env=black-market-auction-relic&view=stage&scene=welcome-to-kordavos/a-relic-of-old-valkara&look=codex-6&shot=lectern) and [The Winning Bid](/settings/realm-of-myr/assets?env=black-market-auction-sold&view=stage&scene=welcome-to-kordavos/the-winning-bid&look=codex-6&shot=gavel) share one played look, `codex-6`. Compare [Original](/settings/realm-of-myr/assets?env=black-market-auction&view=stage&scene=welcome-to-kordavos/the-auction-begins&look=original&shot=auction) with B in Stage or [Isometric](/settings/realm-of-myr/assets?env=black-market-auction&view=iso&scene=welcome-to-kordavos/the-auction-begins&look=codex-6&shot=wide).

[Targets, first and best frames](auction-hall-targets.jpg) · [All 32 game cameras](auction-hall-cameras.jpg)

### Art review

Three local vector studies kept the High opening frames, with cast, at device scale 2. Edges matched within 8 pixels at 95%, 98% and 96%. Each review used the same pixel dimensions and three native crops per shot. Scores cover shape, materials, light, detail and native crops, each out of two. The other 29 cameras, 66 speaker views, empty rooms and moving shots are unscored.

| Round | Auction | Lectern | Gavel | Decision |
| --- | --- | --- | --- | --- |
| 0 | 6.2 | 6.1 | 4.3 | Chandelier pools and the masked speaker passed. The gallery, lamps, seating and desk fittings lacked detail. |
| 1 | 7.4 | 7.9 | 7.4 | Won all three comparisons and preserved all three views. The gallery, candlestick, inlay and turned head passed. Weak lamp cages, flat upholstery, the broad case and missing contact shadows failed. |
| 2 | 7.6 | 8.7 | 8.1 | Won the lectern only. Tufting, the chain and block passed. Lost the gold arch trim, lamp glow and head grain. Preservation failed in the two reverse views. Reverted. |
| 3a | Rejected | Rejected | Rejected | Won all three against round 1. Preservation passed. The second guard at the side exit scored 44 on both tiers, below 45. A straight wall cut through an arch. |
| 3b | 8.6 | 8.4 | 8.3 | Restored gold frames, grooved wood, amber pools and the shadow under the head. Moved the two end panels onto the straight walls and aimed the cool light farther down the aisle. The guard measured 71 and 73 on the retest. |

All twelve features passed in round 3b. The clearest remaining gaps are the gavel grain and candle glare.

| Opening | Shape | Materials | Light | Detail | Crops | Visible evidence and remaining work |
| --- | --- | --- | --- | --- | --- | --- |
| Auction | 1.8 | 1.6 | 1.7 | 1.8 | 1.7 | Brass hoods stand out against warm arches. The gallery folds hang from clasps. Recessed studs follow padded backs. Chandelier pools leave shadows under the chairs. The hem is muted and the brackets are square. |
| Lectern | 1.8 | 1.6 | 1.6 | 1.8 | 1.6 | The turned candlestick lights the wood inlay and studs. The map and silver chain read below the auctioneer’s mask and hands. The candle foot is bright. The paper ends need rolled edges. |
| Gavel | 1.8 | 1.5 | 1.7 | 1.7 | 1.6 | The banded head rests on a moulded block. The double inlay holds and amber reflections frame the contact shadow. The grain stretches over the shoulders and lip. Soften the relief and wear the brass edges. |

Against round 1, reviewers of 3a and 3b both favored the slimmer case and brass end ring. They split on the auction. The second reader preferred flatter seats and less light upstairs. Kept the padded backs and stronger hood silhouettes for play. The lighting repair barely changed the three openings. All three final preservation checks passed.

A separate blind comparison picked 3b over Original in 14 of 15 matched views, including three empty rooms. Original won the Silverhand portrait for warmer faces. His silver hand and the departing group read better in 3b. Original retains stronger contrast on the map. Watch the bright left candles, repeated lamps and foreground chairs. Both builds show a gavel in the auctioneer’s illustration and a second on the desk. The party fits more comfortably in the new reverse view. Its authored shot has not changed.

### Game checks

The brass lamps sit inside the arches. Three shadow spots light the platform and seating. Six local lights and the room probe bring the total to ten. Room bounce and reflections are on. Sun and hemisphere are off. The game shows the dagger first, then the map and chained case, then clears both for the sale.

Opened both build links in Stage and Isometric for all three encounters. The Look buttons worked. After selecting a preset and a cast member, moving the camera and changing the lens, hid the controls and pressed B twice. Position, target and field of view matched exactly through all 12 switches. Checked the camera moves in story order and waited for each hushed line, reply and tense close-up to settle. A fast sweep to the auctioneer in 22 briefly faces the dark side wall. The settled views are clear.

Each set keeps 127 supported objects, 105 footprints, 12 anchors and 38 background people. The same 22 cast members stand in each, four party models and 18 illustrated NPCs. Plans, marks, lenses, shots and paths match Original. Straight walks clear 339, 334 and 360 of 660 respectively. Furniture still blocks the other direct lines. All 1,516 sight checks cleared. An earlier chair crest cost shared views, so it was lowered before scoring round 1.

All 32 cameras ran on Balanced and High, still and moving, for 128 checks of the ordinary `look=play` route. Each load reported `codex-6`. Dev loads took 3.3 to 5.4 seconds. Each load compiled 117 to 124 shader programs without errors. Each view kept the ten lights, three shadow maps, bounce and room reflections. The limits are 12 FPS, 300 calls, 2.5 million triangles and cast light of at least 45.

| Mode | Slowest shot with cast | FPS | Calls / M triangles there | Peak calls / M triangles | Lowest light |
| --- | --- | ---: | --- | --- | ---: |
| Balanced still | 21, auction | 39.2 | 100 / 0.70 | 103 / 0.70 | 60 |
| High still | 21, map | 25.4 | 74 / 0.61 | 108 / 0.70 | 59 |
| Balanced motion | 20, auction | 18.1 | 186 / 0.94 | 190 / 0.95 | 61 |
| High motion | 22, lectern | 30.8 | 161 / 0.86 | 195 / 0.95 | 59 |

Each run measured 266 visible crops across all 22 cast members. Poppen, Silverhand and the blue, collector, hooded and noblewoman bidders were hidden from some cameras. Checked their individual speaker views. Checking auction, lectern and gavel in each Original encounter on both tiers gave 92 readings below 45. The lowest was 12. The final preview also cleared all 64 motion checks before promotion.

Regenerating the three set and three encounter plans left all six checksums unchanged. The stage-only package opened `auction`, `lectern` and `gavel` through the desktop package loader. Each initial list had 70 files including the four Balanced `lod1.glb` models. All 11 texture paths resolve in the app’s existing kit. No new downloads or generation credits were needed for the art.

## Black Market, 16 December 2026

[Entrance](/settings/realm-of-myr/assets?env=kordavos-black-market&view=stage&scene=welcome-to-kordavos/the-entrance-to-the-black-market&look=codex-6&shot=entrance) and [Labyrinthine Stalls](/settings/realm-of-myr/assets?env=kordavos-black-market&view=stage&scene=welcome-to-kordavos/labyrinthine-stalls&look=codex-6&shot=grendar) share Codex 6. Press B for [Original](/settings/realm-of-myr/assets?env=kordavos-black-market&view=stage&scene=welcome-to-kordavos/labyrinthine-stalls&look=original&shot=grendar). The [isometric view](/settings/realm-of-myr/assets?env=kordavos-black-market&view=iso&scene=welcome-to-kordavos/labyrinthine-stalls&look=codex-6&shot=covered) offers the court, charms, lane and façade. Only the exterior of the auction house belongs to this set.

Two local vector paintovers used the High openings with the cast present. At 8 pixels the edge matches were 92% for the entrance and 96% for Grendar. The reviewers scored shape, materials, light, detail and native crops. All other shots are unscored.

| Round | Entrance | Grendar | Decision |
| --- | --- | --- | --- |
| 0 | 5.7 | 4.5 | The lamp was buried in stone. A shelf crossed Grendar. |
| 1 | Rejected | Rejected | The entrance won but Garrick measured 42 against 45. The counter lost the chest and cups. Preservation passed. Restored the stock layout. |
| 2 | 7.7 | 6.9 | Both beat round 0. Rejected for shadows across the shoppers and glare on the charms. Restored the lane light. |
| 3 | 8.4 | 7.4 | Both beat round 0 and passed preservation. Banded posts, gold braid, bracket light and guard passed. The hanging charms looked flat. |
| 4 | 8.2 | 7.7 | Entrance tied. Rounded charms won and preservation passed. The coin rims merged and the trim split at the corner. |
| 5 | 8.4 | 7.5 | Entrance tied again. Dark rims made Grendar’s stacks look solid. Preservation passed. Reverted to round 4 at the five-round limit. |

[Painted targets, first frames and round 4](black-market-targets.jpg) · [All 26 gameplay cameras](black-market-cameras.jpg)

- Entrance, 8.2. The posts and brass bands frame the doorway. The pleated curtain, bracket lamp and legible guard passed. The brightest bands still catch more amber than the cloth. The room has one shadow spot, bounce and reflections.
- Grendar, 7.7. Rounded hanging charms and the stocked shelf passed. The shelves clear his face, chest and hands. Coin rims and the cloth edge failed at native scale. Stagger the coin silhouettes and carry the two gold lines around the front corner as one fold.
- A separate blind review preferred round 4 to Original in all 11 matched High frames. It covered the court, entrance and party in 18, then Grendar’s two shots, Vera, Rae, lane, curios, vendor and auction façade in 19. The crowd still overlaps at the court and awnings still cut across distant shoppers in the lane and auction views.

Checked all 14 speaker views and the director’s hushed lines and replies. The party’s reverse angle in 19 keeps a dark wall return beside Branka. A manual 1.25 second glide from Vesk to the auction façade crosses a wall. Both endpoints are clear. Cut between those views when directing across the alley.

The two builds share 68 footprints, 12 anchors, all marks, shots, camera bounds, paths and 59 people including 48 walkers. All 125 subject views cleared. Straight walks stayed at 76 of 80 and 132 of 180. Four pairs in the stalls still lack a shared view. All 258 placed objects have support. The regression test compares both layouts and openings and checks all three Auction Hall variants.

Both Stage and Isometric loaded the requested look and cast for both encounters. After orbiting, moving in and changing the lens, all eight switches with B kept the camera position, target and field of view exactly. The desktop package loaded both openings with Branka, Lyra, Poppen and Milos at Balanced detail in each initial download. Garrick, Grendar, Vera, Rae, Mizrith and Vesk use their existing cards. The eight [CC0 maps](../../public/stage/textures/README.md) in the look ship with the stage kit. The largest measures 1536 pixels square.

With cast, build `codex-6`. Motion ran on the retained preview. Still frames ran on the promoted default with no override. The slowest view, peak calls, peak triangles and lowest visible cast light can occur in different frames. The floors are 12 FPS and 45 light. Every named character had a passing measurement on each tier. Hidden faces are skipped. In 18 this affected Poppen in court and party. In 19 it affected party members and merchants inside the market when seen from outside, Mizrith at Grendar, the lane, Vera and Rae, and Vesk under the canvas.

| Encounter | Tier | Motion | Views | Slowest | FPS | Peak calls | M triangles | Lowest light |
| --- | --- | --- | ---: | --- | ---: | ---: | ---: | ---: |
| 18 | Balanced | On | 11 | canvas | 49.9 | 139 | 0.57 | 54 |
| 18 | High | On | 11 | entrance | 27.5 | 143 | 0.58 | 53 |
| 19 | Balanced | On | 15 | entrance | 48.0 | 162 | 0.63 | 68 |
| 19 | High | On | 15 | entrance | 32.7 | 166 | 0.64 | 78 |
| 18 | Balanced | Off | 11 | entrance | 40.8 | 120 | 0.47 | 54 |
| 18 | High | Off | 11 | entrance | 24.5 | 124 | 0.48 | 53 |
| 19 | Balanced | Off | 15 | rae | 51.7 | 128 | 0.47 | 68 |
| 19 | High | Off | 15 | grendar | 36.2 | 132 | 0.48 | 80 |

## Lower Districts, 16 December 2026

[Codex 6](/settings/realm-of-myr/assets?env=kordavos-lower-districts&view=stage&scene=welcome-to-kordavos/welcome-to-the-lower-districts&look=codex-6&shot=street) plays in encounters 15 to 17. Press B for [Original](/settings/realm-of-myr/assets?env=kordavos-lower-districts&view=stage&scene=welcome-to-kordavos/welcome-to-the-lower-districts&look=original&shot=street). The [isometric view](/settings/realm-of-myr/assets?env=kordavos-lower-districts&view=iso&scene=welcome-to-kordavos/welcome-to-the-lower-districts&look=codex-6&shot=arrival) has presets for the approach, the crossing and the passage. The game keeps its own openings on the street, Mara and the dagger stone.

All rounds are unscored against the 8/10 target. The blind comparisons used the written brief, matched High frames with cast and a separate preservation review. There were no matched paintings.

| Round | Decision |
| --- | --- |
| 0 | Cool haze, wet paving, worn timber and brighter lamps. The cobbles looked too regular. |
| 1 | Wet stone scans and light under the brackets won six of eight views. Rejected the exposed brick. It competed with the alley and wall carving. |
| 2 | Stained lime plaster won all eight against round 0 and Original. The dagger still looked laid on top. |
| 3 | Kept the alley timber and worn crates for the next pass. Dropped the separate edging stones that broke through the paving. |
| 4 | The continuous joint seated the slab. Against round 2 the urchins, alley and sign improved, four views tied, and the crate was less distinct at the bridge. Kept it darker to draw less attention from the cast. All eight views beat Original. Preservation passed. |

- [Street](/settings/realm-of-myr/assets?env=kordavos-lower-districts&view=stage&scene=welcome-to-kordavos/welcome-to-the-lower-districts&look=codex-6&shot=street), [bridge](/settings/realm-of-myr/assets?env=kordavos-lower-districts&view=stage&scene=welcome-to-kordavos/welcome-to-the-lower-districts&look=codex-6&shot=bridge) and [roofs](/settings/realm-of-myr/assets?env=kordavos-lower-districts&view=stage&scene=welcome-to-kordavos/welcome-to-the-lower-districts&look=codex-6&shot=roofs). The gutter catches the lamps. The overhangs and laundry stand out against blue haze. Give the flat laundry more varied hems and folds.
- [Mara](/settings/realm-of-myr/assets?env=kordavos-lower-districts&view=stage&scene=welcome-to-kordavos/beset-by-street-urchins&look=codex-6&shot=mara) and [the urchins](/settings/realm-of-myr/assets?env=kordavos-lower-districts&view=stage&scene=welcome-to-kordavos/beset-by-street-urchins&look=codex-6&shot=urchins). Mara’s face and braids read well up close. She blends into the adults from behind. The seven local characters across these scenes still use cards. Recheck the crowd when they have figures.
- [Alley](/settings/realm-of-myr/assets?env=kordavos-lower-districts&view=stage&scene=welcome-to-kordavos/finding-the-black-market&look=codex-6&shot=alley), [dagger](/settings/realm-of-myr/assets?env=kordavos-lower-districts&view=stage&scene=welcome-to-kordavos/finding-the-black-market&look=codex-6&shot=sign) and [serpent](/settings/realm-of-myr/assets?env=kordavos-lower-districts&view=stage&scene=welcome-to-kordavos/finding-the-black-market&look=codex-6&shot=serpent). The party and distant locals read in the fading light. The dagger has a narrow raised rim. The serpent and upward crescent separate at native size and merge at thumbnail size. Keep the symbols subtle in the wide view.

Both builds keep the same 57 footprints, five anchors, story marks, camera bounds, paths and 101 crowd members, including 84 walkers. The four pools of light on the street now fall under their brackets. The set still uses eight outdoor lights. The plans had zero changes. All 174 subject views cleared. The same 24 straight walks are blocked in both builds. Each opening has the four Balanced party models in the desktop package’s first download.

The library’s tree check mistook the laundry count for a list of objects. A regression test covers both forms. All eight switches with B kept the moved camera and cast in place in Stage and Isometric.

Ordinary play with cast, build `codex-6`. The slowest view, peak calls, peak triangles and lowest visible cast light can come from different frames. The light floor is 45. The verifier skips obscured cast. In motion these were Poppen in the arrival party view, Branka, Poppen and Finn in the urchins’ street view, the whispering child in the crowd view, and Lyra and Milos in the market search’s street view.

| Encounter | Tier | Motion | Views | Slowest | FPS | Peak calls | M triangles | Lowest light |
| --- | --- | --- | ---: | --- | ---: | ---: | ---: | ---: |
| Arrival | Balanced | On | 9 | party | 53.9 | 112 | 0.34 | 94 |
| Arrival | High | On | 9 | street | 28.7 | 116 | 0.35 | 88 |
| Urchins | Balanced | On | 11 | crowd | 37.4 | 119 | 0.34 | 68 |
| Urchins | High | On | 11 | alley | 20.9 | 123 | 0.36 | 78 |
| Search | Balanced | On | 9 | roofs | 49.6 | 108 | 0.34 | 70 |
| Search | High | On | 9 | serpent | 28.3 | 112 | 0.36 | 77 |
| Arrival | Balanced | Off | 9 | street | 44.4 | 96 | 0.25 | 86 |
| Arrival | High | Off | 9 | street | 26.5 | 100 | 0.27 | 88 |
| Urchins | Balanced | Off | 11 | street | 47.2 | 101 | 0.26 | 68 |
| Urchins | High | Off | 11 | street | 26.3 | 105 | 0.28 | 78 |
| Search | Balanced | Off | 9 | street | 52.4 | 93 | 0.26 | 70 |
| Search | High | Off | 9 | street | 30.8 | 97 | 0.28 | 77 |

## Wrecked docks, 16 December 2026

[Codex 6](/settings/realm-of-myr/assets?env=kordavos-docks-wrecked&view=stage&scene=welcome-to-kordavos/the-beast-escapes&look=codex-6&shot=standoff) plays in encounters 12 to 14. Press B for [Original](/settings/realm-of-myr/assets?env=kordavos-docks-wrecked&view=stage&scene=welcome-to-kordavos/the-beast-escapes&look=original&shot=standoff). Both show the same cast. The rigged drake stands on the quay only in The Beast Escapes. Astrid and Petra use cards, including Astrid’s separate letter art in [An Invitation](/settings/realm-of-myr/assets?env=kordavos-docks-wrecked&view=stage&scene=welcome-to-kordavos/an-invitation&look=codex-6&shot=invitation).

The first pass shared the working harbour’s light, paving, timber and sail canvas. Round 1 added ground stains and shadows, broken cargo, a greener drake and fittings on the [hatch](/settings/realm-of-myr/assets?env=kordavos-docks-wrecked&view=stage&scene=welcome-to-kordavos/the-aftermath&look=codex-6&shot=hatch). Round 2 varied the corroded tips, muted the silk and seated the cart hub.

A blind review preferred round 2 to Original in all seven views. Against the first pass it won six and tied on Aftermath Astrid. Against round 1 it won the drake and hatch views and tied the other five. A separate review found no changes to framing, poses, landmarks or story details outside the intended work. All views remain unscored against the 8/10 goal. There are no matched painted targets for these cameras.

- The Beast Escapes. The mossy drake stands out against torn ochre canvas. The close lens clips the snout at 3:2. Keep the authored shot for now.
- The Aftermath. The hinges and bent bars read from above. Break up the glossy green beads with pits and dark streaks in the metal. Check Petra against the open leaf again after replacing her card.
- An Invitation. The close view holds the black seal. Keep the letter out of the preceding scenes when Astrid gets a figure.

The three encounters kept their floor plans, 177 footprints and five anchors. Stage found no floating objects or hidden subject views. The existing blocked walk checks to the pier and from Petra’s deck mark remain. The desktop package includes the drake’s Balanced model in the opening download.

The opening on Astrid exposed a load failure with motion on. The camera’s depth check uploaded some skiffs before the docks combined their geometry. Those boats now keep their individual draws and skip the same shadow pass as the combined boats.

Motion on, ordinary play with cast, build `codex-6`. Peak counts and minimum light can come from different shots. The verifier skipped light on the drake behind the sail in deck and on Poppen behind the party in the two later harbour views. The named subject views are clear.

| Encounter | Tier | Views | Slowest | FPS | Peak calls | M triangles | Lowest light |
| --- | --- | ---: | --- | ---: | ---: | ---: | ---: |
| The Beast Escapes | Balanced | 13 | deck | 59.7 | 243 | 0.63 | 101 |
| The Beast Escapes | High | 13 | hatch | 45.1 | 247 | 0.69 | 104 |
| The Aftermath | Balanced | 12 | petra | 59.6 | 278 | 0.62 | 104 |
| The Aftermath | High | 12 | inside | 51.6 | 282 | 0.66 | 113 |
| An Invitation | Balanced | 12 | warehouses | 58.7 | 232 | 0.61 | 105 |
| An Invitation | High | 12 | warehouses | 52.6 | 273 | 0.66 | 113 |

The same 74 views passed with motion off. High hatch in The Aftermath was slowest at 27.2 FPS. Peak cost was 201 calls and 0.60 million triangles. The lowest measured cast light was 101 in both runs. Switching twice with B kept the cast, camera position, target and lens in the two Stage views and the isometric Aftermath view.

## Old Standing Stones riverbank, 15 December 2026

Astra 6.3 keeps the new bank in play. The [ranger view](http://localhost:3000/settings/realm-of-myr/assets?env=old-standing-stones&view=stage&scene=the-midnight-summons/meeting-at-the-stones&shot=ranger&look=current) and [previous bank](http://localhost:3000/settings/realm-of-myr/assets?env=old-standing-stones&view=stage&scene=the-midnight-summons/meeting-at-the-stones&shot=ranger&look=2026-12-15) use the same lens, cast and marks.

The blind review preferred round 5 over the previous bank in stones, river and ranger. Round 1 grounded the trees but left a stepped edge. Round 2 carried the woods around the bend. Round 3 closed the moonlit gap with tall brush, so round 4 replaced it with low reeds, rock shelves and drifting mist. Round 5 added distant saplings. They improved stones and river and tied round 4 on ranger. Preservation passed.

Only the opening has a matched [painting](../../public/stage-lab/old-standing-stones-astra-6.3-target-stones.png). Rounds 2, 3 and 4 scored 6/10. Round 5 scored 6.2/10. The layered forest and moonlit opening passed. The distant shoreline still missed the target. Break up the bands of reflected light and thin the mist where it hides the waterline. The carvings also need finer stone grain. Other views remain unscored.

The final motion check passed all 12 views on Balanced and High. The slowest was High ranger at 31.5 FPS. Peak cost was 129 calls and 2.42 million triangles on High path. Lowest cast light was 63.

## Default decisions, 15 December 2026

Matched views included the cast. A separate reviewer checked preservation. In the Asset Library press B to compare the previous version. A blind preference alone gives no numeric score.

| Set | Played build | Comparison and remaining review |
| --- | --- | --- |
| Silver Serpent Tavern | Codex 6 | Won hall and bar against Original. See scores above. |
| Kordavos Docks | Codex 6 | Won quay and Warehouse 14 against Original. Both Arrival and Mystery Cargo use it. The wrecked docks are a separate set. |
| Old Standing Stones | Astra 6.3 | Won stones, path and river against Fable 5.2. Carvings, moonlight and river haze read more clearly. See the subsequent [riverbank review](#old-standing-stones-riverbank-15-december-2026). |
| Thalbern’s Forest Home | Astra 6.3 | Won home, porch and woods against Fable 5.2. Timber, fittings and morning light improved. All three are unscored. Check the foreground trunk and ferns near Thalbern. |
| Dragonbone Inn at dusk | Astra 6.3 with Firelight | Astra won the room, hearth, bar and table views both in the initial comparison and after integration. The playable version keeps the previous lighting rig, streets, collision, fire hazard and cameras. All four views need scores. [Firelight’s scores](dragonbone-inn-look.md#what-the-judges-saw) of 5.8 for the room, 5.4 for the hearth and 6.4 for the table belong to the earlier build. |

The first preservation review after integrating Dragonbone used different aspect ratios and cropped the edge patrons. Fresh captures at 1250 × 652 with the same camera and fixed resolution passed preservation in all four views. B twice kept the moved camera, lens and cast in Stage and Isometric for all five sets.

Valkarr Forest Trail and Old Grand Library already used their selected builds, Astra 6.3 and Codex 6.1 respectively.

## Game verification

The normal play route used the builds above without a comparison override. Each result combines both Balanced and High with the cast. The floor plans stayed identical, including the fire hazard at the inn. The desktop package loader found every Balanced figure and the required maps for all eight encounters. Shared textures ship with the app.

| Set | Mode | Views | Slowest camera | FPS | Peak calls | Peak triangles | Lowest cast light |
| --- | --- | ---: | --- | ---: | ---: | ---: | ---: |
| Silver Serpent Tavern | Still | 18 | High, hall | 43.6 | 85 | 0.29M | 46 |
| Kordavos Docks | Still | 52 | Arrival, High, hatch | 47.0 | 193 | 0.55M | 97 |
| Old Standing Stones | Still | 12 | High, stones | 30.8 | 116 | 1.97M | 63 |
| Thalbern’s Forest Home | Still | 16 | Back Home, Balanced, home | 24.4 | 129 | 1.32M | 102 |
| Dragonbone Inn at dusk | Motion | 50 | An Unsolicited Opportunity, High, hearth | 28.0 | 143 | 0.47M | 51 |

All 148 views passed the minimums of 12 FPS and 45 cast light and the limits of 300 calls and 2.5 million triangles. The lowest light and peak costs can occur in different views. The [waterfront scorecard](kordavos-waterfront.md#renderer-checks) also records the motion checks before promotion.
