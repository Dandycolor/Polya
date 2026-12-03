/* Scratched paint: a procedural PBR material — a painted coat over polished metal.
   Everything is generated in object space (triplanar), so it runs through any shape with no UVs:
   - scratches: two layers of random line segments (long ones + fine hairlines) with a main
     direction and spread; each line tapers at the ends and cuts a groove into the normal
   - chips: fbm patches where the paint has flaked off, with a ragged, slightly raised edge
   - wear: a soft fbm thinning of the paint (scuffed, half-worn areas)
   Through every scratch / chip the metal underneath shows: full metalness, its own colour and
   polish, with a faint brushed streak. The paint keeps its own roughness and a clearcoat.
   Hue rotates the paint colour. */

import * as THREE from "three"
import { HUE_GLSL } from "@/lib/hue-shift"

export interface ScratchSettings {
  enabled: boolean
  paint: string
  metal: string
  hue: number
  scale: number // overall pattern scale 0.3…3
  scratches: number // amount 0…1
  length: number // 0…1
  width: number // 0…1
  direction: number // main direction, degrees
  spread: number // 0 = all parallel … 1 = any direction
  hairlines: number // amount of fine hairline scratches 0…1
  depth: number // groove depth (normal) 0…1
  chips: number // flaked-off paint 0…1
  chipSize: number // 0…1
  wear: number // soft worn-through areas 0…1
  paintRough: number
  gloss: number // clearcoat on the paint 0…1
  metalRough: number // polish of the metal underneath
  brushed: number // brushed streaks in the metal 0…1
  seed: number
}

export const SCRATCH_PRESETS: { name: string; paint: string; metal: string }[] = [
  { name: "Red", paint: "#e8342b", metal: "#dfe2e6" },
  { name: "Signal", paint: "#f2c12e", metal: "#a9aeb4" },
  { name: "Teal", paint: "#1d8584", metal: "#d6dadf" },
  { name: "Navy", paint: "#1e3767", metal: "#eef1f4" },
  { name: "Black", paint: "#151619", metal: "#e7c47c" },
  { name: "Cream", paint: "#ece2cc", metal: "#d18b5c" },
  { name: "Mint", paint: "#9edfc3", metal: "#d6b45e" },
  { name: "Pink", paint: "#f09bb6", metal: "#e2e4e8" },
  { name: "Army", paint: "#4d5a35", metal: "#b8bcc0" },
]

export const SCRATCH_DEFAULT: ScratchSettings = {
  enabled: false,
  paint: SCRATCH_PRESETS[0].paint,
  metal: SCRATCH_PRESETS[0].metal,
  hue: 0,
  scale: 1,
  scratches: 0.55,
  length: 0.6,
  width: 0.35,
  direction: 30,
  spread: 0.7,
  hairlines: 0.7,
  depth: 0.5,
  chips: 0.2,
  chipSize: 0.3,
  wear: 0.15,
  paintRough: 0.38,
  gloss: 0.5,
  metalRough: 0.28,
  brushed: 0.4,
  seed: 7,
}

const GLSL = /* glsl */ `
uniform vec3 smPaint; uniform vec3 smMetalC;
uniform float smScale; uniform float smAmount; uniform float smLen; uniform float smWidth;
uniform float smDir; uniform float smSpread; uniform float smHair; uniform float smDepth;
uniform float smChips; uniform float smChipSize; uniform float smWear;
uniform float smPaintRough; uniform float smMetalRough; uniform float smBrushed; uniform float smSeed;
varying vec3 vSmObj;
varying vec3 vSmN;
float smExpose;   // 0 = paint … 1 = bare metal
float smHeight;   // for the groove normal
float smStreak;   // brushed streak in the metal

vec3 smHash3(vec2 p) {
  vec3 q = vec3(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)), dot(p, vec2(419.2, 371.9)));
  return fract(sin(q + smSeed) * 43758.5453);
}
float smVnoise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float n = dot(i, vec3(1.0, 57.0, 113.0)) + smSeed * 7.13;
  #define SMH(o) fract(sin(n + dot(o, vec3(1.0, 57.0, 113.0))) * 43758.5453)
  return mix(mix(mix(SMH(vec3(0,0,0)), SMH(vec3(1,0,0)), f.x), mix(SMH(vec3(0,1,0)), SMH(vec3(1,1,0)), f.x), f.y),
             mix(mix(SMH(vec3(0,0,1)), SMH(vec3(1,0,1)), f.x), mix(SMH(vec3(0,1,1)), SMH(vec3(1,1,1)), f.x), f.y), f.z);
  #undef SMH
}
float smFbm(vec3 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { s += a * smVnoise(p); p = p * 2.03 + 11.7; a *= 0.5; }
  return s;
}

// one layer of scratches in a 2D projection: random tapered segments, one candidate per cell.
// x = coverage 0…1 (antialiased), yz = analytic gradient of the groove height (for the normal —
// smooth per pixel, unlike screen-space derivatives which step in 2×2 blocks)
vec3 smLayer(vec2 p, float density, float len, float width, float layerSeed) {
  vec2 cell = floor(p), f = fract(p);
  float aa = length(fwidth(p)) * 0.75 + 1e-5;
  float m = 0.0;
  vec2 grad = vec2(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 o = vec2(float(x), float(y));
    vec3 h = smHash3(cell + o + layerSeed);
    if (h.z > density) continue;
    vec3 g = smHash3(cell + o + layerSeed + 17.0);
    float ang = smDir + (g.x - 0.5) * smSpread * 3.14159;
    vec2 d = vec2(cos(ang), sin(ang));
    float L = len * (0.35 + 0.65 * g.y);
    vec2 a = o + h.xy - d * L * 0.5;
    vec2 pa = f - a;
    float t = clamp(dot(pa, d) / L, 0.0, 1.0);
    vec2 off = pa - d * t * L;
    float dist = length(off);
    float hw = 0.5 * width * (0.4 + 0.9 * g.z) * pow(sin(3.14159 * t), 0.6);
    float cov = 1.0 - smoothstep(hw - aa * 0.5, hw + aa * 0.5, dist);
    if (cov > m) {
      m = cov;
      // rounded groove: height = -(1 - (dist/R)^2) inside R → gradient points away from the axis
      float R = hw + aa;
      float q = clamp(dist / R, 0.0, 1.0);
      grad = (dist > 1e-6 && q < 1.0) ? (2.0 * q / R) * (off / dist) : vec2(0.0);
    }
  }
  return vec3(m, grad);
}

// returns coverage + 2D height gradient of all scratch layers in one projection
vec3 smScratches2D(vec2 p) {
  vec3 c = smLayer(p, smAmount * 0.85, 0.35 + smLen * 1.3, 0.004 + smWidth * 0.03, 0.0);
  vec3 f1 = smLayer(p * 3.1 + 5.3, smHair, 0.3 + smLen * 1.2, 0.002 + smWidth * 0.012, 41.0);
  vec3 f2 = smLayer(p * 6.7 + 9.1, smHair * 0.8, 0.25 + smLen, 0.0015 + smWidth * 0.008, 83.0);
  f1 = vec3(f1.x * 0.85, f1.yz * 3.1 * 0.5);
  f2 = vec3(f2.x * 0.6, f2.yz * 6.7 * 0.3);
  vec3 r = c;
  if (f1.x > r.x) r = f1;
  if (f2.x > r.x) r = f2;
  return r;
}

vec3 smGrad;      // object-space gradient of the groove height

void smCompute() {
  vec3 P = vSmObj * (1.6 / smScale);
  vec3 w = pow(abs(normalize(vSmN)), vec3(4.0));
  w /= (w.x + w.y + w.z);
  vec3 sx = smScratches2D(P.zy), sy = smScratches2D(P.xz + 31.0), sz = smScratches2D(P.xy + 67.0);
  float s = sx.x * w.x + sy.x * w.y + sz.x * w.z;
  // lift each projection's 2D gradient back to 3D (zy → (0,y,z), xz → (x,0,z), xy → (x,y,0))
  smGrad = (vec3(0.0, sx.z, sx.y) * w.x + vec3(sy.y, 0.0, sy.z) * w.y + vec3(sz.y, sz.z, 0.0) * w.z) * (1.6 / smScale);

  // flaked-off chips with a ragged edge
  float cn = smFbm(P * (2.2 / (0.2 + smChipSize)) + 3.0);
  float edgeN = smFbm(P * 9.0) * 0.12;
  float ct = 0.74 - smChips * 0.3;
  float aaC = fwidth(cn) + 1e-4;
  float chip = smChips > 0.001 ? smoothstep(ct - aaC, ct + aaC, cn + edgeN) : 0.0;

  // soft worn-through areas
  float wn = smFbm(P * 0.9 + 19.0);
  float wt = 0.78 - smWear * 0.4;
  float wear = smWear > 0.001 ? smoothstep(wt, wt + 0.12, wn) * smoothstep(0.25, 0.75, smFbm(P * 14.0)) : 0.0;

  smExpose = clamp(max(max(s, chip), wear * 0.9), 0.0, 1.0);
  // grooves go down, chip edges stand up a touch (paint thickness)
  smHeight = -s * smDepth;
  smStreak = smVnoise(vec3(P.x * 2.0, P.y * 160.0, P.z * 2.0)) * smVnoise(vec3(P.z * 3.0, P.x * 3.0, P.y * 90.0));
}
`

export function createScratchMaterial() {
  const m = new THREE.MeshPhysicalMaterial({
    name: "kk-scratch",
    color: 0xffffff,
    roughness: 0.4,
    metalness: 0,
    clearcoat: 0.5,
    clearcoatRoughness: 0.12,
  })
  const u = {
    smPaint: { value: new THREE.Color() },
    smMetalC: { value: new THREE.Color() },
    smScale: { value: 1 },
    smAmount: { value: 0.5 },
    smLen: { value: 0.6 },
    smWidth: { value: 0.35 },
    smDir: { value: 0.5 },
    smSpread: { value: 0.7 },
    smHair: { value: 0.5 },
    smDepth: { value: 0.5 },
    smChips: { value: 0.3 },
    smChipSize: { value: 0.45 },
    smWear: { value: 0.15 },
    smPaintRough: { value: 0.38 },
    smMetalRough: { value: 0.18 },
    smBrushed: { value: 0.4 },
    smSeed: { value: 0 },
    uHueShift: { value: 0 },
  }
  m.userData.sm = u
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u)
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vSmObj;\nvarying vec3 vSmN;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSmObj = position;\nvSmN = normal;")
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform mat3 normalMatrix;\n" + GLSL + HUE_GLSL)
      .replace(
        "#include <map_fragment>",
        /* glsl */ `
  smCompute();
  {
    vec3 smP = smPaint;
    if (uHueShift != 0.0) smP = kkHueShift(smP, uHueShift);
    vec3 smM = smMetalC * (1.0 - smBrushed * 0.25 + smBrushed * 0.35 * smStreak);
    diffuseColor.rgb *= mix(smP, smM, smExpose);
  }
`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        "#include <roughnessmap_fragment>\nroughnessFactor = mix(smPaintRough, clamp(smMetalRough * (1.0 + smBrushed * (smStreak - 0.3)), 0.02, 1.0), smExpose);",
      )
      .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor = smExpose;")
      .replace(
        "#include <normal_fragment_maps>",
        /* glsl */ `#include <normal_fragment_maps>
  {
    // analytic groove normal: tilt the normal against the object-space height gradient
    vec3 smGv = normalMatrix * smGrad;
    smGv -= dot(smGv, normal) * normal;
    vec3 smT = smGv * smDepth * 0.008;
    normal = normalize(normal - smT / max(1.0, length(smT) / 1.2));
  }
`,
      )
      .replace("#include <lights_physical_fragment>", "#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\n  material.clearcoat *= 1.0 - smExpose;\n#endif")
  }
  m.customProgramCacheKey = () => "kk-scratch-2"
  return m
}

export function updateScratchMaterial(m: THREE.MeshPhysicalMaterial, s: ScratchSettings) {
  const u = m.userData.sm
  u.smPaint.value.set(s.paint)
  u.smMetalC.value.set(s.metal)
  u.smScale.value = s.scale
  u.smAmount.value = s.scratches
  u.smLen.value = s.length
  u.smWidth.value = s.width
  u.smDir.value = (s.direction * Math.PI) / 180
  u.smSpread.value = s.spread
  u.smHair.value = s.hairlines
  u.smDepth.value = s.depth
  u.smChips.value = s.chips
  u.smChipSize.value = s.chipSize
  u.smWear.value = s.wear
  u.smPaintRough.value = s.paintRough
  u.smMetalRough.value = s.metalRough
  u.smBrushed.value = s.brushed
  u.smSeed.value = (s.seed % 1000) * 1.618
  u.uHueShift.value = s.hue
  m.clearcoat = s.gloss
}
