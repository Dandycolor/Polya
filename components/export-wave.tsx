"use client"

/* Export wave: a strong iridescent flash blooms at the Export button, then runs off along the window
   edges in both directions (along the top and down the right side), quickly losing strength and
   height, and dies out in the opposite corner.
   Two click-through layers driven from one rAF loop:
   - flares: a small WebGL shader. The burst is a big soft flare round the button; along the frame,
     for every pixel the position along the perimeter and the distance from the button measured
     along it — the lit part is what the two fronts have passed (bright head at each front), its
     width and brightness ride two noise fields (uneven tongues) and fall off fast with distance.
     The four edge terms are blended so corners turn without a seam.
   - refract: frosted glass with dispersion over the content — backdrop blur + saturation and an
     SVG displacement that bends R, G and B a little differently; masked to a hot spot round the
     button (the burst) plus the edge band inside a disc growing with the fronts.
   Rendered into <body> with no mix-blend-mode — both would isolate the layer and blind the
   backdrop refraction. Backdrop url() filters are Chromium-only; elsewhere: blur only.
   prefers-reduced-motion: a short, still rim flash. */

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react"
import { createPortal } from "react-dom"

export type ExportWaveHandle = { play: (x: number, y: number) => void }

const DUR = 2600 // ms, whole effect
const TRAVEL = 1150 // ms, fronts from the button to the far corner

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const smooth = (a: number, b: number, t: number) => {
  const x = clamp((t - a) / (b - a))
  return x * x * (3 - 2 * x)
}
const easeOut = (t: number) => 1 - Math.pow(1 - t, 2.6)

const FLARE_FS = /* glsl */ `
precision highp float;
uniform vec2 uRes;      // CSS px
uniform float uDpr;     // canvas px per CSS px
uniform float uT;       // seconds
uniform float uA;       // overall fade
uniform float uSeed;
uniform float uS0;      // button position along the perimeter (CSS px)
uniform float uFront;   // how far the fronts have run (CSS px along the perimeter)
uniform float uReach;   // longest distance along the perimeter from the button
uniform vec2 uOrigin;   // the button (CSS px)
uniform float uBurst;   // the flash at the button 0…1
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) { return vn(p) * 0.55 + vn(p * 2.1 + 7.3) * 0.3 + vn(p * 4.3 + 1.7) * 0.15; }
void main() {
  vec2 R = uRes;
  vec2 p = vec2(gl_FragCoord.x, uRes.y * uDpr - gl_FragCoord.y) / uDpr; // CSS coords, y down
  float P = 2.0 * (R.x + R.y);
  // smooth distance to the frame (no hard diagonal seams in the corners)
  const float K = 22.0;
  float d = max(0.0, -K * log(exp(-p.x / K) + exp(-(R.x - p.x) / K) + exp(-p.y / K) + exp(-(R.y - p.y) / K)));
  // position along the perimeter, clockwise from the top-left corner, for each of the four edges;
  // the terms are blended by closeness to each edge, so the corners turn without a seam
  float dt = p.y, dr = R.x - p.x, db = R.y - p.y, dl = p.x;
  vec4 S = vec4(p.x, R.x + p.y, R.x + R.y + (R.x - p.x), 2.0 * R.x + R.y + (R.y - p.y));
  vec4 Wt = exp(-vec4(dt, dr, db, dl) / 14.0);
  Wt /= (Wt.x + Wt.y + Wt.z + Wt.w);
  float strength = 0.0, width = 0.0, hue = 0.0, headSum = 0.0;
  for (int e = 0; e < 4; e++) {
    float s = e == 0 ? S.x : e == 1 ? S.y : e == 2 ? S.z : S.w;
    float w = e == 0 ? Wt.x : e == 1 ? Wt.y : e == 2 ? Wt.z : Wt.w;
    float ds = abs(s - uS0);
    ds = min(ds, P - ds); // the shorter way round = which front reaches it
    float k = ds / max(uReach, 1.0);
    // passed by a front, a bright head right at the front, weaker the further from the button
    float passed = 1.0 - smoothstep(uFront - 160.0, uFront + 10.0, ds);
    float head = exp(-pow((ds - uFront) / 90.0, 2.0)) * step(uFront, uReach + 200.0);
    // loses strength and height fast on the way: most of it is spent near the button
    float decay = mix(1.0, 0.1, pow(smoothstep(0.0, 1.0, k), 0.55));
    // uneven tongues travelling along the frame
    float u = s / P;
    float n = fbm(vec2(u * 26.0 - uT * 0.9, uT * 0.7 + uSeed));
    float m = fbm(vec2(u * 61.0 + uT * 1.6, uT * 1.3 + uSeed * 3.1));
    float tongue = smoothstep(0.32, 0.8, n);
    strength += w * (passed * (0.3 + 0.9 * tongue) + head * 1.1) * decay;
    width += w * ((5.0 + 150.0 * tongue * (0.55 + 0.6 * m)) * decay * decay + head * 50.0 * decay * decay + 4.0);
    hue += w * (u * 2.0 + n * 0.6);
    headSum += w * head;
  }
  float glow = exp(-d / max(width, 1.0)) * strength + exp(-d / 4.0) * strength * 0.5;
  // the burst: a big soft flare blooming at the button, hugging the edge it sits on
  float bd = length((p - uOrigin) * vec2(1.0, 1.25));
  float burst = uBurst * exp(-bd / (90.0 + 150.0 * uBurst)) * exp(-d / 70.0);
  glow += burst * 0.9;
  vec3 col = 0.68 + 0.32 * cos(6.28318 * (hue + uT * 0.15 + vec3(0.0, 0.33, 0.67)));
  col = mix(col, vec3(1.0), exp(-d / 4.0) * 0.6 + headSum * 0.25 + burst * 0.35);
  float a = clamp(glow * uA, 0.0, 1.0);
  gl_FragColor = vec4(col * a, a);
}
`

function makeFlares(cv: HTMLCanvasElement) {
  const gl = cv.getContext("webgl", { premultipliedAlpha: true, alpha: true, antialias: false })
  if (!gl) return null
  const sh = (type: number, src: string) => {
    const s = gl.createShader(type)!
    gl.shaderSource(s, src)
    gl.compileShader(s)
    return s
  }
  const pr = gl.createProgram()!
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, "attribute vec2 a; void main(){ gl_Position = vec4(a, 0.0, 1.0); }"))
  gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FLARE_FS))
  gl.linkProgram(pr)
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null
  const buf = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buf)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const loc = gl.getAttribLocation(pr, "a")
  const U = Object.fromEntries(["uRes", "uDpr", "uT", "uA", "uSeed", "uS0", "uFront", "uReach", "uOrigin", "uBurst"].map((n) => [n, gl.getUniformLocation(pr, n)]))
  return {
    draw(o: { W: number; H: number; dpr: number; t: number; a: number; seed: number; s0: number; front: number; reach: number; ox?: number; oy?: number; burst?: number }) {
      gl.viewport(0, 0, cv.width, cv.height)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      if (o.a <= 0.001) return
      gl.useProgram(pr)
      gl.bindBuffer(gl.ARRAY_BUFFER, buf)
      gl.enableVertexAttribArray(loc)
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
      gl.uniform2f(U.uRes, o.W, o.H)
      gl.uniform1f(U.uDpr, o.dpr)
      gl.uniform1f(U.uT, o.t)
      gl.uniform1f(U.uA, o.a)
      gl.uniform1f(U.uSeed, o.seed)
      gl.uniform1f(U.uS0, o.s0)
      gl.uniform1f(U.uFront, o.front)
      gl.uniform1f(U.uReach, o.reach)
      gl.uniform2f(U.uOrigin, o.ox ?? 0, o.oy ?? 0)
      gl.uniform1f(U.uBurst, o.burst ?? 0)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },
  }
}

/** Where a point lands on the window perimeter (clockwise from the top-left corner). */
function perimeterPos(x: number, y: number, W: number, H: number) {
  const dt = y, dr = W - x, db = H - y, dl = x
  const m = Math.min(dt, dr, db, dl)
  if (m === dt) return x
  if (m === dr) return W + y
  if (m === db) return W + H + (W - x)
  return 2 * W + H + (H - y)
}

export const ExportWave = forwardRef<ExportWaveHandle, { dark?: boolean }>(function ExportWave({ dark }, ref) {
  const [host, setHost] = useState<HTMLElement | null>(null)
  useEffect(() => setHost(document.body), [])
  const root = useRef<HTMLDivElement>(null)
  const flareCv = useRef<HTMLCanvasElement>(null)
  const flares = useRef<ReturnType<typeof makeFlares> | undefined>(undefined)
  const dispG = useRef<SVGFEDisplacementMapElement>(null)
  const offR = useRef<SVGFEOffsetElement>(null)
  const offB = useRef<SVGFEOffsetElement>(null)
  const smear = useRef<SVGFEGaussianBlurElement>(null)
  const turbRim = useRef<SVGFETurbulenceElement>(null)
  const raf = useRef(0)

  useImperativeHandle(ref, () => ({
    play(x, y) {
      const el = root.current
      const fc = flareCv.current
      if (!el || !fc) return
      cancelAnimationFrame(raf.current)
      const W = window.innerWidth
      const H = window.innerHeight
      const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
      const dpr = Math.min(window.devicePixelRatio || 1, 2) * 0.5 // the glow is soft: half resolution
      fc.width = Math.round(W * dpr)
      fc.height = Math.round(H * dpr)
      if (flares.current === undefined) flares.current = makeFlares(fc)
      const seed = Math.random() * 50
      const s0 = perimeterPos(x, y, W, H)
      const P = 2 * (W + H)
      const reach = P / 2 // the far point is half the perimeter away, whichever way round
      // the refraction disc grows from the button to the farthest corner
      const far = Math.max(Math.hypot(x, y), Math.hypot(W - x, y), Math.hypot(x, H - y), Math.hypot(W - x, H - y))
      el.style.setProperty("--wx", `${x}px`)
      el.style.setProperty("--wy", `${y}px`)
      el.dataset.on = "1"
      const t0 = performance.now()
      const slow = (window as unknown as { __xwaveSlow?: number }).__xwaveSlow || 1 // dev: slow-motion for checks
      const frame = (now: number) => {
        const ms = (now - t0) / slow
        const t = ms / DUR
        const tr = reduce ? 1 : easeOut(clamp(ms / TRAVEL))
        const front = tr * (reach + 220)
        const fade = (reduce ? smooth(0, 0.08, t) : smooth(0, 0.03, t)) * (1 - smooth(0.5, 1, t))
        // the flash at the button: blooms in ~150ms, then dies down as the fronts run off
        const burst = reduce ? 0 : smooth(0, 0.06, t) * (1 - smooth(0.12, 0.6, t))
        el.style.setProperty("--wrim", fade.toFixed(3))
        el.style.setProperty("--wburst", burst.toFixed(3))
        el.style.setProperty("--wf", `${(tr * (far + 200)).toFixed(1)}px`)
        // glass: a light frost underneath, then a strong lens warp + RGB split + smear on top
        const blurPx = 3 + 19 * Math.max(burst, fade * 0.55)
        el.style.setProperty("--wblur", `${blurPx.toFixed(1)}px`)
        const warp = 56 * burst + 30 * fade
        const split = 1 + 4 * burst + 2 * fade
        dispG.current?.setAttribute("scale", warp.toFixed(1))
        offR.current?.setAttribute("dx", (-split).toFixed(1))
        offR.current?.setAttribute("dy", (-split * 0.35).toFixed(1))
        offB.current?.setAttribute("dx", split.toFixed(1))
        offB.current?.setAttribute("dy", (split * 0.35).toFixed(1))
        // the bent copy is frosted as much as the layer under it, so where the two blend there's no sharp ghost
        smear.current?.setAttribute("stdDeviation", (blurPx * 0.85).toFixed(2))
        turbRim.current?.setAttribute("baseFrequency", `${(0.0035 + 0.0012 * Math.sin(ms * 0.0021)).toFixed(5)} ${(0.005 + 0.0015 * Math.cos(ms * 0.0017)).toFixed(5)}`)
        flares.current?.draw({ W, H, dpr, t: ms / 1000, a: fade, seed, s0, front, reach, ox: x, oy: y, burst })
        if (ms < DUR) raf.current = requestAnimationFrame(frame)
        else {
          delete el.dataset.on
          flares.current?.draw({ W, H, dpr, t: 0, a: 0, seed, s0, front: 0, reach })
        }
      }
      raf.current = requestAnimationFrame(frame)
    },
  }))

  if (!host) return null
  return createPortal(
    <div ref={root} className={`xwave ${dark ? "is-dark" : ""}`} aria-hidden="true">
      <svg className="xwave-defs" width="0" height="0" aria-hidden="true">
        <filter id="xwave-rim-refract" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
          {/* glass with dispersion: each colour channel is bent a little differently, then recombined */}
          <feTurbulence ref={turbRim} type="fractalNoise" baseFrequency="0.0035 0.005" numOctaves="1" seed="9" result="n" />
          {/* lens warp: big smooth bends, like looking through a thick lump of glass */}
          <feDisplacementMap ref={dispG} in="SourceGraphic" in2="n" scale="0" xChannelSelector="R" yChannelSelector="G" result="bent" />
          {/* chromatic split: red one way, blue the other (green stays put), a touch of smear on each */}
          <feOffset ref={offR} in="bent" dx="0" dy="0" result="ro" />
          <feColorMatrix in="ro" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="r" />
          <feColorMatrix in="bent" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="g" />
          <feOffset ref={offB} in="bent" dx="0" dy="0" result="bo" />
          <feColorMatrix in="bo" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="b" />
          <feComposite in="r" in2="g" operator="arithmetic" k1="0" k2="1" k3="1" k4="0" result="rg" />
          <feComposite in="rg" in2="b" operator="arithmetic" k1="0" k2="1" k3="1" k4="0" result="split" />
          <feGaussianBlur ref={smear} in="split" stdDeviation="0" edgeMode="duplicate" />

        </filter>
      </svg>
      {/* frost first (plain CSS blur — works everywhere), then the dispersive bend reads the frosted backdrop */}
      <div className="xwave-frost" />
      <div className="xwave-refract" />
      <canvas ref={flareCv} className="xwave-flares" />
    </div>,
    host,
  )
})
