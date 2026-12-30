// A played look as it stood before a round of work on it, so the asset library can build the place both ways and
// a visitor can switch between them, live (Before and After in a place's view). The game plays the current look in
// looks.ts. Dated views also turn off the live material pass. Set and staging changes remain shared.
//
// To keep one: before changing a played look, copy its entry here under the day it stood until, with what the round
// changed.

import { interiorLighting } from "@d20/stage/interior-lighting"
import inn from "./alternatives/dragonbone-inn-codex.json"
import { BERTH_BEFORE } from "./alternatives/willow-berth"
import { CELL_DEC_29 } from "./alternatives/cell"
import { DAWN_DEC_29, FUNERAL_DEC_29 } from "./alternatives/city-square"
import { HIDEOUT_OF_DEC_28 } from "./alternatives/hideout"
import { AMBUSH_DEC_28, NIGHT_DEC_28, SHORE_DEC_28 } from "./alternatives/lanes"
import { harvestSquare } from "./alternatives/harvest-square"
import { DRAGONBONE_ROOM, GATE_AND_SQUARE, KORDAVOS_EARLIER, LOOKS, NIGHT_PARTY, NIGHT_STREET, PIERS, ORIGINAL_SQUARE_DRESS, TEMPLES, type Look } from "./looks"

export interface EarlierLook {
  // The last day it was played.
  made: string
  // What the round after it changed.
  note: string
  look: Look
}

const BEFORE_NOV_23: Record<string, Look> = {
  "realm-of-myr/old-standing-stones": {
    play: true,
    params: {
      paint: "0",
      isobox: "-16,-14,10,16",
      isowhole: "1",
      isolight: "0.9,0.06,0.5",
      isosky: "7f9cd0",
      isofill: "0.25",
      // More of the set's haze than a town keeps: the far bank is bare ground, and the valley wants its distance.
      isohaze: "0.7",
      figenv: "0.15",
      rings: "thalbern,wollandora",
      bloom: "on",
    },
    // Grass a shade nearer the moon's colour: lit from above it went a daylight green.
    materials: { grass: { tip: "#3f6650" }, grassTall: { tip: "#4a6c54" }, ground: { grass: "#2f4f33", moss: "#3a5c30" } },
    trees: {
      files: "/stage/trees",
      near: [-1.3, 0.4],
      rings: [18, 40],
      thin: [70, 0.45],
      taller: 1.35,
      kinds: { oak: 0.38, ash: 0.24, pine: 0.16, aspen: 0.1, dead: 0.12 },
      // No saplings and no open-grown oak about the circle: their leaves hang at the height of an eye.
      without: ["oak5"],
      leaves: { aspen: "ash" },
      tint: { "*": "#8a93a0", aspen: "#c9d6a0", bark: "#77726c" },
    },
    open: "arrival",
    shots: {
      // From the path, at the height of the grass, looking up at the tallest stone with the moon over the valley.
      arrival: { iso: "19.2,-16.9,12.7,62", isoat: "-2.5,-2,4.2" },
      // The circle between the wood and the river, the valley behind it.
      wide: { iso: "14,5,40,36", isoat: "-1.5,-1,4" },
      // The circle from above, where the two meet.
      play: { iso: "25,32,34,22", isoat: "-0.5,1.5" },
    },
  },
  "realm-of-myr/valkarr-forest-trail": {
    play: true,
    params: {
      paint: "0",
      isobox: "-14,-18,14,22",
      isowhole: "1",
      isolight: "1.25,0.08",
      isosky: "7f9cd0",
      isofill: "0.3",
      // Enough of the set's haze that the far wood goes into the dark, and not so much that the near one does.
      isohaze: "0.38",
      // The canopy's shadow falls with a soft, broken edge, as leaves high overhead throw it.
      isosoft: "9",
      // A faint light on each place to hide, so it is found in the dark: the great oak, the fallen log, the mossy boulders.
      isolamps: "-5.9,2.6,-1.4,3,6,8fa8c8;5.4,1.5,7.5,2.2,5,8fa8c8;-5.5,1.7,12.7,2.2,5,8fa8c8",
      // A wood seen from above is all canopy. The trees over the trail to the south are left out, one that stood
      // between that side and the clearing, and one whose leaves hung across the owlbear's face.
      isoclear: "6.5,22,5;6,4,3;3,13,6;4,22,7;5,31,8;9,-2,2.5",
      // Less of the frame's darkening at its edges: the near ground in the corners went to black.
      isovignette: "0.3",
      // A figure reflects a lit room of its own, which is warm and bright beside a wood at night.
      figenv: "0.04",
      // The moon along a figure's edges, so who stands in the canopy's shadow is still seen.
      figrim: "9db4d8,0.45",
      rings: "thalbern,wollandora",
      bloom: "on",
    },
    // Neither of the set's shafts of light: a beam read as a pane of glass.
    edit: { "oak-shaft": null, "clearing-shaft": null },
    // Under a canopy nothing is lit at the height of the eye. The set's sky is a bright blue down to the ground, which
    // showed between the trunks as a band of daylight (the owner, 2026-11-15: "it should be almost black as the forest
    // canopy blocks all the light"). Here the sky goes to black at the horizon, the haze is black, and the far wood
    // fades into it. Overhead it stays a night sky with a moon. The haze is a blue a shade off black, so a near trunk
    // stands dark against the wood behind it, and the sky meets it at the horizon in the same blue: no line shows
    // where the far ground ends.
    // The moon comes through the leaves weaker and the night sky fills more of what they shade, so the canopy's shadow
    // on the ground is a darker ground and not a black hole. The frame
    // is no brighter for it: the lit ground and the leaves lose what the shadows gain. The light the camera carries is the moon's colour, not a
    // lamp's: it lit a figure warm against the cold wood.
    atmosphere: {
      sky: { horizon: "#152742", mid: "#0a1424", gain: 0.3 },
      fog: { color: "#060c15" },
      sun: { intensity: 0.7 },
      hemisphere: { sky: "#64799c", ground: "#0e131b", intensity: 3 },
      fill: { color: "#8ea6cc" },
    },
    // An old wood: oaks, pines, a few birches, and the dead among them.
    trees: {
      files: "/stage/trees",
      near: [1, 1],
      rings: [16, 38],
      thin: [62, 0.4],
      taller: 1.45,
      kinds: { oak: 0.3, pine: 0.26, ash: 0.18, aspen: 0.1, dead: 0.11, sapling: 0.05 },
      without: ["oak5"],
      hero: { "great-oak": "oak2" },
      leaves: { aspen: "ash" },
      // Leaves seen from below at night are dark against the sky, not pale.
      tint: { "*": "#4c535d", aspen: "#c9d6a0", bark: "#6f6a64" },
      // An old deep wood and not poles on a lawn. Each leaf card is cut smaller, the near ones most, and their edges
      // are smoothed, so the crowns are fine and do not stair-step against the sky.
      play: [-14, -18, 14, 22],
      cards: [4, 1, 1],
      smooth: true,
      // Trunks of every age, some leaning, each with a faint edge of moonlight on its side and moss and roots at its
      // foot; dead branches low on them and a broken limb here and there.
      girth: [0.85, 1.6],
      lean: 0.13,
      bark: { rim: ["#9db4d8", 0.05], moss: "#24301f", roots: true, stubs: 2, limbs: 0.3 },
      // The wood goes on past the set's own into the haze, so between the trunks there is always another trunk.
      beyond: { count: 300, from: 44, to: 140, height: [11, 21], leaves: 0.4 },
      // Under the crowns, outside where the game is played: saplings, young spruce, snags.
      under: { count: 25, from: 12, to: 48, shapes: { sapling1: 0.45, pine4: 0.35, dead2: 0.2 }, height: [3, 7.5] },
    },
    open: "arrival",
    shots: {
      // From the trail, low, looking up the great oak against the moon, with the clearing beyond the fallen log.
      arrival: { iso: "9,-17.6,20.2,62", isoat: "0.5,0,7" },
      // Back down the trail and above head height: the oak, the trail and the clearing.
      wide: { iso: "6,14,44,36", isoat: "0.5,1,2.5" },
      // From over the trail, looking down on where it is fought out.
      play: { iso: "8,32,36,26", isoat: "0.5,2.5" },
    },
  },
  // The morning after, so the set's own sun and sky light it, as the Gates'.
  "realm-of-myr/thalberns-forest-home": {
    play: true,
    // The trees over the path are left out, so the cottage is seen from down it.
    params: { paint: "0", isobox: "-14,-14,14,22", isowhole: "1", isolight: "1.05,0.2", isosky: "9db8e8", isoclear: "0,14,7;0.5,22,8;2,30,8", rings: "thalbern", bloom: "on" },
    // The same wood by day. The oak at the door is the set's own tallest tree.
    trees: {
      files: "/stage/trees",
      near: [0, -3],
      rings: [18, 40],
      thin: [60, 0.5],
      taller: 1.2,
      kinds: { oak: 0.3, pine: 0.26, ash: 0.2, aspen: 0.14, dead: 0.04, sapling: 0.06 },
      hero: { "front-oak": "oak5" },
      leaves: { aspen: "ash" },
      tint: { aspen: "#d4e0a4", bark: "#70757a" },
    },
    open: "arrival",
    shots: {
      // From the path, low, looking up at the cottage under its oak.
      arrival: { iso: "7.7,-16.7,13.2,62", isoat: "-0.5,-5,4.5" },
      // Down the path from the wood.
      wide: { iso: "8,12,36,38", isoat: "0,-2,3" },
      // The doorstep, from under the oak's branches.
      play: { iso: "3,22,20,30", isoat: "-1,-2.5,1" },
    },
  },
}

const NOTES: Record<string, string> = {
  "realm-of-myr/valkarr-forest-trail": "The owlbear greyed and given less rim light, shorter grass, more moonlight on the bark",
  "realm-of-myr/old-standing-stones": "Pale weathered granite with lichen in place of dark lumps, lighter grass blades",
  "realm-of-myr/thalberns-forest-home": "Stones, shingles, boards and flags at a cottage's sizes",
}

const WOODS = "realm-of-myr/valkarr-forest-trail"
// Fable 5.2, the played wood through December 12. Keep its lighting and tree swaps for the dated views too.
export const VALKARR_FABLE: Look = {
  buildId: "fable",
  play: true,
  params: {
    paint: "0",
    isobox: "-14,-18,14,22",
    isowhole: "1",
    // Bright enough that a fight reads at a glance, as a game's night does, and still dark under the canopy.
    isolight: "3,0.35",
    isosky: "7f9cd0",
    isofill: "0.3",
    // Enough of the set's haze that the far wood goes into the dark, and not so much that the near one does.
    isohaze: "0.38",
    // The canopy's shadow falls with a soft, broken edge, as leaves high overhead throw it.
    isosoft: "9",
    // A faint light on each place to hide, so it is found in the dark: the great oak, the fallen log, the mossy boulders.
    isolamps: "-5.9,2.6,-1.4,3,6,8fa8c8;5.4,1.5,7.5,2.2,5,8fa8c8;-5.5,1.7,12.7,2.2,5,8fa8c8",
    // A wood seen from above is all canopy. The trees over the trail to the south are left out, one that stood
    // between that side and the clearing, and one whose leaves hung across the owlbear's face.
    isoclear: "6.5,22,5;6,4,3;3,13,6;4,22,7;5,31,8;9,-2,2.5",
    // Less of the frame's darkening at its edges: the near ground in the corners went to black.
    isovignette: "0.3",
    // A figure reflects a lit room of its own, which is warm and bright beside a wood at night.
    figenv: "0.04",
    // The moon along a figure's edges, so who stands in the canopy's shadow is still seen.
    figrim: "9db4d8,0.45",
    rings: "thalbern,wollandora",
    bloom: "on",
  },
  // Neither of the set's shafts of light: a beam read as a pane of glass.
  // The grass shorter, so the trail and the feet on it show: knee high, it hid both.
  edit: {
    "oak-shaft": null,
    "clearing-shaft": null,
    "trail-grass": { height: [0.1, 0.3] },
    "clearing-grass": { height: [0.12, 0.32] },
    "verge-grass": { height: [0.16, 0.42] },
    "dry-grass": { height: [0.12, 0.34] },
  },
  // The owlbear's feathers turn every way and caught the rim light all over: it glowed against the wood.
  rim: { owlbear: 0.35 },
  // Its model is a pale slate, and stood out of the dark wood like a lit statue. A grey and not a blue: blued, it went navy
  // close up.
  tint: { owlbear: "#b0b0b0" },
  // Under a canopy nothing is lit at the height of the eye. The set's sky is a bright blue down to the ground, which
  // showed between the trunks as a band of daylight (the owner, 2026-11-15: "it should be almost black as the forest
  // canopy blocks all the light"). Here the sky goes to black at the horizon, the haze is black, and the far wood
  // fades into it. Overhead it stays a night sky with a moon. The haze is a blue a shade off black, so a near trunk
  // stands dark against the wood behind it, and the sky meets it at the horizon in the same blue: no line shows
  // where the far ground ends.
  // The moon comes through the leaves weaker and the night sky fills more of what they shade, so the canopy's shadow
  // on the ground is a darker ground and not a black hole. The frame
  // is no brighter for it: the lit ground and the leaves lose what the shadows gain. The light the camera carries is the moon's colour, not a
  // lamp's: it lit a figure warm against the cold wood.
  atmosphere: {
    sky: { horizon: "#152742", mid: "#0a1424", gain: 0.3 },
    fog: { color: "#060c15" },
    sun: { intensity: 0.7 },
    hemisphere: { sky: "#64799c", ground: "#0e131b", intensity: 3.6 },
    fill: { color: "#8ea6cc" },
  },
  // An old wood: oaks, pines, a few birches, and the dead among them.
  trees: {
    files: "/stage/trees",
    near: [1, 1],
    rings: [16, 38],
    thin: [62, 0.4],
    taller: 1.45,
    kinds: { oak: 0.3, pine: 0.26, ash: 0.18, aspen: 0.1, dead: 0.11, sapling: 0.05 },
    without: ["oak5"],
    hero: { "great-oak": "oak2" },
    leaves: { aspen: "ash" },
    // Leaves seen from below at night are dark against the sky, not pale.
    tint: { "*": "#4c535d", aspen: "#c9d6a0", bark: "#6f6a64" },
    // An old deep wood and not poles on a lawn. Each leaf card is cut smaller, the near ones most, and their edges
    // are smoothed, so the crowns are fine and do not stair-step against the sky.
    play: [-14, -18, 14, 22],
    cards: [4, 1, 1],
    smooth: true,
    // Trunks of every age, some leaning, each with a faint edge of moonlight on its side and moss and roots at its
    // foot; dead branches low on them and a broken limb here and there.
    girth: [0.85, 1.6],
    lean: 0.13,
    bark: { rim: ["#9db4d8", 0.08], moss: "#24301f", roots: true, stubs: 2, limbs: 0.3 },
    // The wood goes on past the set's own into the haze, so between the trunks there is always another trunk.
    beyond: { count: 300, from: 44, to: 140, height: [11, 21], leaves: 0.4 },
    // Under the crowns, outside where the game is played: saplings, young spruce, snags.
    under: { count: 25, from: 12, to: 48, shapes: { sapling1: 0.45, pine4: 0.35, dead2: 0.2 }, height: [3, 7.5] },
  },
  open: "arrival",
  shots: LOOKS[WOODS].shots,
}

// The woods and the pier as dark as they played before. Only the light changed.
const BEFORE_NOV_28: Record<string, Look> = {
  [WOODS]: { ...VALKARR_FABLE, buildId: undefined, params: { ...VALKARR_FABLE.params, isolight: "1.45,0.1" } },
  ...Object.fromEntries(
    ["realm-of-myr/mordava-river-pier", "realm-of-myr/mordava-river-pier-empty"].map((set) => {
      const { isolight: _, ...params } = PIERS[set].params
      // The old pier used the set's own outdoor exposure.
      const { atmosphere, buildId, ...original } = PIERS[set]
      return [set, { ...original, params }]
    })
  ),
}
const NOTES_NOV_28: Record<string, string> = {
  [WOODS]: "A brighter night, about twice the light, so a fight reads at a glance",
  "realm-of-myr/mordava-river-pier": "A little more light, so the party reads on the bank",
  "realm-of-myr/mordava-river-pier-empty": "A little more light, so the party reads on the bank",
}

// The road near Kordavos in the flat shade it played in before. Only the light changed.
const FORTUNE = "realm-of-myr/marquis-road-fortune"
const BEFORE_NOV_29: Record<string, Look> = {
  [FORTUNE]: { play: true, params: { paint: "0", isobox: "-16,-16,16,16", isowhole: "1", isohaze: "1", bloom: "on" }, shots: LOOKS[FORTUNE].shots },
}
const NOTES_NOV_29: Record<string, string> = {
  [FORTUNE]: "A lower, warmer sun that comes through the leaves in pools, one of them on Borina's table",
}

// The festival square as first played: the Gates' light on the set as its paintings left it, before its houses,
// plaster, cobbles, stalls and temple were built up.
const SQUARE = "realm-of-myr/kordavos-harvest-square"
const CONFLICT = "realm-of-myr/kordavos-harvest-square-conflict"
export const ORIGINAL_SQUARES: Record<string, Look> = {
  [SQUARE]: { ...GATE_AND_SQUARE[SQUARE], ...ORIGINAL_SQUARE_DRESS, crowdFigures: undefined, crowdLibrary: undefined, harvestSquare: undefined, buildId: "original" },
  [CONFLICT]: { ...GATE_AND_SQUARE[CONFLICT], ...ORIGINAL_SQUARE_DRESS, crowdFigures: undefined, crowdLibrary: undefined, harvestSquare: undefined, buildId: "original" },
}
// The square's views until the gate stood at its back: it opened from the cobbles behind the party.
const SQUARE_SHOTS = { arrival: GATE_AND_SQUARE[SQUARE].shots.square, wide: { iso: "-20,30,95,38", isoat: "0,-2,4" }, play: GATE_AND_SQUARE[SQUARE].shots.play }
const BEFORE_DEC_08: Record<string, Look> = {
  [SQUARE]: {
    play: true,
    params: {
      paint: "0",
      isobox: "-30,-30,30,36",
      isowhole: "1",
      isolight: "1.06,0.22",
      isosky: "9db8e8",
      isolamps: "-13.2,2.3,-1.3,16,7;-11.1,2.3,-11.1,16,7;11.6,1.3,-4.6,38,9",
      rings: "branka-stoneveil,1749159962941,1749307435667,milos-radan",
      shade: "0.42",
      bloom: "on",
    },
    materials: { ground: { stones: 0.2, relief: 0.03, grime: 0.8, variance: 0.45 } },
    atmosphere: { sun: { direction: [-0.8, 0.55, 0.32] }, fog: { density: 0.0012 } },
    open: GATE_AND_SQUARE[SQUARE].open,
    shots: SQUARE_SHOTS,
  },
}
const NOTES_DEC_08: Record<string, string> = {
  [SQUARE]: "Houses framed on every side, peeling plaster, worn grey cobbles, canvas stalls with their goods laid out, and a great dome over the roofs",
}

// The Gates with its doors swung back and the festival square 112 m up a street of stalls. The game played the gate
// alone then, and only this place joined the two. The square as it played alone, a painted gate down a street behind it.
const GATES = "realm-of-myr/kordavos-south-gate"
const BEFORE_DEC_09: Record<string, Look> = {
  [GATES]: {
    ...GATE_AND_SQUARE[GATES],
    join: [{ set: SQUARE, at: [0, -112], leave: ["groundDisc", "archScreen", "skyline", "farTown", "dome"] }],
    empty: undefined,
    edit: { "inner-gate": null, "city-blocks": { exclude: [[-64, -172, 64, -40]] }, "great-gate": { portcullisGap: 3.4 } },
    shots: { ...GATE_AND_SQUARE[GATES].shots, festival: { iso: "0,45,80,40", isoat: "0,-112" }, city: { iso: "-35,55,270,38", isoat: "0,-50" } },
  },
}
BEFORE_DEC_09[SQUARE] = {
  ...ORIGINAL_SQUARES[SQUARE],
  buildId: undefined,
  join: undefined,
  empty: undefined,
  people: undefined,
  edit: {
    ...Object.fromEntries(Object.entries(ORIGINAL_SQUARE_DRESS.edit).filter(([part]) => part !== "city-gate" && part !== "city")),
    "street-south-west": { item: { type: "house", dress: true } },
    "street-south-east": { item: { type: "house", dress: true } },
  },
  shots: SQUARE_SHOTS,
}
const NOTES_DEC_09: Record<string, string> = {
  [SQUARE]: "The south gate itself at the square's back, where a painted one stood far down a street, with people coming in through its doors",
  [GATES]: "The great doors rolled to a wagon's width behind the raised portcullis, and the festival square straight inside them",
}

// Both dated views used the same eight point lights in the common room.
const INN = "realm-of-myr/dragonbone-inn"
const innLamps: Look["roomLights"] = [
  [
    { at: [-5.5, 0.35, -0.5], color: "#ff8a40", intensity: 14, distance: 7.5 },
    { at: [-2.6, 1.7, 0.4], color: "#ffd6b0", intensity: 18, distance: 4.6 },
    { at: [0.8, 1.7, 1.8], color: "#ffd6b0", intensity: 13, distance: 4.6 },
    { at: [1.6, 1.85, -2.9], color: "#ffcc9a", intensity: 10, distance: 4.8 },
    { at: [5.6, 1.5, 3.5], color: "#ffcc9a", intensity: 8, distance: 4.2 },
    { at: [6.82, 1.9, 4.2], color: "#ffa860", intensity: 2.5, distance: 1.3 },
    { at: [-1.4, 2, 3.8], color: "#7f9cd8", intensity: 4, distance: 5.2 },
    { at: [3.7, 1.9, 0.4], color: "#ffcc9a", intensity: 11, distance: 4.8 },
  ],
]
const BEFORE_DEC_12: Record<string, Look> = {
  [INN]: {
    buildId: "inn-5m",
    play: true,
    roomLights: innLamps,
    params: {
      paint: "0", isowhole: "1", bloom: "on", isolight: "1.6", isohaze: "0.06",
      isolamps: "-5.7,1,-4.1,4,2.4;-5.4,1.9,2.8,4.5,3.4,ffa060;5.7,1.8,3.4,3.5,3.4,7f9cd8",
      figenv: "0.55", figrim: "9fb4e0,0.35",
    },
    atmosphere: {
      sun: { direction: [0.2, 0.86, 0.47], color: "#9fb4e0", intensity: 0.4 },
      sky: { horizon: "#1c2c50", mid: "#141e3c", zenith: "#080e22", gain: 0.6, clouds: 0.3, stars: 0.15, moon: 0 },
    },
    open: "arrival",
    shots: LOOKS[INN].shots,
  },
}
const NOTES_DEC_12: Record<string, string> = {
  [INN]: "Firelight on the stones, a pool under the chandelier and the inn reflected in the cast",
}
const BEFORE_DEC_10: Record<string, Look> = {
  [INN]: {
    roomLights: innLamps,
    params: { paint: "0", isolight: "1.4,0.3,1.8" },
    shots: { wide: { iso: "45,35,40,17" }, play: { iso: "45,35,40,6", isoat: "5.2,2.6" } },
  },
}
const NOTES_DEC_10: Record<string, string> = {
  [INN]: "The inn played for the first time: hearth and lantern light on oiled timber, a cool window, an arrival under the dragon's skull",
}

const BEFORE_DEC_14: Record<string, Look> = {
  "realm-of-myr/mordava-river-pier": {
    play: true,
    params: { paint: "0", isobox: "-20,-20,20,20", isowhole: "1", isohaze: "1", figenv: "0.3", bloom: "on", isolight: "1.15" },
    // A river wood at night: old oaks and ashes over the banks, a few dead among them. Each crown is a dark shape in
    // the haze with sky between its limbs, where the set's own trees were sheets of leaves.
    trees: PIERS["realm-of-myr/mordava-river-pier"].trees,
    shots: { wide: { iso: "20,25,40,30", isoat: "5,0" } },
  },
  "realm-of-myr/dragonbone-inn": {
    buildId: "inn-firelight",
    play: true,
    // The common room carries its own lights. Its captured reflections are
    // much dimmer than the figure studio, especially on dark leather.
    params: {
      paint: "0", isowhole: "1", bloom: "on",
      isolight: "1.69",
      isohaze: "0.06",
      isofill: "0",
      figenv: "2",
      figrim: "9fb4e0,0.35",
    },
    // Keep the deep blue panes. The room probe supplies the bounce.
    materials: { fire: { intensity: 1.7 }, innEmber: { emissiveIntensity: 1.15 } },
    atmosphere: {
      sun: { direction: [0.2, 0.86, 0.47], color: "#9fb4e0", intensity: 0 },
      hemisphere: { intensity: 0 },
      sky: { horizon: "#1c2c50", mid: "#141e3c", zenith: "#080e22", gain: 0.6, clouds: 0.3, stars: 0.15, moon: 0 },
    },
    open: "arrival",
    shots: LOOKS[INN].shots,
  },
  "realm-of-myr/old-standing-stones": {
    play: true,
    params: {
      paint: "0",
      isobox: "-16,-14,10,16",
      isowhole: "1",
      isolight: "0.9,0.06,0.5",
      isosky: "7f9cd0",
      isofill: "0.25",
      // More of the set's haze than a town keeps: the far bank is bare ground, and the valley wants its distance.
      isohaze: "0.7",
      figenv: "0.15",
      rings: "thalbern,wollandora",
      bloom: "on",
    },
    // Grass a shade nearer the moon's colour: lit from above it went a daylight green.
    // The stones are weathered granite, pale under the moon, with lichen and moss low on them: dark and deeply bumped,
    // they read as lumps of clay with moss in blocks. A blade seen from behind took no light and stood black: its base is
    // lighter.
    materials: {
      grass: { tip: "#3f6650", base: "#26392b" },
      grassTall: { tip: "#4a6c54", base: "#24382b" },
      ground: { grass: "#2f4f33", moss: "#3a5c30" },
      stone: { a: "#4e5450", b: "#6d746e", lichen: "#9ba597", mossAmount: 0.4, lichenAmount: 0.6, relief: 0.28 },
      stoneBank: { a: "#4e5450", b: "#6d746e", lichen: "#9ba597", mossAmount: 0.32, lichenAmount: 0.6, relief: 0.28 },
      boulder: { a: "#4c534f", b: "#6b726c", relief: 0.3 },
    },
    trees: {
      files: "/stage/trees",
      near: [-1.3, 0.4],
      rings: [18, 40],
      thin: [70, 0.45],
      taller: 1.35,
      kinds: { oak: 0.38, ash: 0.24, pine: 0.16, aspen: 0.1, dead: 0.12 },
      // No saplings and no open-grown oak about the circle: their leaves hang at the height of an eye.
      without: ["oak5"],
      leaves: { aspen: "ash" },
      tint: { "*": "#8a93a0", aspen: "#c9d6a0", bark: "#77726c" },
    },
    open: "arrival",
    shots: {
      // From the path, at the height of the grass, looking up at the tallest stone with the moon over the valley.
      arrival: { iso: "19.2,-16.9,12.7,62", isoat: "-2.5,-2,4.2" },
      // The circle between the wood and the river, the valley behind it.
      wide: { iso: "14,5,40,36", isoat: "-1.5,-1,4" },
      // The circle from above, where the two meet.
      play: { iso: "25,32,34,22", isoat: "-0.5,1.5" },
    },
  },
  "realm-of-myr/marquis-road": {
    play: true,
    params: { paint: "0", isobox: "-20,-20,20,24", isowhole: "1", isohaze: "1", bloom: "on" },
    shots: { wide: { iso: "20,25,45,30", isoat: "0,4" } },
  },
  "realm-of-myr/kordavos-riverfront": {
    play: true,
    params: { paint: "0", isobox: "-20,-20,20,20", isowhole: "1", isohaze: "1", bloom: "on" },
    shots: { wide: { iso: "20,25,50,30" } },
  },
}
const NOTES_DEC_14: Record<string, string> = {
  "realm-of-myr/mordava-river-pier": "A little more moonlight on the cast against the new backlit leaves",
  "realm-of-myr/dragonbone-inn": "Firelight on glazed pottery and varnished oak, rough stone, soft cloth and soot at the hearth",
  "realm-of-myr/old-standing-stones": "Dew on the moonlit granite and damp ground inside the circle",
  "realm-of-myr/marquis-road": "Sun through the leaves and damp wheel ruts along the road",
  "realm-of-myr/kordavos-riverfront": "Puddles in the quay paving, dark tide marks and light on canvas",
}

// Codex 6, the earlier single-hall midday library preview kept for live comparison.
export const LIBRARY_CODEX_6: Look = {
  buildId: "codex-6",
  libraryFittings: true,
  rim: { "1749159962941": 0.14, "milos-radan": 0.55 },
  play: false,
  params: {
    paint: "0",
    isowhole: "1",
    bloom: "off",
    dof: "off",
    isolight: "1.73,0.18",
    isofill: "0.34",
    isosky: "c2d8ff",
    isohaze: "0.18",
    figenv: "0.52",
    figrim: "d4e8ff,0.28",
  },
  roomLights: [
    [
      // Sun under the dome, cool light from the high windows, candles at the reading desks.
      { at: [0, 6.6, 0.4], color: "#ffe4bd", intensity: 52, distance: 13, decay: 1.6 },
      { at: [5, 4.8, 4], color: "#aecfff", intensity: 23, distance: 8, decay: 1.6 },
      { at: [-5, 4.8, -3], color: "#bcdcff", intensity: 19, distance: 8, decay: 1.6 },
      { at: [-1.65, 1.65, 5.1], color: "#ffc07d", intensity: 9, distance: 5, decay: 1.6 },
      { at: [1.8, 1.6, -5], color: "#ffc080", intensity: 7, distance: 5, decay: 1.6 },
      { at: [0, 5.6, -8], color: "#ffc078", intensity: 30, distance: 12 },
      { at: [0, 5.6, 6.8], color: "#ffc078", intensity: 32, distance: 12 },
      { at: [0, 2.4, -10.8], color: "#ffb870", intensity: 4, distance: 5 },
    ],
    KORDAVOS_EARLIER["realm-of-myr/old-grand-library"].roomLights![1],
  ],
  materials: {
    shaft: { opacity: 0.009 },
    shaftDome: { opacity: 0.018 },
    oak: { tint: "#806c59", size: [0.87, 2.2], plank: [0.31, 5.5], variance: 0.08, relief: 0.028, wear: 0.12, roughness: 0.69 },
    oakDark: { tint: "#695544", relief: 0.035, wear: 0.15, size: [1.3, 2.4] },
    floor: { a: "#44392e", b: "#5c5247", c: "#483e32", joint: 0.014, relief: 0.022, roughness: 0.79, grime: 1.2 },
    stone: { a: "#484448", b: "#5c5754", c: "#514945", mortar: "#383235", joint: 0.012, relief: 0.01 },
    soffit: { tint: "#685349", relief: 0.34 },
    leather: { color: "#10282a", roughness: 0.36 },
    doorRed: { tint: "#b5928c", roughness: 0.84 },
    paper: { color: "#d4ba8a" },
    saint: { glow: 1.85 },
  },
  shots: {
    wide: { iso: "26,26,10,68", isoat: "-0.5,0,1.8" },
    wayfinder: { iso: "7,5,6.02,66", isoat: "2.24,3.59,0.8" },
  },
}

const BEFORE_DEC_15: Record<string, Look> = {
  ...ORIGINAL_SQUARES,
  "realm-of-myr/old-standing-stones": {
    play: true,
    buildId: "astra-6.3",
    standingStones: {
      foliage: "/stage/valkarr-forest-trail/woodland.png",
      granite: "/stage/standing-stones/mossy_rock_baseColor.jpg",
      grain: "/stage/standing-stones/mossy_rock_displacement.jpg",
    },
    params: {
      isobox: "-12,-12,12,21",
      isowhole: "1",
      isohaze: "1",
      isofill: "0.57",
      isovignette: "0.3",
      paint: "0",
      bloom: "off",
      figenv: "0.29",
      figrim: "a4ceff,0.48",
    },
    shots: {
      wide: { iso: "22,21,30,42", isoat: "-1,1.8,2" },
      play: { iso: "8,33,32,27", isoat: "0,2" },
    },
    atmosphere: {
      fog: { density: 0.028, color: "#1e344c" },
      sun: { direction: [0.85, 0.8, -0.08], color: "#accfff", intensity: 2.65 },
      hemisphere: { sky: "#7798bf", ground: "#273039", intensity: 1.06 },
      sky: { horizon: "#253956", mid: "#142543", zenith: "#040917", gain: 0.48 },
    },
    materials: {
      stone: { a: "#434547", b: "#878778", mossAmount: 0.56, lichen: "#b2b79a", lichenAmount: 1, relief: 0.31, scale: 1.65 },
      stoneBank: { a: "#343d43", b: "#838373", mossAmount: 0.65, lichenAmount: 1, relief: 0.35, scale: 1.45 },
      grass: { base: "#415438", tip: "#729055", backlight: 0.52 },
      grassTall: { base: "#394d30", tip: "#668b49", backlight: 0.58 },
      ground: { grass: "#384b30", grassDark: "#1a281e", moss: "#415634", litterAmount: 0.52, relief: 1.1 },
      mist: { color: "#648cb4", opacity: 0.32 },
      water: { color: "#071525", ripple: 0.88, reflect: 4.4 },
    },
    trees: {
      files: "/stage/trees",
      near: [0, 3],
      rings: [13, 30],
      thin: [48, 0.34],
      taller: 1.25,
      kinds: { oak: 0.38, pine: 0.3, ash: 0.22, dead: 0.1 },
      hero: { "river-oak": "oak" },
      tint: { "*": "#687569", bark: "#858079" },
    },
  },
}

const NOTES_DEC_15: Record<string, string> = {
  [SQUARE]: "Weathered paving and lime plaster, leaded windows and Karim’s canvas stall",
  [CONFLICT]: "The festival square’s worn paving, lime plaster and leaded windows",
  "realm-of-myr/old-standing-stones": "A wooded slope, mossy outcrops and ferns along the far bank of the river",
}

const BEFORE_DEC_19: Record<string, Look> = {
  "realm-of-myr/kordavos-riverfront": {
    buildId: "original",
    surfaces: {
      paving: { wetness: 0.91, rain: 0.35 },
      sail: { sheen: 0.4, sheenRoughness: 0.76, sheenColor: "#f8d9af" },
      silt: { type: "decal", color: "#372f1e", opacity: 0.75, roughness: 0.35 },
    },
    decals: [
      { material: "silt", at: [-4.68, 0, 5.15], size: [2.55, 1.12], yaw: 32 },
      { material: "silt", at: [-5.9, 0, 8.5], size: [1.8, 4.2], yaw: 16 },
      { material: "silt", at: [-3.5, 0, 11.3], size: [3.5, 1.4], yaw: -22 },
      { material: "silt", at: [-6.6, 0, 2.3], size: [1.6, 5.6], yaw: 9 },
    ],
    play: true,
    params: { paint: "0", isobox: "-20,-20,20,20", isowhole: "1", isohaze: "1", bloom: "on" },
    shots: { wide: { iso: "20,25,50,30" } },
  },
  "realm-of-myr/thalberns-forest-home": {
    play: true,
    buildId: "astra-6.3",
    forestHome: {
      canvas: "/stage/textures/sail-canvas.jpg",
      woods: "/stage/textures/home-woods.webp",
      moss: "/stage/standing-stones/mossy_rock_baseColor.jpg",
      stone: "/stage/textures/stone-field.jpg",
      relief: "/stage/textures/stone-field-normal.jpg",
      oak: "/stage/textures/wood-hewn.jpg",
      grain: "/stage/textures/wood-hewn-normal.jpg",
      foliage: "/stage/valkarr-forest-trail/woodland.png",
    },
    params: {
      isobox: "-14,-14,14,22",
      isowhole: "1",
      isoclear: "0,14,7;0.5,22,8;2,30,8",
      isohaze: "0.85",
      isolight: "1.02,0.14",
      isosky: "bed5e9",
      isolamps: "1.05,2.35,-2.51,1.35,1.5,ffac53",
      paint: "0",
      bloom: "off",
      figenv: "0.44",
      figrim: "ffe6bd,0.31",
      isovignette: "0.22",
    },
    shots: { wide: { iso: "-31,21,26,40", isoat: "0,-3,1.8" }, play: { iso: "17,28,22,32", isoat: "0,-1,1.4" } },
    atmosphere: {
      sun: { direction: [0.31, 0.525, 0.88], color: "#ffdfb1", intensity: 4.15, shadow: { left: -18, right: 18, top: 18, bottom: -18, near: 10, far: 420 } },
      hemisphere: { sky: "#cfdef4", ground: "#605238", intensity: 0.72 },
      fog: { start: 13, density: 0.008, color: "#58736e" },
      grade: "neutral",
      wind: 0.33,
    },
    materials: {
      grass: { base: "#324329", tip: "#808f43", backlight: 0.34 },
      ground: { grass: "#354621", grassDark: "#23341e", moss: "#455730", dry: "#716039", dirt: "#493a29", litterAmount: 0.63, relief: 1.2 },
    },
    trees: {
      files: "/stage/trees",
      near: [0, 0],
      rings: [12, 27],
      thin: [48, 0.4],
      girth: [0.72, 0.91],
      taller: 1.05,
      tint: { "*": "#c7c999", bark: "#bcae97" },
      beyond: { count: 200, from: 40, to: 90, height: [14, 26], leaves: 0.25 },
      bark: { roots: true, moss: "#52552d" },
      hero: { "front-oak": "oak4" },
      kinds: { oak: 0.28, ash: 0.2, aspen: 0.15, pine: 0.32, dead: 0.05 },
    },
  },
}

const NOTES_DEC_19: Record<string, string> = {
  "realm-of-myr/kordavos-riverfront": "The eastern landing by day and the sealed postern before dawn",
  "realm-of-myr/thalberns-forest-home": "Morning light through the canopy after Thalbern’s long rest",
}

// The Gates, the festival square and the clan conflict before Opus 5.6's took their place together.
const NOTES_DEC_21: Record<string, string> = {
  [GATES]: "Weathered stone and brick, the square’s own roofs and temple over the wall, canvas pitches and grown trees",
  [SQUARE]: "Plaster fallen off its brick, hewn oak, sewn canvas, laid cobbles and a summer sky",
  [CONFLICT]: "The festival square’s new houses, stalls, cobbles and light",
}

// The river pier before Opus 5.6's took its place.
const NOTES_DEC_22: Record<string, string> = {
  "realm-of-myr/mordava-river-pier": "A lamplit two-deck tug under old willows, in blue mist with the river opening bright behind it",
  "realm-of-myr/mordava-river-pier-empty": "The same willows, pier and blue mist after the tug has gone",
}

// The Forgotten Temple before Opus 5.6's took its place.
const NOTES_DEC_26: Record<string, string> = {
  "realm-of-myr/forgotten-temple": "Fluted stone oaks under a dark vault, a silver rose on its curve, in blue haze",
}

// The Grand Square before its ground was dressed.
function squareBefore(ending: "dawn" | "funeral"): Look {
  const dawn = ending === "dawn"
  const { ground, plaster, plasterB } = harvestSquare(ORIGINAL_SQUARE_DRESS).harvestSquare!
  return {
    buildId: "codex-6",
    play: true,
    params: {
      paint: "0", isowhole: "1", isohaze: "1", isobox: "-14,-36,14,1",
      isolight: "1.05", figenv: "0.52", bloom: "on",
    },
    grandSquare: {
      cobbles: ground, plaster, plasterB,
      ...(dawn ? {
        bannerValkaran: { type: "cloth", heraldry: "valkaran", color: "#ffffff", amp: 0.18, shadow: true },
      } : {
        bannerBlack: { type: "cloth", map: "/stage/textures/market-jacquard.jpg", color: "#252336", amp: 0.08, shadow: true },
        pall: { type: "cloth", map: "/stage/textures/market-jacquard.jpg", color: "#292433", amp: 0, shadow: true },
        coffin: { type: "image", map: "/stage/textures/veneer-oak.jpg", size: [1.2, 0.7], tint: "#67372c", roughness: 0.38 },
      }),
    },
    surfaces: {
      ashlar: { a: "#c3b8a7", b: "#e0d7c6", c: "#b9b4ab", grime: 0.68, relief: 0.018 },
      ashlarTrim: { a: "#ebe1cf", b: "#ccc1ac", c: "#e0d6c4", grime: 0.42 },
      gilt: { color: "#e1ac51", metalness: 0.67, roughness: 0.34 },
    },
    atmosphere: dawn ? {
      sun: { direction: [0.32, 0.4, 0.86], color: "#ffbf7b", intensity: 4.2 },
      hemisphere: { sky: "#bcd1ec", ground: "#bd8567", intensity: 0.82 },
      sky: { horizon: "#ffd19c", mid: "#e9bdb0", zenith: "#738dc7" },
      fog: { color: "#ffcd9b", density: 0.009, start: 15 },
    } : {
      sun: { direction: [-0.42, 0.86, 0.55], color: "#e0eafa", intensity: 2.55 },
      hemisphere: { sky: "#c5d3ed", ground: "#817374", intensity: 0.86 },
      sky: { horizon: "#bcc5cd", mid: "#8092aa", zenith: "#526582", gain: 0.72 },
      fog: { color: "#a5b7ca", density: 0.011, start: 14 },
      grade: "neutral", fill: { color: "#e2ebff" },
    },
    open: "square",
    shots: {
      square: { iso: "-2,-4,35,54", isoat: "0,-32,4.2" },
      play: { iso: "-8,29,27,50", isoat: "0,-17,2" },
      ...(dawn
        ? { balcony: { iso: "9,-24,9,46", isoat: "0,-35.5,5.6" } }
        : { bier: { iso: "24,11,8,48", isoat: "0,-24,1.4" } }),
    },
  }
}

// The places given loose earth on the ground and firelight set against cool shade: the inn, Kordavos's streets and its Grand Square.
const BEFORE_GROUND: Record<string, Look> = {
  "realm-of-myr/kordavos-square-dawn": squareBefore("dawn"),
  "realm-of-myr/kordavos-square-funeral": squareBefore("funeral"),
  "realm-of-myr/kordavos-night-lanes": {
    buildId: "codex-6",
    play: true,
    nightLanes: true,
    tint: NIGHT_PARTY,
    params: {
      paint: "0", isowhole: "1", isohaze: "1", isobox: "-21,-78,21,24",
      isolight: "1.04", isofill: "0.72", isosoft: "3", isovignette: "0.41",
      figenv: "0.36", figrim: "b4e4f5,0.2", dof: "off", bloom: "on",
      // The lamps at the turn and in the blind alley have no pool in the base set.
      isolamps: "2.55,2.26,1.5,6,6,ffbb74;9.5,2.17,-3.08,9,5,ffb762",
    },
    atmosphere: {
      sun: { direction: [0.008, 0.42, -0.93], color: "#caeeff", intensity: 1.04 },
      hemisphere: { sky: "#99bfd0", ground: "#566674", intensity: 1.09 },
      sky: { horizon: "#9abfc8", mid: "#527c8c", zenith: "#17293e", moon: 2.1, clouds: 0.42 },
      fog: { color: "#52737b", density: 0.03, start: 8 },
      glow: "#b6e1df",
      fill: { color: "#c3dceb" },
    },
    surfaces: NIGHT_STREET,
    open: "lanes",
    shots: {
      lanes: { iso: "-1.30,-5.12,53.23,54", isoat: "0.3,-40,6.4" },
      crossing: { iso: "7.59,-1.26,13.62,56", isoat: "-0.8,-26,1.9" },
      sideAlley: { iso: "-90,-0.92,12.4,56", isoat: "14,-6,1.8" },
      bridge: { iso: "2.45,-9.72,14.22,58", isoat: "0,-46,4" },
    },
  },
  "realm-of-myr/kordavos-lower-districts": {
    buildId: "codex-6",
    play: true,
    params: {
      paint: "0", isowhole: "1", isohaze: "1", isobox: "-26,-82,3,13",
      isolight: "1.08", isofill: "0.67", isosoft: "4", figenv: "0.85", figrim: "bde1ff,0.33", dof: "off", bloom: "on",
    },
    atmosphere: {
      sun: { direction: [-0.12, 0.48, -0.91], color: "#ccddf4", intensity: 1.26 },
      hemisphere: { sky: "#b1d0ee", ground: "#806e60", intensity: 1.48 },
      sky: { horizon: "#a8c2ce", mid: "#73869d", zenith: "#465669", gain: 0.71 },
      fog: { color: "#8096a9", density: 0.017, start: 8 },
      fill: { color: "#e2eeff" },
      glow: "#9cb6cc",
    },
    lowerDistricts: {
      cobbles: {
        type: "image", footstep: "stone", map: "/stage/textures/market-setts.jpg", normal: "/stage/textures/market-setts-normal.jpg",
        roughnessMap: "/stage/textures/market-setts-arm.jpg", size: [2.24, 2.24], tint: "#878685", relief: 0.92,
        roughness: 0.51, clearcoat: 0.45, clearcoatRoughness: 0.23, antiTile: 0.9,
      },
      stone: {
        type: "image", map: "/stage/textures/plaster-lime.jpg", normal: "/stage/textures/plaster-lime-normal.jpg",
        roughnessMap: "/stage/textures/plaster-lime-arm.jpg", aoMap: "/stage/textures/plaster-lime-arm.jpg",
        size: [3.2, 3.2], tint: "#918b78", relief: 1.22, antiTile: true,
      },
      dark: {
        type: "image", map: "/stage/textures/stone-field.jpg", normal: "/stage/textures/stone-field-normal.jpg",
        roughnessMap: "/stage/textures/stone-field-arm.jpg", size: [1.34, 1.34], tint: "#626858", relief: 1.25, antiTile: true,
      },
      crate: { type: "painted", map: "/stage/textures/boards-weathered.jpg", tint: "#b0906f", size: [0.46, 1.25], plank: [0.18, 1.2], wear: 1.4, relief: 0.028, nails: 0.64 },
      crateDark: { type: "painted", map: "/stage/textures/wood-hewn.jpg", tint: "#786048", size: [0.43, 1.2], plank: [0, 40], relief: 0.026 },
      timber: { type: "painted", map: "/stage/textures/wood-hewn.jpg", tint: "#806451", size: [0.38, 1.6], plank: [0, 40], wear: 1.8, relief: 0.035, grime: 0.76 },
    },
    surfaces: {
      gutter: { a: "#545558", b: "#666364", c: "#393d40", joint: 0.014, wetness: 0.93, dust: 0, relief: 0.024, roughness: 0.46 },
      plaster: { a: "#a59d83", b: "#c2b79f", moss: "#465432", mossAmount: 0.43, relief: 0.39, wetness: 0.27 },
      plasterB: { a: "#83775e", b: "#b39d81", mossAmount: 0.51, relief: 0.44, wetness: 0.32 },
      stoneTrim: { mossAmount: 0.52, relief: 0.69, wetness: 0.5 },
      door: { map: "/stage/textures/boards-weathered.jpg", tint: "#95785d", nails: 1, wear: 2, relief: 0.034 },
      lamp: { emissive: "#ffb454", emissiveIntensity: 4.8 },
      windowLit: { emissive: "#ffad55", emissiveIntensity: 1.16 },
      shopLit: { emissive: "#ed8c41", emissiveIntensity: 0.64 },
      gilt: { color: "#e1ac59", metalness: 0.47 },
      signDagger: { roughness: 0.62, glow: 0.12 },
      signSerpent: { roughness: 0.85, tint: "#bbd5ed", glow: 0.36 },
      linen: { map: "/stage/textures/sail-canvas.jpg", color: "#e5dabf" },
      linenB: { map: "/stage/textures/sail-canvas.jpg", color: "#c3baa1" },
    },
    open: "arrival",
    shots: {
      arrival: { iso: "-5,14,9,58", isoat: "0,4,1.6" },
      crossing: { iso: "5,24,6.2,58", isoat: "-0.35,-2.5,1" },
      passage: { iso: "90,12,6,55", isoat: "-15,-7.5,1.15" },
    },
  },
  "realm-of-myr/kordavos-black-market": {
    buildId: "codex-6",
    play: true,
    params: {
      paint: "0", isowhole: "1", isohaze: "1", isobox: "-14,-36,15,20",
      isolight: "1.08", isofill: "0.6", figenv: "0.8", figrim: "abcbff,0.39", dof: "off", bloom: "on",
    },
    atmosphere: {
      sun: { color: "#9abef6", intensity: 0.86 },
      hemisphere: { sky: "#a6c6ef", ground: "#967363", intensity: 1.05 },
      fog: { color: "#4c627d", density: 0.044, start: 6 },
      fill: { color: "#d5e0ff" },
      glow: "#ff9b51",
    },
    // The court uses a separate rig. The bracket grazes the folds and the open sky lights the party.
    roomLights: [interiorLighting({
      fixtures: [
        { kind: "wall", at: [1.35, 2.14, 7.34], target: [0.1, 1.42, 6.38], angle: 83, color: "#ffb563", intensity: 10, distance: 4.8 },
      ],
      lights: [
        { at: [1.58, 2.17, 7.15], color: "#ffb563", intensity: 1.7, distance: 2.5 },
        { at: [-1.72, 2.15, 9.1], color: "#ffb979", intensity: 9, distance: 5.2 },
        { at: [0, 4, 12.2], color: "#a2c9ff", intensity: 19, distance: 10 },
        { at: [0.6, 4, 17], color: "#7399d8", intensity: 11, distance: 9 },
      ],
      bounce: 0.44,
    })],
    blackMarket: {
      bead: { type: "metal", color: "#955424", metalness: 0.55, roughness: 0.32 },
      cobbles: {
        type: "image", footstep: "stone", map: "/stage/textures/market-setts.jpg", normal: "/stage/textures/market-setts-normal.jpg",
        roughnessMap: "/stage/textures/market-setts-arm.jpg", size: [2.1, 2.1], tint: "#979aa0", relief: 1.1,
        roughness: 0.58, clearcoat: 0.4, clearcoatRoughness: 0.3, antiTile: 0.85,
      },
      timber: { type: "painted", map: "/stage/textures/wood-hewn.jpg", tint: "#8b715c", size: [0.48, 1.6], plank: [0, 40], relief: 0.032, wear: 1.7 },
      table: { type: "painted", map: "/stage/textures/wood-hewn.jpg", tint: "#b99267", size: [0.38, 1.25], plank: [0.16, 1.7], nails: 0.6, relief: 0.027, wear: 1.55 },
      stone: {
        type: "image", map: "/stage/textures/stone-field.jpg", normal: "/stage/textures/stone-field-normal.jpg",
        roughnessMap: "/stage/textures/stone-field-arm.jpg", size: [2.9, 2.9], tint: "#958e84", relief: 1.12, antiTile: true,
      },
    },
    surfaces: {
      lamp: { emissive: "#ffad53", emissiveIntensity: 2.6 },
      globe: { emissive: "#ffb964", emissiveIntensity: 2.1 },
      ...Object.fromEntries(["Red", "Green", "Blue", "Amber", "Violet"].map(hue => [`potion${hue}`, { emissiveIntensity: 0.045, roughness: 0.21 }])),
      smoke: { color: "#687da0", opacity: 0.09 },
      brass: { color: "#dfab63", metalness: 0.63 },
      gold: { color: "#ffcc64", metalness: 0.54, roughness: 0.35 },
      shutter: { map: "/stage/textures/wood-hewn.jpg" },
      door: { map: "/stage/textures/wood-hewn.jpg", tint: "#917055", nails: 1, wear: 2, relief: 0.03 },
      curtainGold: { map: "/stage/textures/market-jacquard.jpg", color: "#bdaf96", amp: 0.1 },
      curtainWine: { map: "/stage/textures/market-jacquard.jpg", color: "#dfbfe7", amp: 0.08 },
      tablecloth: { map: "/stage/textures/market-jacquard.jpg", color: "#ac96ab" },
      ...Object.fromEntries(["tentRust", "tentWine", "tentOchre", "tentGreen", "tentBlack", "tentTeal", "tentPlum", "canvasOld"].map(name => [name, { canvas: true }])),
    },
    open: "arrival",
    shots: {
      arrival: { iso: "0,9,6,54", isoat: "0,7,1.55" },
      charms: { iso: "-32,16,4.5,58", isoat: "1.45,1.2,1.3" },
      covered: { iso: "0,9,7,58", isoat: "0,-12,1.45" },
      facade: { iso: "0,6,8,60", isoat: "0,-35,2.8" },
    },
  },
  "realm-of-myr/kordavos-waterfront": {
    buildId: "codex-6",
    play: true,
    tint: NIGHT_PARTY,
    params: {
      paint: "0", isowhole: "1", isohaze: "1", isobox: "-16,-46,16,20",
      isolight: "1.08", isofill: "0.76", isosoft: "4", isovignette: "0.36",
      figenv: "0.38", figrim: "b3e2ef,0.27", dof: "off", bloom: "on",
    },
    atmosphere: {
      sun: { direction: [-0.29, 0.52, -0.87], color: "#c2ebff", intensity: 1.24 },
      hemisphere: { sky: "#98cce2", ground: "#546b79", intensity: 1.18 },
      sky: { horizon: "#6d99ac", mid: "#39566d", zenith: "#142139", gain: 0.54, clouds: 0.32 },
      fog: { color: "#496876", density: 0.05, start: 4, ground: { density: 0.067, height: 1.85, level: -0.65, start: 5, wisp: 0.72 } },
      glow: "#bae5ea",
      fill: { color: "#c6dce7" },
    },
    waterfront: {
      rustIron: {
        type: "image", map: "/stage/textures/rust-coarse.jpg", normal: "/stage/textures/rust-coarse-normal.jpg",
        roughnessMap: "/stage/textures/rust-coarse-arm.jpg", size: [0.85, 0.85], tint: "#ae9482", relief: 1.25,
        roughness: 0.86, metalness: 0.36, antiTile: true,
      },
    },
    surfaces: {
      mist: { color: "#889fab", opacity: 0.12 },
      cobbles: { stones: 0.32, joint: 0.017, worn: 1, variance: 0.92, grime: 0.62, dust: 0.08, wetness: 0.63, roughness: 0.48 },
      flags: { block: [0.67, 0.44], joint: 0.016, relief: 0.05, variance: 0.82, grime: 0.68, dust: 0.12, wetness: 0.7 },
      harbour: { color: "#14323f", ripple: 0.56, mirror: 0.42 },
      stone: { size: [1.95, 1.95], tint: "#aaafa8", roughness: 0.72 },
      stoneTrim: { a: "#675e55", b: "#847b6e", mossAmount: 0.47, relief: 0.62, wetness: 0.44 },
      weatherboard: { map: "/stage/textures/boards-weathered.jpg", tint: "#a59788", size: [0.55, 1.7], wear: 1.9, nails: 0.89, relief: 0.046, grime: 1.2 },
      timber: { a: "#45382e", b: "#5d4637", c: "#352a24", wear: 1.5, wetness: 0.4 },
      lampRed: { emissive: "#ff1608", emissiveIntensity: 3.6 },
      lamp: { emissive: "#ffbc6d", emissiveIntensity: 3.6 },
      windowLit: { emissive: "#ffc478", emissiveIntensity: 0.64 },
    },
    open: "waterfront",
    shots: {
      waterfront: { iso: "-3.55,-3.55,29.11,56", isoat: "1.4,-30,3.4" },
      hideout: { iso: "-64.11,-4.54,7.58,50", isoat: "4.4,-21.3,2.2" },
      lantern: { iso: "-127.57,-6.95,3.30,46", isoat: "4.2,-22.7,2.6" },
      quay: { iso: "3.97,-2.06,36.11,58", isoat: "-2,-60,3" },
    },
  },
  "realm-of-myr/kordavos-ambush-lanes": {
    buildId: "codex-6",
    play: true,
    ambushLanes: true,
    tint: NIGHT_PARTY,
    params: {
      paint: "0", isowhole: "1", isohaze: "1", isobox: "-21,-78,21,24",
      isolight: "1.08", isofill: "0.86", isosoft: "3", isovignette: "0.36",
      figenv: "0.4", figrim: "adcce0,0.3", dof: "off", bloom: "on",
      // Lantern spill on the embedded shaft and the side lane. Cold light across both parapets.
      isolamps: "-2.06,2.12,-0.4,4,3.6,ffbc78;9.5,2.2,-1.45,7,6,ffbd69;-3.18,13.65,-0.24,10,2.65,c1e3ff;2.1,14,-10.4,5,4,b5dcff",
    },
    atmosphere: {
      sun: { direction: [0.02, 0.29, -0.96], color: "#c5e7fa", intensity: 1.1 },
      hemisphere: { sky: "#94b9cf", ground: "#526574", intensity: 1.04 },
      sky: { horizon: "#91aebe", mid: "#4f7287", zenith: "#1b2b43", gain: 0.2, moon: 1.8, clouds: 0.24 },
      fog: { color: "#516b7b", density: 0.03, start: 8 },
      glow: "#b5d3e1",
      fill: { color: "#c3dceb" },
    },
    surfaces: {
      ...NIGHT_STREET,
      stoneTrim: { ...NIGHT_STREET.stoneTrim, a: "#50545a", b: "#70737b", scale: 0.66, mossAmount: 0.24 },
      roof: { a: "#384655", b: "#435061", c: "#343e4a", joint: 0.014, grime: 0.66, relief: 0.045, wetness: 0.43 },
      arrowShaft: { color: "#bd9260" },
      fletching: { color: "#10131a" },
    },
    open: "lanes",
    shots: {
      lanes: { iso: "-3.93,13.17,43.44,58", isoat: "0.6,-40,4" },
      crossing: { iso: "7.59,-1.26,13.62,56", isoat: "-0.8,-26,1.9" },
      sideAlley: { iso: "-90.00,-0.92,12.40,56", isoat: "14,-6,1.8" },
      bridge: { iso: "2.45,-9.72,14.22,58", isoat: "0,-46,4" },
      spires: { iso: "0.20,-12.78,57.42,60", isoat: "0.2,-80,14" },
      arrow: { iso: "46.97,2.79,2.05,40", isoat: "-2.9,-1.2,1.5" },
    },
  },
  "realm-of-myr/dragonbone-inn": {
    buildId: "astra",
    // Keep Firelight's common-room rig and cameras with the longhouse furnishings.
    longhouse: { materials: inn.dressing.materials, objects: inn.dressing.objects },
    edit: { hearth: { roomEmbers: true } },
    play: true,
    // The common room carries its own lights. Its captured reflections are
    // much dimmer than the figure studio, especially on dark leather.
    params: {
      ...DRAGONBONE_ROOM.params,
      isolight: "1.69",
      isohaze: "0.06",
      isofill: "0",
      figenv: "2",
      figrim: "9fb4e0,0.35",
    },
    // The room probe supplies the bounce.
    atmosphere: {
      sun: { direction: [0.2, 0.86, 0.47], color: "#9fb4e0", intensity: 0 },
      hemisphere: { intensity: 0 },
      sky: { horizon: "#1c2c50", mid: "#141e3c", zenith: "#080e22", gain: 0.6, clouds: 0.3, stars: 0.15, moon: 0 },
    },
    open: "arrival",
    shots: DRAGONBONE_ROOM.shots,
  },
}

const NOTES_GROUND: Record<string, string> = {
  "realm-of-myr/kordavos-square-dawn": "Dust and trodden straw on the paving, and long blue shade across a warm dawn",
  "realm-of-myr/kordavos-square-funeral": "Dust and dead leaves on the paving, and candles that glow against a cold noon",
  "realm-of-myr/kordavos-night-lanes": "Mud and litter along the walls, and wider lantern light on a bluer night",
  "realm-of-myr/kordavos-lower-districts": "Mud, straw and broken crocks underfoot, and lamplight that carries in the grey",
  "realm-of-myr/kordavos-black-market": "Trodden dirt and straw between the stalls, and warmer lanterns under a bluer dusk",
  "realm-of-myr/kordavos-waterfront": "Silt and weed along the quay, and stronger lamps in the river mist",
  "realm-of-myr/kordavos-ambush-lanes": "Mud in the joints and against the walls, grass and litter, and wider lantern light on a bluer night",
  "realm-of-myr/dragonbone-inn": "Trodden dirt and straw on the boards, a stronger hearth and blue shade beyond the lamps",
}

const NOTES_KORDAVOS_OPUS: Record<string, string> = {
  "realm-of-myr/kordavos-riverfront": "The eastern quay in low gold light, as Opus 5.6 built it",
  "realm-of-myr/kordavos-docks": "The Star of Faelendar at her berth in late sun, as Opus 5.6 built it",
  "realm-of-myr/kordavos-docks-wrecked": "The wrecked quay after the drake, as Opus 5.6 built it",
  "realm-of-myr/kordavos-waterfront": "A dead quay in lit mist and one red lantern, as Opus 5.6 built it",
  "realm-of-myr/kordavos-lower-districts": "Wet setts, black oak and a hooded crowd, as Opus 5.6 built it",
  "realm-of-myr/kordavos-night-lanes": "Lamps, rain and the cathedral under the moon, as Opus 5.6 built it",
  "realm-of-myr/kordavos-square-dawn": "First light on the great house under the banners of Valkara, as Opus 5.6 built it",
  "realm-of-myr/kordavos-square-funeral": "A coffin at noon and the city come to see it, as Opus 5.6 built it",
  "realm-of-myr/kordavos-ambush-lanes": "Archers on the roofs and fog in the street, as Opus 5.6 built it",
  "realm-of-myr/kordavos-watchhouse-cell": "Wet stone, black oak and one tallow lamp, as Opus 5.6 built it",
  "realm-of-myr/silverhand-hideout": "The moon through a grating and one candle, as Opus 5.6 built it",
  "realm-of-myr/kordavos-black-market": "Lamps, smoke and stolen gold under patched sail, as Opus 5.6 built it",
  "realm-of-myr/black-market-auction": "A drowned round hall and a cold light on the block, as Opus 5.6 built it",
  "realm-of-myr/black-market-auction-relic": "A drowned round hall and a cold light on the block, as Opus 5.6 built it",
  "realm-of-myr/black-market-auction-sold": "A drowned round hall and a cold light on the block, as Opus 5.6 built it",
  "realm-of-myr/silver-serpent-tavern": "A full house in a broken-up ship late at night, as Opus 5.6 built it",
  "realm-of-myr/old-grand-library": "Black walnut, gilt and ninety thousand books in late morning sun, as Opus 5.6 built it",
  "realm-of-myr/blackthorn-ballroom": "The masked ball by candlelight under a gilded arcade, as Opus 5.6 built it",
  "realm-of-myr/blackthorn-ballroom-drake": "The masked ball with the drake on the stage, as Opus 5.6 built it",
  "realm-of-myr/blackthorn-stair-hall": "A cold marble hall rising into the dark, as Opus 5.6 built it",
  "realm-of-myr/blackthorn-corridor": "Old painted panelling by sconce light, as Opus 5.6 built it",
  "realm-of-myr/blackthorn-study": "Red mahogany and old gilt by candlelight, as Opus 5.6 built it",
  "realm-of-myr/blackthorn-wine-cellar": "A long rough vault lit gold with casks and bottles, as Opus 5.6 built it",
  "realm-of-myr/blackthorn-grounds": "A towered front in amber dusk and a frosted moonlit garden, as Opus 5.6 built it",
  "realm-of-myr/catacombs-powder": "A drowned green vault stacked with powder, as Opus 5.6 built it",
  "realm-of-myr/catacombs-labyrinth": "Tunnels worn round by water ringed in stone, as Opus 5.6 built it",
  "realm-of-myr/catacombs-sealed-door": "A black iron door burning with sigils, as Opus 5.6 built it",
  "realm-of-myr/catacombs-hall": "A great blue cave of folded rock, as Opus 5.6 built it",
}

// The places the three heroes are best known in, before each was brought toward its painted target. Its figures stand
// without their finish too.
const PIER = "realm-of-myr/mordava-river-pier"
const BEFORE_DEC_28: Record<string, Look> = {
  [GATES]: {
    ...LOOKS[GATES], plainFigures: true, close: undefined, ground: undefined, atmosphere: LOOKS[SQUARE].atmosphere,
    harvestFair: {
      ...LOOKS[GATES].harvestFair!, ownTable: true,
      // Without the desk's own materials: with the set's cloths too they are more than a set may hold.
      materials: Object.fromEntries(Object.entries(LOOKS[GATES].harvestFair!.materials).filter(([name]) => !name.startsWith("cell"))),
      as: { ...LOOKS[GATES].harvestFair!.as, ground: "smoothField" },
    },
  },
  [PIER]: { ...LOOKS[PIER], ...BERTH_BEFORE, plainFigures: true, close: undefined, rim: undefined, outside: undefined },
}
const NOTES_DEC_28: Record<string, string> = {
  [GATES]: "A lower sun with shadows, a hewn barrier and the captain's desk, gritty earth, and Garlan's armor, cloth and hair",
  [PIER]: "Warmer, deeper cut planks in the cabin, no blue line round the cast, and Lyra's coat and loose hair",
}

// The first of Kordavos's dark places to be scored again as they play, before each went another few rounds at its target.
const BEFORE_DEC_29: Record<string, Look> = {
  "realm-of-myr/kordavos-ambush-lanes": AMBUSH_DEC_28,
  "realm-of-myr/kordavos-night-lanes": NIGHT_DEC_28,
  "realm-of-myr/kordavos-waterfront": SHORE_DEC_28,
  "realm-of-myr/silverhand-hideout": HIDEOUT_OF_DEC_28,
}
const NOTES_DEC_29: Record<string, string> = {
  "realm-of-myr/kordavos-ambush-lanes": "A plain dark arrow made whole, moonlit slates, courses in the keep, and lamps lying in wet setts",
  "realm-of-myr/kordavos-night-lanes": "Moonlit cloud, stained glass in the cathedral, wrought lamps, and amber lying in the wet setts",
  "realm-of-myr/kordavos-waterfront": "Less mist, cut stone in the tower and the harbour wall, dark wet setts, and a red lamp with clear glass",
  "realm-of-myr/silverhand-hideout": "Soft shafts of moonlight, a warmer candle over an inked chart, and a worn, iron strapped table",
}

const BEFORE_DEC_30: Record<string, Look> = {
  "realm-of-myr/kordavos-square-dawn": DAWN_DEC_29,
  "realm-of-myr/kordavos-square-funeral": FUNERAL_DEC_29,
  "realm-of-myr/kordavos-watchhouse-cell": CELL_DEC_29,
}
const NOTES_DEC_30: Record<string, string> = {
  "realm-of-myr/kordavos-square-dawn": "Low gold light along the near stones, banners sewn by hand on turned poles, and an older balcony over a nailed door",
  "realm-of-myr/kordavos-square-funeral": "Worn slabs under the bier, gold needlework on its pall, wrought candle stands, a browner balcony, and straw about",
  "realm-of-myr/kordavos-watchhouse-cell": "Grey iron bars, a flame you can see in the lamp, a candle on the desk, navy wool in the banner, and night blue in the far corners",
}

// Newest first, by set.
export const EARLIER_LOOKS: Record<string, EarlierLook[]> = {}
for (const [made, looks, notes] of [
  ["2026-12-29", BEFORE_DEC_30, NOTES_DEC_30],
  ["2026-12-28", BEFORE_DEC_29, NOTES_DEC_29],
  ["2026-12-27", BEFORE_DEC_28, NOTES_DEC_28],
  ["2026-12-27", KORDAVOS_EARLIER, NOTES_KORDAVOS_OPUS],
  ["2026-12-26", BEFORE_GROUND, NOTES_GROUND],
  ["2026-12-26", TEMPLES, NOTES_DEC_26],
  ["2026-12-22", PIERS, NOTES_DEC_22],
  ["2026-12-21", GATE_AND_SQUARE, NOTES_DEC_21],
  ["2026-12-19", BEFORE_DEC_19, NOTES_DEC_19],
  ["2026-12-15", BEFORE_DEC_15, NOTES_DEC_15],
  ["2026-12-14", BEFORE_DEC_14, NOTES_DEC_14],
  ["2026-12-12", BEFORE_DEC_12, NOTES_DEC_12],
  ["2026-12-10", BEFORE_DEC_10, NOTES_DEC_10],
  ["2026-12-09", BEFORE_DEC_09, NOTES_DEC_09],
  ["2026-12-08", BEFORE_DEC_08, NOTES_DEC_08],
  ["2026-11-29", BEFORE_NOV_29, NOTES_NOV_29],
  ["2026-11-28", BEFORE_NOV_28, NOTES_NOV_28],
  ["2026-11-23", BEFORE_NOV_23, NOTES],
] as const) {
  for (const [set, look] of Object.entries(looks)) (EARLIER_LOOKS[set] ??= []).push({ made, note: notes[set], look })
}

// A set's look as it stood on a day, or the current one.
export const earlierLook = (set: string, day: string | undefined) => (day ? EARLIER_LOOKS[set]?.find((e) => e.made === day)?.look : undefined)

export const ORIGINAL_TAVERN: Look = {
  buildId: "original",
  play: false,
  params: { paint: "0", isowhole: "1", isolight: "1", isohaze: "1" },
  open: "arrival",
  shots: KORDAVOS_EARLIER["realm-of-myr/silver-serpent-tavern"].shots,
}

export const ORIGINAL_AUCTION_HALL: Look = {
  buildId: "original",
  play: false,
  params: { paint: "0", isowhole: "1", isohaze: "1" },
  shots: KORDAVOS_EARLIER["realm-of-myr/black-market-auction"].shots,
}

export const ORIGINAL_BLACK_MARKET: Look = {
  buildId: "original",
  play: false,
  params: { paint: "0", isowhole: "1", isohaze: "1", isobox: "-14,-36,15,20" },
  open: "arrival",
  shots: KORDAVOS_EARLIER["realm-of-myr/kordavos-black-market"].shots,
}

export function originalSet(key: string, box?: string): Look {
  const { params, open, shots } = KORDAVOS_EARLIER[key] ?? TEMPLES[key] ?? LOOKS[key]
  return {
    buildId: "original",
    play: false,
    params: { paint: "0", isowhole: "1", isohaze: "1", isobox: box ?? params.isobox },
    open, shots,
  }
}

export const ORIGINAL_GROUNDS = originalSet("realm-of-myr/blackthorn-grounds")
export const ORIGINAL_HIDEOUT = originalSet("realm-of-myr/silverhand-hideout", "-3.2,-11,3.2,0")

export const ORIGINAL_NIGHT_STREETS = {
  "realm-of-myr/kordavos-ambush-lanes": originalSet("realm-of-myr/kordavos-ambush-lanes"),
  "realm-of-myr/kordavos-night-lanes": originalSet("realm-of-myr/kordavos-night-lanes"),
  "realm-of-myr/kordavos-waterfront": originalSet("realm-of-myr/kordavos-waterfront"),
}

export const ORIGINAL_LOWER_DISTRICTS: Look = {
  buildId: "original",
  play: false,
  params: { paint: "0", isowhole: "1", isohaze: "1", isobox: "-26,-82,3,13" },
  open: "arrival",
  shots: KORDAVOS_EARLIER["realm-of-myr/kordavos-lower-districts"].shots,
}

export const ORIGINAL_DOCKS: Look = {
  buildId: "original",
  play: false,
  params: { paint: "0", isobox: "-40,-30,40,26", isowhole: "1", isohaze: "1" },
  open: "arrival",
  shots: KORDAVOS_EARLIER["realm-of-myr/kordavos-docks"].shots,
}

export const ORIGINAL_DOCKS_WRECKED: Look = {
  buildId: "original",
  play: false,
  params: {
    paint: "0",
    isobox: "-40,-30,40,26",
    isowhole: "1",
    rings: "branka-stoneveil,1749159962941,1749307435667,milos-radan",
    shade: "0.42",
    bloom: "on",
  },
  open: "arrival",
  shots: KORDAVOS_EARLIER["realm-of-myr/kordavos-docks-wrecked"].shots,
}

export const STONES_FABLE: Look = {
  ...BEFORE_DEC_14["realm-of-myr/old-standing-stones"],
  buildId: "fable",
  surfaces: {
    ground: { wetness: 0.46 },
    stone: { wetness: 0.58 },
    stoneBank: { wetness: 0.7 },
    boulder: { wetness: 0.55 },
    flagstone: { wetness: 0.65 },
  },
}

export const HOME_FABLE: Look = {
  buildId: "fable",
  play: true,
  // The trees over the path are left out, so the cottage is seen from down it.
  params: { paint: "0", isobox: "-14,-14,14,22", isowhole: "1", isolight: "1.05,0.2", isosky: "9db8e8", isoclear: "0,14,7;0.5,22,8;2,30,8", rings: "thalbern", bloom: "on" },
  // Stones, shingles and boards the size they are on a cottage: at the set's own sizes, seen from a step away, the
  // wall was a few big bevelled blocks and the roof a dozen tiles, a toy's.
  materials: {
    fieldstone: { block: [0.36, 0.24], joint: 0.05, relief: 0.07, variance: 0.9 },
    shingles: { block: [0.22, 0.14], joint: 0.03 },
    logs: { plank: [0.24, 6] },
    path: { block: [0.55, 0.42], joint: 0.05 },
  },
  // The same wood by day. The oak at the door is the set's own tallest tree.
  trees: {
    files: "/stage/trees",
    near: [0, -3],
    rings: [18, 40],
    thin: [60, 0.5],
    taller: 1.2,
    kinds: { oak: 0.3, pine: 0.26, ash: 0.2, aspen: 0.14, dead: 0.04, sapling: 0.06 },
    hero: { "front-oak": "oak5" },
    leaves: { aspen: "ash" },
    tint: { aspen: "#d4e0a4", bark: "#70757a" },
  },
  open: "arrival",
  shots: {
    // From the path, low, looking up at the cottage under its oak.
    arrival: { iso: "7.7,-16.7,13.2,62", isoat: "-0.5,-5,4.5" },
    // Down the path from the wood.
    wide: { iso: "8,12,36,38", isoat: "0,-2,3" },
    // The doorstep, from under the oak's branches.
    play: { iso: "3,22,20,30", isoat: "-1,-2.5,1" },
  },
}

// Patch packs occlusion and roughness in the red and green channels of one linear map.
const stone = "/stage/textures/stone-field-arm.jpg"
const oak = "/stage/textures/wood-dark-planks-arm.jpg"
const plaster = "/stage/textures/plaster-lime-arm.jpg"
const stoneFinish = { roughnessMap: stone, aoMap: stone, aoIntensity: 0.85, antiTile: 0.88 }
const oakFinish = { roughnessMap: oak, aoMap: oak, aoIntensity: 0.8, antiTile: 0.52, clearcoat: 0.3, clearcoatRoughness: 0.28 }

export const INN_FABLE: Look = {
  ...BEFORE_DEC_14[INN],
  surfaces: {
    plaster: { roughnessMap: plaster, aoMap: plaster, antiTile: true },
    innStone: stoneFinish,
    innFlag: stoneFinish,
    oak: oakFinish,
    oakDark: oakFinish,
    panel: { ...oakFinish, clearcoat: 0.12 },
    pottery: { clearcoat: 0.55, clearcoatRoughness: 0.2 },
    jugDark: { clearcoat: 0.48, clearcoatRoughness: 0.24 },
    floor: { clearcoat: 0.17, clearcoatRoughness: 0.42 },
    cloth: { sheen: 0.42, sheenColor: "#c48f76", sheenRoughness: 0.78 },
    hearthSoot: { type: "decal", color: "#160e0a", opacity: 0.82 },
  },
  decals: [
    { material: "hearthSoot", at: [-6.82, 0.84, -0.5], size: [1.6, 0.88], pitch: 90, yaw: 90 },
    { material: "hearthSoot", at: [-5.08, 0, -0.53], size: [1.62, 2.9], yaw: -8 },
    { material: "hearthSoot", at: [-4.48, 0, -0.14], size: [1.44, 0.91], yaw: -24 },
  ],
}

export const WATCHHOUSE_FIRST: Look = {
  buildId: "codex-6",
  play: false,
  watchhouse: { grate: "/stage/blackthorn/grate.glb" },
  params: {
    paint: "0", isowhole: "1", isofill: "0", isolight: "1.56", isohaze: "1",
    figenv: "1.55", figrim: "b3c8ff,0.38", bloom: "on", dof: "off",
  },
  open: "cell",
  shots: {
    cell: { iso: "-4.38,3.2,5.91,58", isoat: "0,-0.72,1.27" },
    lock: { iso: "-29.42,2.62,1.53,39", isoat: "-0.32,-0.55,1.14" },
    captain: { iso: "-32.68,10.2,1.92,40", isoat: "0.84,-2.51,1.08" },
    pallet: { iso: "101,34.07,2.21,50", isoat: "-2.84,4.22,0.2" },
  },
}
