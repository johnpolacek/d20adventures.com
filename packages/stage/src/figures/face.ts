import * as THREE from "three"
import { hash01, hashSeed } from "../kit/rng"
import type { GazeAngles } from "./gaze"

// Landmarks in millimetres from the bind head joint. +x is the actor's left.
// Each export uses the same frame even when its positions have been quantized.
export interface FaceFit {
  mouth: [x: number, y: number, halfWidth: number]
  eyes: [centerX: number, y: number, separation: number, halfWidth: number, halfHeight: number]
}

export interface SpeechPose { open: number; round: number }
export function blinkAt(seconds: number, seed: number) {
  // One blink in each window, with enough room between adjacent windows.
  const cycle = Math.floor(seconds / 4.3)
  const elapsed = seconds - cycle * 4.3 - 0.45 - 3.15 * hash01(seed + cycle)
  return THREE.MathUtils.smoothstep(elapsed, 0, 0.085) * (1 - THREE.MathUtils.smoothstep(elapsed, 0.11, 0.26))
}

export class Face {
  readonly pose = new THREE.Vector4() // open, round, blink, brow
  readonly gaze = new THREE.Vector2()
  private time = 0
  private seed: number
  private head: THREE.Vector3
  private lids: THREE.Object3D[]

  constructor(root: THREE.Object3D, id: string, readonly fit: FaceFit) {
    this.seed = hashSeed(id)
    this.head = (root.getObjectByName("Head") ?? root.getObjectByName("mixamorigHead") ?? root).getWorldPosition(new THREE.Vector3())
    this.lids = ["LidLower", "LidForward", "LidRecede"].flatMap(name => root.getObjectByName(name) ?? [])
  }

  // The mixer may skip an unchanged lid track. Restore its last sample first.
  private authored = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  private blinking = false
  before() {
    if (!this.blinking) return
    this.lids.forEach((lid, i) => lid.position.copy(this.authored[i]))
    this.blinking = false
  }

  update(dt: number, target: GazeAngles | null, voice: SpeechPose | undefined, weight: number, idle: boolean) {
    this.time += dt
    const t = this.time + 10 * hash01(this.seed)
    const k = 1 - Math.exp(-dt * 28)
    const look = target && weight > 0 ? target : null
    const width = this.fit.eyes[3]
    const x = look ? THREE.MathUtils.clamp(look.yaw * 0.38, -0.22, 0.22) : 0.025 * Math.sin(t * 1.7)
    const y = look ? THREE.MathUtils.clamp(-look.pitch * 0.3, -0.12, 0.12) : 0
    this.gaze.x += (width * x * weight - this.gaze.x) * k
    this.gaze.y += (width * y * weight - this.gaze.y) * k
    const blink = idle ? blinkAt(this.time, this.seed) : 0
    const open = (voice?.open ?? 0) * weight
    this.pose.set(open, (voice?.round ?? 0) * weight, blink, weight * (0.22 * Math.sin(t * 2) + 0.55 * open))
    // Authored hit, aim and fall tracks keep control outside idle.
    if (this.lids.length === 3 && idle) {
      this.lids.forEach((lid, i) => this.authored[i].copy(lid.position))
      this.blinking = true
      this.lids[0].position.set(0, -0.022 * blink, 0.007 * Math.sin(Math.PI * blink))
      this.lids[1].position.set(0, 0, 0.022 * blink)
      this.lids[2].position.set(0, 0, -0.022 * blink)
    }
  }

  // Call before sampling the first pose. The attributes belong only to the
  // small face and eye primitives, never to the full body.
  prepare(root: THREE.Object3D) {
    root.traverse(mesh => {
      if (!(mesh instanceof THREE.SkinnedMesh) || Array.isArray(mesh.material) || !["eye", "face-card"].includes(mesh.material.name)) return
      const pos = mesh.geometry.attributes.position
      const local = new THREE.Vector3()
      const mm = new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3)
      for (let i = 0; i < pos.count; i++) {
        mesh.getVertexPosition(i, local).applyMatrix4(mesh.matrixWorld).sub(this.head).multiplyScalar(1000)
        mm.setXYZ(i, local.x, local.y, local.z)
      }
      mesh.geometry.setAttribute("facePoint", mm)
      mesh.geometry.userData.faceBasis = new THREE.Matrix3().setFromMatrix4(mesh.matrixWorld).invert().multiplyScalar(0.001)
    })
  }

  patch(mesh: THREE.Mesh) {
    const basis = mesh.geometry.userData.faceBasis
    if (!basis || Array.isArray(mesh.material)) return
    const mat = mesh.material
    const old = mat.onBeforeCompile.bind(mat)
    const key = mat.customProgramCacheKey()
    const eye = mat.name === "eye"
    const painted = !this.lids.length
    mat.customProgramCacheKey = () => key + "/face/" + eye + "/" + painted
    mat.onBeforeCompile = (s, renderer) => {
      old(s, renderer)
      const [cx, y, sep, w, h] = this.fit.eyes
      Object.assign(s.uniforms, {
        facePose: { value: this.pose }, eyeTurn: { value: this.gaze }, faceBasis: { value: basis },
        lip: { value: new THREE.Vector3(...this.fit.mouth) },
        eyes: { value: new THREE.Vector4(cx, y, sep / 2, w) }, eyeHeight: { value: h },
      })
      const common = `
        varying vec2 vFace;
        uniform vec4 facePose, eyes;
        uniform vec3 lip;
        uniform float eyeHeight;
        uniform vec2 eyeTurn;
        vec2 eyeOffset(vec2 p) {
          vec2 v = p - eyes.xy;
          v.x -= sign(v.x) * eyes.z;
          return v;
        }
      `
      s.vertexShader = common + "attribute vec3 facePoint; uniform mat3 faceBasis;\n" + s.vertexShader.replace("#include <begin_vertex>", `
        #include <begin_vertex>
        vec2 p = facePoint.xy;
        vec2 d = (p - lip.xy) / lip.z;
        vec2 e = eyeOffset(p);
        float jaw = (1.0 - smoothstep(0.47, 1.06, abs(d.x))) * (1.0 - smoothstep(0.45, 1.12, abs(d.y)));
        float lower = 1.0 - smoothstep(-0.18, 0.10, d.y);
        float brow = 1.0 - smoothstep(0.2, 1.25, length(vec2(e.x * 0.65, e.y - eyes.w) / eyes.w));
        vec3 delta = vec3(-d.x * 0.22 * facePose.y, -0.36 * lower * facePose.x, 0.11 * facePose.y - 0.06 * lower * facePose.x) * lip.z * jaw;
        delta.y += 2.4 * brow * facePose.w;
        ${eye ? "delta = vec3(0.0);" : ""}
        transformed += faceBasis * delta;
        vFace = p + delta.xy;
      `)
      s.fragmentShader = common + s.fragmentShader.replace("#include <map_fragment>", `
        #include <map_fragment>
        #ifdef USE_MAP
        vec2 ep = eyeOffset(vFace);
        vec2 unitEye = ep / vec2(eyes.w, eyeHeight);
        float iris = 1.0 - smoothstep(0.60, 1.08, length(unitEye));
        // Local screen derivatives convert movement on the face to the atlas
        // of this triangle, including mirrored islands and profile views.
        mat2 j = mat2(dFdx(vFace), dFdy(vFace));
        vec2 dx = dFdx(vMapUv), dy = dFdy(vMapUv);
        if (abs(determinant(j)) > 0.00001) {
          mat2 uvPerMM = mat2(dx, dy) * inverse(j);
          ${eye || painted ? `
          vec2 shift = -eyeTurn * iris;
          ${painted ? `
          float lid = (1.0 - smoothstep(0.78, 1.12, abs(unitEye.x))) * facePose.z;
          float edge = mix(1.04 - unitEye.x*unitEye.x*0.55, -0.78 + unitEye.x*unitEye.x*0.42, lid);
          float cover = smoothstep(edge-0.16, edge+0.12, unitEye.y) * (1.0-smoothstep(1.0,2.0,unitEye.y)) * lid;
          shift = mix(shift, vec2(0.0, (1.5 - unitEye.y) * eyeHeight), cover);
          ` : ""}
          diffuseColor.rgb = textureGrad(map, vMapUv + uvPerMM * shift, dx, dy).rgb * diffuse;
          ${painted ? "diffuseColor.rgb *= 1.0 - lid * 0.52 * (1.0-smoothstep(0.0,0.22,abs(unitEye.y-edge)));" : ""}
          ` : ""}
        }
        ${eye ? "" : `
        vec2 mouth = (vFace - lip.xy) / lip.z;
        float gap = 0.16 * facePose.x;
        float edge = gap * max(0.0, 1.0 - pow(abs(mouth.x) / (0.84 - facePose.y * 0.3), 2.0));
        float inside = smoothstep(0.0, 0.036, edge - abs(mouth.y + gap));
        float teeth = smoothstep(-0.10, -0.055, mouth.y) * (1.0 - smoothstep(0.36,0.66,abs(mouth.x)));
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.025,0.005,0.006),vec3(0.32,0.24,0.19),teeth), inside);
        `}
        #endif
      `)
    }
  }
}
