// Builds a character for the asset library, step by step, in its own folder: asset-library/characters/<id>/.
//
//   pnpm assets list                    every character, and how far along it is
//   pnpm assets thalbern                the free steps: pose sheet, joints, and the check picture
//   pnpm assets thalbern --pay          and the model, which costs money, then the rig and the shelf
//   pnpm assets thalbern --redo=rig     a step again: sheet, joints, model, rig
//
// A character starts as character.json, its brief: who it is, which cast members it is, its card, and where what its
// hands hold goes on the sheet. A step whose file is already there is left alone. The model is the one step that
// costs money, and it never runs without --pay.
//
// Files in a character's folder, in the order they are made:
//   character.json                              the brief (by hand)
//   sheet.png, apose-front.png, apose-back.png  the pose sheet, painted from the card
//   joints.json, joints.jpg                     the joints found on the front, and a picture to check them by
//   tripo.json, source.glb                      the generator's answer, and the model as it came. Never overwritten.
//   rig.json, lod0.glb, lod1.glb, lod2.glb      the rig's report, and the rigged copies from heavy to light
//   front.webp, figure.json                     what the library page reads

import { spawnSync } from "node:child_process"
import { existsSync } from "node:fs"
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises"
import { homedir } from "node:os"
import { dirname } from "node:path"
import sharp from "sharp"
import { paintPrompt, standeeFromPng } from "../../apps/desktop/runtime/paint"
import { dataUri, fal, fetchBuffer, jpeg, paintImage, painter } from "../../lab/stage-art/gen"
import { angles, fingerPrompt, heroPrompt, modes, references, type HeroMode } from "./hero-hands"
import { type BuildNotes, checkBuilder, versionFields } from "./figure-build"

const ROOT = "asset-library/characters"
const DESKTOP = `${homedir()}/Desktop/d20-asset-library`
const BLENDER = process.env.BLENDER || "/Applications/Blender.app/Contents/MacOS/Blender"
const MODEL = { name: "Tripo H3.1 on fal", endpoint: "tripo3d/h3.1/image-to-3d", cost: 0.6 }
const CLIPS = ["Idle", "Walk", "Hit"]

interface Brief extends BuildNotes {
  heroHands?: HeroMode
  maker?: string
  id: string
  name: string
  role: string
  // The cast ids this character goes by in the stagings: how the library joins the figure to its cards.
  cast: string[]
  height: number
  card?: { front: string; back: string }
  who: string
  // Where what the card's hands hold goes on the sheet. A generator fuses anything held into the arm.
  stow?: string
  // How far out the arms stand, in degrees: 40, or 45 for a bulky outfit.
  arms?: number
  party?: boolean
  // What it holds, built in its hand when it is shown (props.ts) and left off the sheet: { what: "staff", hand: "R", length: 2.1 }.
  // A bow through a hand made round a rod is carried at all times (packages/stage/src/figures/weapons.ts): { what:
  // "bow", hand: "L", length: 1.44, rod: true }.
  // `palm` is the way a fist's palm faces on the model, if not in toward the thigh as an open hand's does: "front"
  // or "back". Hide the staff and look at the bare fist before saying.
  // `rod` has the sheet paint that hand closed round a short rod in flat blue, a colour nothing else on a figure is.
  // The model then has fingers and a thumb made round something, and the rig cuts the blue out (rig.py), leaving a
  // hand with a way through it for the prop. A fist made round nothing has no way through.
  // `thick` is how wide the rod is, in centimetres: as wide as the prop is where it is held, or the hand is modelled
  // round something thinner than what it holds.
  holds?: { what: "staff" | "quarterstaff" | "bow"; hand: "L" | "R"; length: number; fist?: boolean; rod?: boolean; thick?: number; palm?: "front" | "back" }
  // "front" paints the front view alone, upright and at full size: half as many pixels again on a face as the sheet
  // of two views gives. The model is made from the front alone, so the back view was only ever a reference.
  sheet?: "front"
  // "sheet" has the rig lay the sheet's own pixels back onto the front of the head (rig.py): a generator paints a
  // face again from memory, and softer.
  // "close" goes further: the head is painted again on its own, five times the size, and fitted back onto the
  // sheet's (face.py) before the rig paints from it.
  face?: "sheet" | "close"
  // The face the sheet is painted with, in place of a neutral one. The model's lids are made from the sheet's: Poppen's
  // card squints and grins, and his neutral sheet came back heavy lidded and sleepy, lids that no paint could open
  // (the owner, 2026-11-24). Keep the mouth closed: an open one models badly.
  expression?: string
  // A beast that stands upright on two legs, painted as an animal and not a person in costume.
  creature?: boolean
  // "four": a beast that stands on four feet. Its sheets are painted on all fours, a second one of its two sides, and
  // `pilot.ts` makes and rigs it: the joints and the close face are a person's and are not looked for.
  stance?: "four"
  // A $0 reskinned variant of an already-rigged figure (pilot.ts): reuses that figure's model, rig and pose framing,
  // paints only a new close-up face here (when `face: "close"`), and recolours its outfit in pilot.ts.
  variantOf?: string
}

// MediaPipe 0.10.14, which the full-body joints are still read with (joints.py), is gone from PyPI. Its wheel,
// repacked from uv's cache, is kept in ~/.cache/d20-wheels on this Mac, and uv finds it there.
const WHEELS = `${homedir()}/.cache/d20-wheels`
if (existsSync(WHEELS)) process.env.UV_FIND_LINKS = WHEELS
const args = process.argv.slice(2)
const flag = (name: string) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3)
const [id] = args.filter((a) => !a.startsWith("--"))
const redo = (flag("redo") ?? "").split(",")
// Who paints the card, sheet and face: codex (the default, GPT Image on a ChatGPT subscription), nano (gemini-api, billed) or grok. See painter() in lab/stage-art/gen.ts.
if (flag("painter")) process.env.ASSET_PAINTER = flag("painter")
const made = (dir: string, file: string, step: string) => existsSync(`${dir}/${file}`) && !redo.includes(step)

const creaturePrompt = (
  b: Brief
) => `The attached images are the front and the back of a painted game creature: ${b.who}. Make one landscape reference sheet of the SAME creature as a photorealistic studio photograph of a living animal, for building a 3D model. It is a real creature, not a person in a costume.

Two full-body views side by side at the same scale, each filling the frame's height from the top of the head to the soles of the feet: on the left the front view, on the right the back view from directly behind with no face visible.

Pose, in both views: standing upright on its two hind legs, body straight, feet apart with a clear gap of background between the legs, both arms hanging down and held out from the body at about ${b.arms} degrees with a clear gap of background between each arm and the body all the way down, claws open and spread, pointing at the ground. Nothing in the claws. ${b.stow} Calm, neutral expression, mouth closed, looking straight ahead. Not on all fours, not crouching, not rearing with the arms raised.

Keep this creature's head, colouring, markings, build and proportions. Render it as real fur, feathers, skin, claws and horn.

Lighting: completely flat, even, shadowless diffuse albedo light from all sides, the same in both views, with no directional key light, no specular highlights, no rim light and no cast shadows. Background: flat, plain mid-grey, edge to edge. No text, no labels, no props, no floor line.`

// A beast on four feet, as a sheet of two views: its front and back, or its own left and right sides.
const fourPrompt = (b: Brief, sides: boolean) => `The attached images are the front and the back of a painted game creature: ${b.who}. Make one landscape reference sheet of the SAME creature as a photorealistic studio photograph of a living animal, for building a 3D model. It is a real creature, not a sculpture.

${
  sides
    ? "Two full-body views one above the other at the same scale, each filling the frame's width from the tip of the snout to the tip of the tail: on top its own left side, seen square from that side, its head toward the left edge of the picture; below its own right side, seen square from that side, its head toward the right edge. The two views are the same creature in the same pose, one the mirror of the other."
    : "Two full-body views side by side at the same scale, each filling the frame's height from the top of the head to the soles of the feet: on the left the front view, seen from directly in front at the height of its chest; on the right the back view from directly behind, with no face visible."
}

Pose, in every view: standing square on all four feet, as an animal stands at rest, with each leg straight under the body and a clear gap of background between the legs. Not rearing, not crouching, nothing raised. ${b.stow} The head held level and forward on the neck, mouth closed, looking straight ahead. Calm.

Keep this creature's head, colouring, markings, build and proportions. Render it as real fur, hair, scales, skin, hooves, claws, horn, leather and worn gear as fits this creature.

Lighting: completely flat, even, shadowless diffuse albedo light from all sides, the same in both views, with no directional key light, no specular highlights, no rim light and no cast shadows. Background: flat, plain mid-grey, edge to edge. No text, no labels, no props, no floor line.`

const prompt = (b: Brief) => (b.stance === "four" ? fourPrompt(b, false) : b.creature ? creaturePrompt(b) : personPrompt(b))
// A hand that holds something (props.ts) is painted closed, so the model has a fist for the prop to stand in. Bending
// an open hand's mesh shut does not make a grip.
const hands = (b: Brief) => {
  if (b.holds?.rod) {
    const [own, seen, other] = b.holds.hand === "R" ? ["right", "left", "left"] : ["left", "right", "right"]
    const thick = b.holds.thick ?? 5
    return `Their own ${own} hand, on the ${seen} of the picture, holds a short, thick, straight rod upright, as one holds a heavy walking staff: a relaxed, natural grip with the four fingers wrapped round the rod side by side and the thumb wrapped round it the other way. The rod is VERY THICK: ${thick} centimetres across, as thick as a drinks can or a stair rail post, plainly thicker than their own wrist and about two thirds as wide as the back of their hand. The hand is opened wide round it: the fingers reach only about two thirds of the way round, and a clear gap of blue shows between the fingertips and the tip of the thumb. The rod stands vertical and sticks out about a hand's width above the hand and a hand's width below it, and no more. It is a plain smooth cylinder in flat, pure, saturated blue (#0000ff) with no shading, no highlights and no texture: it is a marker to be cut out later, so it must be exactly that blue and nothing else in the picture may be blue. Their ${other} hand is open and relaxed with fingers apart, palm toward the thigh. Nothing else in either hand.`
  }
  if (!b.holds?.fist) return "hands open and empty, wrists relaxed, palms toward the thighs. Show each thumb clear of the palm and a narrow gap between each finger, with natural knuckles and tapered fingertips."
  const [own, seen, other] = b.holds.hand === "R" ? ["right", "left", "left"] : ["left", "right", "right"]
  return `Their own ${own} hand, on the ${seen} of the picture in the front view, is closed in a firm fist with the knuckles forward, the fingers curled tight and the thumb wrapped over them, as if gripping a thick pole that is not there. Their ${other} hand is open with fingers apart, palm toward the thigh. Nothing in either hand.`
}
const views = (b: Brief) =>
  b.sheet === "front"
    ? "One full-body view from directly in front, upright and centred, filling the frame's height from the top of the head to the soles."
    : "Two full-body views side by side at the same scale, each filling the frame's height from the top of the head to the soles: on the left the front view, on the right the back view from directly behind with no face visible."
const personPrompt = (
  b: Brief
) => `The attached images are the front and the back of a painted game character: ${b.who}. Make one ${b.sheet === "front" ? "portrait picture" : "landscape reference sheet"} of the SAME person as a photorealistic costume photograph, for building a 3D model.

${views(b)}

Pose${b.sheet === "front" ? "" : ", in both views"}: standing straight, feet a little apart, both arms held out from the body at about ${b.arms} degrees with a clear gap of background between each arm and the body, ${hands(b)}${b.maker === "hi3d" ? " " + fingerPrompt : ""} ${b.stow} ${b.expression ?? "Neutral face, mouth closed"}, looking straight ahead.

Keep this person's face, hair, build and proportions, and every piece of the outfit. Preserve asymmetrical marks on the correct side. In sharp focus, show the eyes seated under the brow, lids wrapping the eyes and overlapping the iris naturally. Preserve the expression and eye size from the brief. Keep sleeve folds distinct from the torso, cuffs clear of the fingers and a continuous contour through each elbow. Show the difference between worn metal, woven cloth, mail, oiled leather, skin and hair through surface detail.

Lighting: completely flat, even, shadowless diffuse albedo light from all sides${b.sheet === "front" ? "" : ", the same in both views"}, with no directional key light, no specular highlights, no rim light and no cast shadows. Background: flat, plain mid-grey, edge to edge. No text, no labels, no props, no floor line.`

// The head alone, enlarged as a flat, shadowless PBR albedo map. It must stay the same head, feature for feature: it is
// fitted back onto the sheet's and relit by the 3D engine.
const facePrompt = `The attached image is a small, soft crop of one person's head, seen from directly in front on a grey background. Make one square image that is the SAME head at far higher resolution as a flat, shadowless PBR diffuse albedo texture map for a 3D game character.

Keep everything where it is: the same framing and crop, the head the same size and in the same place, the same face, expression, eyes, brows, nose, mouth, ears, hair and whatever is worn in the hair, the same grey background. Change no proportion and move no feature.

Remove directional lighting, glare on the nose, forehead or lips, painted eye catchlights and cast shadows so the 3D engine can relight the face. Preserve the upper lid edge over the iris, the original gaze, warm off-white sclera and the exact placement of distinctive marks. Keep the reading of depth in the eyelid folds.

Add only true surface albedo detail: skin texture and pores, freckles, scars, eyelashes, natural iris colour without painted specular reflections, lip tone, single hairs. Natural matte skin, not retouched, not shiny. Mouth closed. No text.`

// A variant's own face, painted onto the base model's head framing as flat albedo so it fits the base mesh cleanly
// without looking like a twin. Keeps the exact head size, position, lighting and compatible skin tone so the neck blends.
const variantFacePrompt = (b: Brief, hasCard: boolean) => `The first attached image is a front-facing crop of a base character's head on a grey background.${hasCard ? " The second attached image is the painted game card of a DIFFERENT person who will wear this same head silhouette." : ""}

Make one square photorealistic flat, shadowless PBR diffuse albedo texture map of THIS different person's head: ${b.who}.

Keep the EXACT framing, head size, head position, eye line, nose position, mouth position, flat shadowless ambient lighting, grey background, and compatible neck skin tone from the first image so it maps cleanly onto the same 3D head mesh. Keep the outer hairline/helmet/collar silhouette from the first image. Remove directional shadows, nose/forehead glare, and painted eye catchlights so the 3D engine relights it cleanly.

Change the facial identity so they do NOT look like the same person: distinct eyes, brows, nose bridge, cheeks, jaw, age, expression (${b.expression ?? "calm neutral face, mouth closed"}), facial hair or clean-shaven look, scars or weathered skin as fits ${b.who}. Natural matte skin texture and pores, not retouched, not shiny. Mouth closed. No text.`

function run(label: string, command: string, argv: string[]) {
  const r = spawnSync(command, argv, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 })
  if (r.status !== 0) throw new Error(`${label} failed: ${(r.stderr || r.stdout || "").trim().split("\n").slice(-6).join("\n")}`)
  return r.stdout
}
const last = (out: string, tag: string) => {
  const line = out.split("\n").find((l) => l.startsWith(`${tag} `))
  return line ? (JSON.parse(line.slice(tag.length + 1)) as Record<string, unknown>) : null
}

// A brief whose card is not on disk has one painted from its words, front and back, as a hero's standee is.
async function card(b: Brief) {
  if (!b.card) throw new Error(`No card in ${b.id}/character.json`)
  const race = b.role.split(" ")[0] ?? ""
  const hero = { name: b.name, race: "", archetype: b.role, gender: "", appearance: b.who }
  // The hero painter's own words, past the paragraph that tells a CLI which tool to use.
  const words = paintPrompt("codex", hero).split("\n\n").slice(1).join("\n\n")
  const art = standeeFromPng(await sharp(await paintImage(`character card ${b.id}`, words, [], "landscape 3:2")).png().toBuffer(), race)
  await mkdir(DESKTOP, { recursive: true })
  for (const side of ["front", "back"] as const) {
    const webp = await sharp(art[side]).webp({ quality: 90 }).toBuffer()
    await mkdir(dirname(`public${b.card[side]}`), { recursive: true })
    await writeFile(`public${b.card[side]}`, webp)
    await writeFile(`${DESKTOP}/${b.id}-card-${side}.webp`, webp)
  }
}

async function sheet(dir: string, b: Brief) {
  if (!b.card) throw new Error(`No card in ${b.id}/character.json`)
  const card = async (file: string) => jpeg(await sharp(`public${file}`).flatten({ background: "#808080" }).toBuffer(), 1536)
  if (b.heroHands) {
    const cards = [await card(b.card.front), await card(b.card.back)]
    const first = dir + "/apose-front.png"
    for (const angle of angles) {
      const file = dir + "/apose-" + angle + ".png"
      if (!redo.includes("sheet") && existsSync(file)) continue
      const input = angle === "front" ? cards : [await readFile(first), ...cards]
      const text = [b.who, b.stow, b.expression, heroPrompt(angle),
        `A photorealistic costume photograph of this same person. Stand straight, feet a little apart, arms about ${b.arms ?? 40} degrees from the body. Match skin, face, outfit, equipment and asymmetry. No props in the hands, no text, labels, dramatic light or shadows.`].join(" ")
      const png = await paintImage(`hero ${b.id} ${angle}`, text, input, "portrait 2:3")
      await writeFile(file, png)
    }
    const panels = await Promise.all(angles.map(async (angle, i) => ({
      input: await sharp(dir + "/apose-" + angle + ".png").resize(512, 768, { fit: "contain" }).png().toBuffer(),
      left: i * 512, top: 0,
    })))
    await sharp({ create: { width: 2048, height: 768, channels: 3, background: "#808080" } }).composite(panels).png().toFile(dir + "/sheet.png")
    return
  }
  const front = b.sheet === "front"
  const png = await paintImage(`character sheet ${b.id}`, prompt(b), [await card(b.card.front), await card(b.card.back)], front ? "portrait 2:3" : "landscape 3:2")
  const { width = 0, height = 0 } = await sharp(png).metadata()
  await writeFile(`${dir}/sheet.png`, png)
  if (front) await writeFile(`${dir}/apose-front.png`, png)
  else {
    const half = Math.floor(width / 2)
    await sharp(png).extract({ left: 0, top: 0, width: half, height }).png().toFile(`${dir}/apose-front.png`)
    await sharp(png).extract({ left: half, top: 0, width: half, height }).png().toFile(`${dir}/apose-back.png`)
  }
  // A beast on four feet is read side on: its sides are a second sheet, the left above the right.
  if (b.stance === "four") {
    const sides = await paintImage(`character sides ${b.id}`, fourPrompt(b, true), [await card(b.card.front), await card(b.card.back)], "landscape 3:2")
    const { width: w = 0, height: h = 0 } = await sharp(sides).metadata()
    const half = Math.floor(h / 2)
    await writeFile(`${dir}/sides.png`, sides)
    await sharp(sides).extract({ left: 0, top: 0, width: w, height: half }).png().toFile(`${dir}/apose-left.png`)
    await sharp(sides).extract({ left: 0, top: half, width: w, height: h - half }).png().toFile(`${dir}/apose-right.png`)
  }
  await mkdir(DESKTOP, { recursive: true })
  await sharp(png).jpeg({ quality: 92 }).toFile(`${DESKTOP}/${b.id}-sheet.jpg`)
}

type Remote = { url?: string } | null | undefined
type Answer = { model_mesh?: Remote; model_urls?: { glb?: Remote; pbr_model?: Remote } }
async function model(dir: string, b: Brief) {
  let answer = existsSync(`${dir}/tripo.json`) && !redo.includes("model") ? (JSON.parse(await readFile(`${dir}/tripo.json`, "utf8")) as Answer) : null
  if (!answer) {
    answer = await fal<Answer>(`character model ${b.id}`, MODEL.endpoint, {
      image_url: dataUri(await sharp(`${dir}/apose-front.png`).png().toBuffer()),
      texture: true,
      pbr: true,
      texture_quality: "detailed",
      geometry_quality: "detailed",
      face_limit: 60000,
    })
    await writeFile(`${dir}/tripo.json`, `${JSON.stringify(answer, null, 2)}\n`)
  }
  const url = answer.model_urls?.pbr_model?.url ?? answer.model_urls?.glb?.url ?? answer.model_mesh?.url
  if (!url) throw new Error("The generator returned no model")
  await writeFile(`${dir}/source.glb`, await fetchBuffer(url))
}

async function shelve(dir: string, b: Brief) {
  const rig = JSON.parse(await readFile(`${dir}/rig.json`, "utf8")) as {
    sourceTriangles: number
    weights: { solve: string }
    bones: string[]
    lods: { file: string; megabytes: number; triangles: number; texture: number }[]
  }
  await sharp(`${dir}/apose-front.png`).resize({ height: 640 }).webp({ quality: 85 }).toFile(`${dir}/front.webp`)
  const before = existsSync(`${dir}/figure.json`) ? (JSON.parse(await readFile(`${dir}/figure.json`, "utf8")) as BuildNotes & { source?: { made?: string }; motion?: unknown }) : null
  const figure = {
    id: b.id,
    ...versionFields(b, before),
    name: b.name,
    role: b.role,
    cast: b.cast,
    party: !!b.party,
    height: b.height,
    front: "front.webp",
    // The figure's own picture, once thumbs.ts has taken one. A rig made again wants it taken again.
    ...(existsSync(`${dir}/thumb.webp`) ? { thumb: "thumb.webp" } : {}),
    source: { generator: MODEL.name, triangles: rig.sourceTriangles, cost: MODEL.cost, made: (!redo.includes("model") && before?.source?.made) || new Date().toISOString().slice(0, 10) },
    rig: { bones: rig.bones.length, weights: rig.weights.solve },
    clips: CLIPS,
    // How it moves in the game, set by hand: kept through a rebuild.
    ...(before?.motion ? { motion: before.motion } : {}),
    lods: rig.lods.map((l, i) => ({ file: `lod${i}.glb`, triangles: l.triangles, megabytes: l.megabytes, texture: l.texture })),
  }
  await writeFile(`${dir}/figure.json`, `${JSON.stringify(figure, null, 2)}\n`)
}

async function build(b: Brief) {
  checkBuilder(b.id, b)
  const dir = `${ROOT}/${b.id}`
  const say = (step: string, what: string) => console.log(`${b.id}  ${step.padEnd(7)} ${what}`)
  if (b.heroHands && !Object.hasOwn(modes, b.heroHands)) throw new Error("heroHands must be quality or master")
  if (b.heroHands && (b.maker !== "hi3d" || b.variantOf || b.stance || b.creature || b.holds?.fist || b.holds?.rod || "body" in b || "low" in b))
    throw new Error("Hero hands need a new Hi3D human with two open hands")
  if (b.variantOf) {
    const baseDir = `${ROOT}/${b.variantOf}`
    if (!existsSync(`${baseDir}/apose-front.png`)) throw new Error(`No base sheet in ${baseDir}: make ${b.variantOf} first (or pnpm assets:fetch ${b.variantOf})`)
    await mkdir(dir, { recursive: true })
    if (b.stance !== "four" && b.face === "close") {
      if (!existsSync(`${baseDir}/joints.json`)) throw new Error(`No joints in ${baseDir}/joints.json: run pnpm assets ${b.variantOf} first`)
      await writeFile(`${dir}/apose-front.png`, await readFile(`${baseDir}/apose-front.png`))
      await writeFile(`${dir}/joints.json`, await readFile(`${baseDir}/joints.json`))
      if (made(dir, "apose-face.png", "face")) say("face", "kept")
      else {
        const python = (mode: string) =>
          run(`face ${mode}`, "uv", [
            "run",
            "--quiet",
            "--python",
            "3.12",
            "--with",
            "ai-edge-litert",
            "--with",
            "opencv-python-headless",
            "--with",
            "numpy",
            "asset-library/pipeline/face.py",
            mode,
            dir,
          ])
        python("crop")
        const refs = [await jpeg(await sharp(`${dir}/head-crop.png`).toBuffer(), 1536)]
        const cardFront = b.card?.front && existsSync(`public${b.card.front}`) ? `public${b.card.front}` : null
        if (cardFront) refs.push(await jpeg(await sharp(cardFront).flatten({ background: "#808080" }).toBuffer(), 1536))
        await writeFile(`${dir}/face.png`, await paintImage(`variant face ${b.id}`, variantFacePrompt(b, Boolean(cardFront)), refs, "square 1:1"))
        say("face", `painted variant face and fitted: ${JSON.stringify(last(python("warp"), "FACE"))}`)
      }
    } else say("variant", `uses ${b.variantOf}'s model and rig ($0)`)
    return say("next", `look at ${dir}/${b.face === "close" && b.stance !== "four" ? "face.png" : "character.json"}, then pnpm assets:pilot ${b.id}`)
  }
  if (b.card && existsSync(`public${b.card.front}`) && existsSync(`public${b.card.back}`) && !redo.includes("card")) say("card", "kept")
  else if (b.card) {
    await card(b)
    say("card", `painted by ${painter()}, a copy at ${DESKTOP}/${b.id}-card-front.webp`)
  }
  if (b.heroHands) {
    await sheet(dir, b)
    say("review", "Inspect all four portraits and hand-views.webp before using --views=" + await references(dir, b.heroHands, true))
  } else if (made(dir, "apose-front.png", "sheet")) say("sheet", "kept")
  else {
    await sheet(dir, b)
    say("sheet", `painted by ${painter()}, a copy at ${DESKTOP}/${b.id}-sheet.jpg`)
  }
  if (b.stance === "four") return say("next", `look at ${dir}/sheet.png and sides.png, then pnpm assets:pilot ${b.id}`)
  if (made(dir, "joints.json", "joints")) say("joints", "kept")
  else {
    const out = run("joints", "uv", [
      "run",
      "--quiet",
      "--python",
      "3.12",
      "--with",
      "mediapipe==0.10.14",
      "--with",
      "numpy",
      "--with",
      "pillow",
      "asset-library/pipeline/joints.py",
      dir,
      String(b.height),
      "--write",
      "--force",
    ])
    say("joints", `found, least sure ${last(out, "JOINTS")?.leastSure}`)
  }
  run("joints check", "node", ["asset-library/pipeline/joints-check.mjs", dir])
  if (b.face === "close") {
    if (made(dir, "apose-face.png", "face")) say("face", "kept")
    else {
      const python = (mode: string) =>
          run(`face ${mode}`, "uv", [
            "run",
            "--quiet",
            "--python",
            "3.12",
            "--with",
            "ai-edge-litert",
            "--with",
            "opencv-python-headless",
            "--with",
            "numpy",
            "asset-library/pipeline/face.py",
            mode,
            dir,
          ])
      python("crop")
      await writeFile(`${dir}/face.png`, await paintImage(`character face ${b.id}`, facePrompt, [await jpeg(await sharp(`${dir}/head-crop.png`).toBuffer(), 1536)], "square 1:1"))
      say("face", `painted close and fitted: ${JSON.stringify(last(python("warp"), "FACE"))}`)
    }
  }
  if (b.heroHands) return say("next", `Review the four portraits before pnpm assets:pilot ${b.id}`)
  const cached = existsSync(`${dir}/tripo.json`) && !redo.includes("model")
  if (made(dir, "source.glb", "model")) say("model", "kept")
  else if (!args.includes("--pay") && !cached) return say("model", `not made: it costs $${MODEL.cost.toFixed(2)} on ${MODEL.name}. Look at ${dir}/joints.jpg, then run again with --pay`)
  else {
    await model(dir, b)
    say("model", cached ? "fetched again from the kept answer, no charge" : `made, $${MODEL.cost.toFixed(2)}`)
  }
  if (made(dir, "lod0.glb", "rig") && !redo.includes("model") && !redo.includes("joints") && !redo.includes("face")) say("rig", "kept")
  else {
    type Report = {
      weights?: { solve: string; unweighted: number; mostBonesOnAPoint?: number; overFour?: number }
      materials?: { errors?: string[]; warnings?: string[] }
      lods?: { triangles: number; megabytes: number; joints: number; turnedAtRest: string[] }[]
    }
    const report = last(run("rig", BLENDER, ["-b", "-P", "asset-library/pipeline/rig.py", "--", `${dir}/source.glb`, `${dir}/joints.json`, dir, "."]), "RIG") as Report | null
    const bad =
      report?.weights?.solve !== "heat" ||
      report.weights.unweighted ||
      (report.weights.overFour ?? 0) > 0 ||
      (report.weights.mostBonesOnAPoint ?? 0) > 4 ||
      (report.materials?.errors?.length ?? 0) > 0 ||
      report.lods?.some((l) => l.joints !== 18 || l.turnedAtRest.length)
    say("rig", `${bad ? "LOOK AT rig.json: " : ""}${report?.weights?.solve} solve, ${report?.lods?.map((l) => `${l.triangles} tris ${l.megabytes} MB`).join(", ")}`)
    // A face painted close is fitted to the model's own face, which the rig has just drawn out, and rigged again.
    if (b.face === "close" && existsSync(`${dir}/apose-face.png`) && existsSync(`${dir}/head-own.png`)) {
      const fit = last(
        run("face fit", "uv", [
          "run",
          "--quiet",
          "--python",
          "3.12",
          "--with",
          "ai-edge-litert",
          "--with",
          "opencv-python-headless",
          "--with",
          "numpy",
          "asset-library/pipeline/face.py",
          "fit",
          dir,
        ]),
        "FACE"
      )
      if (fit?.fitted) run("rig", BLENDER, ["-b", "-P", "asset-library/pipeline/rig.py", "--", `${dir}/source.glb`, `${dir}/joints.json`, dir, "."])
      say("face", `fitted to the model's own: ${JSON.stringify(fit)}`)
    }
  }
  await shelve(dir, b)
  say("shelf", `on the shelf: /settings/realm-of-myr/assets?id=${b.id}&v=${b.id}`)
  say("review", `pnpm assets:review ${b.id}`)
}

async function briefs() {
  const out: Brief[] = []
  for (const name of (await readdir(ROOT)).sort()) {
    const text = await readFile(`${ROOT}/${name}/character.json`, "utf8").catch(() => null)
    if (text) out.push(JSON.parse(text) as Brief)
  }
  return out
}

async function main() {
  const all = await briefs()
  if (!id || id === "list") {
    for (const b of all) {
      const dir = `${ROOT}/${b.id}`
      const at = ["apose-front.png", "joints.json", "source.glb", "lod0.glb", "figure.json"].map((f) => (existsSync(`${dir}/${f}`) ? "■" : "□")).join("")
      console.log(`${at}  ${b.id.padEnd(10)} ${b.name}${b.party ? "  (party)" : ""}${b.variantOf ? `  (variant of ${b.variantOf})` : ""}`)
    }
    return console.log("sheet, joints, model, rig, shelf")
  }
  const b = all.find((x) => x.id === id)
  if (!b) throw new Error(`No ${ROOT}/${id}/character.json`)
  await build(b)
}
main().catch((err) => {
  console.error(String(err instanceof Error ? err.message : err))
  process.exit(1)
})
