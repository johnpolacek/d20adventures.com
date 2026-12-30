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
// Closest available shader controls for a fixed A/B pose (open, round, blink, brow).
// The shader has no smile control. Its comparison is the neutral face.
export const EXPRESSIONS = {
  blink: [0, 0, 1, 0],
  smile: [0, 0, 0, 0],
  angry: [0, 0, 0, -1],
  surprise: [0.75, 0, 0, 1],
  wince: [0, 0, 0.65, -0.65],
  jawOpen: [1, 0, 0, 0],
  mouthFunnel: [0, 1, 0, 0],
  browLift: [0, 0, 0, 1],
} as const
export type Expression = keyof typeof EXPRESSIONS
const names = Object.keys(EXPRESSIONS) as Expression[]

export function blinkAt(seconds: number, seed: number) {
  // One blink in each window, with enough room between adjacent windows.
  const cycle = Math.floor(seconds / 4.3)
  const elapsed = seconds - cycle * 4.3 - 0.45 - 3.15 * hash01(seed + cycle)
  return THREE.MathUtils.smoothstep(elapsed, 0, 0.085) * (1 - THREE.MathUtils.smoothstep(elapsed, 0.11, 0.26))
}

export class Face {
  readonly pose = new THREE.Vector4() // open, round, blink, brow
  readonly gaze = new THREE.Vector2()
  private card?: THREE.SkinnedMesh
  private morphMM = new THREE.Matrix3()
  private blinkLimit = 1
  private previewing = false
  get hasExpressions() { return !!this.card }
  private time = 0
  private seed: number
  private head: THREE.Vector3
  private lids: THREE.Object3D[]

  // `lid` is where a painted eye that shuts takes its lid's skin from, in half heights over the eye's middle.
  constructor(root: THREE.Object3D, id: string, readonly fit: FaceFit, private lid = 1.5) {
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
    this.applyPose(idle)
  }

  // Used by the library after the mixer, including while the clip is paused.
  preview(expression: Expression | (SpeechPose & { blink: number }) | null) {
    this.gaze.set(0, 0)
    if (expression && typeof expression === "object") {
      this.pose.set(expression.open, expression.round, expression.blink, 0.55 * expression.open)
      this.applyPose(true)
      return
    }
    if (expression) this.pose.fromArray(EXPRESSIONS[expression])
    else this.pose.set(0, 0, 0, 0)
    this.applyPose(expression !== null, expression)
  }

  private applyPose(idle: boolean, preview?: Expression | null) {
    const blink = this.pose.z
    if (this.card) {
      const slots = this.card.morphTargetDictionary!
      const weights = this.card.morphTargetInfluences!
      if (preview !== undefined) {
        this.previewing = true
        for (const name of names) weights[slots[name]] = Number(name === preview)
      } else {
        if (this.previewing) {
          for (const name of names) weights[slots[name]] = 0
          this.previewing = false
        }
        weights[slots.blink] = blink
        weights[slots.jawOpen] = this.pose.x
        weights[slots.mouthFunnel] = this.pose.y
        weights[slots.browLift] = this.pose.w
      }
    }
    // Authored hit, aim and fall tracks keep control outside idle.
    if (this.lids.length === 3 && idle) {
      this.lids.forEach((lid, i) => this.authored[i].copy(lid.position))
      this.blinking = true
      // Some quantized lid rigs intersect just before full travel.
      const travel = Math.min(blink, this.blinkLimit)
      this.lids[0].position.set(0, -0.022 * travel, 0.007 * Math.sin(Math.PI * travel))
      this.lids[1].position.set(0, 0, 0.022 * travel)
      this.lids[2].position.set(0, 0, -0.022 * travel)
    }
  }

  // Call before sampling the first pose. The attributes belong only to the
  // small face and eye primitives, never to the full body.
  prepare(root: THREE.Object3D) {
    const lidMeshes: THREE.SkinnedMesh[] = []
    const cards: THREE.BufferAttribute[] = []
    const rim: THREE.Vector3[] = []
    root.traverse(mesh => {
      if (!(mesh instanceof THREE.SkinnedMesh) || Array.isArray(mesh.material)) return
      if (mesh.material.name === "lid") lidMeshes.push(mesh)
      if (!["eye", "face-card"].includes(mesh.material.name)) return
      // All-or-nothing so a hand corrective or partial target set never disables the shader.
      if (mesh.material.name === "face-card" && mesh.morphTargetInfluences &&
          names.every(name => mesh.morphTargetDictionary?.[name] !== undefined)) {
        this.card = mesh
        const limit = mesh.userData.blinkLimit
        if (typeof limit === "number" && limit > 0 && limit <= 1) this.blinkLimit = limit
        // Morph deltas precede skinning. Include the normalization scale baked
        // into the inverse bind matrices when placing the painted mouth gap.
        const head = mesh.skeleton.bones.findIndex(b => b.name === "Head" || b.name === "mixamorigHead")
        if (head >= 0) {
          const bind = mesh.skeleton.bones[head].matrixWorld.clone().multiply(mesh.skeleton.boneInverses[head]).multiply(mesh.bindMatrix)
          this.morphMM.setFromMatrix4(bind).multiplyScalar(1000)
        }
      }
      const pos = mesh.geometry.attributes.position
      const local = new THREE.Vector3()
      const mm = new THREE.BufferAttribute(new Float32Array(pos.count * 4), 4)
      for (let i = 0; i < pos.count; i++) {
        mesh.getVertexPosition(i, local).applyMatrix4(mesh.matrixWorld).sub(this.head).multiplyScalar(1000)
        mm.setXYZW(i, local.x, local.y, local.z, 1)
      }
      if (mesh.material.name === "face-card" && mesh !== this.card) {
        cards.push(mm)
        rim.push(...this.browCut(mesh.geometry.index, mm))
      }
      mesh.geometry.setAttribute("facePoint", mm)
      mesh.geometry.userData.faceBasis = new THREE.Matrix3().setFromMatrix4(mesh.matrixWorld).invert().multiplyScalar(0.001)
    })

    // The brow and the separately skinned lid share a rim, as the brow does
    // with skin the painting never reached and left on the body. Pin both
    // copies together and ease the shader lift back in over 8 mm of forehead.
    // Morph targets already have this falloff baked into their deltas.
    if (!cards.length || (!lidMeshes.length && !rim.length)) return
    const fadeMM = 8
    for (const mesh of lidMeshes) {
      for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
        rim.push(mesh.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld).sub(this.head).multiplyScalar(1000))
      }
    }
    const bounds = new THREE.Box3().setFromPoints(rim).expandByScalar(fadeMM)
    const point = new THREE.Vector3()
    for (const mm of cards) {
      for (let i = 0; i < mm.count; i++) {
        point.fromBufferAttribute(mm, i)
        if (!bounds.containsPoint(point)) continue
        let distanceSq = fadeMM * fadeMM
        for (const at of rim) distanceSq = Math.min(distanceSq, point.distanceToSquared(at))
        mm.setW(i, THREE.MathUtils.smoothstep(Math.sqrt(distanceSq), 0.1, fadeMM))
      }
    }
  }

  // Points on the edge of the face's part where the brow lifts it. Two points stand at one place where the paint is cut,
  // so an edge is known by its places: one that only one triangle has is where the body goes on.
  private browCut(index: THREE.BufferAttribute | null, mm: THREE.BufferAttribute) {
    if (!index) return []
    const [cx, y, sep, w] = this.fit.eyes
    const lifted = (i: number) => {
      const x = Math.abs(mm.getX(i) - cx) - sep / 2
      return mm.getZ(i) > 0 && Math.hypot(x * 0.65, mm.getY(i) - y - w) < 1.25 * w
    }
    const place = (i: number) => `${mm.getX(i).toFixed(2)},${mm.getY(i).toFixed(2)},${mm.getZ(i).toFixed(2)}`
    const edges = new Map<string, [number, number] | null>()
    for (let f = 0; f < index.count; f += 3) {
      const corners = [0, 1, 2].map(k => index.getX(f + k))
      if (!corners.some(lifted)) continue
      for (let k = 0; k < 3; k++) {
        const [a, b] = [corners[k], corners[(k + 1) % 3]]
        const key = [place(a), place(b)].sort().join("|")
        edges.set(key, edges.has(key) ? null : [a, b])
      }
    }
    const cut = new Set([...edges.values()].flatMap(edge => edge ?? []).filter(lifted))
    return [...cut].map(i => new THREE.Vector3().fromBufferAttribute(mm, i))
  }

  patch(mesh: THREE.Mesh) {
    const basis = mesh.geometry.userData.faceBasis
    if (!basis || Array.isArray(mesh.material)) return
    const mat = mesh.material
    const old = mat.onBeforeCompile.bind(mat)
    const key = mat.customProgramCacheKey()
    const eye = mat.name === "eye"
    const painted = !this.lids.length
    const morphed = mesh === this.card
    mat.customProgramCacheKey = () => key + "/face/" + eye + "/" + painted + "/" + morphed
    mat.onBeforeCompile = (s, renderer) => {
      old(s, renderer)
      const [cx, y, sep, w, h] = this.fit.eyes
      Object.assign(s.uniforms, {
        facePose: { value: this.pose }, eyeTurn: { value: this.gaze }, faceBasis: { value: basis },
        lip: { value: new THREE.Vector3(...this.fit.mouth) },
        eyes: { value: new THREE.Vector4(cx, y, sep / 2, w) }, eyeHeight: { value: h }, lidSkin: { value: this.lid },
      })
      const common = `
        varying vec2 vFace;
        uniform vec4 facePose, eyes;
        uniform vec3 lip;
        uniform float eyeHeight, lidSkin;
        uniform vec2 eyeTurn;
        float lidCover = 0.0;
        vec2 eyeOffset(vec2 p) {
          vec2 v = p - eyes.xy;
          v.x -= sign(v.x) * eyes.z;
          return v;
        }
      `
      s.vertexShader = common + "attribute vec4 facePoint; uniform mat3 faceBasis;\n" + s.vertexShader.replace("#include <begin_vertex>", `
        #include <begin_vertex>
        vec2 p = facePoint.xy;
        vec2 d = (p - lip.xy) / lip.z;
        vec2 e = eyeOffset(p);
        float jaw = (1.0 - smoothstep(0.47, 1.06, abs(d.x))) * (1.0 - smoothstep(0.45, 1.12, abs(d.y)));
        float lower = 1.0 - smoothstep(-0.18, 0.10, d.y);
        float brow = 1.0 - smoothstep(0.2, 1.25, length(vec2(e.x * 0.65, e.y - eyes.w) / eyes.w));
        vec3 delta = vec3(-d.x * 0.22 * facePose.y, -0.36 * lower * facePose.x, 0.11 * facePose.y - 0.06 * lower * facePose.x) * lip.z * jaw;
        delta.y += 2.4 * brow * facePoint.w * facePose.w;
        ${eye || morphed ? "delta = vec3(0.0);" : ""}
        transformed += faceBasis * delta;
        vFace = p + delta.xy;
      `)
      if (morphed) {
        s.uniforms.morphMM = { value: this.morphMM }
        s.vertexShader = "uniform mat3 morphMM;\n" + s.vertexShader.replace("#include <morphtarget_vertex>", `
          #include <morphtarget_vertex>
          vFace += (morphMM * (transformed - position)).xy;
        `)
      }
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
          lidCover = smoothstep(edge-0.16, edge+0.12, unitEye.y) * (1.0-smoothstep(1.0,2.0,unitEye.y)) * smoothstep(0.0,0.2,lid);
          // Skin from under the eye is laid on as a mirror of the cheek, or one row of it is drawn out in streaks.
          float row = lidSkin < 0.0 ? lidSkin - 0.5 * (unitEye.y + 0.8) : lidSkin;
          vec2 skin = vec2(0.0, (row - unitEye.y) * eyeHeight);
          ` : ""}
          #ifdef EYE_WHITES
          paintedAt = vMapUv + uvPerMM * ${painted ? "(lidCover > 0.5 ? skin : shift)" : "shift"};
          #endif
          diffuseColor.rgb = textureGrad(map, vMapUv + uvPerMM * shift, dx, dy).rgb * diffuse;
          // The two are mixed as colours. A place part of the way to the skin is the eye again, a second one over the lid.
          ${painted ? "diffuseColor.rgb = mix(diffuseColor.rgb, textureGrad(map, vMapUv + uvPerMM * skin, dx, dy).rgb * diffuse, lidCover);" : ""}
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
      // A lid has neither the wet shine nor the ball's relief of the eye it is drawn over.
      if (painted && !eye) s.fragmentShader = s.fragmentShader
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, max(roughnessFactor, 0.6), lidCover);")
        .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n#ifdef USE_NORMALMAP_TANGENTSPACE\nnormal = normalize(mix(normal, nonPerturbedNormal, lidCover));\n#endif")
    }
  }
}
