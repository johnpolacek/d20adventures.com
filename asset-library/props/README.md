# Hero Props (Headless Blender Pipeline)

Repeatable `parts.json → bmesh → 0 mm gap check → baked 1K PBR .glb` pipeline for hard-surface hero props and weapons built in headless Blender 5.3 with zero generator cost.

## Rules (read before building a prop)

- **Units & axes**: metres. Origin at base center (`z = 0`) for grounded props, or grip center (`0, 0, 0`) with `"origin_mode": "grip"` for held weapons (`+Z` blade → `+Y` in Three.js). Forward is `-Y` in Blender (exports to `+Z` in Three.js with `export_yup=True`, matching `packages/stage` builders).
- **Numbers before geometry**: declare every part's dimensions, material preset, and `parent` attachment in `parts.json` before writing `build.py`.
- **Use the shared wear library**: assign materials from `wear-library.blend` (`D20_Wear_Wood`, `D20_Wear_Iron`, `D20_Wear_Stone`, `D20_Wear_Steel`, `D20_Wear_Leather`) rather than flat colors or one-off shader trees.
- **Bevel hard edges, not tiny hardware**: bevel flat wood/iron plates (`bevel_current`) *before* adding rivets or torus rings so triangles stay on visible silhouettes and UV atlas density stays high.
- **Apply Weighted Normals**: flat faces stay optically flat while bevels catch crisp specular edges.
- **0 mm gap + mesh QA**: every child part must touch or seat cleanly into its declared `parent` (`<= 0.5 mm` air gap via BVH surface distance), grounded parts must sit at `z = 0` (`<= 0.5 mm`), closed islands must face outward, and manifold winding must be consistent (`report.json` also logs z-fighting, non-manifold edges, back-to-back faces, and UV coverage/overlap).
- **Single draw call**: join parts, Smart UV unwrap + average island scale + pack, bake Cycles 1K PBR maps (`albedo.png`, `orm.png` [R=AO, G=Roughness, B=Metallic], `normal.png` with neutral flat gutters), and export WebP-compressed `lod0.glb` (1K) and `lod1.glb` (512).
- **Inspect renders, not vibes**: inspect `preview.png` (Front | Side | 3/4 Hero of the *baked* mesh) and `report.json` after every change.

## Commands

```sh
pnpm props:wear                     # rebuild wear-library.blend and swatches.png
pnpm props:build strongbox --check  # fast geometry + 0 mm gap + budget check (~2s)
pnpm props:build strongbox          # full build, strict checks, 1K bake, GLB export, preview render
pnpm props:mcp --setup              # one-time local install of Blender Lab MCP (~/.local/share/blender-mcp)
pnpm props:mcp                      # optional short-lived headless Blender MCP socket on wear-library.blend
```

## Blender Lab MCP (Memory-Safe Setup)

Registered in `.mcp.json` as `blender` via `pnpm props:mcp:server` (GPL-3.0-or-later, kept outside the repo at `~/.local/share/blender-mcp`; uses `BLENDER_USER_RESOURCES` so personal Blender preferences are untouched).

- **Default (Mode 1 — 0 MB resident Blender):** `blender` MCP exposes offline Blender 5.x Python API + Manual doc search (`get_python_api_docs`, `search_api_docs`, `search_manual_docs`) and ephemeral `*_for_cli` tools (`execute_blender_code_for_cli`, `get_blendfile_summary_*_for_cli`) that spawn `Blender --background` (~226 MB peak) and exit immediately.
- **Interactive look-dev (Mode 2 — on-demand headless socket):** Run `pnpm props:mcp [file.blend]` when actively iterating on `wear_library.py` or a new `build.py` so `execute_blender_code` and `render_thumbnail_to_path` (~0.6 s 320px Cycles preview) talk to one warm headless Blender process (`~227 MB` idle, `~441 MB` after a Cycles render).
- **8 GB RAM guardrails:** Keep `pnpm props:build` as the repeatable build/bake path, skip GUI Blender mode, copy any `render_thumbnail_to_path` output out of Blender's temp dir before exiting, and stop `pnpm props:mcp` (`Ctrl+C`) when done—do not leave it running alongside `pnpm dev`, Chrome, or Playwright.

## Layout

| File | Purpose | In git? |
|---|---|---|
| `wear_library.py` | Generates `wear-library.blend` (`D20_Wear_Wood`, `D20_Wear_Iron`, `D20_Wear_Stone`, `D20_Wear_Steel`, `D20_Wear_Leather`) and `swatches.png` | yes |
| `prop_kit.py` | Shared loader, BVH 0 mm gap check, Cycles PBR baker, GLB exporter, studio preview renderer | yes |
| `run.ts` | CLI entry point invoked by `pnpm props:*` | yes |
| `mcp.ts` | Memory-safe Blender Lab MCP runner (`pnpm props:mcp`, `pnpm props:mcp:server`) | yes |
| `<id>/parts.json` | Dimensions, material overrides, tri budget, parent attachment contract | yes |
| `<id>/build.py` | Pure `bmesh` builder reading `parts.json` | yes |
| `<id>/report.json` | Measured output from the last build (bounds, tri counts, gaps in mm, GLB sizes) | yes |
| `wear-library.blend`, `swatches.png`, `<id>/*.glb`, `<id>/preview.png`, `<id>/maps/` | Heavy generated outputs | ignored |

## Old Grand Library pilot

The globe and candle-stand use Baku 0.6.0 source scenes. The shorter three-taper variant is candle-stand-archive. Run `pnpm props:build globe` (or either stand id) with stock Blender to check, bake and pack the saved scene. No Baku daemon is needed for this step. Keep the original stage flames. The crowns use the same radius, angles and taper heights as the builder.

To regenerate a source after editing its profile, close the dev server, Chrome and Blender Lab on the 8 GB machine. From this directory, with wear-library.blend built and ba installed, use a fresh session per prop. Profiles list height, radius and optional offset in metres. Ring profiles close on themselves. The globe packs the existing stage chart.

```sh
id=globe
ba --session kordavos-lib config.set --gpu_slots 1 --gpu false
ba --session kordavos-lib session.reset
ba --session kordavos-lib script.run --root "$PWD" --path "$PWD/library.js" --params "{\"id\":\"$id\",\"dir\":\"$PWD\"}"
ba --session kordavos-lib scene.validate
ba --session kordavos-lib render.contact_sheet --cols 3 --label_position above --tile_width 320 --tile_height 320 --samples 4 --path "/tmp/$id.png"
# Inspect the sheet before replacing the source.
ba --session kordavos-lib session.save --path "$PWD/$id/baku-source.blend"
ba --session kordavos-lib session.shutdown
ba daemon list
```
