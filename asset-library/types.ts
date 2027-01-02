// What the asset library holds, as its pages read it.

// What an address asks for, by name (address.ts).
export type Fields = Record<string, string | undefined>

export interface ReferenceArt {
  label: string
  file: string
  src: string
}

export interface Figure {
  motion?: import("./shipped").Plays
  id: string
  // The cast ids its character goes by, and whether it is one of the party.
  cast?: string[]
  party?: boolean
  name: string
  role?: string
  height: number
  front: string
  // A picture of the figure itself, when one has been taken. `front` is the pose sheet it was made from.
  thumb?: string
  // Shared by all versions in the comparison. Offsets from Head and camera distance in metres.
  faceFrame?: { lift: number; forward: number; distance: number }
  // Short comparison label and the version this figure replaced, when known.
  compareLabel?: string
  previous?: string
  // `made` is the day its model was generated, and `built` the day it was last put together from that model.
  source: { generator: string; triangles: number; cost: number; made: string; built?: string }
  // Who publishes it and on what terms, as an SPDX id. Left out, it is ours (scripts/adventure-packages.ts, HOUSE).
  owner?: string
  license?: string
  rig: { bones: number; weights: string }
  clips: string[]
  lods: { file: string; triangles: number; megabytes: number; texture: number }[]
  // What the library adds as it gathers the shelf (library.ts), not kept in figure.json:
  // the parent figure of a local trial (`body` or `trialOf` in the brief);
  trial?: string
  // what sets it apart from the others of its character, in a few words;
  note?: string
  // and the adventures whose played scenes stand this figure (play.ts).
  plays?: string[]
  // Workspace-only reference art (sheet, A-pose front/back, face), omitted from published library.json.
  references?: ReferenceArt[]
}
export interface Character {
  // Voice casting belongs to the character across every figure and trial.
  speaker?: import("@d20/ui/sound/voices").CastVoiceCharacter
  id: string
  name: string
  role: string
  height: number
  // The adventure they first appear in, or the player heroes.
  group: string
  // Every encounter they are in, by the story's order. None for the heroes, or anyone in no scene.
  encounters?: { adventure: string; id: string; title: string; order: number }[]
  // Other cast ids this same character goes by: Lyra is `lyra` in one adventure and a number in the next.
  aliases?: string[]
  // Their figure is another character's, lent to them: Captain Toma Kral stood as Garlan until he had his own.
  standIn?: true
  front: string
  back: string | null
  scenes: number
  // The figure that stands for them now: the one the game ships, or else the newest made.
  figure: Figure | null
  // Every figure made of them, that one first, then the earlier ones by the day they were made, then the trials.
  versions?: Figure[]
  // Workspace-only reference art (sheet, A-pose front/back, face), omitted from published library.json.
  references?: ReferenceArt[]
}
export interface Environment {
  key: string
  title: string
  objects: number
  shots: number
  paintings: number
  picture: string | null
  // The first room's width and depth in metres, when the set has one to cut open.
  room: [number, number] | null
  stagings: string[]
}
export interface Place {
  id: string
  location: string
  title: string
  picture: string | null
  groups: string[]
  // Where it first comes up in each adventure it is in: the encounter's order, and the chapter that encounter is in.
  story?: Record<string, { order: number; chapter: string }>
  variants: Environment[]
}
// A picture: the setting's own, an adventure's cover, a scene's art, a map, a portrait, a set's painting.
export interface Picture {
  src: string
  title: string
  kind: string
  // What it belongs to within its kind: an adventure, a map's region, a set.
  of?: string
  // A set painting that has been replaced: when this one was made, what changed, and the ones before it, newest first
  // (paintings.ts).
  made?: string
  note?: string
  earlier?: { src: string; made: string; note?: string }[]
}
// A sound the game plays: a cue and its takes, one of which the game picks each time it plays.
export interface Sound {
  id: string
  kind: "Dice" | "Effects" | "Ambience" | "Music"
  takes: string[]
  // What the game plays it for, and where the recording came from (public/stage/sounds/SOURCES.md).
  use?: string
  source?: { name: string; url?: string }
  // An ambience bed plays on under a scene.
  loop?: boolean
}
export interface PropPart {
  id: string
  parent: string | string[]
  material?: string
  tris: number
  sizeCm: [number, number, number]
  gapMm: number
  ok: boolean
}
// A hard-surface hero prop or weapon built by the headless Blender pipeline (asset-library/props/<id>/).
export interface Prop {
  id: string
  name: string
  kind: string
  notes?: string
  thumb?: string
  preview?: string
  bounds: [number, number, number]
  lods: { file: string; triangles: number; kilobytes: number; texture: number }[]
  checks: {
    ok: boolean
    totalTris: number
    triBudget: number
    maxGapMm: number
    failures: string[]
    parts: PropPart[]
  }
  // Matching stage builder type (e.g. "strongbox") and the sets that place it, for live Before/After comparison.
  builder?: string
  sets: string[]
}
export interface Library {
  setting: string
  settingName: string
  characters: Character[]
  places: Place[]
  groups: string[]
  pictures: Picture[]
  // The kinds of picture, in the order they are shown.
  kinds: string[]
  // An index published before sounds or props were listed has none.
  sounds?: Sound[]
  props?: Prop[]
}
