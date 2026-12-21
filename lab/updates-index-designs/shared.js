// Two real posts, then samples so the layouts show how they hold up with more entries.
const S3 = "https://d20-public.s3.us-east-1.amazonaws.com/images/updates"
window.POSTS = [
  {
    date: "November 22, 2026",
    title: "Iterate Faster on Your Game’s AI Art with an Asset Library",
    description: "How an asset library made iterating on AI-generated characters and places faster: the same pictures every time, a blind judge, and one card for every version.",
    image: `${S3}/real-figures-on-the-stage/library.webp`,
    minutes: 9,
  },
  {
    date: "November 21, 2026",
    title: "From 2D Art to Rigged Animated 3D Figures",
    description: "How I turned painted character cards into rigged, animated 3D figures for about $2.30 each, with the prompts, the tools and everything that went wrong.",
    image: `${S3}/gameplay-11-21.webp`,
    minutes: 14,
  },
  {
    date: "November 12, 2026",
    title: "A Stage Director for Every Scene",
    description: "How the camera picks its shots, frames who is speaking, and keeps sight lines clear as the party moves.",
    image: `${S3}/real-figures-on-the-stage/library.webp`,
    minutes: 7,
    sample: true,
  },
  {
    date: "November 3, 2026",
    title: "Hosting Adventures from the Desktop App",
    description: "Why every adventure past the demo now runs on your own machine, and what that means for the people you play with.",
    image: `${S3}/gameplay-11-21.webp`,
    minutes: 6,
    sample: true,
  },
  {
    date: "October 24, 2026",
    title: "Toward the Full SRD 5.2.1",
    description: "Spells, conditions, rests and feats: where the rules engine stands and what is left.",
    image: `${S3}/real-figures-on-the-stage/library.webp`,
    minutes: 5,
    sample: true,
  },
  {
    date: "October 15, 2026",
    title: "Sound for a Table That Never Stops Talking",
    description: "Footsteps, doors and dice: giving each scene a bed of sound that stays out of the way.",
    image: `${S3}/gameplay-11-21.webp`,
    minutes: 4,
    sample: true,
  },
  {
    date: "October 2, 2026",
    title: "The GM Learns to Say No",
    description: "Probing how the game master rules on checks, and teaching it when a roll is not needed.",
    image: `${S3}/real-figures-on-the-stage/library.webp`,
    minutes: 8,
    sample: true,
  },
  {
    date: "September 18, 2026",
    title: "Maps That Draw Themselves",
    description: "Generating battle maps from a scene description, and what it took to make them readable.",
    image: `${S3}/gameplay-11-21.webp`,
    minutes: 6,
    sample: true,
  },
]

const VARIANTS = [
  ["a-feature-grid.html", "A"],
  ["b-wide-rows.html", "B"],
  ["c-big-stack.html", "C"],
  ["d-lead-and-list.html", "D"],
]

window.sampleTag = (p) => (p.sample ? '<span class="sample">Sample</span>' : "")

document.addEventListener("DOMContentLoaded", () => {
  const here = location.pathname.split("/").pop()
  const bar = document.createElement("header")
  bar.className = "bar"
  bar.innerHTML = `
    <a class="brand" href="index.html"><img src="../../public/images/d20.svg" alt="" />D20 Adventures</a>
    <div class="bar-right">
      <nav class="variant-nav">${VARIANTS.map(([f, l]) => `<a href="${f}"${f === here ? ' aria-current="page"' : ""}>${l}</a>`).join("")}</nav>
      <button type="button" id="theme">Light / Dark</button>
    </div>`
  document.body.prepend(bar)
  const foot = document.createElement("footer")
  foot.className = "site"
  foot.textContent = "D20 Adventures"
  document.body.append(foot)
  const root = document.documentElement
  if (localStorage.upTheme) root.dataset.theme = localStorage.upTheme
  document.getElementById("theme").onclick = () => {
    root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark"
    localStorage.upTheme = root.dataset.theme
  }
  window.render?.()
})
