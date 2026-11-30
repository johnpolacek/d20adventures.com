"use client"

import { Box, Coins, Flag, Pin, Search, Shield, Sparkles, Users } from "lucide-react"
import * as React from "react"
import { Input } from "@d20/ui/input"
import NativeImage from "@d20/ui/native-image"
import { Studio3DModal, StudioFigure3DViewer } from "./studio-3d-viewers"
import type { PinNoteTarget, StudioAdventureModel } from "./types"

type SubTab = "cast" | "world" | "economy"
type ActiveFigure3D = { name: string; figureId: string; modelUrl: string }

export function CastWorldView({
  model,
  onInspectEncounter,
  onPinNote,
}: {
  model: StudioAdventureModel
  onInspectEncounter: (id: string) => void
  onPinNote: (target: PinNoteTarget) => void
}) {
  const [subTab, setSubTab] = React.useState<SubTab>("cast")
  const [query, setQuery] = React.useState("")
  const [onlyMissing3d, setOnlyMissing3d] = React.useState(false)
  const [activeFigure, setActiveFigure] = React.useState<ActiveFigure3D | null>(null)

  const filteredCast = React.useMemo(() => {
    const q = query.trim().toLowerCase()
    return model.cast.filter((c) => {
      if (onlyMissing3d && c.figureId && c.figureExists) return false
      if (!q) return true
      return (
        c.name.toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q) ||
        (c.archetype ?? "").toLowerCase().includes(q) ||
        (c.race ?? "").toLowerCase().includes(q)
      )
    })
  }, [model.cast, query, onlyMissing3d])

  const with3dCount = model.cast.filter((c) => c.figureId && c.figureExists).length
  const withPortraitCount = model.cast.filter((c) => Boolean(c.portraitUrl)).length

  return (
    <div className="flex h-full min-h-0 flex-col bg-(--up-raise)">
      {/* Sub-tab bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-(--up-line) bg-(--up-bg) px-5 py-2.5">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSubTab("cast")}
            className={`up-pill cursor-pointer ${subTab === "cast" ? "is-accent" : ""}`}
          >
            <Users className="size-3.5" />
            Cast Matrix ({model.cast.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab("world")}
            className={`up-pill cursor-pointer ${subTab === "world" ? "is-accent" : ""}`}
          >
            <Flag className="size-3.5" />
            World State & Milestones
          </button>
          <button
            type="button"
            onClick={() => setSubTab("economy")}
            className={`up-pill cursor-pointer ${subTab === "economy" ? "is-accent" : ""}`}
          >
            <Coins className="size-3.5" />
            Loot & Merchants ({model.worldState.lootEntries.length})
          </button>
        </div>

        {subTab === "cast" && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="up-tag">{with3dCount}/{model.cast.length} 3D figures</span>
            <span className="up-tag">{withPortraitCount}/{model.cast.length} portraits</span>
            <button
              type="button"
              onClick={() => setOnlyMissing3d((v) => !v)}
              className={`up-pill cursor-pointer ${onlyMissing3d ? "is-accent" : ""}`}
            >
              Missing 3D only
            </button>
            <div className="relative w-52">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-(--up-muted)" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter cast..."
                plain
                className="up-field !h-8 !pl-8 !text-xs"
              />
            </div>
          </div>
        )}
      </div>

      {/* Content */}
      <div className="min-h-0 flex-1 overflow-y-auto p-5">
        {subTab === "cast" && (
          <div className="mx-auto grid max-w-6xl gap-3 md:grid-cols-2">
            {filteredCast.map((member) => (
              <div key={member.id} className="rounded-md border border-(--up-line) bg-(--up-bg) p-4">
                <div className="flex items-start gap-3">
                  <div className="flex shrink-0 items-start gap-1.5">
                    {member.portraitUrl ? (
                      <div className="relative size-14 shrink-0 overflow-hidden rounded border border-(--up-line) bg-(--up-raise)" title="2D Portrait">
                        <NativeImage src={member.portraitUrl} alt={member.name} fill className="object-cover" />
                      </div>
                    ) : (
                      <div className="grid size-14 shrink-0 place-items-center rounded border border-(--up-line) bg-(--up-raise) font-serif text-base font-semibold text-(--up-muted)">
                        {member.name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    {member.figureThumbUrl && member.figureId && member.figureModelUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setActiveFigure({
                            name: member.name,
                            figureId: member.figureId!,
                            modelUrl: member.figureModelUrl!,
                          })
                        }
                        title={`Inspect 3D figure (${member.figureId})`}
                        className="group relative size-14 shrink-0 cursor-pointer overflow-hidden rounded border border-(--up-line) bg-[#14110d] hover:border-(--up-accent)"
                      >
                        <NativeImage src={member.figureThumbUrl} alt={`${member.name} 3D`} fill className="object-cover transition-transform group-hover:scale-105" />
                        <span className="absolute bottom-0.5 right-0.5 rounded bg-black/75 px-1 font-mono text-[9px] font-semibold text-[#f2c97a]">
                          3D
                        </span>
                      </button>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="truncate font-serif text-lg font-semibold text-(--up-strong)">{member.name}</h3>
                        <div className="font-mono text-[11px] text-(--up-faint)">
                          {member.id}
                          {member.race || member.archetype ? ` · ${[member.race, member.archetype].filter(Boolean).join(" ")}` : ""}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        {member.figureId && member.figureModelUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              setActiveFigure({
                                name: member.name,
                                figureId: member.figureId!,
                                modelUrl: member.figureModelUrl!,
                              })
                            }
                            className="up-btn is-xs"
                            title="Inspect 3D figure"
                          >
                            <Box className="size-3.5" />
                            3D
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            onPinNote({
                              targetType: "npc",
                              targetId: member.id,
                              targetLabel: member.name,
                              sourcePath: member.profilePath ?? member.sheetPath,
                            })
                          }
                          className="up-btn is-xs"
                          title="Pin note to NPC"
                        >
                          <Pin className="size-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {member.figureId ? (
                        <span className={`up-tag ${member.figureExists ? "!text-emerald-700" : "!text-red-700"}`}>
                          3D: {member.figureId}
                        </span>
                      ) : (
                        <span className="up-tag opacity-70">Card only</span>
                      )}
                      {member.ac != null && <span className="up-tag">AC {member.ac}</span>}
                      {member.hp != null && <span className="up-tag">HP {member.hp}</span>}
                      {member.cr && <span className="up-tag">CR {member.cr}</span>}
                      {member.hasSpeakWithAnimals && <span className="up-tag !text-emerald-700">Speak w/ Animals</span>}
                      {member.hasSpeakWithDead && <span className="up-tag !text-purple-700">Speak w/ Dead</span>}
                    </div>
                  </div>
                </div>

                {member.summary && (
                  <p className="mt-2.5 line-clamp-2 text-xs leading-5 text-(--up-muted)">{member.summary}</p>
                )}

                <div className="mt-3 border-t border-(--up-line) pt-2.5">
                  <div className="mb-1.5 font-sans text-[10px] font-semibold uppercase tracking-[0.08em] text-(--up-faint)">
                    Appearances ({member.appearances.length})
                  </div>
                  {member.appearances.length === 0 ? (
                    <span className="text-xs text-(--up-faint)">Unreferenced in encounters</span>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {member.appearances.map((app) => (
                        <button
                          key={`${app.encounterId}-${app.side}`}
                          type="button"
                          onClick={() => onInspectEncounter(app.encounterId)}
                          className="up-pill cursor-pointer hover:border-(--up-accent)"
                        >
                          {app.encounterTitle} · <span className="opacity-70">{app.side}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {subTab === "world" && (
          <div className="mx-auto max-w-5xl space-y-5">
            {/* Premade Heroes */}
            <div className="rounded-md border border-(--up-line) bg-(--up-bg) p-5">
              <h3 className="mb-3 flex items-center gap-1.5 font-sans text-2xs font-semibold uppercase tracking-[0.08em] text-(--up-muted)">
                <Shield className="size-3.5" />
                Premade Party ({model.worldState.premadeCharacters.length})
              </h3>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {model.worldState.premadeCharacters.map((hero) => (
                  <div key={hero.id} className="flex items-center gap-2.5 rounded border border-(--up-line) bg-(--up-raise) p-3">
                    {hero.portraitUrl ? (
                      <div className="relative size-12 shrink-0 overflow-hidden rounded border border-(--up-line)">
                        <NativeImage src={hero.portraitUrl} alt={hero.name} fill className="object-cover" />
                      </div>
                    ) : (
                      <div className="grid size-12 shrink-0 place-items-center rounded border border-(--up-line) font-serif font-semibold text-(--up-muted)">
                        {hero.name.slice(0, 2)}
                      </div>
                    )}
                    {hero.figureThumbUrl && hero.figureId && hero.figureModelUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setActiveFigure({
                            name: hero.name,
                            figureId: hero.figureId!,
                            modelUrl: hero.figureModelUrl!,
                          })
                        }
                        title={`Inspect 3D figure (${hero.figureId})`}
                        className="relative size-12 shrink-0 cursor-pointer overflow-hidden rounded border border-(--up-line) bg-[#14110d] hover:border-(--up-accent)"
                      >
                        <NativeImage src={hero.figureThumbUrl} alt={`${hero.name} 3D`} fill className="object-cover" />
                        <span className="absolute bottom-0.5 right-0.5 rounded bg-black/75 px-1 font-mono text-[8px] font-semibold text-[#f2c97a]">
                          3D
                        </span>
                      </button>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-serif text-base font-semibold text-(--up-strong)">{hero.name}</div>
                      <div className="text-xs text-(--up-muted)">
                        {[hero.race, hero.archetype, hero.level ? `Lvl ${hero.level}` : null].filter(Boolean).join(" · ")}
                      </div>
                      <div className="mt-1 flex items-center gap-1.5">
                        {hero.figureId && hero.figureModelUrl ? (
                          <button
                            type="button"
                            onClick={() =>
                              setActiveFigure({
                                name: hero.name,
                                figureId: hero.figureId!,
                                modelUrl: hero.figureModelUrl!,
                              })
                            }
                            className="up-tag cursor-pointer hover:border-(--up-accent) hover:text-(--up-accent)"
                          >
                            3D: {hero.figureId}
                          </button>
                        ) : hero.figureId ? (
                          <span className="up-tag">3D: {hero.figureId}</span>
                        ) : (
                          <span className="up-tag opacity-70">No 3D figure</span>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Endings & Milestones */}
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-md border border-(--up-line) bg-(--up-bg) p-5">
                <h3 className="mb-3 font-sans text-2xs font-semibold uppercase tracking-[0.08em] text-(--up-muted)">
                  Endings ({model.worldState.endings.length})
                </h3>
                <div className="space-y-2">
                  {model.worldState.endings.map((end) => (
                    <button
                      key={end.encounterId}
                      type="button"
                      onClick={() => onInspectEncounter(end.encounterId)}
                      className="flex w-full items-center justify-between rounded border border-(--up-line) bg-(--up-raise) px-3 py-2 text-left hover:border-(--up-accent)"
                    >
                      <span className="font-serif text-base font-semibold text-(--up-strong)">{end.title}</span>
                      <span className="font-mono text-[11px] text-(--up-faint)">{end.encounterId}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-md border border-(--up-line) bg-(--up-bg) p-5">
                <h3 className="mb-3 font-sans text-2xs font-semibold uppercase tracking-[0.08em] text-(--up-muted)">
                  Level-Ups, Rests & Revives ({model.worldState.milestones.length})
                </h3>
                {model.worldState.milestones.length === 0 ? (
                  <div className="text-xs text-(--up-faint)">No milestones authored on encounters.</div>
                ) : (
                  <div className="space-y-2">
                    {model.worldState.milestones.map((m) => (
                      <button
                        key={m.encounterId}
                        type="button"
                        onClick={() => onInspectEncounter(m.encounterId)}
                        className="flex w-full items-center justify-between gap-2 rounded border border-(--up-line) bg-(--up-raise) px-3 py-2 text-left hover:border-(--up-accent)"
                      >
                        <span className="font-serif text-sm font-semibold text-(--up-strong)">{m.title}</span>
                        <div className="flex gap-1">
                          {m.level && <span className="up-pill is-accent">Level {m.level}</span>}
                          {m.rest && <span className="up-tag">{m.rest} rest</span>}
                          {m.revive && <span className="up-tag">revive</span>}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Declared World Flags & Factions */}
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-md border border-(--up-line) bg-(--up-bg) p-5">
                <h3 className="mb-2 flex items-center gap-1.5 font-sans text-2xs font-semibold uppercase tracking-[0.08em] text-(--up-muted)">
                  <Sparkles className="size-3.5" />
                  Declared World Flags ({model.worldState.declaredFlags.length})
                </h3>
                {model.worldState.declaredFlags.length === 0 ? (
                  <p className="text-xs leading-5 text-(--up-muted)">
                    No <code>worldFlags</code> declared in <code>adventure.md</code> yet. Once declared (see{" "}
                    <code>plans/world-state.md</code>), every flag’s writers and readers appear here.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {model.worldState.declaredFlags.map((flag) => (
                      <div key={flag.id} className="rounded border border-(--up-line) bg-(--up-raise) p-2.5 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-semibold text-(--up-strong)">{flag.id}</span>
                          <span className="up-tag">{flag.type}</span>
                        </div>
                        {flag.carryToNext && <div className="mt-1 text-[10px] text-(--up-accent)">Carries to next adventure</div>}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-md border border-(--up-line) bg-(--up-bg) p-5">
                <h3 className="mb-2 font-sans text-2xs font-semibold uppercase tracking-[0.08em] text-(--up-muted)">
                  Declared Factions ({model.worldState.declaredFactions.length})
                </h3>
                {model.worldState.declaredFactions.length === 0 ? (
                  <p className="text-xs leading-5 text-(--up-muted)">
                    No <code>factions</code> declared in <code>adventure.md</code> yet.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {model.worldState.declaredFactions.map((fac) => (
                      <span key={fac.id} className="up-pill">
                        {fac.name} <span className="font-mono text-[10px] opacity-65">({fac.id})</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {subTab === "economy" && (
          <div className="mx-auto max-w-5xl space-y-5">
            <div className="rounded-md border border-(--up-line) bg-(--up-bg) p-5">
              <h3 className="mb-3 font-sans text-2xs font-semibold uppercase tracking-[0.08em] text-(--up-muted)">
                Authored Loot Across Encounters ({model.worldState.lootEntries.length})
              </h3>
              {model.worldState.lootEntries.length === 0 ? (
                <div className="text-xs text-(--up-faint)">No loot entries authored in encounter frontmatter.</div>
              ) : (
                <div className="divide-y divide-(--up-line)">
                  {model.worldState.lootEntries.map((entry, idx) => (
                    <div key={`${entry.encounterId}-${idx}`} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                      <div>
                        <span className="font-serif font-semibold text-(--up-strong)">{entry.item}</span>
                        <span className="ml-2 text-xs text-(--up-muted)">
                          on {entry.when}
                          {entry.to ? ` → ${entry.to}` : ""}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onInspectEncounter(entry.encounterId)}
                        className="up-pill cursor-pointer hover:border-(--up-accent)"
                      >
                        {entry.encounterTitle}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-md border border-(--up-line) bg-(--up-bg) p-5">
              <h3 className="mb-3 font-sans text-2xs font-semibold uppercase tracking-[0.08em] text-(--up-muted)">
                Authored Merchants ({model.worldState.merchants.length})
              </h3>
              {model.worldState.merchants.length === 0 ? (
                <p className="text-xs leading-5 text-(--up-muted)">
                  No structured <code>merchants</code> blocks authored yet (see <code>plans/inventory-and-merchants.md</code>).
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {model.worldState.merchants.map((m) => (
                    <div key={`${m.encounterId}-${m.id}`} className="rounded border border-(--up-line) bg-(--up-raise) p-3">
                      <div className="font-serif text-base font-semibold text-(--up-strong)">{m.name}</div>
                      <div className="mt-1 text-xs text-(--up-muted)">
                        {m.stockCount} stock item{m.stockCount === 1 ? "" : "s"} ·{" "}
                        <button
                          type="button"
                          onClick={() => onInspectEncounter(m.encounterId)}
                          className="text-(--up-accent) hover:underline"
                        >
                          {m.encounterTitle}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {activeFigure && (
        <Studio3DModal
          title={activeFigure.name}
          subtitle={`3D Figure · ${activeFigure.figureId}`}
          onClose={() => setActiveFigure(null)}
        >
          <StudioFigure3DViewer
            figureId={activeFigure.figureId}
            name={activeFigure.name}
            modelUrl={activeFigure.modelUrl}
            settingId={model.meta.settingId}
          />
        </Studio3DModal>
      )}
    </div>
  )
}
