// Photographs figures on the asset library's own page: same model, light and camera limits a visitor has.
// pnpm exec tsx asset-library/characters/thalbern-opus/build/shoot.ts <plan.json> <out folder>
// plan: { width, height, figures: [id], lod, shots: [{ name, clip, at, view: "face" | "body" | [x, y, z target], turn, tilt, far }] }
// A shot may give `part`, a share of the clip, in place of `at`: then `lengths` holds each figure's clip lengths in seconds.
// turn and tilt are degrees about the target, far is metres. Needs the site on STAGE_BASE, http://localhost:3000 unless said.
import { mkdir, readFile, writeFile } from "node:fs/promises"
import { chromium } from "@playwright/test"

interface Shot {
  name: string
  clip: string
  at: number
  part?: number
  view: "face" | "body" | [number, number, number] | { bone: string; lift?: [number, number, number] }
  turn?: number
  tilt?: number
  far?: number
}
interface Plan {
  width: number
  height: number
  figures: string[]
  lod: number
  lengths?: Record<string, Record<string, number>>
  shots: Shot[]
}

async function main() {
  const [file, out] = process.argv.slice(2)
  const plan = JSON.parse(await readFile(file, "utf8")) as Plan
  const base = process.env.STAGE_BASE || "http://localhost:3000"
  await mkdir(out, { recursive: true })
  const browser = await chromium.launch({ channel: "chromium", args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] })
  try {
    const page = await browser.newPage({ viewport: { width: plan.width, height: plan.height }, deviceScaleFactor: 2 })
    // tsx names the functions it compiles with a helper the page does not have.
    await page.addInitScript("window.__name = (f) => f")
    const wrong: string[] = []
    page.on("console", (m) => m.type() === "error" && wrong.push(m.text().slice(0, 200)))
    page.on("pageerror", (e) => wrong.push(String(e).slice(0, 200)))
    for (const id of plan.figures) {
      let held = ""
      for (const asked of plan.shots) {
        const shot = asked.part === undefined ? asked : { ...asked, at: Number((asked.part * plan.lengths![id][asked.clip]).toFixed(3)) }
        const now = `${shot.clip}@${shot.at}`
        if (now !== held) {
          await page.goto(`${base}/settings/realm-of-myr/assets?id=${id}&v=${id}&lod=${plan.lod}&clip=${encodeURIComponent(shot.clip)}&at=${shot.at}`, { waitUntil: "domcontentloaded" })
          await page.waitForFunction((want) => (window as any).__assets?.ready === want, `${id}/lod${plan.lod}.glb`, { timeout: 90_000 })
          await page.waitForTimeout(700)
          held = now
        }
        const png = await page.evaluate(async (s) => {
          const a = (window as any).__assets
          const r = a.room
          const V = r.camera.position.constructor
          const target = new V()
          const bone = (name: string) => {
            let found: any = null
            r.figure.traverse((o: any) => {
              if (!found && o.isBone && new RegExp(`(^|:|_)${name}$`).test(o.name)) found = o
            })
            return found
          }
          r.figure.updateMatrixWorld(true)
          if (s.view === "face") {
            bone("Head").getWorldPosition(target)
            target.add(new V(0, 0.091, 0.06))
          } else if (s.view === "body") target.set(0, 0.93, 0)
          else if (Array.isArray(s.view)) target.set(...s.view)
          else {
            bone(s.view.bone).getWorldPosition(target)
            target.add(new V(...(s.view.lift ?? [0, 0, 0])))
          }
          const [t, e] = [((s.turn ?? 0) * Math.PI) / 180, ((s.tilt ?? 0) * Math.PI) / 180]
          const far = s.far ?? (s.view === "face" ? 0.68 : 4)
          r.controls.autoRotate = false
          r.controls.target.copy(target)
          r.camera.position.copy(target).add(new V(Math.sin(t) * Math.cos(e) * far, Math.sin(e) * far, Math.cos(t) * Math.cos(e) * far))
          r.controls.update()
          await new Promise((d) => requestAnimationFrame(() => requestAnimationFrame(d)))
          const blob: Blob = await a.capture()
          const url: string = await new Promise((d) => {
            const f = new FileReader()
            f.onload = () => d(f.result as string)
            f.readAsDataURL(blob)
          })
          return url.split(",")[1]
        }, shot)
        await writeFile(`${out}/${id}-lod${plan.lod}-${shot.name}.png`, Buffer.from(png, "base64"))
      }
      console.log(id, plan.shots.length, "shots")
    }
    if (wrong.length) console.log("page errors:", [...new Set(wrong)].join(" | "))
  } finally {
    await browser.close()
  }
}

void main()
