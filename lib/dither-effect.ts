/* Pixel dither — the pixel-art post pass from the Gaussian-splat forest demo:
   the frame is snapped to big pixels, an ordered 4×4 Bayer pattern is added and every pixel is
   pushed to the nearest colour of a palette ("Original" = the frame's own colours cut to a few
   levels per channel). Works on the display-ready (sRGB) frame, so palette colours are matched
   exactly as they look. Alpha is kept, so transparent PNG export still works. */

import * as THREE from "three"
import { Effect } from "postprocessing"

export const MAX_PAL = 32

const hex = (s: string) => s.split(" ")

export const DITHER_PALETTES: { name: string; c: string[] }[] = [
  { name: "Original", c: [] },
  { name: "1-bit", c: hex("0a0a0a f2efe6") },
  { name: "Game Boy", c: hex("0f380f 306230 8bac0f 9bbc0f") },
  { name: "PICO-8", c: hex("000000 1d2b53 7e2553 008751 ab5236 5f574f c2c3c7 fff1e8 ff004d ffa300 ffec27 00e436 29adff 83769c ff77a8 ffccaa") },
  // the splat demo's palettes
  { name: "Swamp", c: hex("050807 0a1210 101c17 162a21 1d3a2c 284f3a 38684a 548556 7fa35f b5c57c 0c181d 142d36 1e464e 2d6767 4f9287 16100b 2a1b11 472d17 6b421f 98602a c88934 f0b94f ffe28c 8f917e") },
  { name: "Moss", c: hex("050908 0e1d18 1a3628 2d573a 5a8048 9daa62 cf8a30 ffd982") },
  { name: "Rust", c: hex("090706 19110f 2b1b15 44271b 633922 8a5128 b47030 dc9a40 f6cc72 1d2d27 39594a 7a9a78") },
  { name: "Moon", c: hex("04060b 0a111e 111f34 1a304e 274568 395f84 557f9f 7fa3b8 b1c9d1 e2eeee 19130f 392517 693f1f a76927 e0a040 ffe2a2") },
  { name: "Acid", c: hex("030504 0a140c 143016 1f5220 3a7d2a 6fb035 b6e04a f2ff9a 3b1730 ff7a3a") },
]

const frag = /* glsl */ `
uniform float uPx;
uniform float uDither;
uniform float uLevels;
uniform int uPalN;
uniform vec3 uPal[${MAX_PAL}];

// ordered 4×4 Bayer threshold, 0…15/16
float kkBayer2(vec2 a) { a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
float kkBayer(vec2 a) { return kkBayer2(0.5 * a) * 0.25 + kkBayer2(a); }

// sample every screen pixel from the centre of its big pixel
void mainUv(inout vec2 uv) {
  vec2 cell = resolution / uPx;
  uv = (floor(uv * cell) + 0.5) / cell;
}

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec2 cellId = floor(uv * resolution / uPx);
  float b = kkBayer(cellId);
  vec3 c = max(inputColor.rgb, 0.0);
  if (uPalN > 0) {
    c += (b - 0.47) * uDither * 0.2;
    float best = 1e9;
    vec3 bc = c;
    for (int i = 0; i < ${MAX_PAL}; i++) {
      if (i >= uPalN) break;
      // perceptual-ish weights: green differences count most, blue least
      vec3 e = (c - uPal[i]) * vec3(0.9, 1.15, 0.75);
      float d = dot(e, e);
      if (d < best) { best = d; bc = uPal[i]; }
    }
    c = bc;
  } else {
    float n = uLevels - 1.0;
    c = floor(clamp(c + (b - 0.47) * uDither / n, 0.0, 1.0) * n + 0.5) / n;
  }
  outputColor = vec4(c, inputColor.a);
}
`

export class DitherEffect extends Effect {
  constructor() {
    super("KkDitherEffect", frag, {
      uniforms: new Map<string, THREE.Uniform>([
        ["uPx", new THREE.Uniform(4)],
        ["uDither", new THREE.Uniform(0.55)],
        ["uLevels", new THREE.Uniform(4)],
        ["uPalN", new THREE.Uniform(0)],
        ["uPal", new THREE.Uniform(Array.from({ length: MAX_PAL }, () => new THREE.Vector3()))],
      ]),
    })
  }

  /** px: big-pixel size in device pixels; amount 0…1; levels 2…16 (Original only); palette index */
  set(px: number, amount: number, levels: number, palette: number) {
    const u = this.uniforms
    u.get("uPx")!.value = Math.max(1, px)
    u.get("uDither")!.value = amount
    u.get("uLevels")!.value = Math.max(2, levels)
    const cols = DITHER_PALETTES[palette]?.c ?? []
    u.get("uPalN")!.value = Math.min(cols.length, MAX_PAL)
    const arr = u.get("uPal")!.value as THREE.Vector3[]
    const tmp = new THREE.Color()
    cols.slice(0, MAX_PAL).forEach((h, i) => {
      tmp.setHex(parseInt(h, 16), THREE.LinearSRGBColorSpace) // raw sRGB numbers: the chain is in display space
      arr[i].set(tmp.r, tmp.g, tmp.b)
    })
  }
}
