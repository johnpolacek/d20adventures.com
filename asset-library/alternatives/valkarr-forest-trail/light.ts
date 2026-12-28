import type { Stage } from "@d20/stage"
import type { Look } from "../../looks"
import { NOISE_TEX } from "@d20/stage/materials/noise"
import { served } from "@d20/stage/served"
import * as THREE from "three"

const vertex = /* glsl */ `
  attribute vec4 tint;
  varying vec4 vColor;
  varying vec3 p, n;
  varying vec2 vUv;
  uniform float clock;
  void main(){
    vColor=tint; vUv=uv; n=normal; p=position;
    #ifdef LEAF
      float phase = clock*1.3 + p.z*.6 - p.x*.95;
      p.xz += tint.w*vec2(.036,.018)*(sin(phase)+.28*sin(phase*2.+p.y));
    #endif
    gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
  }
`

// Moonlight is filtered in one coordinate system across soil, wood and leaves.
// The banks of mist are deepest where the path disappears between the trunks.
const fragment = /* glsl */ `
  ${NOISE_TEX}
  varying vec4 vColor;
  varying vec3 p, n;
  varying vec2 vUv;
  uniform float clock;
  uniform sampler2D albedo, relief, duff;
  uniform vec3 actors[3];
  uniform vec3 embers[8];
  float bell(vec2 delta,float scale){return exp(-dot(delta,delta)*scale);}
  // Integrate a soft column of light up to this surface, using the closest
  // approach of the view ray to the shaft. Nearby trunks cut the light off.
  float beam(vec2 foot,vec3 dir,float dist,float width) {
    vec2 lean=vec2(.72,.36);
    vec2 offset=cameraPosition.xz-foot-cameraPosition.y*lean;
    vec2 slope=dir.xz-dir.y*lean;
    float t=-dot(offset,slope)/max(.01,dot(slope,slope));
    vec2 crossAt=offset+slope*t;
    float y=cameraPosition.y+dir.y*t;
    float weight=smoothstep(0.,3.,t)*smoothstep(-1.2,1.2,dist-t);
    weight*=smoothstep(0.,3.4,y)*(1.-smoothstep(6.,13.,y));
    float x=length(crossAt)/width;
    return weight*(exp(-x*x)+.31*exp(-x*x*.15));
  }
  float cutout(float alpha, float cutoff){
    #ifdef ALPHA_TO_COVERAGE
      float width=max(.001,fwidth(alpha))*.5;
      float coverage=smoothstep(cutoff-width,cutoff+width,alpha);
      if(coverage==0.)discard;
      return coverage;
    #else
      if(alpha<cutoff)discard;
      return 1.;
    #endif
  }
  void main(){
    // Open the canopy above the path when looking down from the library's
    // elevated presets. At ground level the same branches close overhead.
    #if defined(LEAF) || defined(WOOD) || defined(FAR) || defined(LITTER)
      if(cameraPosition.y>5. && p.y>1.45) {
        float open=smoothstep(5.,12.,cameraPosition.y);
        float corridor=abs(p.x-.055*p.z)+.95*sin(p.z*1.26+p.y*.6)+.37*sin(4.*p.x);
        float cutoff=1.56+smoothstep(6.,12.,corridor)*13.+(1.-open)*28.;
        if(p.y>cutoff && p.z>-18. && p.z<49.)discard;
      }
    #endif
    vec3 ray=p-cameraPosition;
    float dist=length(ray);
    vec3 eye=-ray/dist;
    vec3 N=normalize(n);
    vec3 L=normalize(vec3(.72,1.,.36));
    vec2 q=p.xz-p.y*L.xz/L.y;
    vec4 grain=sNoiseDual(q*.14);
    float spots=smoothstep(.43,.69,grain.r*.76+sNoise(q*.77).r*.24);
    float shaft=bell(q-vec2(-4.2,-1.4),.21)+bell(q-vec2(8.,-8.5),.13);
    float light=.14+1.45*spots+shaft;
    vec3 color;
    float coverage=1.;
    #ifdef FAR
      vec4 grove=texture2D(albedo,vUv);
      coverage=cutout(grove.a,.56);
      color=grove.rgb*vec3(.052,.123,.15);
    #endif
    #ifdef EARTH
      vec2 uv=p.xz*.30;
      vec4 soil=sNoiseDual(p.xz*.27);
      float verge=smoothstep(.6,1.65,vUv.x+.62*(soil.r-.45));
      vec3 mud=texture2D(albedo,uv).rgb;
      vec3 field=texture2D(duff,p.xz*.26).rgb;
      vec3 bump=texture2D(relief,uv).xyz*2.-1.;
      N=normalize(N+vec3(bump.x,0.,bump.y)*.67);
      color=mix(mud*vec3(.62,.91,1.45),field*vec3(.042,.122,.118),verge);
      color*=vec3(.53,.68,.84)*(.93+light*1.2)*vColor.x;
      // Shallow pools pick up a sliver of open sky. Fine breaks in that reflection
      // follow the normal map, then merge as the trail winds into the distance.
      vec2 ruts = p.xz*vec2(.62,1.8)+soil.rg*.47;
      vec2 film=sNoiseDual(ruts).rg;
      float wet=(1.-verge)*smoothstep(.43,.69,soil.r*.37+.63*film.x);
      float spec=pow(max(0.,dot(N,normalize(L+eye))),29.);
      float sky=smoothstep(.42,.78,film.y+bump.x*.8-bump.y*.38);
      float pool=bell(q-vec2(-1.,20.3),.35)+bell(q-vec2(-.12,27.6),.48);
      color+=vec3(.16,.25,.42)*wet*(spec+.08+.34*sky)*(.09+spots*.76+pool*1.25)*(.06+sky);
      color+=vec3(.011,.017,.021)*(1.-verge)*(.33+.7*soil.r);
      vec2 moonDir=normalize(L.xz);
      vec2 moonSide=vec2(-moonDir.y,moonDir.x);
      for(int i=0;i<3;i++){
        vec3 a=actors[i];vec2 diff=(p.xz-a.xy)/a.z;
        // Soft ground ambient occlusion spanning the stance, plus a directional moonlit cast shadow along -L.xz.
        float ao=.36*bell(diff,1.45)+.22*bell(diff,3.6);
        float along=dot(diff,-moonDir);
        float across=dot(diff,moonSide);
        float castS=.38*exp(-across*across*3.4)*smoothstep(-.35,.18,along)*exp(-pow(max(0.,along-.28),2.)*1.05);
        color*=max(.24,1.-ao-castS);
      }
    #endif
    #ifdef WOOD
      vec2 fibre=vUv+.076*(sNoiseDual(vUv*.98).rg-.5);
      vec3 bark=texture2D(albedo,fibre).rgb;
      bark*=.61+texture2D(albedo,vUv*vec2(3.,1.71)).rgb*3.14;
      vec3 bump=texture2D(relief,fibre).rgb*2.-1.;
      N=normalize(N+cross(N,vec3(0.,1.,.1))*bump.r*.95+vec3(0.,bump.g*.62,0.));
      float grainL=dot(bark,vec3(.28,.64,.08));
      float moss=smoothstep(.48,.71,sNoiseDual(p.xz*.47+p.y*.28).r+.21*N.y-.025*p.y);
      color=grainL*mix(vec3(.105,.184,.229),vec3(.108,.305,.121),moss)*vColor.rgb;
      float sheen=pow(max(0.,dot(N,normalize(L+eye))),11.);
      color+=sheen*vec3(.062,.123,.138)*smoothstep(.07,.36,grainL);
      if(vColor.w>.5){
        float radius=length(vUv);
        float rings=.8+.2*cos(121.*radius+grainL*8.);
        color=mix(vec3(.23,.133,.071)*rings*(.68+grainL*1.24),color,smoothstep(.81,.89,radius));
      }
    #endif
    #ifdef ROCK
      // Match the granite along the river. Project in metres on all three axes
      // so the flecks keep their scale across the crown and down the sides.
      vec3 w=N*N;
      w*=w;
      w/=w.x+w.y+w.z;
      vec3 tile=p*.57;
      vec3 stone=texture2D(albedo,tile.yz).rgb*w.x+texture2D(albedo,tile.xz).rgb*w.y+texture2D(albedo,tile.xy).rgb*w.z;
      float rockHeight=texture2D(relief,tile.yz).r*w.x+texture2D(relief,tile.xz).r*w.y+texture2D(relief,tile.xy).r*w.z;
      float mineral=dot(stone,vec3(.28,.61,.11));
      vec4 mottling=sNoiseTri(p,w,.52);
      float moss=smoothstep(.57,.92,.39*N.y+.56*mottling.r+.26*mottling.g+stone.g-stone.b);
      // Only the large boulders split along the bedding plane. UV stores radius and distance to that split.
      float joint=abs(vUv.y+.13*(mottling.r-.5)+.075*(rockHeight-.5));
      float crack=smoothstep(.65,1.3,vUv.x)*(1.-smoothstep(.002,.024,joint))*smoothstep(.25,.64,mottling.g);
      // Derive the small relief from the same surface that carries the lichen.
      float bump=.056*rockHeight+.009*mineral;
      vec3 dx=dFdx(p),dy=dFdy(p);
      vec3 u=cross(dy,N),v=cross(N,dx);
      float det=dot(dx,u);
      vec3 normal=normalize(N-sign(det)*(dFdx(bump)*u+dFdy(bump)*v)/max(abs(det),1e-10));
      float diffuse=max(0.,dot(normal,L));
      color=mix(vec3(.133,.19,.188),vec3(.084,.158,.101),moss)*(.022+mineral);
      color*=(.32+.22*max(0.,normal.y)+light*(.24+.89*diffuse))*(.48+.69*rockHeight)*vColor.rgb*(1.-.8*crack);
    #endif
    #ifdef WOOD
      float rim=pow(1.-abs(dot(eye,N)),3.);
      float key=max(0.,dot(L,N));
      color*=.18+(.4+key*1.54)*light;
      color+=vec3(.079,.182,.208)*rim*(.12+key)*light;
      color*=.46+.54*smoothstep(.0,.64,p.y);
      color+=vec3(.014,.059,.076)*rim*grain.g;
    #endif
    #ifdef LEAF
      #if defined(D20_TABLETOP) && NUM_CLIPPING_PLANES >= 4
        // Leave the inlay visible from the seat even where the ferns stand tall.
        for (int i = 0; i < 4; ++i) {
          float inset = clippingPlanes[i].w - dot(vClipPosition, clippingPlanes[i].xyz);
          if (inset < p.y * .72) discard;
        }
      #endif
      vec4 leaf=texture2D(albedo,vUv);
      coverage=cutout(leaf.a,.46);
      float value=dot(leaf.rgb,vec3(.25,.63,.12));
      color=mix(vec3(.013,.082,.062),vec3(.066,.219,.24),value)*value;
      color*=vColor.rgb*(.27+light*1.12);
    #endif
    #ifdef LITTER
      float vein=pow(max(0.,1.-abs(vUv.y-.5)*15.),3.);
      float variation=sNoise(p.xz*3.+p.y*1.3).g;
      float ribs=pow(abs(cos(23.*(vUv.x-.29*abs(vUv.y-.5)))),12.);
      float gloss=pow(abs(dot(N,normalize(L+eye))),13.);
      color=vColor.rgb*(.19+light*.79)*(.24+.82*variation+.34*vein+.19*ribs);
      color+=vec3(.04,.079,.088)*gloss*light*variation;
      color+=vec3(.022,.045,.053)*pow(1.-abs(dot(eye,N)),4.)*variation;
    #endif
    #ifdef GOLD
      float ribs=.65+.35*cos(81.68*vUv.x);
      float edge=pow(1.-abs(dot(eye,N)),1.6);
      color=vColor.rgb*(.22+.43*ribs+.85*edge);
    #else
      // Let the darks keep their detail. Cool the moonlit surfaces and roll
      // off their brightest reflections before adding the warm root lights.
      color*=vec3(.78,.8,.96)/(1.+color*1.35);
      color+=vec3(.001,.002,.004);
      for(int i=0;i<8;i++){
        vec3 d=p-embers[i];
        color+=vec3(.32,.095,.012)*exp(-dot(d,d)*8.6)*(.3+min(1.,color.g*25.));
      }
    #endif
    float above=smoothstep(6.,23.,cameraPosition.y);
    float depth=max(0.,dist-5.)*(1.-.86*above);
    float fog=1.-exp(-depth*depth*.00084);
    #ifdef EARTH
      fog*=.65+.35*smoothstep(24.,46.,dist);
    #endif
    #ifdef FAR
      fog*=.62+.33*smoothstep(24.,55.,dist);
    #endif
    vec3 middle=cameraPosition+ray*.68;
    float vapour=sNoiseDual(middle.xz*.042+middle.y*.028+clock*.002).r;
    float low=exp(-abs(middle.y-.92-vapour*.46)*.55);
    float gap=exp(-.034*middle.x*middle.x);
    // Only the low mist on the trail catches moonlight. Above it the
    // distant crowns recede into the same midnight blue as the horizon.
    vec3 haze=mix(vec3(.004,.012,.028),vec3(.026,.126,.218),(.15+gap*.85)*low*(.32+vapour*1.12));
    haze+=vec3(.004,.010,.023)*vapour;
    #ifdef D20_TABLETOP
      // This forest bakes its own moonlight. Shorten the haze path from above and
      // let a little of the tavern's firelight reach the wood, trail and ground cover.
      color*=vec3(2.68,2.1,1.06);
      color+=vec3(.017,.014,.004)*(.3+spots)*(.35+.65*max(0.,N.y));
      color=mix(color,haze,fog*.2);
    #else
    color=mix(color,haze,fog);
    float shafts=beam(vec2(-2.,19.),-eye,dist,.34)+.48*beam(vec2(-3.24,19.18),-eye,dist,.13)+.24*beam(vec2(-1.12,19.37),-eye,dist,.105)
       +.72*beam(vec2(1.4,26.),-eye,dist,.95)+beam(vec2(-4.2,-1.4),-eye,dist,.89)
       +beam(vec2(8.,-8.5),-eye,dist,1.14)+.56*beam(vec2(5.85,-8.),-eye,dist,.25);
    color+=vec3(.023,.055,.086)*shafts*(.41+.72*vapour)*(1.-above);
    #endif
    gl_FragColor=vec4(color,coverage);
  }
`

export async function palette(stage: Stage, embers: THREE.Vector3[], files: NonNullable<Look["valkarr"]>) {
  const loader = new THREE.TextureLoader()
  const maps: THREE.Texture[] = []
  const map = async (path: string, normal = false) => {
    const texture = await loader.loadAsync(served(path))
    maps.push(texture)
    texture.colorSpace = normal ? THREE.NoColorSpace : THREE.SRGBColorSpace
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping
    texture.anisotropy = 4
    return texture
  }
  const [bark, barkNormal, soil, soilNormal, duff, leaf, far, granite, grain] = await Promise.all([
    map("/stage/textures/bark-oak.jpg"),
    map("/stage/textures/bark-oak-normal.jpg", true),
    map(files.soil),
    map(files.soilNormal, true),
    map(files.duff),
    map(files.foliage),
    map(files.distance),
    // Older desktop downloads predate the two stone maps.
    files.granite && map(files.granite),
    files.grain && map(files.grain, true),
  ])
  const actors = Array.from({ length: 3 }, () => new THREE.Vector3(500, 500, 1))
  const surface = (type: string, albedo?: THREE.Texture, relief?: THREE.Texture) =>
    new THREE.ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fragment,
      defines: { [type]: 1 },
      userData: { alphaToCoverageOnMsaa: type === "LEAF" || type === "FAR" },
      uniforms: {
        tStageNoise: stage.shared.noiseMap,
        clock: stage.shared.time,
        albedo: { value: albedo },
        relief: { value: relief },
        duff: { value: duff },
        actors: { value: actors },
        embers: { value: embers },
      },
      side: THREE.DoubleSide,
    })
  const earth = surface("EARTH", soil, soilNormal)
  earth.onBeforeRender = () => {
    actors.forEach((v, i) => {
      const m = stage.cast[i]
      if (m && stage.isOnStage(m.id)) v.set(m.x, m.z, m.height * 0.58)
      else v.set(500, 500, 1)
    })
  }
  return {
    materials: {
      earth,
      far: surface("FAR", far),
      wood: surface("WOOD", bark, barkNormal),
      rock: surface("ROCK", granite || soil, grain || soilNormal),
      leaf: surface("LEAF", leaf),
      litter: surface("LITTER"),
      gold: surface("GOLD"),
    },
    release: () => maps.forEach((t) => t.dispose()),
  }
}
