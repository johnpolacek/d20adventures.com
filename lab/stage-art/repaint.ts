// Environment spike, painted track: GPT Image repaints a clean plate of a shot, in a named style, keeping every edge in
// place. The lab projects the result from that shot's camera (?project=<plate>-<style>).
//
//   node --env-file=.env --env-file=.env.local --import tsx lab/stage-art/repaint.ts <plate> painterly|photoreal|target
//   node --env-file=.env --env-file=.env.local --import tsx lab/stage-art/repaint.ts pano <name> painterly|photoreal
//
// `pano` repaints the 360 colour panorama raw/captures/<name>-rgb.png (capture.ts --pano) into raw/<name>-<style>-pano-in.jpg,
// the picture marble.ts turns into a splat world. World Labs' own depth-to-panorama call lost the gate's turrets and
// added street lamps (2026-11-10), so the panorama is painted here instead.
//
// `plate` is a capture in raw/captures with its camera (capture.ts --camera --q=cast=off), such as gate-plate-gate.
// Writes public/stage-lab/<plate>-<style>.png and .json, and a copy to ~/Desktop/kordavos-gate-spike.

import { existsSync } from "node:fs"
import { copyFile, mkdir } from "node:fs/promises"
import sharp from "sharp"
import { DESKTOP, dirs, edgeDrift, gptEdit, interiorDiff, jpeg, paintImage, PUB, RAW } from "./gen"

const captureFile = (plate: string) => (existsSync(`${RAW}/captures/${plate}.webp`) ? `${RAW}/captures/${plate}.webp` : `${RAW}/captures/${plate}.png`)

const ART = "public/stage/art/welcome-to-kordavos/the-gates-of-kordavos.webp"

const KEEP = `Keep the composition exactly. Every tower, wall, arch, battlement, window, banner, awning, stall, pole, crate, barrel and the line of the ground stay in the same place, at the same size, with the same outline, so the result lines up with the render pixel for pixel. Do not add, move or remove buildings or objects. Do not add people or animals. No text.`

const STYLES = {
  painterly: {
    art: true,
    prompt: `The first image is a render from a 3D game: the great south gate of the city of Kordavos on a festival morning, seen from the market road. Repaint it as a finished painting in the style of the second image.

${KEEP}

Take from the second image its palette of deep teal shadow and molten gold light, its low sun breaking through haze, its dense carved ornament on stone, its rich cloth, and its brushwork and level of detail. Give the stone carved reliefs, weathering and depth. Give the awnings folds and wear. Let golden haze glow through the arch. Oil painting, not a photograph, not a 3D render.`,
  },
  photoreal: {
    art: false,
    prompt: `The image is a rough render from a 3D game: PLACE. Turn it into a photorealistic film still, as if shot on location for a big-budget fantasy film.

${KEEP}

DETAIL Shot on a 24 mm lens, deep focus, fine film grain. A photograph, not a painting, not a 3D render.`,
  },
  // A published painting retouched in place: the plate is the painting itself, and DETAIL says the only things to change.
  retouch: {
    art: false,
    prompt: `The image is a finished photorealistic still of PLACE, from a big-budget fantasy film. Retouch it. Change only this: DETAIL

Everything else stays exactly as it is: the composition, the framing, the light's direction and colour, and every tree, rock, building and object in the same place, at the same size, with the same outline, so the result lines up with the original pixel for pixel. Do not add people or animals. No text. A photograph, not a painting, not a 3D render.`,
  },
  // What the build should reach, for the dream loop (.agents/skills/stage-dream-loop). A film still asks for more than the
  // engine draws, so this one asks for the game's own frame. The wording is a public prompt for Nano Banana 3, with three
  // locks of ours: without them it turned a night forest to day, planted trees outside a door and changed a face.
  target: {
    art: false,
    prompt: `This is a screenshot from my game. Show me the exact same frame after a top-tier art and lighting overhaul.

First study the screenshot: its art style, its mood, where the light comes from, and the five things that make it look weakest. Look for flat light, plain or repeating surfaces, objects without texture or contact shadows, stiff plants, hair or cloth, effects that look like simple shapes, and backgrounds that compete with the characters. Then rebuild the frame and fix exactly those things. The difference must be obvious at first glance. A filter, more contrast or a light retouch is not enough.

KEEP EXACTLY THE SAME
- Camera position, angle, framing and crop.
- Every character: place, size, pose, face, hair style, costume, equipment and main colors.
- The layout of the world: buildings, trees, props, paths and light sources.
- The interface, if there is one: every icon, bar, number and word. If there is none, do not add one.
- The art style. Stylized stays stylized, pixel art stays pixel art with the same pixel size, realistic stays realistic.
- Time of day and exposure: TIME The frame keeps the screenshot's overall darkness and the hue of its light. Better light means better shaped light, not more of it.
- What is seen through doors, windows and gaps, and in the distance: the same things in the same places. Dark or empty areas stay dark or empty. Never fill them with new trees, buildings, hills, plants or roots.
- Each character's face, age, expression, hair color, and the color of their armor and cloth.
- Do not add or remove characters, buildings or important objects. No new text, logo or border.

IMPROVE
- Light: one clear main light that fits the scene, soft fill, real contact shadows, a fine rim of light on the characters. Lamps, fires and glowing things light what is near them.
- Focus: the player and the most important target stand out at first glance.
- Materials: metal, cloth, skin, wood, stone and water each look clearly different, with believable wear and fine detail.
- Ground: real depth and variation, natural transitions, no visible tiling.
- Plants, hair and cloth: natural shapes with fine, irregular edges.
- Air and distance: soft layers of depth, the background calmer than the foreground.
- Effects: thin, precise and lit like part of the scene. They never hide the action.
- Color: a controlled palette that strengthens the mood the scene already has.

RESULT
One sharp frame that looks like the same game running in real time with a much better art team. Not a painting, not a photograph, not a poster.`,
  },
} as const

// For a second view of a place: the plate already shows an earlier painting projected onto what that painting covered.
const FILL = `Parts of this image are already finished at full detail, from an earlier pass. Leave those parts exactly as they are: same stone, same colours, same light. Finish every part that still looks like a flat, rough 3D render so it matches the finished parts in material, colour, wear and lighting, as one continuous place. Where a finished surface is smeared or stretched, redraw it cleanly in the same material.`

const CLEAR = `Every flag, banner, pennant, string of bunting, awning and canopy has been taken down in this picture. Do not put any back: no cloth hangs or flies anywhere in the result. Where one used to be, finish what stood behind it: the bare wall, the pole or frame that held it, the stall beneath it, or open sky.`

// What the photoreal prompt says of the place and of its materials and light, unless --place= and --detail= say otherwise.
const GATE = {
  place: "the great south gate of a medieval city on a festival morning, seen from the market road",
  detail:
    "Real materials at full detail: weathered sandstone and brick with mortar lines, chips, stains and moss, carved stone trim, heavy woven wool banners with embroidered gold, sun-bleached canvas awnings with stitching and sag, rough timber poles, iron fittings, a worn cobbled road with dust and straw. Natural low morning sunlight from the left, soft bounced light in the shadows, light haze in the air, real sky with clouds.",
}
const worded = (prompt: string, flags: string[]) =>
  prompt.replace("PLACE", flags.find((f) => f.startsWith("--place="))?.slice(8) ?? GATE.place).replace("DETAIL", flags.find((f) => f.startsWith("--detail="))?.slice(9) ?? GATE.detail)

// The target's words: --time= is needed, since a frame relit at the wrong hour is no target. --place= and --detail= are added when given.
const targetWords = (prompt: string, flags: string[]) => {
  const flag = (name: string) => flags.find((f) => f.startsWith(`--${name}=`))?.slice(name.length + 3).trim()
  const [time, place, detail] = [flag("time"), flag("place"), flag("detail")]
  if (!time) throw new Error('target needs --time="<the hour, the main light and its color>"')
  const about = [place && `The screenshot shows ${place}.`, detail && `Its materials and light: ${detail}`].filter(Boolean).join(" ")
  return [prompt.replace("TIME", () => time), about].filter(Boolean).join("\n\n")
}

// For a closer plate from the same point as an earlier painting: the plate shows that painting enlarged, so it is soft.
const SHARPEN = `This image is an enlargement of a finished photograph of this place, so it is soft. Redraw it at full sharpness, as the same photograph taken with a longer lens: fine real detail in the stone, mortar, wood grain, cloth weave, metal and straw. Every object, edge, colour, shadow and the lighting stay exactly where they are.`

const PANO = `This picture is a full 360 degree equirectangular panorama, twice as wide as it is tall. Keep that projection exactly: the horizon stays a level line at mid height, straight lines stay curved the way they are, and the left edge must join the right edge without a seam. The rope-and-post barriers on the road stay where they are.`

async function pano(name: string, style: keyof typeof STYLES, api: boolean) {
  const s = STYLES[style]
  const src = `${RAW}/captures/${name}-rgb.png`
  const images = [await jpeg(src, 3840), ...(s.art ? [await jpeg(ART, 1600)] : [])]
  const label = `repaint pano ${name} ${style}`
  const prompt = `${worded(s.prompt, [])}\n\n${PANO}`
  const made = api ? await gptEdit(label, "gpt-image-2", prompt, images, "3840x1920") : await paintImage(label, prompt, images, "landscape 2:1")
  // Exactly twice as wide as tall, as the projection needs. A subscription painter picks its own size, smaller than the API's.
  const { width = 0 } = await sharp(made).metadata()
  const png = await sharp(made).resize(width, Math.round(width / 2), { fit: "fill" }).png().toBuffer()
  await sharp(png).jpeg({ quality: 94 }).toFile(`${RAW}/${name}-${style}-pano-in.jpg`)
  await sharp(png).jpeg({ quality: 92 }).toFile(`${DESKTOP}/${name}-${style}-pano-gpt.jpg`)
  const m = await sharp(png).metadata()
  console.log(`${RAW}/${name}-${style}-pano-in.jpg ${m.width}x${m.height}`)
}

async function main() {
  const argv = process.argv.slice(2)
  await mkdir(DESKTOP, { recursive: true })
  // drift <plate> <painting in public/stage-lab, no extension>...: how well each painting kept the plate's edges.
  if (argv[0] === "drift" && argv[1]) {
    for (const name of argv.slice(2)) {
      const d = await edgeDrift(captureFile(argv[1]), `${PUB}/${name}.png`, `${RAW}/${name}-edges.jpg`)
      console.log(`${name}: within 2 px ${d.within2}%, within 8 px ${d.within8}%`)
    }
    return
  }
  // interior <baseline.png> <render.png> [--from=0] [--to=1] [--grid=192]: height-banded luminance diff inside the silhouette.
  if (argv[0] === "interior" && argv[1] && argv[2]) {
    const numFlag = (prefix: string) => {
      const hit = argv.find((a) => a.startsWith(prefix))
      return hit ? Number(hit.slice(prefix.length)) : undefined
    }
    const r = await interiorDiff(argv[1], argv[2], {
      from: numFlag("--from="),
      to: numFlag("--to="),
      grid: numFlag("--grid="),
    })
    const score = r.meanAbsDiff === null ? "n/a" : r.meanAbsDiff.toFixed(4)
    console.log(`interior [${r.from}..${r.to}]: meanAbsDiff=${score} (${r.cellsCompared}/${r.totalBandCells} shared cells, grid=${r.grid})`)
    return
  }
  const flags = argv.filter((a) => a.startsWith("--"))
  const painterFlag = flags.find((f) => f.startsWith("--painter="))?.slice(10)
  if (painterFlag) process.env.ASSET_PAINTER = painterFlag
  // Codex's image tool paints, on a ChatGPT subscription (--painter=nano for the Gemini API, which is billed). --api calls
  // gpt-image-2 directly on OPENAI_API_KEY instead, which is billed too and is the only way to choose [size]. --cli is the
  // old name for the default and changes nothing.
  const api = flags.includes("--api")
  if (api && painterFlag) throw new Error("choose --api or --painter, not both")
  const named = argv.filter((a) => !a.startsWith("--"))
  if (named[0] === "pano" && named[1] && (named[2] ?? "painterly") in STYLES) return pano(named[1], (named[2] ?? "painterly") as keyof typeof STYLES, api)
  // --as=<name> names the result. --fill tells the painter that parts of the plate are already finished and must stay as
  // they are. --sharpen tells it the plate is a soft enlargement of a finished painting. --clear tells it the loose cloth
  // has been taken down and must stay down.
  const [plate, style = "painterly", size = "2880x1920"] = named
  if (!plate || !(style in STYLES)) return console.log("usage: repaint.ts <plate> painterly|photoreal|target|retouch [--painter=codex|nano] [--api [size]] [--fill] [--sharpen] [--clear] [--as=name] [--time=, for target]")
  const s = STYLES[style as keyof typeof STYLES]
  const words = style === "target" ? targetWords(s.prompt, flags) : worded(s.prompt, flags)
  const prompt = `${words}${flags.includes("--fill") ? `\n\n${FILL}` : ""}${flags.includes("--sharpen") ? `\n\n${SHARPEN}` : ""}${flags.includes("--clear") ? `\n\n${CLEAR}` : ""}`
  await dirs()
  const src = captureFile(plate)
  const { width = 0, height = 0 } = await sharp(src).metadata()
  const images = [await jpeg(src, api ? 2880 : 2048), ...(s.art ? [await jpeg(ART, 1600)] : [])]
  const ratio = width / Math.max(1, height)
  const shape = ratio >= 1.65 ? "landscape 16:9" : ratio <= 0.8 ? "portrait 2:3" : ratio <= 1.15 ? "square 1:1" : "landscape 3:2"
  const png = api ? await gptEdit(`repaint ${plate} ${style}`, "gpt-image-2", prompt, images, size) : await paintImage(`repaint ${plate} ${style}`, prompt, images, shape)
  const name = flags.find((f) => f.startsWith("--as="))?.slice(5) ?? `${plate}-${style}${api ? "" : "-cli"}`
  const out = `${PUB}/${name}`
  // Exactly the plate's shape: the projector maps the painting's corners to the camera's frustum. A plate smaller than
  // the painting, such as a balanced-tier capture, does not shrink it.
  const m0 = await sharp(png).metadata()
  const w = Math.max(width, m0.width ?? 0)
  await sharp(png)
    .resize(w, Math.round((w * height) / width), { fit: "fill" })
    .png()
    .toFile(`${out}.png`)
  // A plate from /dev/stage (capture.ts --page=stage) has no camera file: its target is judged, not projected.
  if (style !== "retouch") await copyFile(`${RAW}/captures/${plate}.json`, `${out}.json`).catch(() => null)
  await sharp(png).jpeg({ quality: 92 }).toFile(`${DESKTOP}/${name}.jpg`)
  const m = await sharp(png).metadata()
  console.log(`${out}.png from ${m.width}x${m.height}`)
}
main().catch((err) => {
  console.error(String(err instanceof Error ? err.message : err))
  process.exit(1)
})
