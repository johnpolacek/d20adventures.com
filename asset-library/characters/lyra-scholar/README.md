# Lyra in her scholar's robes

## Hands

`src/hands.py` finishes both hands on the model she already had, for nothing. It rounds the scanned facets off, moves the two outer joints of each finger out to its knuckles, shares the skin across them, and paints nails, creases and pores on an atlas of the hands' own. `lod0` and `lod1` are done. `lod2` is as it was.

It also gives each hand a smooth wrist that runs up into the sleeve, in place of the scan's torn one, and paints the inside of the cuff dark. Both lods share the wrist's shape, `work/wrists.json`.

It starts from `work/source-lod0.glb` and `work/source-lod1.glb`, the hair-baked files from before the hands, which stay on the Mac that made them. `src/source.sha256` names them. A figure rebuilt by the pilot loses the hands: copy its new `lod0.glb` and `lod1.glb` over those two, write their sums again and run it.

```sh
bash src/run.sh
```

The fingers are closed on the staff by `clasp` in `packages/stage/src/figures/hold.ts`, and the staff's wood is `staff-wood.ts` beside it.
