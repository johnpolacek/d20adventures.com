# Thalbern’s trees, 15 December 2026

**Keep ez-tree as the default.** The generated oak bark and roots are a clear improvement at the door. The spruce has a better outline. The Scots pine still looks like a narrow oval, and seven shapes repeat too often to replace the full pack. Try a few hand-picked trees next. Keep the existing maps for the woods and use generated bark on the close oak.

## Compare live

Open [generated bark](http://localhost:3000/settings/realm-of-myr/assets?env=thalberns-forest-home&view=iso&scene=empty&look=ptt&shot=arrival&tier=high&drs=off) or [CC0 bark](http://localhost:3000/settings/realm-of-myr/assets?env=thalberns-forest-home&view=iso&scene=empty&look=ptt-cc0&shot=arrival&tier=high&drs=off). Press **B** to switch to [ez-tree](http://localhost:3000/settings/realm-of-myr/assets?env=thalberns-forest-home&view=iso&scene=empty&look=current&shot=arrival&tier=high&drs=off) and back at the same camera. Pick a different bark under Controls, Look. The two trials use the played Fable cottage. Astra keeps its own button and remains the library opening.

These are dev-only previews. On another checkout, run `sh scripts/bake-ptt.sh` first. The [pack notes](PACK.md) give the recipes’ dimensions, budgets, sources and licences. Run `pnpm exec tsx --test asset-library/trees.test.ts` after baking.

## Same camera, same light

Each pair has ez-tree on the left and the generated pack on the right. Captured with Stage.capture at High, DPR 1. The measurements below use higher resolution.

[Arrival](arrival.webp) · [Wide](wide.webp) · [Play](play.webp) · [Oak roots](oak.webp) · [Pine crown](pine.webp)

![Arrival through the trees](arrival.webp)

![Wide shot](wide.webp)

![Play shot](play.webp)

The roots now meet the soil and stay off the path. The near oak loses the old low forks, leaving the roof and door more exposed in Play. Its leaves are larger and read as repeated shapes in Wide. The bare trunks show the same bends across the clearing.

![Trunk and roots](oak.webp)

The same generated trunk below wears procedural bark on the left and Poly Haven bark on the right. The generated ridges wrap the flare and read more clearly. The CC0 map stretches vertically on these UVs. This comparison keeps the UVs fixed. The existing dead bark also has a 1:2 aspect ratio, while the bake assumes square maps. Pine and aspen use TextureCan in the CC0 trial.

![Bark comparison](bark.webp)

![Pine close-up](pine.webp)

### Silhouettes

Only for these two pairs, other tree instances were moved outside the camera. The tree at (4.16, −15.30) changes from pine2 to Scots pine. At (12.55, −11.06) pine3 becomes Norway spruce. Both pairs keep their in-scene scales. TreeSwap scales a shape relative to others of its kind, so the different mix changes individual heights.

![Scots pine silhouette](scotsForm.webp)

![Spruce silhouette](spruceForm.webp)

The Scots pine fills the gaps in pine2 but loses its loose upper branches. The spruce has a clearer taper. Some outer sprays still look detached against the sky even with the near twig geometry preserved. The 0.43 cutoff works in the existing double-sided cutout material. PNGs lose the generator's coverage-preserving mip chain. Fine needles may thin at distance. No shader errors or opaque card rectangles appeared.

## Measurements

The same 213 footprints split into 28 near, 76 middle and 109 far trees. Both trials give the missing sapling's 6% share to aspen. Only the door uses the wide oak. Marks, rings, thinning, light, tint and the stage shaders are unchanged. This scene has no extra beyond ring. Baked roots and stubs need no TreeSwap additions. The played cottage already leaves both off, so there is no extra saving from disabling them here.

| Cost | ez-tree | Generated bark | CC0 bark |
| --- | ---: | ---: | ---: |
| Shapes in full pack | 20 | 7 | 7 |
| Disk, all GLBs | 6.18 MB | 3.10 MB | same |
| Disk, GLBs, maps and manifest | 15.10 MB | 13.00 MB | same, reuses old bark |
| Full pack decoded arrays | 14.65 MB | 6.49 MB | 6.49 MB |
| GLBs requested here | 51 | 19 | 19 |
| GLB bytes here | 5.33 MB | 2.95 MB | 2.95 MB |
| Decoded arrays here | 12.64 MB | 6.18 MB | 6.18 MB |
| All tree requests | 70 | 40 | 40 |
| All tree files requested | 14.10 MB | 12.86 MB | 12.46 MB |
| Tree triangles | 761,641 | 726,011 | 726,011 |
| Of which foliage | 407,334 | 439,888 | 439,888 |
| High calls, arrival / wide / play | 142 / 143 / 130 | 82 / 81 / 81 | 82 / 81 / 81 |
| Ultra calls, arrival / wide / play | 138 / 139 / 126 | 78 / 77 / 77 | 78 / 77 / 77 |
| High frame triangles, arrival / wide / play | 995,864 / 999,981 / 948,799 | 964,709 / 964,708 / 962,045 | same |
| High cold ready, seconds | 2.26–2.85 | 1.85–3.64 | 2.36–2.53 |
| Ultra cold ready, seconds | 2.24–3.48 | 1.94–2.56 | 2.44–2.59 |
| Tree request span across tiers, ms | 128–246 | 64–119 | 104–124 |

MB is decimal. Decoded bytes sum the position, normal, UV and index arrays returned by extractTreeParts. The 6.18 MB baseline is compressed GLBs on disk. Smaller caches and fewer draws largely reflect less variety. Fewer instance groups also mean coarser culling. The trial submits more triangles in Play. More leaf triangles can increase overdraw, though fragment overdraw was not measured directly.

| FPS | ez-tree | Generated bark | CC0 bark |
| --- | ---: | ---: | ---: |
| High arrival / wide / play | 49.2 / 48.1 / 56.7 | 52.2 / 54.6 / 55.6 | 50.6 / 53.3 / 60.0 |
| High overall, run 1 / 2 | 57.7 / 45.0 | 60.0 / 48.3 | 59.0 / 50.3 |
| Ultra arrival / wide / play | 29.8 / 24.9 / 36.2 | 31.1 / 30.5 / 43.0 | 25.8 / 28.6 / 39.0 |
| Ultra overall, run 1 / 2 | 31.9 / 28.8 | 32.8 / 36.9 | 35.0 / 27.2 |

[Raw timings](timings.csv). Headless Chrome on an Apple M3 with ANGLE Metal, local dev server warm, fresh browser context per look and tier, no cast, fixed resolution. High used 2160 × 1128, DPR 1.5 and SMAA. Ultra used 2880 × 1504, DPR 2 and 4× MSAA. Cold ready measures navigation to the library's ready stage after the first frame. The request span runs from the first tree request through the final tree response. Each shot settled for one second, then elapsed frame counts were sampled over 2.6 seconds twice in separate runs. Shot FPS is the mean. The machine was shared. Timing spread is too large to infer a bark-specific speedup.

## Far woods

Test a small ring atlas only in a look with many beyond trees near the horizon. At 25% card retention a typical far model still costs about 600 triangles. A quad saves geometry but can shade a large transparent area. Elevated cameras would need more view angles. [TreeGen’s default depth atlas](https://github.com/SamG-Coder/ProcThreeTree/tree/v2.15.0) takes about 7 MiB per shape before mipmaps, two RGBA8 surfaces at 960². Defer octahedral depth reconstruction and its shader work until a distant forest shows a measurable bottleneck.
