import * as THREE from "three"

// Follow the real projectile inside the director's shot. Only the render lens
// moves, so the camera stays on the checked side of walls and returns to the
// current orbit even when a cast is interrupted.
export class CombatCamera {
  private point = new THREE.Vector3()
  private local = new THREE.Vector3()
  private inverse = new THREE.Quaternion()
  private remaining = 0
  private zoom = 0
  private amount = 0
  yaw = 0
  pitch = 0
  kick = 0

  follow(point: THREE.Vector3, beat: "flight" | "blast" | "crit") {
    if (beat === "flight" && this.remaining > 0.19) return
    this.point.copy(point)
    this.remaining = beat === "flight" ? 0.18 : beat === "blast" ? 0.64 : 0.54
    this.zoom = beat === "flight" ? 0.095 : beat === "blast" ? -0.13 : 0.19
    this.amount = beat === "flight" ? 0.35 : 0.52
  }

  step(dt: number, camera: THREE.PerspectiveCamera) {
    if (!this.remaining && !this.yaw && !this.pitch && !this.kick) return
    const blend = 1 - Math.exp(-dt * (this.remaining ? 14 : 7))
    const p = this.local.copy(this.point).sub(camera.position).applyQuaternion(this.inverse.copy(camera.quaternion).invert())
    const weight = p.z < -0.1 ? this.amount * Math.min(1, this.remaining * 8) : 0
    const limit = Math.min(0.19, camera.aspect * 0.18)
    const axis = (x: number) => THREE.MathUtils.clamp(Math.atan2(x, -p.z) * weight, -limit, limit)
    this.yaw += (axis(-p.x) - this.yaw) * blend
    this.pitch += (axis(p.y) - this.pitch) * blend
    this.kick += ((weight ? this.zoom : 0) - this.kick) * blend
    this.remaining = Math.max(0, this.remaining - dt)
    if (!this.remaining && Math.abs(this.yaw) + Math.abs(this.pitch) + Math.abs(this.kick) < 0.0001) this.clear()
  }

  clear() {
    this.remaining = this.yaw = this.pitch = this.kick = 0
  }
}
