# Shoulder weights for new humanoids

The normal `pnpm assets:pilot` build enrolls a figure when its maker returns the first human rig. This is local postprocessing with no extra service fee. No game files go to a hosted model. An existing rig without `pilot-shoulders.json` never enters the step. Recolors, borrowed bodies, creatures, custom builds, trials and `--lods` skip it.

After animation and paint, the pilot poses the figure at eleven times in each clip. SkinTokens gets the fixed skeleton, with the pilot's twist helpers excluded from inference. It samples the mesh three times, with seeds 17, 41 and 83. Only the upper spine, clavicle and upper arm predictions are decoded. The pass fades out at 56% of the distance from the shoulder to the elbow. It leaves the original arm twist split in place before reducing each edit to four influences. It excludes points owned by other joints or using a second active weight set.

Each prediction is tested at 70%, 40% and 20% strength. The score combines mean absolute log edge strain, a quarter of its 99th percentile and half the mean loss of triangle area. A change needs to reduce the score by over 1%. Each sampled frame on each side also has limits on increases in strain, area loss and the worst edge. See `safe` in [shoulders.py](shoulders.py). These are screening heuristics. They can miss intersections and changes to the silhouette.

A winner is applied before making all three detail levels. The first accepted build saves its unmodified counterpart as a local `<id>-original-shoulders` trial. In the Asset Library, compare **Original shoulders** with the new figure at the same frame. Inspect raised arms, bent elbows and garment seams from both sides. Run `pnpm assets:review <id> --against=<id>-original-shoulders`. No automatic game assignment.

Keep `pilot-shoulders.json` beside the brief. It records scores and a compressed edit, or the decision to keep the original. A rebuild replays the decision if the input mesh, skin, skeleton and sampled poses match. Changes to these inputs cause a fresh check on enrolled figures. On an unsupported rig, missing dependency or inference failure the build warns and uses the original. An enrolled build can retry from the cached rig. No paid rerig is needed.

[Thalbern](../../characters/thalbern-skintokens/README.md) is the earlier, separately selected full seed 17 transfer. The automatic step never borrows his weights.

## Local requirements

Apple silicon, `uv`, Python 3.12 and `curl`. The pilot pins MLX 0.32.5 (MIT), NumPy 2.5.5 and SciPy 1.18.1 (BSD). The first run downloads the 1.13 GB [VAST-AI checkpoint](https://huggingface.co/VAST-AI/SkinTokens/tree/79736cad0fd84de384d5eede659b4ebd24effe33) to `~/.cache/d20-skintokens/grpo_1400.ckpt`. Set `D20_SKINTOKENS_MODEL` to an existing copy to avoid the download. Its SHA-256 is checked before loading. The [upstream code](https://github.com/VAST-AI-Research/SkinTokens/tree/273b691d35989d71cd17ff2895fdc735097b92d1) and checkpoint are MIT licensed. See [NOTICE](NOTICE).

Run `node --import tsx --test asset-library/pipeline/shoulders.test.ts` for synthetic fixtures. Include actual local inference with `D20_TEST_SKINTOKENS=1 node scripts/heavy-lock.mjs shoulder-test -- node --import tsx --test asset-library/pipeline/shoulders.test.ts`.
