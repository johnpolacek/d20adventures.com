"use client"

import { frameBox } from "@d20/gm-core/citymap"
import { CityMapView } from "@d20/ui/stage/city-map"
import { Box, Layers, MapPin, Maximize2, Pin, Search } from "@d20/ui/pen-icons"
import * as React from "react"
import { Input } from "@d20/ui/input"
import NativeImage from "@d20/ui/native-image"
import { Studio3DModal, StudioScene3DViewer } from "./studio-3d-viewers"
import type { PinNoteTarget, StudioAdventureModel, StudioLocationRecord } from "./types"

export function LocationsMapView({
  model,
  onInspectEncounter,
  onPinNote,
}: {
  model: StudioAdventureModel
  onInspectEncounter: (id: string) => void
  onPinNote: (target: PinNoteTarget) => void
}) {
  const [query, setQuery] = React.useState("")
  const [below, setBelow] = React.useState(false)
  const [selectedLandmarkId, setSelectedLandmarkId] = React.useState<string | null>(null)
  const [active3dLocation, setActive3dLocation] = React.useState<StudioLocationRecord | null>(null)
  const [mapModalOpen, setMapModalOpen] = React.useState(false)

  const filteredLocations = React.useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return model.locations
    return model.locations.filter(
      (loc) =>
        loc.title.toLowerCase().includes(q) ||
        (loc.setId ?? "").toLowerCase().includes(q) ||
        (loc.landmarkId ?? "").toLowerCase().includes(q) ||
        loc.encounterIds.some((id) => (loc.encounterTitles[id] ?? id).toLowerCase().includes(q))
    )
  }, [model.locations, query])

  const cityMap = model.map?.cityMap
  const encountersByLandmark = model.map?.encountersByLandmark ?? {}
  const hasBelowLandmarks = Boolean(cityMap?.landmarks.some((l) => l.below))
  const allTrailIds = React.useMemo(() => (cityMap ? cityMap.landmarks.map((l) => l.id) : []), [cityMap])

  const playedCount = model.locations.filter((l) => l.lookStatus === "play").length
  const blockoutCount = model.locations.filter((l) => l.lookStatus === "blockout").length

  return (
    <div className="grid h-full min-h-0 grid-cols-1 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      {/* Left: Painted City/Region Map */}
      <section className="flex min-h-0 flex-col border-b border-(--up-line) bg-(--up-bg) lg:border-r lg:border-b-0">
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-(--up-line) bg-(--up-raise) px-4 py-2.5">
          <div className="flex items-center gap-2">
            <MapPin className="size-4 text-(--up-accent)" />
            <span className="font-serif text-base font-semibold text-(--up-strong)">
              {cityMap ? cityMap.name : "Adventure Map"}
            </span>
            {cityMap && <span className="up-tag">{cityMap.landmarks.length} landmarks</span>}
          </div>
          {hasBelowLandmarks && (
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => setBelow(false)}
                className={`up-pill cursor-pointer ${!below ? "is-accent" : ""}`}
              >
                Surface
              </button>
              <button
                type="button"
                onClick={() => setBelow(true)}
                className={`up-pill cursor-pointer ${below ? "is-accent" : ""}`}
              >
                Below / Tunnels
              </button>
            </div>
          )}
        </div>

        {cityMap ? (
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4 space-y-4">
            <button
              type="button"
              onClick={() => setMapModalOpen(true)}
              className="group relative aspect-[16/10] w-full cursor-pointer overflow-hidden rounded-md border border-(--up-line) bg-[#d9cfb8] text-left"
              title="Click to view full map"
            >
              <CityMapView
                map={cityMap}
                trail={allTrailIds}
                box={frameBox(cityMap)}
                fill
                names
                below={below}
              />
              <span className="pointer-events-none absolute bottom-2 right-2 inline-flex h-7 items-center gap-1 rounded border border-white/25 bg-black/70 px-2.5 font-sans text-[11px] font-semibold text-[#f0e6cf] backdrop-blur-xs transition-colors group-hover:border-[#f2c97a]/80 group-hover:text-[#f2c97a]">
                <Maximize2 className="size-3.5" />
                View Full Map
              </span>
            </button>

            {cityMap.summary && (
              <p className="text-xs leading-5 text-(--up-muted)">{cityMap.summary}</p>
            )}

            <div>
              <div className="mb-2 font-sans text-2xs font-semibold uppercase tracking-[0.08em] text-(--up-muted)">
                Mapped Landmarks & Encounters
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {cityMap.landmarks
                  .filter((l) => (below ? Boolean(l.below) : !l.below))
                  .map((landmark) => {
                    const encs = encountersByLandmark[landmark.id] ?? []
                    const active = selectedLandmarkId === landmark.id
                    return (
                      <div
                        key={landmark.id}
                        onClick={() => setSelectedLandmarkId(active ? null : landmark.id)}
                        className={`cursor-pointer rounded border p-2.5 transition-colors ${
                          active
                            ? "border-(--up-accent) bg-(--up-accent)/10"
                            : "border-(--up-line) bg-(--up-raise) hover:border-(--up-accent)/60"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-serif text-sm font-semibold text-(--up-strong)">{landmark.name}</span>
                          <span className="up-tag">{landmark.kind}</span>
                        </div>
                        {landmark.hidden && (
                          <div className="mt-1 text-[10px] font-semibold uppercase tracking-[0.06em] text-amber-700">
                            Hidden until discovered
                          </div>
                        )}
                        {encs.length > 0 ? (
                          <div className="mt-2 flex flex-wrap gap-1">
                            {encs.map((e) => (
                              <button
                                key={e.id}
                                type="button"
                                onClick={(ev) => {
                                  ev.stopPropagation()
                                  onInspectEncounter(e.id)
                                }}
                                className="up-pill cursor-pointer hover:border-(--up-accent)"
                              >
                                {e.title}
                              </button>
                            ))}
                          </div>
                        ) : (
                          <div className="mt-1.5 text-[11px] text-(--up-faint)">No encounters pinned directly here.</div>
                        )}
                      </div>
                    )
                  })}
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-1 items-center justify-center p-8 text-center text-sm text-(--up-muted)">
            No city or regional map is linked to this adventure yet.
            <br />
            Add encounter <code>landmark</code> fields or a v2 <code>map.json</code> to view pins here.
          </div>
        )}
      </section>

      {/* Right: Locations & Sets Registry */}
      <section className="flex min-h-0 flex-col bg-(--up-raise)">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-(--up-line) bg-(--up-bg) px-4 py-2.5">
          <div className="flex items-center gap-2">
            <Layers className="size-4 text-(--up-accent)" />
            <span className="font-serif text-base font-semibold text-(--up-strong)">
              Locations & Sets ({model.locations.length})
            </span>
            <span className="up-tag">{playedCount} played look</span>
            <span className="up-tag">{blockoutCount} blockout</span>
          </div>
          <div className="relative w-52">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-(--up-muted)" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search sets or places..."
              plain
              className="up-field !h-8 !pl-8 !text-xs"
            />
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
          {filteredLocations.map((loc) => (
            <div key={loc.id} className="overflow-hidden rounded-md border border-(--up-line) bg-(--up-bg)">
              {loc.imageUrl && (
                <div className="relative aspect-[21/8] w-full overflow-hidden border-b border-(--up-line) bg-[#14110d]">
                  <NativeImage src={loc.imageUrl} alt={loc.title} fill className="object-cover" />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                  <div className="absolute bottom-2 left-3 right-3 flex items-end justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate font-serif text-lg font-semibold text-white drop-shadow-xs">{loc.title}</h3>
                      {loc.setId && <div className="truncate font-mono text-[10px] text-white/75">{loc.setId}</div>}
                    </div>
                    {loc.setId && (
                      <button
                        type="button"
                        onClick={() => setActive3dLocation(loc)}
                        className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded border border-[#f2c97a]/70 bg-black/70 px-2.5 font-sans text-[11px] font-semibold text-[#f2c97a] backdrop-blur-xs hover:bg-black/90"
                      >
                        <Box className="size-3.5" />
                        View 3D
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`up-tag ${
                          loc.lookStatus === "play"
                            ? "!text-emerald-700"
                            : loc.lookStatus === "blockout"
                              ? "!text-amber-700"
                              : "!text-red-700"
                        }`}
                      >
                        look: {loc.lookStatus}
                      </span>
                      <span className="up-tag">{loc.source}</span>
                      {loc.hasSetPlan && (
                        <span className="up-tag">
                          {loc.placeCount} places · {loc.doorCount} doors
                        </span>
                      )}
                    </div>
                    {!loc.imageUrl && (
                      <>
                        <h3 className="mt-1.5 font-serif text-lg font-semibold text-(--up-strong)">{loc.title}</h3>
                        {loc.setId && <div className="font-mono text-[11px] text-(--up-faint)">set: {loc.setId}</div>}
                      </>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {!loc.imageUrl && loc.setId && (
                      <button
                        type="button"
                        onClick={() => setActive3dLocation(loc)}
                        className="up-btn is-xs"
                        title="Open interactive 3D stage"
                      >
                        <Box className="size-3.5" />
                        3D
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        onPinNote({
                          targetType: "location",
                          targetId: loc.id,
                          targetLabel: loc.title,
                        })
                      }
                      className="up-btn is-xs"
                      title="Pin note to this location"
                    >
                      <Pin className="size-3.5" />
                    </button>
                  </div>
                </div>

                <div className="mt-3">
                  <div className="mb-1.5 font-sans text-[10px] font-semibold uppercase tracking-[0.08em] text-(--up-muted)">
                    Encounters at this Location ({loc.encounterIds.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {loc.encounterIds.map((encId) => (
                      <button
                        key={encId}
                        type="button"
                        onClick={() => onInspectEncounter(encId)}
                        className="up-pill cursor-pointer hover:border-(--up-accent)"
                      >
                        {loc.encounterTitles[encId] ?? encId}
                      </button>
                    ))}
                  </div>
                </div>

                {loc.places.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1 border-t border-(--up-line) pt-2">
                    {loc.places.slice(0, 10).map((p) => (
                      <span key={p.id} className="font-mono text-[10px] text-(--up-faint)">
                        #{p.id}
                      </span>
                    ))}
                    {loc.places.length > 10 && (
                      <span className="font-mono text-[10px] text-(--up-faint)">+{loc.places.length - 10} more</span>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {active3dLocation?.setId && (
        <Studio3DModal
          title={active3dLocation.title}
          subtitle={`3D Location · ${active3dLocation.setId}`}
          onClose={() => setActive3dLocation(null)}
        >
          <StudioScene3DViewer
            setId={active3dLocation.setId}
            stagingKey={active3dLocation.defaultStagingKey ?? null}
            figures={model.stageFigures}
            title={active3dLocation.title}
            devStageUrl={active3dLocation.devStageUrl}
            className="h-[480px]"
          />
        </Studio3DModal>
      )}

      {mapModalOpen && cityMap && (
        <Studio3DModal
          title={cityMap.name}
          subtitle={`${cityMap.landmarks.length} landmarks${below ? " · Below / Tunnels" : ""}`}
          onClose={() => setMapModalOpen(false)}
        >
          <div
            className="mx-auto max-h-[75vh] w-full overflow-hidden rounded-md border border-(--up-line) bg-[#d9cfb8]"
            style={{ aspectRatio: `${cityMap.frame.width} / ${cityMap.frame.height}` }}
          >
            <CityMapView
              map={cityMap}
              trail={allTrailIds}
              box={frameBox(cityMap)}
              fill
              names
              below={below}
            />
          </div>
        </Studio3DModal>
      )}
    </div>
  )
}
