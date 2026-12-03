/* Spectral aberration: the frame is smeared along a direction in N steps and every step is tinted
   with its own colour of the spectrum, so edges split into a rainbow and bright areas streak.
   - radial: the smear runs outward from a centre point (zoom-burst, stronger toward the edges)
   - linear: one direction for the whole frame
   Power = length of the smear, Steps = samples (more = smoother rainbow), Saturation = how
   colourful the split is (0 = plain blur), Opacity = mix with the clean frame, Falloff = keeps a
   clean area around the centre. Weights are normalised per channel, so white stays white. */

import * as THREE from "three"
import { Effect, EffectAttribute } from "postprocessing"

const MAX_STEPS = 48

const frag = /* glsl */ `
uniform float uPower;
uniform float uSteps;
uniform float uSat;
uniform float uOpacity;
uniform float uMode;     // 0 radial · 1 linear
uniform vec2 uCenter;
uniform vec2 uDir;
uniform float uFalloff;

vec3 kkSpectrum(float t) {
  // violet → blue → green → yellow → red
  vec3 c = clamp(vec3(abs(t * 6.0 - 3.0) - 1.0, 2.0 - abs(t * 6.0 - 2.0), 2.0 - abs(t * 6.0 - 4.0)), 0.0, 1.0);
  return c.bgr;
}

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec2 aspect = vec2(resolution.x / resolution.y, 1.0);
  vec2 delta;
  float k = 1.0;
  if (uMode < 0.5) {
    vec2 d = (uv - uCenter) * aspect;
    float r = length(d);
    k = smoothstep(uFalloff * 0.6, uFalloff * 0.6 + 0.35, r);
    delta = (uv - uCenter) * uPower * 0.6 * k;
  } else {
    delta = uDir / aspect * uPower * 0.1;
  }
  vec3 acc = vec3(0.0), wsum = vec3(0.0);
  float a = 0.0;
  float n = max(uSteps, 2.0);
  // per-pixel jitter of the sample positions hides the step banding (reads as fine grain instead)
  float jit = fract(sin(dot(uv * resolution, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  for (int i = 0; i < ${MAX_STEPS}; i++) {
    if (float(i) >= n) break;
    float t = float(i) / (n - 1.0);
    float tj = clamp(t + jit / n, 0.0, 1.0);
    vec4 s = texture2D(inputBuffer, uv - delta * (tj - (uMode < 0.5 ? 0.0 : 0.5)));
    vec3 w = mix(vec3(1.0), kkSpectrum(t), uSat);
    acc += s.rgb * w;
    wsum += w;
    a += s.a;
  }
  vec4 smeared = vec4(acc / max(wsum, vec3(1e-4)), a / n);
  outputColor = mix(inputColor, smeared, uOpacity);
}
`

export class AberrationEffect extends Effect {
  constructor() {
    super("KkAberrationEffect", frag, {
      attributes: EffectAttribute.CONVOLUTION,
      uniforms: new Map<string, THREE.Uniform>([
        ["uPower", new THREE.Uniform(0.3)],
        ["uSteps", new THREE.Uniform(12)],
        ["uSat", new THREE.Uniform(1)],
        ["uOpacity", new THREE.Uniform(1)],
        ["uMode", new THREE.Uniform(0)],
        ["uCenter", new THREE.Uniform(new THREE.Vector2(0.5, 0.5))],
        ["uDir", new THREE.Uniform(new THREE.Vector2(1, 0))],
        ["uFalloff", new THREE.Uniform(0.3)],
      ]),
    })
  }

  set(o: { power: number; steps: number; saturation: number; opacity: number; mode: "radial" | "linear"; x: number; y: number; angle: number; falloff: number }) {
    const u = this.uniforms
    u.get("uPower")!.value = o.power
    u.get("uSteps")!.value = Math.min(MAX_STEPS, Math.max(2, Math.round(o.steps)))
    u.get("uSat")!.value = o.saturation
    u.get("uOpacity")!.value = o.opacity
    u.get("uMode")!.value = o.mode === "radial" ? 0 : 1
    ;(u.get("uCenter")!.value as THREE.Vector2).set(o.x, o.y)
    const a = (o.angle * Math.PI) / 180
    ;(u.get("uDir")!.value as THREE.Vector2).set(Math.cos(a), Math.sin(a))
    u.get("uFalloff")!.value = o.falloff
  }
}
