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
          <a className="up-btn" href="#pier">River pier</a>
          <a className="up-btn" href="#strongbox">Strongbox</a>
        </nav>
      </header>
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
