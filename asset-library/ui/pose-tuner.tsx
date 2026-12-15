"use client"

import { HANDLES, poseDelta, type ClipPose, type Handle, type Pose, type Rig } from "@d20/stage/figures/ik"
import { Button } from "@d20/ui/button"
import { useLayoutEffect, useRef, useState, type PointerEvent } from "react"
import { Plane, Raycaster, Sphere, Vector2, Vector3, type PerspectiveCamera } from "three"
import { useHistory } from "./use-history"
import "./pose-tuner.css"

export interface PoseRoom {
  camera: PerspectiveCamera
  renderer: { domElement: HTMLCanvasElement }
  tuner?: {
    pose?: Pose
    rewind: () => void
    project: () => void
  }
}

type Drag = {
  id: number
  x: number
  y: number
  from: Pose
  plane: Plane
  offset: Vector3
  twist: boolean
  facing: number
}

function ray(room: PoseRoom, x: number, y: number) {
  const rect = room.renderer.domElement.getBoundingClientRect()
  const pointer = new Vector2((2 * (x - rect.left)) / rect.width - 1, 1 - (2 * (y - rect.top)) / rect.height)
  const cast = new Raycaster()
  cast.setFromCamera(pointer, room.camera)
  return cast.ray
}

// Remount on a new clip frame so undo never writes the previous skeleton or frame.
export function PoseTuner({ room, rig, figure, clip, time }: { room: PoseRoom; rig: Rig; figure: string; clip: string; time: number }) {
  const base = useRef<Pose | null>(null)
  const [pose, setPose] = useState<Pose | null>(null)
  const [selected, select] = useState<Handle | null>(null)
  const [status, setStatus] = useState("")
  const dots = useRef(new Map<Handle, HTMLElement>())
  const drag = useRef<Drag | null>(null)
  const restore = (next: Pose) => {
    if (!room.tuner) return
    room.tuner.pose = next
    rig.restore(next)
    setPose(next)
    setStatus("")
  }
  const history = useHistory(pose, restore, { enabled: !!pose })

  useLayoutEffect(() => {
    room.tuner = {
      rewind() {
        if (base.current && room.tuner?.pose) rig.restore(base.current)
      },
      project() {
        if (!base.current) {
          base.current = rig.snapshot()
          setPose(base.current)
        }
        const { clientWidth, clientHeight } = room.renderer.domElement
        for (const [handle, dot] of dots.current) {
          const v = rig.position(handle).project(room.camera)
          dot.hidden = Math.abs(v.z) > 1
          dot.style.transform = `translate(${((1 + v.x) * clientWidth) / 2}px, ${((1 - v.y) * clientHeight) / 2}px) translate(-50%, -50%)`
        }
      },
    }
    return () => {
      if (base.current) rig.restore(base.current)
      room.tuner = undefined
    }
  }, [room, rig])

  const begin = (h: Handle, e: PointerEvent<HTMLElement>) => {
    if (!pose || drag.current || e.button !== 0) return
    const p = rig.position(h)
    const normal = room.camera.getWorldDirection(new Vector3())
    const plane = new Plane().setFromNormalAndCoplanarPoint(normal, p)
    const hit = ray(room, e.clientX, e.clientY).intersectPlane(plane, new Vector3())
    if (!hit) return
    e.currentTarget.setPointerCapture(e.pointerId)
    select(h)
    drag.current = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      from: pose,
      plane,
      offset: p.sub(hit),
      twist: e.shiftKey,
      facing: normal.dot(rig.root.getWorldDirection(new Vector3())) < 0 ? 1 : -1,
    }
  }
  const move = (h: Handle, e: PointerEvent<HTMLElement>) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    rig.restore(d.from)
    if (d.twist) rig.turn(h, (e.clientX - d.x) * d.facing, e.clientY - d.y)
    else {
      const r = ray(room, e.clientX, e.clientY)
      const target = r.intersectPlane(d.plane, new Vector3())
      if (!target) return
      target.add(d.offset)
      // Intersect the knee's sphere on the side it started on.
      const sweep = rig.sweep(h)
      if (sweep) {
        const sphere = new Sphere(sweep.centre, sweep.radius)
        r.origin.add(d.offset)
        const near = r.intersectSphere(sphere, new Vector3())
        if (near) {
          const middle = r.closestPointToPoint(sphere.center, new Vector3())
          const far = middle.multiplyScalar(2).sub(near)
          const start = rig.position(h)
          target.copy(start.distanceTo(near) < start.distanceTo(far) ? near : far)
        }
      }
      rig.drag(h, target)
    }
    restore(rig.snapshot())
  }
  const copy = async () => {
    if (!pose || !base.current) return
    const patch: ClipPose = { figure, clip, time, ...poseDelta(base.current, pose) }
    try {
      await navigator.clipboard.writeText(JSON.stringify(patch, null, 2))
      setStatus("Copied")
    } catch {
      setStatus("Clipboard unavailable")
    }
  }
  return (
    <>
      <div className="up-pose-dots" role="group" aria-label="Pose handles">
        {HANDLES.map((h) => (
          <Button
            key={h}
            variant="plain"
            aria-label={h}
            aria-pressed={selected === h}
            ref={(el) => {
              if (el) dots.current.set(h, el)
              else dots.current.delete(h)
            }}
            data-tip={/^(fingers|toes)/.test(h)}
            onPointerDown={(e) => begin(h, e)}
            onPointerMove={(e) => move(h, e)}
            onLostPointerCapture={() => {
              drag.current = null
            }}
            onFocus={() => select(h)}
            onKeyDown={(e) => {
              if (!pose || !e.key.startsWith("Arrow")) return
              e.preventDefault()
              e.stopPropagation()
              const dx = Number(e.key === "ArrowRight") - Number(e.key === "ArrowLeft")
              const dy = Number(e.key === "ArrowDown") - Number(e.key === "ArrowUp")
              if (e.shiftKey) rig.turn(h, dx * 3, dy * 3)
              else rig.drag(h, rig.position(h).add(new Vector3(dx, -dy, 0).applyQuaternion(room.camera.quaternion).multiplyScalar(0.01)))
              restore(rig.snapshot())
            }}
          />
        ))}
      </div>
      <div className="up-lib-panel up-pose-tools absolute bottom-3 left-3">
        <div className="flex items-center gap-2">
          <strong>Pose Tuner</strong>
          <span className="font-mono">{selected}</span>
          <span className="ml-auto" role="status">
            {status}
          </span>
        </div>
        <div>Drag to move · Shift to twist · Arrow keys to nudge</div>
        <div className="flex gap-1">
          <Button variant="plain" className="up-lib-pill" disabled={!history.canUndo} onClick={history.undo}>
            Undo
          </Button>
          <Button variant="plain" className="up-lib-pill" disabled={!history.canRedo} onClick={history.redo}>
            Redo
          </Button>
          <Button variant="plain" className="up-lib-pill" disabled={!pose} onClick={() => base.current && restore(base.current)}>
            Reset Pose
          </Button>
          <Button variant="plain" className="up-lib-pill is-on" disabled={!pose} onClick={copy}>
            Copy Pose JSON
          </Button>
        </div>
        <div className="text-4xs opacity-75">Copy edits before changing frame or leaving Pose.</div>
      </div>
    </>
  )
}
