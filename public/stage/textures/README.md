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
