# ProcThreeTree forest trial

Run `sh scripts/bake-ptt.sh` from the repository root. The script downloads the pinned [TreeGen Studio 2.15.0 archive](https://github.com/SamG-Coder/ProcThreeTree/releases/tag/v2.15.0), verifies its SHA-256 and runs the bake in a temporary npm project. Only setup needs the network. The generator, texture painting and GLB export run locally on the CPU. No Blender or runtime plugin is needed.

Tree shapes and textures come from ProcThreeTree, MIT, © 2026 SamG-Coder and contributors. See `LICENSE-ProcThreeTree.txt` in the generated pack. The second look reads the existing CC0 maps in `public/stage/trees/textures`. Poly Haven supplied oak, ash and dead bark. TextureCan supplied pine and aspen. See `public/stage/trees/README.md` for individual credits.

| Tree | LOD0 | LOD1 | LOD2 | Width / height | First crown limb |
| --- | ---: | ---: | ---: | ---: | ---: |
| Forest oak | 10,951 | 3,992 | 1,115 | 0.60 | 42% |
| Hero oak | 15,386 | 3,953 | 1,117 | 0.83 | 39% |
| Scots pine | 10,808 | 3,962 | 1,100 | 0.42 | 47% |
| Norway spruce | 14,105 | 3,868 | 1,091 | 0.49 | 49% |
| White ash | 10,960 | 3,977 | 1,102 | 0.53 | 44% |
| European aspen | 10,952 | 3,968 | 1,115 | 0.38 | 37% |
| Bare oak | 4,285 | 1,332 | 432 | 0.64 | 42% |

Dimensions use near geometry in metres, with Y up and the trunk foot at the origin. The crown starts at the lowest primary branch attachment, excluding roots and stubs. The hero kind keeps the wide oak out of scatter. The conifers share pine bark and have separate needle cards.

`planTreeLODs` supplies the mobile card counts and detail factors. The bake adjusts detail for each species with `createMeshLOD`, then simplifies wood separately. It keeps the near spruce's twig grids. The GLBs carry only indexed bark and leaves with quantized positions and normals and EXT_meshopt_compression. The bark UVs tile outside 0–1 and stay float, as in the current pack. Each two-triangle leaf card stays together for distant thinning. The snag has no leaf mesh.

Bark uses 1024² JPEG colour, normal and roughness maps. Roughness comes from ORM green. Leaf atlases are 512² RGBA PNGs with a 0.43 cutoff. Colour uses sRGB, data maps use NoColorSpace. The Stage supplies its own lighting and haze. Wind, vertex colour, custom mipmaps and TreeGen shaders are omitted.

See `asset-library/comparisons/trees-ptt/README.md` for the live comparison and measurements. This folder is regenerated locally and ignored by Git.
