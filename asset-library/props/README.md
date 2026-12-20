# Hero Props (Headless Blender Pipeline)

## Choosing the source

Choose the workflow from the shot and the existing files without asking John to pick a tool. Search the Patch toolbox and reuse suitable assets first. Custom Stage props use local Blender with no cloud spend.

- **Default to Python.** For routine props, variants and repeatable geometry, write `build.py` with `prop_kit.py`. For an existing prop, keep its declared source. A rebuild never needs a running editor.
- **Use Baku for signature props** when a close view or story hotspot warrants trying several silhouettes or finishes. Use the local `ba` CLI for that design work only. If Baku is unavailable, use Python for new work. Keep Baku out of the always-on MCP configuration.
- **Record the decision.** The default source in `parts.json` is `"python"`. Set `"source": "baku"` only when adopting a saved `baku-source.blend`. Keep its Psychoscript JS and spec in git. A spare scene beside a Python builder has no effect.
- **Finish both paths in stock Blender.** From the repo root run `pnpm props:build <id> --check`, then `pnpm props:build <id>`. The first preserves the last bake report. The full build runs strict assembly checks, the shared PBR bake, both GLBs, preview and Meshopt packing. Use those GLBs in Stage. Inspect the baked sheet and report, then verify the swap at gameplay scale with the original anchors, sight lines and effects intact.

### Baku design sessions

Before starting a session, run `ba daemon list` and `ba update --check` (or `pnpm exec tsx asset-library/props/baku-update.ts` to run `ba update --notes` when a newer release is available and automatically remove old versions under `~/.local/share/baku/versions/` once no daemons are running).

On the 8 GB Mac, run one session at a time with the dev server, Chrome, Blender Lab and other Blender jobs stopped. Leave other people's processes alone. Use CPU previews and keep the host limits `gpu_slots` and `max_gpu_sessions` at 1. Check `ba describe config.set` for the installed version. Build the wear library first with `pnpm props:wear --no-render` if missing.

Start a fresh named session. Append the shared wear groups with `D.libraries.load`. Match mesh names to the part ids. Use `snapshot.save` before experiments, transactional `script.run` for edits and `snapshot.restore` for visual regressions. Inspect a front, side and three-quarter `render.contact_sheet` after each change. Run `scene.validate` before saving the accepted source. Treat `asset.export` as a preview only. Always run `session.shutdown` for your session, including on errors, and check `ba daemon list` before baking or opening the browser.

## Rules (read before building a prop)

- **Keep props reusable.** Leave directional light, cast shadows and reflections out of the color map. For a lamp or hearth, record the flame position and the surface it should light. Check the baked prop under the [room lights](../README.md#lighting-an-interior) from gameplay distance and close up.
- **Units & axes**: metres. Origin at base center (`z = 0`) for grounded props, or grip center (`0, 0, 0`) with `"origin_mode": "grip"` for held weapons (`+Z` blade → `+Y` in Three.js). Forward is `-Y` in Blender (exports to `+Z` in Three.js with `export_yup=True`, matching `packages/stage` builders).
- **Numbers before geometry**: declare every part's dimensions, material preset, and `parent` attachment in `parts.json` before modeling.
- **Use the shared wear library**: assign materials from `wear-library.blend` (`D20_Wear_Wood`, `D20_Wear_Iron`, `D20_Wear_Stone`, `D20_Wear_Steel`, `D20_Wear_Leather`) rather than flat colors or one-off shader trees.
- **Bevel hard edges, not tiny hardware**: bevel flat wood/iron plates (`bevel_current`) *before* adding rivets or torus rings so triangles stay on visible silhouettes and UV atlas density stays high.
- **Apply Weighted Normals**: flat faces stay optically flat while bevels catch crisp specular edges.
- **0 mm gap + mesh QA**: every child part must touch or seat cleanly into its declared `parent` (`<= 0.5 mm` air gap via BVH surface distance), grounded parts must sit at `z = 0` (`<= 0.5 mm`), closed islands must face outward, and manifold winding must be consistent (`report.json` also logs z-fighting, non-manifold edges, back-to-back faces, UV coverage/overlap/texel density/angle stretch/pixel gaps/sharp edges inside islands, baked normal & AO sanity, PBR albedo/metallic/roughness ranges, and GLB export structure).
- **Single draw call**: join parts, Smart UV unwrap + average island scale + `res/128` pixel-safe pack, bake Cycles 1K PBR maps (`albedo.png`, `orm.png` [R=AO, G=Roughness, B=Metallic], `normal.png` with neutral flat gutters), weld boundary UV-seam vertices before LOD1 decimation, export WebP-compressed `lod0.glb` (1K) and `lod1.glb` (512), and verify each GLB's JSON chunk (`glb_summary`).
- **Inspect renders, not vibes**: inspect `preview.png` (Front | Side | 3/4 Hero of the *baked* mesh) and `report.json` after every change.

## Commands

```sh
pnpm props:wear                     # rebuild wear-library.blend and swatches.png
pnpm props:build strongbox --check  # fast geometry + 0 mm gap + budget check (~2s)
pnpm props:build strongbox          # full build, strict checks, 1K bake, GLB export, preview render
pnpm props:mcp --setup              # one-time local install of Blender Lab MCP (~/.local/share/blender-mcp)
pnpm props:mcp                      # optional short-lived headless Blender MCP socket on wear-library.blend
```

## KTX2 copies

For a reviewed prop, add `--ktx2` to the build. After Blender exports the two ordinary WebP GLBs, `run.ts` packs Meshopt, then runs the [shared Basis packer](../README.md#gpu-texture-copies) for each level. To regenerate the barrel from an existing bake on Apple Silicon, run

```sh
npm exec --yes --package=@gpu-tex-enc/basis@1.16.4 -- sh -c 'BASISU=basisu-darwin-arm64 pnpm props:build barrel --pack-only --ktx2'
```

The original and compressed GLBs live together. Check the two barrel hoops at `?env=dragonbone-inn&view=stage&scene=welcome-to-kordavos/the-dragonbone-inn&shot=staves` with R. Balanced and Mobile load lod1. The globe retains lod0 for its custom chart.

## Blender Lab MCP (Memory-Safe Setup)

Registered in `.mcp.json` as `blender` via `pnpm props:mcp:server` (GPL-3.0-or-later, kept outside the repo at `~/.local/share/blender-mcp`; uses `BLENDER_USER_RESOURCES` so personal Blender preferences are untouched).

- **Default (Mode 1 — 0 MB resident Blender):** `blender` MCP exposes offline Blender 5.x Python API + Manual doc search (`get_python_api_docs`, `search_api_docs`, `search_manual_docs`) and ephemeral `*_for_cli` tools (`execute_blender_code_for_cli`, `get_blendfile_summary_*_for_cli`) that spawn `Blender --background` (~226 MB peak) and exit immediately.
- **Interactive look-dev (Mode 2 — on-demand headless socket):** Run `pnpm props:mcp [file.blend]` when actively iterating on `wear_library.py` or a new `build.py` so `execute_blender_code` and `render_thumbnail_to_path` (~0.6 s 320px Cycles preview) talk to one warm headless Blender process (`~227 MB` idle, `~441 MB` after a Cycles render).
- **8 GB RAM guardrails:** Keep `pnpm props:build` as the repeatable build/bake path, skip GUI Blender mode, copy any `render_thumbnail_to_path` output out of Blender's temp dir before exiting, and stop `pnpm props:mcp` (`Ctrl+C`) when done—do not leave it running alongside `pnpm dev`, Chrome, or Playwright.

## Layout

| File | Purpose | In git? |
|---|---|---|
| `wear_library.py` | Generates `wear-library.blend` (`D20_Wear_Wood`, `D20_Wear_Iron`, `D20_Wear_Stone`, `D20_Wear_Steel`, `D20_Wear_Leather`) and `swatches.png` | yes |
| `prop_kit.py` | Shared loader, BVH 0 mm gap & mesh QA, UV/bake/PBR audits, Cycles PBR baker, seam-welded LOD1 + GLB verifier, studio preview renderer | yes |
| `test_prop_kit.py` | Headless Blender 5.x unit tests for UV, bake, PBR, seam-weld, and GLB verification helpers | yes |
| `run.ts` | CLI entry point invoked by `pnpm props:*` | yes |
| `mcp.ts` | Memory-safe Blender Lab MCP runner (`pnpm props:mcp`, `pnpm props:mcp:server`) | yes |
| `baku-update.ts` | Checks `ba update --check`, installs via `ba update --notes`, and prunes old `~/.local/share/baku/versions/` when no daemons are running | yes |
| `<id>/parts.json` | Dimensions, material overrides, tri budget, parent attachment contract | yes |
| `<id>/build.py` | Pure `bmesh` builder reading `parts.json` | yes |
| `<id>/baku-source.blend` | Accepted Baku scene read by stock Blender through `baku_bake.py` | yes |
| `<id>/report.json` | Measured output from the last build (bounds, tri counts, gaps in mm, GLB sizes) | yes |
| `wear-library.blend`, `swatches.png`, `<id>/*.glb`, `<id>/preview.png`, `<id>/maps/` | Heavy generated outputs | ignored |

## Welcome to Kordavos

The Key and Oath Stone use the Baku workflow below with `id=key-of-ilmarin` or `id=oath-stone`. The paper and leather props share `kordavos.py`. The chart uses the auction’s existing `relic-map.jpg`. Rebuild all eight models from the repo root.

```sh
for id in key-of-ilmarin oath-stone valkaran-map valkaran-case antonov-journal antonov-journal-open blackthorn-ledger blackthorn-invitation
do
  pnpm props:build "$id" --check && pnpm props:build "$id" || break
done
```

[In-game views](../scorecards/kordavos-story-props.jpg). The scene list in `asset-library/kordavos-props.ts` also supplies the desktop package.

## Baku example for the Old Grand Library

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
