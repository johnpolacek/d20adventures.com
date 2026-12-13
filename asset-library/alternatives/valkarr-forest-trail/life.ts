import type { Stage } from "@d20/stage"
import { createRand } from "@d20/stage/kit/rng"
import * as THREE from "three"

// Cold spores in the shafts and a few warmer, slowly pulsing insects close to the ground.
// Clock and camera belong to the stage, including its pause and reduced-motion controls.
export function motes(stage: Stage, roots: THREE.Vector3[]) {
  const rng = createRand(763)
  const pos: number[] = [],
    phases: number[] = []
  for (let i = 0; i < 420; i++) {
    const p = roots[i % roots.length]
    const warm = i < 95
    if (warm) pos.push(p.x + rng(-1.8, 1.8), p.y + rng(0.1, 1.31), p.z + rng(-1.3, 1.3))
    else pos.push(rng(-11, 11), rng(0.3, 6.9), rng(-21, 32))
    phases.push(rng(0, 100), warm ? 1 : 0)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3))
  geometry.setAttribute("phase", new THREE.Float32BufferAttribute(phases, 2))
  const material = new THREE.ShaderMaterial({
    uniforms: { clock: stage.shared.time, pixels: { value: 1 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform float clock, pixels;
      attribute vec2 phase;
      varying vec3 light;
      void main(){
        float t=clock*.53+phase.x;
        vec3 v=position+vec3(.36*sin(t),.21*cos(1.64*t),.46*cos(t*.79));
        vec4 mv=modelViewMatrix*vec4(v,1.);
        float d=-mv.z;
        float glow=.13+.87*pow(.5+.5*sin(2.28*t),3.);
        light=mix(vec3(.11,.28,.32),vec3(3.1,1.36,.13),phase.y)*glow;
        light*=smoothstep(1.25,3.,d)*(1.-smoothstep(11.,25.,d));
        gl_PointSize=clamp(pixels*(.036+.085*phase.y)/max(d,1.),2.,36.);
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader: `
      varying vec3 light;
      void main(){
        vec2 d=gl_PointCoord-.5;
        float r=dot(d,d);
        gl_FragColor=vec4(light,exp(-r*158.)+.11*exp(-r*18.));
      }`,
  })
  const points = new THREE.Points(geometry, material)
  points.onBeforeRender = () => {
    material.uniforms.pixels.value = stage.canvas.height
  }
  return points
}
