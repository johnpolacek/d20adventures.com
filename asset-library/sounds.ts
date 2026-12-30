// The game's sounds as the library lists them: every file under public/stage/sounds, a cue's takes kept together
// ("blade-1.mp3", "blade-2.mp3" are the cue "blade"), with what the game plays it for and where it came from.
//
// The credits are read from public/stage/sounds/SOURCES.md, whose lines name cues in backticks, then the source and its
// address: "- `blade`, `fire`: "80 CC0 RPG SFX", https://…". A cue no line names shows no source.

import { readdir, readFile } from "node:fs/promises"
import path from "node:path"
import type { Sound } from "./types"

const AUDIO = /\.(mp3|ogg|wav|m4a)$/i

// What the game plays each cue for (packages/ui/src/sound): effects in fx.ts, beds in ambience.ts, the dice in dice.ts.
const USES: Record<string, string> = {
  blade: "A blade that strikes",
  hit: "A blow that lands",
  thunk: "A missile that lands in wood or earth",
  fire: "A fire spell",
  spell: "A spell that lands, softened for shadow and nature",
  cloth: "Clothes as someone crouches or falls, and an object with no sound of its own",
  "cloth-soft": "Linen wrapped around a wound, and a scroll, scroll case, letter or map handled",
  coins: "A pouch or coin handled",
  key: "A key handled",
  book: "A book opened",
  draw: "A blade drawn",
  step: "A footstep on earth, and anything soft",
  "step-leaves": "A footstep in leaves",
  "step-wood": "A footstep on boards",
  "step-stone": "A footstep on stone",
  "step-gravel": "A footstep on gravel",
  growl: "A beast arriving, striking or calling out",
  "owlbear-enter": "The owlbear comes out of the trees",
  "owlbear-shriek": "The owlbear rears and shrieks",
  "owlbear-idle": "The owlbear catches its breath",
  "owlbear-strike": "The owlbear attacks",
  "owlbear-retreat": "The owlbear flees",
  "person-hurt": "An injured adventurer or bystander catches their breath",
  hurt: "A beast hurt",
  "d20-roll": "The die rolled",
  hearth: "A fire in the room",
  crowd: "A crowd about",
  valkarr: "Thalbern follows the trail through the Valkarr woods",
  prowl: "The owlbear searches for Thalbern",
  owlbear: "The owlbear attacks",
  stones: "The Old Standing Stones in moonlight",
  wollandora: "Wollandora rescues Thalbern or speaks at the stones",
  departure: "Thalbern sets out for the river pier",
  kordavos: "The city comes into view and the heroes meet at the gates",
  "south-gate": "Festival music heard from outside the South Gate of Kordavos",
  harvest: "Elaraen and the musicians play for dancers in Harvest Square",
  dragonbone: "The bard plays his lute by the hearth of the Dragonbone Inn",
  festival: "Through the Banners, the original South Gate dance",
  wind: "Wind outside",
  night: "Crickets at night",
  birds: "Birds by day",
  river: "Running water",
  dawn: "Morning outdoors",
  dungeon: "A dungeon's air",
  drip: "Water dripping underground",
  rain: "Rain falling outdoors",
  "roof-rain": "Rain on the roof, heard indoors",
  storm: "Rain with distant thunder",
  "door-open": "A door opened, when the story says so",
  "door-close": "A door shut, when the story says so",
  "door-creak": "A door creaking on its hinges, when the story says so",
  chest: "A chest lid opened, when the story says so",
  splash: "Someone going into water, when the story says so",
  crack: "Wood split or prised open, when the story says so",
  rope: "A rope cut through, when the story says so",
  bowstring: "A bow loosed, under the arrow's air as it flies",
  hull: "Inside a moored boat: creaking timbers and water under the floor",
}

async function credits(dir: string): Promise<Map<string, { name: string; url?: string }>> {
  const text = await readFile(path.join(dir, "SOURCES.md"), "utf8").catch(() => "")
  const found = new Map<string, { name: string; url?: string }>()
  let line = ""
  // A credit may wrap onto the next line, indented.
  for (const raw of [...text.split("\n"), ""]) {
    if (/^\s{2,}\S/.test(raw) && line) {
      line += ` ${raw.trim()}`
      continue
    }
    const m = /^- ((?:`[^`]+`,?\s*)+):\s*(.*)$/.exec(line)
    if (m) {
      const url = /https?:\/\/\S+/.exec(m[2])?.[0]
      const name = m[2].replace(/https?:\/\/\S+/, "").replace(/[",\s]+$/, "").replaceAll('"', "").trim() || (url?.includes("opengameart.org") ? "OpenGameArt" : url ? new URL(url).hostname : "")
      for (const cue of m[1].match(/`([^`]+)`/g) ?? []) found.set(cue.slice(1, -1), { name, url })
    }
    line = raw
  }
  return found
}

export async function gatherSounds(pub: string): Promise<Sound[]> {
  const dir = path.join(pub, "stage/sounds")
  const credit = await credits(dir)
  const folders: [string, Sound["kind"]][] = [
    ["", "Dice"],
    ["fx", "Effects"],
    ["ambience", "Ambience"],
    ["music", "Music"],
  ]
  const sounds: Sound[] = []
  for (const [folder, kind] of folders) {
    const files = (await readdir(path.join(dir, folder)).catch(() => [] as string[])).filter((f) => AUDIO.test(f)).sort((a, b) => a.localeCompare(b, "en", { numeric: true }))
    const cues = new Map<string, string[]>()
    for (const f of files) {
      const cue = f.replace(AUDIO, "").replace(/-\d+$/, "")
      cues.set(cue, [...(cues.get(cue) ?? []), `/stage/sounds/${folder ? `${folder}/` : ""}${f}`])
    }
    for (const [cue, takes] of cues) sounds.push({ id: cue, kind, takes, use: USES[cue], source: credit.get(cue), loop: kind === "Ambience" })
  }
  return sounds
}
