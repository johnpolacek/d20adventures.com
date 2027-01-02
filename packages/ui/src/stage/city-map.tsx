"use client"

// The city map: the whole city and the land round it, a district up close, or a small view of where the party is.
// Drawn from the setting's map file, showing only the places the party has reached, joined by the trail between them.

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react"
import { type Box, boxAround, type CityMap, centroid, districtBox, frameBox, type MapShape, type Point, placeAt, placeName, trailPoints } from "@d20/gm-core/citymap"
import { Button } from "../button"
import { Presence, Swap } from "../presence"
import { prefersReducedMotion } from "../motion"
import { cn, entrance, type MotionProps } from "../utils"
import { PanelClose, useOutsideDismiss } from "./frame"
import { eyebrow, Pill, panel } from "./hud"

// Labels in the body serif. A CSS variable works only through style, not the font-family attribute.
const SERIF = "var(--font-serif), Georgia, serif"
const INK = "#2b1a10"
// The pale edge round every label, so it reads over the painting.
const HALO = "#f4ead2"
const TRAIL = "#b8862e"
// Where the party is: a desaturated indigo, a colour the map's painting never uses.
const HERE = "#4e5479"
const HERE_SHADE = "#2f3350"
const BELOW = "#6d3fa0"
const GROUND = { low: "#d9cfb8", middle: "#cfc3a6", high: "#c2b28e" }

// Map units per screen pixel below which the view counts as up close: every place is named and districts show their own painting.
const CLOSE = 1.2

const points = (p: Point[] = []) => p.map((q) => q.join(",")).join(" ")

// The map in a box of map units. Text and lines keep their size on screen whatever the zoom. Zoomed out, only where
// the party is now is named, except on a map of open country, which has few places. Without `names`, only districts
// and forests are.
export function CityMapView({
  map,
  trail,
  box,
  fill,
  onDistrict,
  className,
  names = true,
  below = false,
}: {
  map: CityMap
  trail: string[]
  box: Box
  fill?: boolean
  onDistrict?: (id: string) => void
  className?: string
  names?: boolean
  // The tunnels under the city, on their own, in place of the streets.
  below?: boolean
}) {
  const ref = useRef<SVGSVGElement>(null)
  const shown = useTween(box)
  const [size, setSize] = useState({ width: 300, height: 300 })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => setSize({ width: el.clientWidth || 300, height: el.clientHeight || 300 })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  // Map units per screen pixel. A sliced box fills the view and a met one fits inside it.
  const across = shown[2] / size.width
  const down = shown[3] / size.height
  const u = fill ? Math.min(across, down) : Math.max(across, down)
  const here = trail[trail.length - 1]
  const visited = new Set(trail)
  const landmarks = map.landmarks.filter((l) => (visited.has(l.id) || l.known) && (!below || l.below))
  const byId = Object.fromEntries(map.landmarks.map((l) => [l.id, l]))
  const tunnels = map.tunnels.flatMap((t) =>
    t.path
      .slice(1)
      .map((id, i) => [t.path[i], id])
      .filter(([a, b]) => visited.has(a) && visited.has(b))
  )
  const steps = trailPoints(map, trail, below)
  const herePoint = placeAt(map, here)
  const clip = useId()
  const art = map.art
  const painted = Boolean(art?.outer)
  const shape = (s: MapShape, fillColor: string) => <polygon key={s.id} points={points(s.polygon)} fill={fillColor} />
  return (
    <svg
      ref={ref}
      viewBox={shown.join(" ")}
      preserveAspectRatio={fill ? "xMidYMid slice" : "xMidYMid meet"}
      className={cn("block h-full w-full", className)}
      role="img"
      aria-label={`Map of ${map.name}`}
    >
      <defs>
        <pattern id="city-map-trees" width={22 * u} height={20 * u} patternUnits="userSpaceOnUse">
          <circle cx={6 * u} cy={6 * u} r={5 * u} fill="#6f8f55" />
          <circle cx={17 * u} cy={15 * u} r={5 * u} fill="#64844b" />
        </pattern>
      </defs>
      <rect x={map.frame.x - 2000} y={map.frame.y - 2000} width={map.frame.width + 4000} height={map.frame.height + 4000} fill="#e3dcc2" />
      {below && (
        <>
          <rect x={map.frame.x - 2000} y={map.frame.y - 2000} width={map.frame.width + 4000} height={map.frame.height + 4000} fill="#24201c" />
          {art?.underground && (
            <image href={art.underground.src} x={art.underground.box[0]} y={art.underground.box[1]} width={art.underground.box[2]} height={art.underground.box[3]} preserveAspectRatio="none" />
          )}
        </>
      )}
      {!below && art?.outer && <image href={art.outer.src} x={art.outer.box[0]} y={art.outer.box[1]} width={art.outer.box[2]} height={art.outer.box[3]} preserveAspectRatio="none" />}
      {/* Up close, each district's own painting, cut to its outline. */}
      {art &&
        map.districts.map((d) => {
          const a = art.districts[d.id]
          return (
            <Presence key={d.id} show={!below && u < CLOSE && Boolean(a)} motion="fade" initial={false} asChild>
              {a && (
                <g>
                  <clipPath id={`${clip}-${d.id}`}>
                    <polygon points={points(d.artClip ?? d.polygon)} />
                  </clipPath>
                  <image href={a.src} x={a.box[0]} y={a.box[1]} width={a.box[2]} height={a.box[3]} preserveAspectRatio="none" clipPath={`url(#${clip}-${d.id})`} />
                </g>
              )}
            </Presence>
          )
        })}
      {!below && !painted && (
        <>
          {map.forests.map((f) => (
            <g key={f.id}>
              {shape(f, "#86a56a")}
              <polygon points={points(f.polygon)} fill="url(#city-map-trees)" opacity={0.7} />
            </g>
          ))}
          {map.water.map((w) => shape(w, "#8fb3c4"))}
          {map.districts.map((d) => (
            <polygon
              key={d.id}
              points={points(d.polygon)}
              fill={GROUND[d.elevation]}
              stroke="#a89470"
              strokeWidth={1.2 * u}
              className={cn(onDistrict && "cursor-pointer transition-[filter] hover:brightness-105")}
              onClick={onDistrict && (() => onDistrict(d.id))}
            />
          ))}
          {map.rivers.map((r) => (
            <polyline key={r.id} points={points(r.path)} fill="none" stroke="#8fb3c4" strokeWidth={r.width} strokeLinecap="round" strokeLinejoin="round" />
          ))}
          {map.walls.map((w) => (
            <polyline key={w.id} points={points(w.path)} fill="none" stroke="#5b4a35" strokeWidth={Math.max(4, 3 * u)} strokeLinejoin="round" />
          ))}
          {map.roads.map((r) => (
            <polyline key={r.id} points={points(r.path)} fill="none" stroke="#9a7b52" strokeWidth={2.5 * u} strokeDasharray={`${8 * u} ${4 * u}`} />
          ))}
        </>
      )}
      {/* Over the painting, districts are only there to be picked. */}
      {!below &&
        painted &&
        onDistrict &&
        map.districts.map((d) => (
          <polygon
            key={d.id}
            points={points(d.polygon)}
            fill="transparent"
            stroke="#f3e2b8"
            strokeWidth={2 * u}
            className="cursor-pointer transition-[stroke-opacity] duration-150 [stroke-opacity:0] hover:[stroke-opacity:.9]"
            onClick={() => onDistrict(d.id)}
          />
        ))}
      {tunnels.map(([a, b]) => (
        <line key={`${a}-${b}`} x1={byId[a].x} y1={byId[a].y} x2={byId[b].x} y2={byId[b].y} stroke={BELOW} strokeWidth={2.5 * u} strokeDasharray={`${4 * u} ${4 * u}`} />
      ))}
      {steps.length > 1 && <polyline points={points(steps)} fill="none" stroke={TRAIL} strokeWidth={2 * u} strokeDasharray={`${2 * u} ${5 * u}`} strokeLinecap="round" opacity={0.55} />}
      {!below &&
        map.districts.map((d) => {
          const [x, y] = d.labelAt ?? centroid(d.polygon)
          // A name cut off at the edge reads as a misspelling, so one that would not fit is left out. The serif averages
          // about 0.55 of its size per letter.
          const half = (d.name.length * 0.55 * (u < CLOSE ? 16 : 12) * u) / 2
          if (x - half < shown[0] || x + half > shown[0] + shown[2]) return null
          return (
            <text
              key={d.id}
              x={x}
              y={y}
              textAnchor="middle"
              fill={INK}
              fontSize={(u < CLOSE ? 16 : 12) * u}
              fontWeight={700}
              style={{ fontFamily: SERIF }}
              letterSpacing={0.5 * u}
              paintOrder="stroke"
              stroke={HALO}
              strokeWidth={4 * u}
              strokeLinejoin="round"
              pointerEvents="none"
            >
              {d.name}
            </text>
          )
        })}
      {!below &&
        map.forests.map((f) => {
          const [x, y] = f.labelAt ?? centroid(f.polygon ?? [])
          return (
            <text
              key={f.id}
              x={x}
              y={y}
              textAnchor="middle"
              fill="#2f4a22"
              fontSize={16 * u}
              fontStyle="italic"
              fontWeight={700}
              style={{ fontFamily: SERIF }}
              paintOrder="stroke"
              stroke="#eef2dd"
              strokeWidth={4 * u}
              strokeLinejoin="round"
              pointerEvents="none"
            >
              {f.name}
            </text>
          )
        })}
      {landmarks.map((l) => {
        const color = l.below ? BELOW : l.id === here ? HERE : "#7a3d22"
        const [dx, dy, anchor] = { left: [-9, 5, "end"], above: [0, -11, "middle"], below: [0, 19, "middle"], right: [9, 5, "start"] }[l.label ?? "right"] as [
          number,
          number,
          "start" | "middle" | "end",
        ]
        return (
          <g key={l.id} className="enter-fade">
            {/* Where the party stands, the pin takes the dot's place. */}
            {l.id !== here && <circle cx={l.x} cy={l.y} r={4.5 * u} fill={l.below ? "#fff" : color} stroke={color} strokeWidth={2 * u} />}
            <Presence show={names && (u < CLOSE || l.id === here || !map.districts.length)} motion="fade" initial={false} asChild>
              <text
                x={l.x + dx * u}
                y={l.y + dy * u}
                textAnchor={anchor}
                fill={l.below || l.id === here ? color : INK}
                fontSize={13 * u}
                fontWeight={l.id === here ? 700 : 600}
                style={{ fontFamily: SERIF }}
                paintOrder="stroke"
                stroke={HALO}
                strokeWidth={4 * u}
                strokeLinejoin="round"
                pointerEvents="none"
              >
                {l.name}
              </text>
            </Presence>
          </g>
        )
      })}
      {herePoint && <PartyPin at={herePoint} u={u} />}
    </svg>
  )
}

// The small view over the stage: the streets round where the party is. Opens the full map.
export function CityMapInset({ map, trail, onOpen, className, style, onAnimationEnd, "data-tour": dataTour }: MotionProps & { map: CityMap; trail: string[]; onOpen: () => void; "data-tour"?: string }) {
  const here = placeAt(map, trail[trail.length - 1])
  // Below ground, the tunnels round the party, kept inside the underground's own box.
  const below = Boolean(map.underground && map.landmarks.find((l) => l.id === trail[trail.length - 1])?.below)
  const box = useMemo(() => {
    if (!here) return frameBox(map)
    if (!below || !map.underground) return boxAround(map, here, 640, 1.4)
    const [x, y, w, h] = map.underground.box
    const width = Math.min(w, 300)
    const height = width / 1.4
    const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v))
    return [clamp(here[0] - width / 2, x, x + w - width), clamp(here[1] - height / 2, y, y + h - height), width, height] as Box
  }, [map, here?.[0], here?.[1], below])
  return (
    <Button
      variant="plain"
      type="button"
      data-tour={dataTour}
      data-stage-panel-toggle="map"
      onClick={onOpen}
      aria-label="Open the map"
      className={cn(panel, "block h-[180px] w-[252px] overflow-hidden p-0 transition-[border-color,scale] duration-150 ease-snap hover:border-accent active:scale-[0.98]", entrance("enter-fade", className))}
      style={style}
      onAnimationEnd={onAnimationEnd}
    >
      <CityMapView map={map} trail={trail} box={box} fill names={false} below={below} />
    </Button>
  )
}

// The full map: the city and the land round it, one district up close, or the tunnels below once the party has been
// down them. It opens on the tunnels when the party is there.
export function CityMapPanel({ map, trail, compact, onClose, className, style, onAnimationEnd }: MotionProps & { map: CityMap; trail: string[]; compact?: boolean; onClose: () => void }) {
  const here = trail[trail.length - 1]
  const isBelow = (id: string) => Boolean(map.landmarks.find((l) => l.id === id)?.below)
  const underground = map.underground && trail.some(isBelow) ? map.underground : undefined
  const [view, setView] = useState<string>(underground && isBelow(here) ? "below" : "all")
  const hereDistrict = map.landmarks.find((l) => l.id === here)?.district ?? map.districts.find((d) => d.id === here)?.id
  const district = map.districts.find((d) => d.id === view)
  const below = view === "below" && underground !== undefined
  // A painted map is square: the view is a painting's own box, in a square frame.
  const art = below ? map.art?.underground : district ? map.art?.districts[district.id] : map.art?.outer
  const box = art?.box ?? (below ? underground.box : district ? districtBox(district) : frameBox(map))
  const title = below ? underground.name : (district?.name ?? map.name)
  const panelRef = useRef<HTMLElement>(null)
  useOutsideDismiss(panelRef, onClose, { toggle: "map" })
  return (
    <section
      ref={panelRef}
      className={cn(panel, "absolute z-panel flex flex-col", compact ? "inset-3" : "inset-x-10 top-24 bottom-6", entrance("enter-pop", className))}
      style={style}
      onAnimationEnd={onAnimationEnd}
      aria-label="Map"
    >
      <PanelClose label="Close" onClick={onClose} />
      <header className="flex flex-wrap items-center gap-2 border-b border-brass/25 py-3 pr-10 pl-5">
        <div className="mr-3">
          <div className={eyebrow}>Map</div>
          <Swap id={title} asChild>
            <h2 className="font-display text-xl">{title}</h2>
          </Swap>
          <p className="text-xs text-muted-foreground">You are at {placeName(map, here)}</p>
        </div>
        {(map.districts.length > 0 || underground) && (
          <Pill active={view === "all"} onClick={() => setView("all")}>
            {map.name}
          </Pill>
        )}
        {map.districts.map((d) => (
          <Pill key={d.id} active={view === d.id} onClick={() => setView(d.id)}>
            {d.name}
            {d.id === hereDistrict ? " ·" : ""}
          </Pill>
        ))}
        {underground && (
          <Pill active={below} onClick={() => setView("below")}>
            {underground.name}
            {isBelow(here) ? " ·" : ""}
          </Pill>
        )}
      </header>
      <div className="grid min-h-0 flex-1 place-items-center overflow-hidden p-3">
        <div className={cn("relative h-full max-w-full overflow-hidden rounded-sm", art ? "aspect-square" : "w-full")}>
          <CityMapView map={map} trail={trail} box={box} below={below} onDistrict={view === "all" ? setView : undefined} />
        </div>
      </div>
    </section>
  )
}

// Eases the view box to a new one.
function useTween(target: Box, ms = 450) {
  const [box, setBox] = useState(target)
  const from = useRef(target)
  const key = target.join(",")
  useEffect(() => {
    const start = from.current
    const began = performance.now()
    let frame = 0
    const step = (now: number) => {
      const t = Math.min(1, (now - began) / ms)
      const e = 1 - (1 - t) ** 3
      const next = start.map((v, i) => v + (target[i] - v) * e) as Box
      from.current = next
      setBox(next)
      if (t < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [key])
  return box
}

// The party's pin, engraved like an old atlas: flat indigo with ink hatching down its shaded side, a faint highlight,
// a firm ink line that wanders a little, and a cross-hatched shadow. Its point stands on the spot, sharp, and it bobs
// gently unless motion is reduced. Sizes are screen pixels times u, so it keeps its size at any zoom.
function PartyPin({ at: [x, y], u }: { at: Point; u: number }) {
  const id = useId()
  const [still, setStill] = useState(true)
  useEffect(() => setStill(prefersReducedMotion()), [])
  const R = 8 * u
  const cy = y - 19 * u
  const pin = `M${x} ${y} C${x - 1.2 * u} ${y - 6 * u} ${x - R} ${y - 11.5 * u} ${x - R} ${cy} A${R} ${R} 0 1 1 ${x + R} ${cy} C${x + R} ${y - 11.5 * u} ${x + 1.2 * u} ${y - 6 * u} ${x} ${y} Z`
  const hatch = Array.from({ length: 9 }, (_, i) => 0.5 + i * 1.15)
    .map((t) => `M${x + t * u} ${y - 28 * u} L${x + (t - 4) * u} ${y + u}`)
    .join(" ")
  const shadow = Array.from({ length: 4 }, (_, i) => `M${x - 2 * u + i * 2 * u} ${y + 1.6 * u} L${x + i * 2 * u} ${y - 0.4 * u} M${x - u + i * 2 * u} ${y - 0.4 * u} L${x + u + i * 2 * u} ${y + 1.6 * u}`).join(" ")
  const hr = 5.3 * u
  const highlight = `M${x - hr * 0.95} ${cy + hr * 0.2} A${hr} ${hr} 0 0 1 ${x - hr * 0.2} ${cy - hr * 0.95}`
  const sharp = { strokeLinejoin: "miter", strokeMiterlimit: 12 } as const
  return (
    <g pointerEvents="none">
      <defs>
        <clipPath id={`${id}-clip`}>
          <path d={pin} />
        </clipPath>
        <filter id={`${id}-pen`} x="-30%" y="-30%" width="160%" height="160%">
          <feTurbulence type="fractalNoise" baseFrequency={0.11 / u} numOctaves={2} seed={5} />
          <feDisplacementMap in="SourceGraphic" scale={0.6 * u} xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </defs>
      <path d={shadow} stroke={INK} strokeWidth={0.55 * u} strokeLinecap="round" opacity={0.65} />
      <g>
        {!still && (
          <animateTransform
            attributeName="transform"
            type="translate"
            values={`0 0;0 ${-1.6 * u};0 0`}
            dur="1.8s"
            repeatCount="indefinite"
            calcMode="spline"
            keySplines=".45 0 .55 1;.45 0 .55 1"
          />
        )}
        <path d={pin} fill="none" stroke={HALO} strokeWidth={4.5 * u} {...sharp} />
        <path d={pin} fill={HERE} />
        <path d={hatch} clipPath={`url(#${id}-clip)`} stroke={HERE_SHADE} strokeWidth={0.85 * u} strokeLinecap="round" />
        <path d={highlight} fill="none" stroke="#fff" strokeWidth={1.3 * u} strokeLinecap="round" opacity={0.2} />
        <g filter={`url(#${id}-pen)`}>
          <path d={pin} fill="none" stroke={INK} strokeWidth={1.4 * u} {...sharp} />
          <circle cx={x} cy={cy} r={2.6 * u} fill={HALO} stroke={INK} strokeWidth={u} />
        </g>
      </g>
    </g>
  )
}
