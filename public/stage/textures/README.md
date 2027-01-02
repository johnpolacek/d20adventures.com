# Textures

Most textures here were painted by `scripts/stage-textures.ts`. These came from Poly Haven instead, CC0, so they need no credit. They are listed so their source is known.

| File | Poly Haven asset | What was done to it |
|---|---|---|
| `hull-planks.jpg` | `weathered_planks`, 2K diffuse | The seams between its planks were cut out and the boards joined, since the `painted` material lays its own seams. Brightened, then saved at 1536 px tall. The barge hull at the Mordava pier. |
| `bark-willow.jpg` | `bark_willow`, 2K diffuse | Saved at 1536. The bark of the Mordava pier's trees. |
| `bark-willow-normal.jpg` | `bark_willow`, 2K normal (OpenGL) | Saved at 1536, the `normal` of the same `image` material. |
| `bark-oak.jpg` | `bark_brown_02`, 2K diffuse | Contrast raised (levels 1.35, less 38) so the plates stand off the furrows in shade. The bark of the giants on the Marquis Road near Kordavos. |
| `bark-oak-normal.jpg` | `bark_brown_02`, 2K normal (OpenGL) | As it came, the `normal` of the same `image` material. |
| `plaster-lime.jpg` | `concrete_wall_003`, 2K diffuse | Saved at 1536. Stained lime plaster on the Dragonbone Inn's walls, tinted ochre by its `image` material (3 m a tile). |
| `plaster-lime-normal.jpg` | `concrete_wall_003`, 2K normal (OpenGL) | Saved at 1536, the `normal` of the same `image` material. |
| `wood-dark-planks.jpg` | `dark_wooden_planks`, 2K diffuse | Saved at 1536. The Dragonbone Inn's tables, settles and wainscot, tinted umber by its `image` material (3 m a tile on furniture, 2 m on the wainscot). |
| `wood-dark-planks-normal.jpg` | `dark_wooden_planks`, 2K normal (OpenGL) | Saved at 1536, the `normal` of the same `image` material. |
| `stone-field.jpg` | `rock_surface`, 2K diffuse | Saved at 1536. The rounded fieldstones of the Dragonbone Inn's chimney breast and its flagged apron (`innHearth`). |
| `stone-field-normal.jpg` | `rock_surface`, 2K normal (OpenGL) | Saved at 1536, the `normal` of the same `image` material. |
| `wood-hewn.jpg` | `rough_wood`, 2K diffuse | Saved at 1536. The Dragonbone Inn's charred, checked mantel beam (`innHearth`). |
| `wood-hewn-normal.jpg` | `rough_wood`, 2K normal (OpenGL) | Saved at 1536, the `normal` of the same `image` material. |
| `veneer-oak.jpg` | `mocha_oak_veneer`, 2K diffuse | Saved at 1536 and turned a quarter so the grain runs up the slats. The Dragonbone Inn's oiled settles. |

## Dragonbone Inn at dusk

Original artwork generated for D20 Adventures with OpenAI image generation. These six WebP files use the project's licence. They contain no third-party stock artwork.

| File | Surface |
|---|---|
| `inn-crackle.webp` | Browned, blistered rind on the spit |
| `inn-embers.webp` | Emissive lining behind the live flames and logs |
| `inn-granite.webp` | Quarried stone for the arch, jambs and chimney |
| `inn-ivory.webp` | Pitted bone, colour variation and hairline fractures |
| `inn-quayside.webp` | The town at dusk, sampled across six leaded windows |
| `inn-weavings.webp` | Woven stag, oak and eagle panels on draped banners |

## Packed maps for the inn

Green stores roughness. Check the red channel before using it as ambient occlusion. The red channel of `market-setts-arm.jpg` is nearly black, so the square uses only green. Downloaded with `pnpm patch:assets`.

| File | Asset | License | Credit |
|---|---|---|---|
| `stone-field-arm.jpg` | `polyhaven:rock_surface` (web) | CC0-1.0 | "Rock Surface" by Amal Kumar (Poly Haven, https://polyhaven.com/a/rock_surface), licensed CC0 1.0 Universal (https://creativecommons.org/publicdomain/zero/1.0/). Changed by Patch: 1K JPEG maps selected, credit added to each file. |
| `plaster-lime-arm.jpg` | `polyhaven:concrete_wall_003` (web) | CC0-1.0 | "Concrete Wall 003" by Dimitrios Savva and Rico Cilliers (Poly Haven, https://polyhaven.com/a/concrete_wall_003), licensed CC0 1.0 Universal (https://creativecommons.org/publicdomain/zero/1.0/). Changed by Patch: 1K JPEG maps selected, credit added to each file. |
| `wood-dark-planks-arm.jpg` | `polyhaven:dark_wooden_planks` (web) | CC0-1.0 | "Dark Wooden Planks" by Amal Kumar (Poly Haven, https://polyhaven.com/a/dark_wooden_planks), licensed CC0 1.0 Universal (https://creativecommons.org/publicdomain/zero/1.0/). Changed by Patch: 1K JPEG maps selected, credit added to each file. |
| `market-setts.jpg`, `market-setts-normal.jpg`, `market-setts-arm.jpg` | `polyhaven:cobblestone_floor_001` (web) | CC0-1.0 | "Cobblestone Floor 001" by Rob Tuytel (Poly Haven, https://polyhaven.com/a/cobblestone_floor_001), licensed CC0 1.0 Universal (https://creativecommons.org/publicdomain/zero/1.0/). Changed by Patch: 1K JPEG maps selected, credit added to each file. |
| `market-jacquard.jpg` | `polyhaven:quatrefoil_jacquard_fabric` (web) | CC0-1.0 | "Quatrefoil Jacquard Fabric" by colormass and Rico Cilliers (Poly Haven, https://polyhaven.com/a/quatrefoil_jacquard_fabric), licensed CC0 1.0 Universal (https://creativecommons.org/publicdomain/zero/1.0/). Changed by Patch: 1K JPEG maps selected, credit added to each file. |
| `rust-coarse.jpg`, `rust-coarse-normal.jpg`, `rust-coarse-arm.jpg` | `polyhaven:rust_coarse_01` (web) | CC0-1.0 | "Rust Coarse 01" by Dimitrios Savva and Rico Cilliers (Poly Haven, https://polyhaven.com/a/rust_coarse_01), licensed CC0 1.0 Universal (https://creativecommons.org/publicdomain/zero/1.0/). Changed by Patch: 1K JPEG maps selected, credit added to each file. |

## Opus 5.6's Harvest Square and Gates of Kordavos

Every `fair-*.webp` is made by `scripts/stage-textures-fair.mjs`. The photographs are from Poly Haven, all CC0 1.0. A `-relief` file holds the normal's x and y in red and green and the height in blue.

| File | Made from | Credit |
|---|---|---|
| `fair-cobbles.webp`, `fair-cobbles-relief.webp`, `fair-cobbles-ids.webp` | [`cobblestone_floor_08`](https://polyhaven.com/a/cobblestone_floor_08). The script levels the stones and numbers them in the ids file, so the shader can colour each one. | Rob Tuytel |
| `fair-limewash.webp`, `-relief` | [`cracked_concrete_wall`](https://polyhaven.com/a/cracked_concrete_wall) | Dimitrios Savva and Rico Cilliers |
| `fair-stain.webp` | [`concrete_wall_003`](https://polyhaven.com/a/concrete_wall_003) | Dimitrios Savva and Rico Cilliers |
| `fair-linen.webp` | [`rough_linen`](https://polyhaven.com/a/rough_linen) | colormass and Rico Cilliers |
| `fair-plaster.webp`, `-relief` | [`white_rough_plaster`](https://polyhaven.com/a/white_rough_plaster) | Rob Tuytel |
| `fair-brick.webp`, `-relief` | [`medieval_red_brick`](https://polyhaven.com/a/medieval_red_brick) | Rob Tuytel |
| `fair-tiles.webp`, `-relief` | [`roof_09`](https://polyhaven.com/a/roof_09) | Rob Tuytel |
| `fair-oak.webp`, `-relief` | [`rough_wood`](https://polyhaven.com/a/rough_wood) | Rob Tuytel |
| `fair-stone.webp`, `-relief` | [`medieval_blocks_03`](https://polyhaven.com/a/medieval_blocks_03) | Rob Tuytel |
| `fair-castle.webp`, `-relief` | [`large_sandstone_blocks_01`](https://polyhaven.com/a/large_sandstone_blocks_01), the South Gate's walls | Rob Tuytel |
| `fair-earth.webp`, `-relief` | [`dirt_floor`](https://polyhaven.com/a/dirt_floor), the trodden ground outside the gate | eye-candy.xyz |
| `fair-grass.webp` | [`leafy_grass`](https://polyhaven.com/a/leafy_grass), the meadow past it | Charlotte Baglioni |
| `fair-sky.webp` | Clouds lifted from [`kloofendal_38d_partly_cloudy_puresky`](https://polyhaven.com/a/kloofendal_38d_partly_cloudy_puresky), [`kloofendal_48d_partly_cloudy_puresky`](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky) and [`kloppenheim_06_puresky`](https://polyhaven.com/a/kloppenheim_06_puresky), set on a drawn blue sky. North over south, 2048 by 2048 | Greg Zaal and Jarod Guest |
| `fair-valance.webp`, `fair-curtain.webp` | Hanging cloth settled by the script. `fair-folds.ts` in `packages/stage/src/builders` holds the same folds for the shapes. | D20 Adventures |
| `fair-canvas.webp`, `fair-crumple.webp`, `fair-wall.webp`, `fair-straw.webp`, `fair-banners.webp` | Drawn by the script | D20 Adventures |

## Mordava's river pier, Opus 5.6

Every `berth-*.webp` is made by `scripts/stage-textures-berth.mjs`, from 2K maps downloaded into a folder it is given.

| File | From | By |
|---|---|---|
| `berth-floor.webp`, `berth-floor-normal.webp` | [`forest_ground_04`](https://polyhaven.com/a/forest_ground_04), Poly Haven, CC0 1.0 | Rob Tuytel and Rico Cilliers |
| `berth-moss.webp`, `berth-moss-normal.webp` | [`moss_wood`](https://polyhaven.com/a/moss_wood), Poly Haven, CC0 1.0 | Rob Tuytel |
| `berth-spray.webp` | The oak leaves in `public/stage/trees`, darkened. MIT, notice in `LICENSE-ez-tree.txt` there | Daniel Greenheck |
| `berth-willow.webp`, `berth-pennant.webp`, `berth-pane.webp` | Drawn by the script | D20 Adventures |

## Valkarr Forest Trail, Opus 5.6

Every `wild-*.webp` is made by `scripts/stage-textures-wild.mjs`, from the grown trees' pictures and 2K maps downloaded into a folder it is given.

| File | From | By |
|---|---|---|
| `wild-floor-leaves.webp`, `wild-floor-leaves-normal.webp` | [`forest_leaves_03`](https://polyhaven.com/a/forest_leaves_03), Poly Haven, CC0 1.0 | Rob Tuytel and Dimitrios Savva |
| `wild-floor-moss.webp`, `wild-floor-moss-normal.webp` | [`forrest_ground_01`](https://polyhaven.com/a/forrest_ground_01), Poly Haven, CC0 1.0 | Rob Tuytel |
| `wild-bark-oak.webp`, `wild-bark-pine.webp`, `wild-bark-aspen.webp` and their normals, `wild-sprays.webp` | The bark and leaves in `public/stage/trees`, evened out. MIT, notice in `LICENSE-ez-tree.txt` there | Daniel Greenheck |

## Opus 5.6's Old Standing Stones

Every `oath-*.webp` is made by `scripts/stage-textures-oath.mjs`, except the range, which `scripts/stage-mountains.mjs` draws. The photographs are 2K maps from Poly Haven, CC0 1.0.

| File | From | By |
|---|---|---|
| `oath-granite.webp`, `oath-granite-normal.webp` | [`mossy_rock`](https://polyhaven.com/a/mossy_rock), with lichen drawn on and its cracks smoothed | Rob Tuytel |
| `oath-bark.webp`, `oath-bark-normal.webp` | [`jolcham_oak_bark_01`](https://polyhaven.com/a/jolcham_oak_bark_01) | Charlotte Baglioni |
| `oath-turf.webp`, `oath-turf-normal.webp` | [`leafy_grass`](https://polyhaven.com/a/leafy_grass) | Charlotte Baglioni |
| `oath-crown.webp`, `oath-sprays.webp` | The leaves in `wild-sprays.webp` above, laid into round clumps. MIT, notice in `../trees/LICENSE-ez-tree.txt` | Daniel Greenheck |
| `oath-grass.webp`, `oath-clouds.webp`, `oath-moon.webp`, `oath-stars.webp`, `oath-peaks.webp` | Drawn | D20 Adventures |

## Opus 5.6's Forest Home

`scripts/stage-textures-wood.mjs` makes these. The photographs are 2K maps from Poly Haven, CC0 1.0.

| File | From | By |
|---|---|---|
| `wood-boughs.webp`, `wood-litter.webp` | Single leaves of [`shrub_01`](https://polyhaven.com/a/shrub_01) and [`shrub_03`](https://polyhaven.com/a/shrub_03), laid into boughs | Rico Cilliers |
| `wood-bush.webp` | Single leaves of [`periwinkle_plant`](https://polyhaven.com/a/periwinkle_plant) | Amal Kumar |
| `wood-fern.webp`, `wood-sward.webp`, `wood-sward-normal.webp` | [`fern_02`](https://polyhaven.com/a/fern_02) and [`grass_medium_01`](https://polyhaven.com/a/grass_medium_01) | Rob Tuytel and Rico Cilliers |
| `wood-rock.webp`, `wood-rock-normal.webp` | [`rock_face_03`](https://polyhaven.com/a/rock_face_03) | Dario Barresi and Rico Cilliers |
| `wood-oak.webp`, `wood-oak-normal.webp` | [`tree_bark_03`](https://polyhaven.com/a/tree_bark_03) | Rob Tuytel |
| `wood-shakes.webp` | `wyrm-planks.webp` below, gone silver | Dimitrios Savva and Rico Cilliers |
| `wood-turf.webp` | Drawn | D20 Adventures |

## Opus 5.6's Marquis Road

`scripts/stage-textures-road.mjs` makes these. The photographs are from Poly Haven, CC0 1.0.

| File | From | By |
|---|---|---|
| `road-fir.webp`, `road-tiers.webp`, `road-far.webp` | Twigs of [`fir_tree_01`](https://polyhaven.com/a/fir_tree_01), laid into boughs, hanging tiers and whole far trees. The far oaks are cut from `wood-boughs.webp` above | Rob Tuytel and Rico Cilliers |
| `road-puffs.webp` | Single leaves of [`shrub_01`](https://polyhaven.com/a/shrub_01), laid into lit clusters | Rico Cilliers |
| `road-bed.webp`, `road-bed-normal.webp` | [`rocky_trail`](https://polyhaven.com/a/rocky_trail) | Amal Kumar |
| `road-clouds.webp` | The clouds of [`table_mountain_2_puresky`](https://polyhaven.com/a/table_mountain_2_puresky) | Greg Zaal and Jarod Guest |
| `road-canvas.webp` | `fair-linen.webp`, in grey | See its own line |
| `road-crystal.webp`, `road-gloom.webp`, `road-carpet.webp`, `road-carpet-normal.webp`, `road-pane.webp`, `road-cards.webp`, `road-tarnish.webp` | Drawn | D20 Adventures |

## Opus 5.6's old forest path

`scripts/stage-textures-road.mjs` makes these too.

| File | From | By |
|---|---|---|
| `road-mossbark.webp`, `road-mossbark-normal.webp` | `wood-oak.webp` above and `oath-turf.webp`, with moss drawn between them | See their own lines |
| `road-mossfloor.webp`, `road-mossfloor-normal.webp` | `oath-turf.webp`, with moss drawn over it | See its own line |
| `road-sprigs.webp` | Single leaves of [`shrub_01`](https://polyhaven.com/a/shrub_01), CC0, laid on drawn twigs | Rico Cilliers |
| `road-pelt.webp`, `road-pelt-normal.webp`, `road-silt.webp`, `road-silt-normal.webp`, `road-shag.webp`, `road-mist.webp` | Drawn | D20 Adventures |

## Opus 5.6's Dragonbone Inn

Every `wyrm-*.webp` is made by `scripts/stage-textures-wyrm.mjs`. The photographs are from Poly Haven, CC0 1.0.

| File | Source | Surface |
|---|---|---|
| `wyrm-planks*.webp` | "Weathered Brown Planks" by Dimitrios Savva and Rico Cilliers (https://polyhaven.com/a/weathered_brown_planks) | Floor, ceiling, wainscot and tabletops |
| `wyrm-board*.webp` | "Wood Table Worn" by Dimitrios Savva and Rico Cilliers (https://polyhaven.com/a/wood_table_worn) | Settles, bar and shelves |
| `wyrm-limewash*.webp` | Drawn, with the grit of `plaster-lime.jpg` | Two coats of peeling limewash |
| `wyrm-bone*.webp`, `wyrm-coal.webp`, `wyrm-dusk.webp` | Drawn | Bone, live charcoal, and the rainy street past the panes |
| `wyrm-frieze.webp`, `wyrm-rug.webp`, `wyrm-banner.webp` | Drawn | Knotwork band, hearth rug and harvest banner |

## Opus 5.6's Kordavos riverfront

`scripts/stage-textures-quay.mjs` makes these. The photographs are from Poly Haven, CC0 1.0.

| File | From | By |
|---|---|---|
| `quay-slab.webp`, `quay-ashlar.webp`, `quay-gilt.webp`, with their `-normal` maps | [`sandstone_cracks`](https://polyhaven.com/a/sandstone_cracks) | Rob Tuytel |
| `quay-hessian.webp`, `quay-hessian-normal.webp` | [`hessian_230`](https://polyhaven.com/a/hessian_230) | Colormass and Rico Cilliers |
| `quay-sky.webp` | [`sunflowers_puresky`](https://polyhaven.com/a/sunflowers_puresky) | Sergej Majboroda and Jarod Guest |
| `quay-carving.webp`, `quay-relief.webp`, with their `-normal` maps | Drawn | D20 Adventures |

## Opus 5.6's Blackthorn mansion

`scripts/stage-textures-blackthorn.mjs` makes these. The cloth, wood and plaster are from Poly Haven and the marbles from ambientCG, CC0 1.0. The carvings and paintings are photographs from the Metropolitan Museum of Art's Open Access collection, CC0 1.0.

| File | From | By |
|---|---|---|
| `bk-damask.webp`, `bk-damask-normal.webp` | [`floral_jacquard`](https://polyhaven.com/a/floral_jacquard) | Colormass and Rico Cilliers |
| `bk-velvet.webp`, `bk-velvet-normal.webp` | [`velour_velvet`](https://polyhaven.com/a/velour_velvet) | Colormass and Rico Cilliers |
| `bk-walnut.webp`, `bk-walnut-normal.webp`, `bk-mahogany.webp` | [`dark_wood`](https://polyhaven.com/a/dark_wood) | Dario Barresi, Dimitrios Savva and Rico Cilliers |
| `bk-carving*.webp`, the vine row of `bk-mould*.webp` and `bk-gilt.webp` | [Panel with flaming torch, bow and quiver](https://www.metmuseum.org/art/collection/search/189431), [Panel with attributes of music](https://www.metmuseum.org/art/collection/search/238927), [Panel](https://www.metmuseum.org/art/collection/search/189314), [Panel](https://www.metmuseum.org/art/collection/search/189505), [Panel model](https://www.metmuseum.org/art/collection/search/189448), [Pair of friezes](https://www.metmuseum.org/art/collection/search/190376), [Pilaster](https://www.metmuseum.org/art/collection/search/189378), [Chest front](https://www.metmuseum.org/art/collection/search/188956), gilded | Unnamed carvers, 16th to 18th century |
| `bk-canvas.webp`, `bk-ceiling.webp` | [Allegory of the Planets and Continents](https://www.metmuseum.org/art/collection/search/437790), [The Apotheosis of the Spanish Monarchy](https://www.metmuseum.org/art/collection/search/437791) and [a second study for it](https://www.metmuseum.org/art/collection/search/437792), [The Triumph of Marius](https://www.metmuseum.org/art/collection/search/437788), [The Battle of Vercellae](https://www.metmuseum.org/art/collection/search/437794), [The Capture of Carthage](https://www.metmuseum.org/art/collection/search/437795) | Giovanni Battista Tiepolo |
| `bk-canvas.webp` | [Wolf and Fox Hunt](https://www.metmuseum.org/art/collection/search/437536), [A Forest at Dawn with a Deer Hunt](https://www.metmuseum.org/art/collection/search/437526) | Peter Paul Rubens |
| `bk-canvas.webp` | [The Trojan Women Setting Fire to Their Fleet](https://www.metmuseum.org/art/collection/search/435908) | Claude Lorrain |
| `bk-canvas.webp` | [The Mouth of a Cave](https://www.metmuseum.org/art/collection/search/437470), [The Bathing Pool](https://www.metmuseum.org/art/collection/search/437473) | Hubert Robert |
| `bk-marble.webp`, `bk-breccia.webp` | [Marble 020](https://ambientcg.com/a/Marble020) and [Marble 007](https://ambientcg.com/a/Marble007) | ambientCG |
| `bk-smoke.webp` | [Marble 009](https://ambientcg.com/a/Marble009) | ambientCG |
| `bk-patina.webp`, `bk-patina-normal.webp`, `bk-patina-rough.webp` | [`blue_plaster_weathered`](https://polyhaven.com/a/blue_plaster_weathered) | Amal Kumar |
| `bk-parquet.webp`, `bk-parquet-normal.webp` | [`herringbone_parquet`](https://polyhaven.com/a/herringbone_parquet) | Jenelle van Heerden and Sergej Majboroda |
| `bk-carpet.webp`, `bk-carpet-normal.webp` | [Carpet, 1962.263](https://www.clevelandart.org/art/1962.263), a photograph from the Cleveland Museum of Art's Open Access collection, CC0 1.0, one quarter of it, its rose dyed blue | Unnamed weavers, Persia, 16th century |
| `bk-castle-normal.webp` | [`large_sandstone_blocks_01`](https://polyhaven.com/a/large_sandstone_blocks_01), the slopes packed in `fair-castle-relief.webp` | Rob Tuytel |
| `bk-stucco.webp`, `bk-night.webp`, `bk-banner.webp`, `bk-runner.webp`, `bk-pane.webp`, `bk-ball.webp`, `bk-moon.webp`, `bk-moon-cream.webp`, `bk-torn.webp`, `bk-stars.webp`, `bk-yew.webp`, `bk-yew-normal.webp`, the rest of `bk-mould*.webp` | Drawn | D20 Adventures |

## Opus 5.6's Silver Serpent Tavern

`scripts/stage-textures-serpent.mjs` makes these. The photographs are from Poly Haven, CC0 1.0. Pass it a folder that holds all three at 2K.

| File | From | By |
|---|---|---|
| `serpent-planks*.webp`, `serpent-floor*.webp`, `serpent-top*.webp` | [`dark_wooden_planks`](https://polyhaven.com/a/dark_wooden_planks) | Amal Kumar |
| The same files | [`weathered_planks`](https://polyhaven.com/a/weathered_planks) | Dario Barresi and Dimitrios Savva |
| The same files, and `serpent-oak.webp`, `serpent-oak-normal.webp` with drawn adze cuts | [`rough_wood`](https://polyhaven.com/a/rough_wood) | Rob Tuytel |
| `serpent-scales*.webp`, `serpent-clay*.webp`, `serpent-wax.webp` | Drawn | D20 Adventures |
| `serpent-hide.webp`, `serpent-hide-sailors.webp` | `amber-panel-serpent.jpg` and `amber-panel-sailors.jpg` in this folder, inked on hide | D20 Adventures |
| `serpent-map.webp`, `serpent-map-normal.webp` | `sea-map-carved.jpg` in this folder | D20 Adventures |

## Opus 5.6's Kordavos docks

`scripts/stage-textures-dock.mjs` makes these. The photograph is from Poly Haven, CC0 1.0.

| File | From | By |
|---|---|---|
| `dock-deck.webp`, `dock-deck-normal.webp` | [`blue_painted_planks`](https://polyhaven.com/a/blue_painted_planks), its paint turned green and worn through | Rob Tuytel |

The ship’s carving, `dock-carving.webp` and `dock-carving-normal.webp`, is drawn from nothing by `scripts/stage-textures-carving.mjs`.

## Opus 5.6's lower city

The marked stone, `lane-mark.webp` and `lane-mark-normal.webp`, is drawn from nothing by `scripts/stage-textures-lanes.mjs`.

## Opus 5.6's watchhouse cell

The forged iron, the brass of the lock, the hide and paper of the arrest book, the city’s banner and the night outside the window, `cell-iron*`, `cell-brass*`, `cell-hide*`, `cell-paper*`, `cell-banner.webp` and `cell-night.webp`, are drawn from nothing by `scripts/stage-textures-cell.mjs`.

## Opus 5.6's Old Grand Library

`scripts/stage-textures-library.mjs` makes these. The photographs and scans are from Poly Haven, CC0 1.0. Pass it a folder that holds all three. `scripts/stage-library-figures.mjs` cuts the two scans down to the shapes in `packages/stage/src/builders/library-figures.ts`.

| File | From | By |
|---|---|---|
| `lib-hide*.webp`, and the grain of the leather in `lib-spines*.webp` | [`fabric_leather_02`](https://polyhaven.com/a/fabric_leather_02) | Rob Tuytel |
| `lib-figure*.webp`, and the saints that wear it | [`gothic_statue`](https://polyhaven.com/a/gothic_statue) | Benny Weimer |
| `lib-head*.webp`, `lib-marble.webp`, and the busts that wear them | [`marble_bust_01`](https://polyhaven.com/a/marble_bust_01) | Rico Cilliers |
| `lib-gilt*.webp`, `lib-carving*.webp` | `bk-mould*.webp` and `bk-carving*.webp` of the Blackthorn mansion, aged | See above |
| `lib-spines*.webp`, `lib-pages.webp`, `lib-vault*.webp`, `lib-dome.webp`, `lib-glass.webp`, `lib-carpet.webp` | Drawn | D20 Adventures |

## Opus 5.6's hideout

The creased oilskin, the sail with a lamp behind it and the cold off the harbour, `den-oilskin*`, `den-sail.webp` and `den-night.webp`, are drawn from nothing by `scripts/stage-textures-hideout.mjs`. The auction house and the Black Market use the first two as well.

## Opus 5.6's Black Market

The painted stone, the carved band, the stained gold cloth and the smoke inside the door, `mkt-wall`, `mkt-carve`, `mkt-curtain` and `mkt-murk`, are made by `scripts/stage-textures-market.mjs`. The stone starts from `quay-slab` and the carving from `quay-carving`, both credited above, and they keep those files' normal maps. The cloth and the smoke are drawn from nothing.

## Opus 5.6's auction hall

The old map on the block, `auc-map`, is drawn from nothing by `scripts/stage-textures-auction.mjs`. Every other picture in the hall is credited above.

## Opus 5.6's Forgotten Temple

White marble dressed with a chisel, the same marble carved as oak bark and as an oak leaf, gold leaf, the painted heavens on the vault, leaded alabaster and a band of knotwork, `tpl-marble`, `tpl-bark`, `tpl-leaf`, `tpl-gilt`, `tpl-sky`, `tpl-alabaster` and `tpl-knot`, with a relief for the marble, bark, leaf and knotwork, are made by `scripts/stage-textures-temple.mjs`. All of it is drawn from nothing.

## Opus 5.6's Valkarr riverside

`scripts/stage-textures-riverside.mjs` makes these. Everything they start from is CC0 1.0. Pass it a folder that holds the sources.

| File | From | By |
|---|---|---|
| `riverside-moss*.webp` | [`Moss002`](https://ambientcg.com/view?id=Moss002) | ambientCG |
| `riverside-oak.webp`, `riverside-leaf.webp`, `riverside-rosette.webp`, `riverside-fallen.webp` | [`LeafSet012`](https://ambientcg.com/view?id=LeafSet012) | ambientCG |
| `riverside-herb.webp` | [`nettle_plant`](https://polyhaven.com/a/nettle_plant) and [`weed_plant_02`](https://polyhaven.com/a/weed_plant_02), rendered | Poly Haven |
| `riverside-bark*.webp` | `wood-oak.webp` above, with its furrows drawn deeper | See its own line |
| `riverside-fern.webp`, `-ivy`, `-lichen`, `-stems`, `-sprig`, `-blade` | Drawn | D20 Adventures |
