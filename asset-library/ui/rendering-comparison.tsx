import metrics from "../comparisons/rendering/geometry.json"

const scenes = {
  Gates: "env=kordavos-south-gate&scene=welcome-to-kordavos/the-gates-of-kordavos",
  Inn: "env=dragonbone-inn&scene=welcome-to-kordavos/the-dragonbone-inn&look=current",
  Trail: "env=valkarr-forest-trail&scene=the-midnight-summons/broken-silence",
}
const views = [
  ["Gates", "city", "The gate and Harvest Square", "Gatehouse masonry"],
  ["Inn", "room", "Dragonbone Inn", "Common room"],
  ["Inn", "doorway", "Through the back doorway", "Door frame and light"],
  ["Inn", "staves", "Barrel by the bar", "Iron hoop and oak"],
  ["Trail", "face", "Thalbern on the forest trail", "Eyes and skin"],
] as const
const live = (place: keyof typeof scenes, shot: string, tier = "high") =>
  `?${scenes[place]}&view=stage&opt=after&tier=${tier}&shot=${shot}`

function GeometryComparison() {
  return (
    <section id="geometry" className="scroll-mt-20">
      <h2 className="mb-2 font-display text-2xl">Stage geometry and textures</h2>
      <p>Open a shot and press R to switch renderers at the same camera. H hides the controls and counters.</p>
      <nav className="my-4 flex flex-wrap gap-2">
        <a className="up-btn" href={live("Gates", "ramparts", "balanced")}>Distant cast</a>
        {views.map(([place, shot, title]) => <a className="up-btn" key={shot} href={live(place, shot)}>{title}</a>)}
      </nav>
      <p className="up-meta">Before → After · 1440 × 900 CSS pixels · 2× display · Motion off</p>
      <div className="up-table my-3 overflow-x-auto">
        <table className="w-full whitespace-nowrap text-right tabular-nums">
          <thead>
            <tr>{["Set", "Tier", "FPS", "Calls", "Triangles (k)", "Build (ms)", "Textures (MiB)"].map(h =>
              <th key={h} className="px-2 py-2">{h}</th>)}</tr>
          </thead>
          <tbody>
            {metrics.map(([place, tier, ...data]) => (
              <tr key={place + tier} className="border-t border-[var(--up-line)]">
                <th className="px-2 py-2">{place}</th>
                <td className="px-2">{tier}</td>
                {data.map((pair, i) => <td className="px-2" key={i}>{pair}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="up-meta">
        Mean across authored shots, one build per set and tier. Estimated texture storage includes render targets where measured.
        The live counter estimates material maps only. Splitting meshes adds calls in wide views.
        The compressed files use less GPU memory and take more bytes to download.
      </p>
      {views.map(([place, shot, title, detail]) => (
        <div key={shot} id={shot} className="mt-10 scroll-mt-20">
          <h3 className="font-display text-xl"><a href={live(place, shot)}>{title} · Open live ↗</a></h3>
          <Pair name={`geometry-${shot}`} title="High · Full frame" width={2160} height={1350} after="After" />
          <Pair name={`geometry-${shot}-detail`} title={`${detail} · 2×`} width={880} height={520} after="After" />
        </div>
      ))}
    </section>
  )
}

// Paired, lossless captures. Keep rejected shader variants out of the live renderer.
function Pair({ name, title, width, height, after }: { name: string; title: string; width: number; height: number; after: string }) {
  return (
    <figure className="my-6">
      <figcaption className="mb-2 font-semibold">{title}</figcaption>
      <div className="grid gap-3 sm:grid-cols-2">
        {["Before", after].map((label, i) => {
          const src = `/dev/assets/file/comparisons/rendering/${name}-${i ? "after" : "before"}.webp`
          return (
            <a key={label} href={src} className="block">
              <span className="up-meta mb-1">{label}</span>
              <img className="w-full rounded-sm" src={src} alt={`${title}, ${label}`} width={width} height={height} loading="lazy" />
            </a>
          )
        })}
      </div>
    </figure>
  )
}

const vfxPairs = [
  ["burst", "Fire burst", "Flame, smoke and flying embers at 280 ms", "?effect=burst&element=fire"],
  ["impact", "Physical impact", "Tumbling fragments, dust and sparks at 240 ms", "?effect=impact"],
  ["hearth", "Dragonbone Inn", "Rising embers, smoke and flame against the hearth stones", "?env=dragonbone-inn&view=stage&scene=empty&look=current&tier=high&shot=hearth&drs=off"],
  ["river", "Mordava River Pier", "Rain on the river, wet timber and the moored tug", "?env=mordava-river-pier&view=stage&scene=empty&tier=high&shot=river&drs=off"],
] as const

function VfxComparison() {
  return (
    <section id="vfx" className="mt-10 scroll-mt-20">
      <h2 className="mb-2 font-display text-2xl">Stage effects and weather</h2>
      <p>Open a view and press F to compare from the same camera. In the Effects Room, F also replays the cast. Watch the waterline to see the tug move.</p>
      <nav className="my-4 flex flex-wrap gap-2">
        {vfxPairs.map(([name, title, , href]) => <a className="up-btn" key={name} href={href}>{title}</a>)}
        <a className="up-btn" href="?effect=beam&element=lightning">Lightning beam</a>
        <a className="up-btn" href="?effect=slash">Melee slash</a>
      </nav>
      <p className="up-meta">High · 1280 × 720 · Lossless WebP · Each pair shares a camera and animation time.</p>
      {vfxPairs.map(([name, title, detail, href]) => (
        <div key={name} className="mt-8">
          <h3 className="font-display text-xl"><a href={href}>{title} · Open live ↗</a></h3>
          <Pair name={`vfx-${name}`} title={detail} width={1280} height={720} after="After" />
        </div>
      ))}
    </section>
  )
}

export function RenderingComparison() {
  return (
    <div className="up-desk pb-16">
      <header className="up-desk-head">
        <div>
          <a className="up-label" href="?tab=environments">← Asset Library</a>
          <h1>Before &amp; after</h1>
          <p className="up-meta">Apple M3 · 8 GB · Open any image at full size.</p>
        </div>
        <nav>
          <a className="up-btn" href="#geometry">Geometry</a>
          <a className="up-btn" href="#vfx">VFX</a>
          <a className="up-btn" href="#pier">River pier</a>
          <a className="up-btn" href="#strongbox">Strongbox</a>
        </nav>
      </header>
      <GeometryComparison />
      <VfxComparison />
      <section id="pier" className="scroll-mt-20">
        <h2 className="mb-2 font-display text-2xl">Mordava River Pier</h2>
        <p>The Transaction, High at 1280 × 720. Both trials used six samples and a fixed screen pattern. We kept the original shaders.</p>
        <Pair name="river" title="Mist over the river" width={1280} height={720} after="Trial · static IGN" />
        <Pair name="river-detail" title="Far bank · 2×" width={680} height={300} after="Trial · static IGN" />
        <p>The far bank picked up grain as the camera moved. The median stayed at 40 frames per second.</p>
        <Pair name="boots" title="Foot contact on the gangway" width={1280} height={720} after="Trial · jittered contacts" />
        <Pair name="boots-detail" title="Soles and boards · 2×" width={600} height={320} after="Trial · jittered contacts" />
        <p>The jitter shifted specks on the boards without sharpening the shadows. The median went from 43.2 to 43.4 frames per second.</p>
        <p className="mt-3">Pointer picks took 23.1 ms on average before and 0.39 ms after. All 4,500 picks finished within 1.8 ms after the change.</p>
      </section>
      <section id="strongbox" className="mt-10 scroll-mt-20">
        <h2 className="mb-2 font-display text-2xl">Covert Cargo Strongbox</h2>
        <p>Blender 5.3 on CPU. OpenImageDenoise cleans the studio floor and the lid highlights. The lid looks a little softer. The game uses the original bake settings.</p>
        <Pair name="hero" title="Three-quarter view" width={512} height={512} after="After · denoised preview" />
        <p>The build took 57.75 s before and 60.11 s after. Peak Blender memory rose from 573 to 806 MiB.</p>
        <Pair name="studio" title="Studio sheet · 24 samples" width={1544} height={512} after="After · denoised preview" />
        <Pair name="wear" title="Wear library · 20 samples" width={1080} height={400} after="After · denoised preview" />
        <Pair name="ao" title="Ambient occlusion · ORM red channel" width={1024} height={1024} after="Trial · AO denoising" />
        <p>The first two bakes differed by 26 texels. Repeating the bake with denoising off matched the trial exactly. We left it off for every map.</p>
      </section>
    </div>
  )
}
