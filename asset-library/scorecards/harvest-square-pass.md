# Kordavos harvest square, 15 December 2026

Opus 5.6 has played in both encounters since 21 December 2026 ([its scorecard](harvest-fair-opus-5.6.md)). This build stays in the library to compare. It was made with GPT-6.3 Astra, and has been labelled Astra 6.3 since then in place of Codex 6. Its id is still `codex-6`. Open [Clan Conflict](http://localhost:3000/settings/realm-of-myr/assets?env=kordavos-harvest-square-conflict&view=stage&scene=welcome-to-kordavos/clan-conflict&look=codex-6&shot=standoff) or [Harvest Festival](http://localhost:3000/settings/realm-of-myr/assets?env=kordavos-harvest-square&view=stage&scene=welcome-to-kordavos/the-harvest-festival&look=codex-6&shot=jewels). Press B for the previous build, also available directly for [the clans](http://localhost:3000/settings/realm-of-myr/assets?env=kordavos-harvest-square-conflict&view=stage&scene=welcome-to-kordavos/clan-conflict&look=original&shot=standoff) and [the festival](http://localhost:3000/settings/realm-of-myr/assets?env=kordavos-harvest-square&view=stage&scene=welcome-to-kordavos/the-harvest-festival&look=original&shot=jewels).

The new square won all six blind comparisons against Original. A separate review passed preservation in all six. The gate, dome, party, crowd, neighboring stalls, props and framing held. **No view reached 8/10.** The next pass should rebuild the gate surround and house fronts.

## Against the paintings

The [clan](../../public/stage/paintings/kordavos-harvest-square-conflict/) and [festival](../../public/stage/paintings/kordavos-harvest-square/) paintings supplied the camera positions, rotations and lenses. The review used High with fixed resolution, the cast and three native crops per view. It judged the visible environment. The earlier [clan](clan-conflict-look.md) and [festival](harvest-square-look.md) scores belong to different captures. Original was compared directly but did not receive new marks.

| Round | Sides | Standoff | Heroes | Square | Party | Jewels |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 2 | 5.0 | 5.0 | 5.7 | 5.8 | 4.8 | 5.1 |
| 3b, rejected | 5.3 | 5.4 | 5.9 | 6.4 | 5.2 | 5.8 |
| Played | 4.9 | 4.9 | 5.8 | 6.1 | 5.0 | 5.3 |

1. Cobblestone Floor 09, lime plaster, reflected daylight and a pale awning improved all six comparisons. High standoff fell to 5.3 FPS. Rejected and unscored.
2. Larger stones, leaded windows, braced shutters, a trestle counter and a hanging hem won all six comparisons and passed preservation. A draft had restored two omitted streets. The layout check caught that before review. All 38 motion checks passed. Paving repeated at distance and the cloth still looked stiff.
3. Replaced the paving with Poly Haven’s Cobblestone Floor 001 through Patch. Reused sail canvas, gathered the back cloth and adjusted the hem and counter. The first draft used the scan’s nearly black red channel for occlusion. Discarded that draft. Round 3b used only the green roughness channel from the packed map. It beat round 2 in all six views and passed 14 motion checks. Comparison against Original caught a counter finish leaking onto other stalls.
4. Limited the new counter finish to Karim and preserved stone footstep sounds. Fresh reviewers compared the result with Original and scored it independently. Worn stone edges, narrower joints, brighter shaded walls and the cream canopy decided the comparison.

### Played marks

Each column before the total is worth two points. Other cameras, including festival arrival, speaker views and transitions, remain unscored.

| View | Shape | Materials | Light | Detail | Close | Total |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Sides | 1.2 | 1.0 | 1.0 | 0.8 | 0.9 | 4.9 |
| Standoff | 1.2 | 1.0 | 0.9 | 0.9 | 0.9 | 4.9 |
| Heroes | 1.5 | 1.1 | 1.1 | 1.1 | 1.0 | 5.8 |
| Square | 1.6 | 1.2 | 1.1 | 1.2 | 1.0 | 6.1 |
| Party | 1.2 | 1.0 | 1.0 | 0.9 | 0.9 | 5.0 |
| Jewels | 1.4 | 0.9 | 1.0 | 1.1 | 0.9 | 5.3 |

| View | Passed | Failed and next fix |
| --- | --- | --- |
| Sides | Worn cobbles with grit in the joints. | The houses repeat stains and smooth studs. Add chipped plaster and timber joints. Fold the stiff brazier canopy. People hide the fire and fittings. |
| Standoff | Uneven paving and soil between stones. | Recess the dark window grids. Break up the flat walls. Fan out the stiff grain and rib the pumpkin. The crowd hides much of the right cluster. |
| Heroes | Pennants vary in color and angle. | Tie back the rigid stage and stall cloth. Dim the lamp glow to reveal the cages. Give the houses varied panes and overlapping roof tiles. |
| Square | Distinct stones and layered, sagging bunting. | Vary the repeated house fronts and smooth roofs. Rebuild the rectangular stage canopy around its ties. Strengthen contact shadows. |
| Party | Worn paving, though the stones still need rounder crowns. | Expose a masonry arch around the gate leaves and grille without moving the opening. Recess the black windows and fit hinges to the shutters. |
| Jewels | None. | Pull the straight hem down between tie points. Darken and fold the orange backdrop. Fit separate boards where the grain stretches. Tilt the trays, darken their liners and raise the settings. |

## Game checks

The ordinary play route rendered `codex-6` with the cast and no comparison override. All 38 still checks passed. Each row lists its slowest shot, peak draw calls and triangles, and minimum cast light. These can occur in different shots.

| Scene | Tier | Views | Slowest | FPS | Calls | Triangles | Light |
| --- | --- | ---: | --- | ---: | ---: | ---: | ---: |
| Clan Conflict | Balanced | 10 | Larya | 59.4 | 148 | 0.67M | 93 |
| Clan Conflict | High | 10 | Stage | 48.9 | 156 | 0.69M | 89 |
| Harvest Festival | Balanced | 9 | Arrival | 59.8 | 138 | 0.65M | 66 |
| Harvest Festival | High | 9 | Jewels | 48.0 | 146 | 0.71M | 70 |

Reviewed all 24 speaker angles and the moves from standoff to Larya and arrival to square. B twice in Stage and Isometric kept the moved camera, lens and cast in both scenes. Plans stayed unchanged. The desktop package loader resolved eight shared maps and four Balanced heroes in each scene with only the opening files available. Eleven NPCs in Clan Conflict and five at the festival still use cards.

Stage and Asset Library tests, Stage type checking, plans, sight lines, director and package checks passed. Root TypeScript and the Vercel guard passed separately. The combined typecheck stopped on four existing icon labels in `app/ui/showcase.tsx`.
