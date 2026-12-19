import { type Afflicted, isHidden } from "@d20/gm-core/sheet/conditions"
import { hasActiveFoe, type ModeCharacter } from "@d20/gm-core/sheet/encounter-mode"
import type { StoryBeat } from "@d20/gm-core/story/beats"
import type { MusicCue } from "@d20/ui/sound/music"

type ScoreState = {
  plan?: string
  scene: string
  closingTo?: string
  characters: readonly (ModeCharacter & Afflicted)[]
  combat: boolean
  waiting?: boolean
  paragraphs: { beats: StoryBeat[] }[]
  reading: boolean
  paragraph: number
  heard: number
}

// Older saves have the place but no sound cue.
function branchCrack(paragraphs: ScoreState["paragraphs"]) {
  return paragraphs.findIndex((p) =>
    p.beats.some((b) => b.by.step === "intro" && b.kind === "narration" && (b.sound === "crack" || b.place === "treeLine"))
  )
}

// Only the first paragraph gets a musical lead-in. Stepping back into the
// middle of the opening still plays the theme underneath the words.
export function opensWithMusic({ plan, scene, paragraphs, paragraph, reading }: Pick<ScoreState, "plan" | "scene" | "paragraphs" | "paragraph" | "reading">) {
  return reading && paragraph === 0 && scene === "broken-silence" && plan?.split("/").at(-1) === "the-midnight-summons" && branchCrack(paragraphs) > 0
}

// Follow the scene and characters on screen, including on replay. Only authored intro beats
// can mark the branch on the trail or the first view of the stones.
export function stageScore({ plan, scene, closingTo, characters, combat, waiting, paragraphs, reading, paragraph, heard }: ScoreState): MusicCue | null {
  const adventure = plan?.split("/").at(-1)
  const intro = reading && paragraphs[paragraph]?.beats.some((b) => b.by.step === "intro")
  // Start the overture while the city loads. The first-look tour and narrator setup can
  // hold the camera, but should never postpone or restart this music.
  if (adventure === "welcome-to-kordavos" && scene === "the-gates-of-kordavos" && intro) return "kordavos"
  if (waiting) return null
  if (adventure === "welcome-to-kordavos") {
    if (scene === "the-gates-of-kordavos" || scene === "the-front-of-the-line") return "south-gate"
    // The last paragraph of the round is the interruption, still shown in the square.
    if (scene === "the-harvest-festival") return closingTo === "clan-conflict" && heard >= 0 ? null : "harvest"
    return null
  }
  if (adventure !== "the-midnight-summons") return null
  switch (scene) {
    case "broken-silence": {
      const crack = branchCrack(paragraphs)
      return reading && (paragraph < crack || (paragraph === crack && heard < 0)) ? "valkarr" : null
    }
    case "the-owlbear-prowls":
    case "owlbear-confrontation":
      // The search itself runs in initiative while the ranger is hidden.
      if (!hasActiveFoe(characters)) return null
      return combat && !characters.some((c) => c.type === "pc" && isHidden(c)) ? "owlbear" : "prowl"
    case "timely-rescue":
      return "wollandora"
    case "meeting-at-the-stones":
      return intro ? "stones" : "wollandora"
    case "back-home":
    case "preparing-for-the-city":
      return "departure"
    default:
      return null
  }
}
