// Paints an extra's pictures with the Codex CLI, on a ChatGPT login: no key and no charge.
// pnpm exec tsx asset-library/pipeline/extras/paint.ts <id> <view> [view ...]
// Views: front, then left, back and face, then head-left and head-back. Each group is painted from the one before it.
// "card" in person.json names someone who already has cards, such as "welcome-to-kordavos/larya": the front is then painted from those.
// <view>-again is that picture itself painted again, with only what prompts/<view>-again.txt names changed. It takes the old one's place.
// "clothes": "card" there keeps what the card wears, even where it looks a little modern.
// gear-<name> is one belonging painted alone, from the same cards, for gear.py, or from candidate.png, the picture that was picked, for someone with no card.
// touch-<name> is what touch.py wrote as touch-<name>-asked.png painted again with the smears mended. prompts/touch-<name>.txt may say what belongs there.
// right is the left side painted again with what differs on the other side, still facing left. Leave it out if nothing does.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import sharp from "sharp"
import { codexPaint } from "../../../lab/stage-art/gen"

const HERE = dirname(fileURLToPath(import.meta.url))
// The cards every extra's hand is matched to: a ranger, a cleric, a half-orc, a docker and a dwarf.
const CARDS = ["the-midnight-summons/thalbern", "welcome-to-kordavos/milos", "stock/half-orc-ranger", "welcome-to-kordavos/tor-marros", "stock/dwarf-warden"].map((c) => `public/stage/fixtures/${c}-front.webp`)

async function paint(id: string, view: string) {
  const figure = join(HERE, "../../characters", id, "build")
  const refs = process.env.PERSON_REFS ?? join(homedir(), "Desktop/d20-asset-library", id, "refs")
  mkdirSync(refs, { recursive: true })
  const touch = view.startsWith("touch-")
  const said = join(figure, "prompts", `${view}.txt`)
  const own = touch && !existsSync(said) ? "" : readFileSync(said, "utf8")
  const shared = (name: string) => readFileSync(join(HERE, "prompts", `${name}.txt`), "utf8")
  const again = view.endsWith("-again") ? view.slice(0, -6) : ""
  const head = view.startsWith("head-") && !again
  const about = join(figure, "person.json")
  const person = (existsSync(about) ? JSON.parse(readFileSync(about, "utf8")) : {}) as { card?: string; clothes?: "card"; crop?: Record<string, [number, number, number]> }
  const flat = (f: string) => sharp(f).flatten({ background: "#707070" }).jpeg({ quality: 96 }).toBuffer()
  const mine = person.card ? ["front.webp", "back.webp"].map((f) => `public/stage/fixtures/${person.card}-${f}`) : []
  // Someone whose card has a lapel or a button on it keeps them, if "clothes" says so.
  const card = () => (person.clothes === "card" ? shared("card").replace(/ No modern tailoring:[^.]*\./, "") : shared("card"))
  const text = view === "front" ? [mine.length ? card() : shared("style"), own, shared("pose")].join("\n") : touch ? [shared(view.startsWith("touch-skirt") ? "touch-skirt" : view === "touch-nape" ? "touch-nape" : view.startsWith("touch-neck") ? "touch-neck" : view === "touch-chin" || view === "touch-crown" ? view : "touch"), own].join("\n") : head ? [shared("head"), own].join("\n") : own
  let images: Buffer[]
  if (touch) images = await Promise.all([`${view}-asked`, "front", "back"].map((v) => flat(join(refs, `${v}.png`))))
  else if (again) images = [await flat(join(refs, `${again}.png`))]
  else if (view === "front") images = await Promise.all((mine.length ? mine : CARDS).map(flat))
  else if (head) {
    // A square cut round the head, blown up to be painted finer. shape.py lays it back on the same square.
    const side = view.slice(5)
    const [left, top, size] = person.crop![side]
    images = [await sharp(join(refs, `${side}.png`)).extract({ left, top, width: size, height: size }).resize(1254, 1254, { kernel: "cubic" }).jpeg({ quality: 96 }).toBuffer()]
  } else if (view.startsWith("gear-")) images = await Promise.all((mine.length ? mine : [join(refs, existsSync(join(refs, "candidate.png")) ? "candidate.png" : "front.png")]).map(flat))
  else {
    images = [await flat(join(refs, view === "right" ? "left.png" : "front.png"))]
    if (mine.length && (view === "back" || view === "face")) images.push(await flat(mine[view === "back" ? 1 : 0]))
  }
  const png = await codexPaint(`${id}-${view}`, text, images, touch || head || again.startsWith("head-") || (again || view) === "face" ? "square 1:1" : "portrait 2:3")
  const out = join(refs, `${again || view}.png`)
  if (existsSync(out)) writeFileSync(join(refs, `${again || view}-before.png`), readFileSync(out))
  writeFileSync(out, png)
  const { width, height } = await sharp(png).metadata()
  console.log(out, width, height)
}

async function main() {
  const [id, ...views] = process.argv.slice(2)
  if (!id || !views.length) throw new Error("Name a figure and at least one view.")
  await Promise.all(views.map((view) => paint(id, view)))
}

void main()
