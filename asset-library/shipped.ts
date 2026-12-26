// The figures the game ships, and where they are served from.
//
// Who stands as which figure is data: each adventure's `figures.json` beside its stagings
// (packages/stage/src/stagings/<adventure>/figures.json), a cast id and the character (asset-library/characters) for
// them. How a figure moves is in its own `figure.json`, under `motion`. Thalbern uses the polished Hi3D figure.
// The owlbear's is Hi3D's (the owner, 2026-11-20), Wollandora's Rodin's. A look can still name another
// (looks.ts `figures`).
//
// The desktop app bundles every figure an adventure names (apps/desktop/scripts/build-runtime.ts). Node reads the
// adventures' files through cast.ts.

// What the game is told of a character's figure, beside where its model is (packages/stage/src/figures/models.ts).
// A figure rig.py rigged plays the written clips (packages/stage/src/figures/clips.ts), so its moves alone are named.
// A figure with clips of its own names every one it plays, and when its blows land.
export type Plays = Pick<
  import("@d20/stage/figures/models").FigureSpec,
  "idle" | "walk" | "hit" | "fall" | "moves" | "gaits" | "lands" | "swingWeapon" | "flame" | "face"
>
