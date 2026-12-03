"use client"

/* Export wave: an iridescent shock ring bursts out of the Export button, runs across the whole
   window and leaves uneven rainbow flares licking along the browser edges, which bend the content
   under them like glass, then fade.
   Click-through layers driven from one rAF loop:
   - lens: backdrop refraction (SVG displacement) + blur + saturation inside the ring
   - ring: a soft rainbow band across the ring, blurred
   - sparks: a 2D canvas of glints riding the ring front
   - refract: the same backdrop refraction along the window edges, strongest under the flares
   - flares: a small WebGL shader — glow from the nearest edge, its width and brightness driven by
     moving noise, so it flickers in uneven tongues; colours drift around the perimeter
   Nothing renders when idle; prefers-reduced-motion gets a short rim flash only.
   Backdrop refraction (url() in backdrop-filter) is Chromium-only; elsewhere it falls back to blur. */

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react"
import { createPortal } from "react-dom"

export type ExportWaveHandle = { play: (x: number, y: number) => void }

const DUR = 2600 // ms, whole effect
const RING = 1050 // ms, ring travel

const easeOut = (t: number) => 1 - Math.pow(1 - t, 3)
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const smooth = (a: number, b: number, t: number) => {
  const x = clamp((t - a) / (b - a))
  return x * x * (3 - 2 * x)
}

const FLARE_FS = /* glsl */ `
precision highp float;
uniform vec2 uRes;
uniform float uDpr;
uniform float uT;
uniform float uA;
uniform float uSeed;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) { return vn(p) * 0.55 + vn(p * 2.1 + 7.3) * 0.3 + vn(p * 4.3 + 1.7) * 0.15; }
void main() {
  vec2 p = gl_FragCoord.xy / uDpr;
  vec2 R = uRes;
  // smooth minimum of the four edge distances: no hard diagonal seams in the corners
  const float K = 22.0;
  float d = -K * log(exp(-p.x / K) + exp(-(R.x - p.x) / K) + exp(-p.y / K) + exp(-(R.y - p.y) / K));
  d = max(d, 0.0);
  // position around the window, 0…1 (angle from the centre, aspect-corrected)
  vec2 c = p - R * 0.5;
  float ang = atan(c.y, c.x) / 6.28318 + 0.5;
  // two noise fields travelling in opposite directions along the perimeter → uneven tongues of light
  float n = fbm(vec2(ang * 9.0 - uT * 0.55, uT * 0.7 + uSeed));
  float m = fbm(vec2(ang * 23.0 + uT * 1.1, uT * 1.3 + uSeed * 3.1));
  float tongue = smoothstep(0.38, 0.82, n);
  float width = 6.0 + 58.0 * tongue * (0.55 + 0.6 * m);
  float flare = 0.1 + 1.05 * tongue * tongue + 0.3 * m * tongue;
  float glow = exp(-d / width) * flare + exp(-d / 4.0) * (0.2 + 0.5 * tongue);
  // pastel iridescence drifting around the frame, whiter right at the edge
  float hue = ang * 2.0 + uT * 0.12 + n * 0.6;
  vec3 col = 0.68 + 0.32 * cos(6.28318 * (hue + vec3(0.0, 0.33, 0.67)));
  col = mix(col, vec3(1.0), exp(-d / 4.0) * 0.6);
  float a = clamp(glow * uA, 0.0, 1.0);
  gl_FragColor = vec4(col * a, a);
}
`

/** The flare layer: one full-screen triangle and the shader above. */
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
  const u = (n: string) => gl.getUniformLocation(pr, n)
  const U = { res: u("uRes"), dpr: u("uDpr"), t: u("uT"), a: u("uA"), seed: u("uSeed") }
  return {
    draw(W: number, H: number, dpr: number, t: number, a: number, seed: number) {
      gl.viewport(0, 0, cv.width, cv.height)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      if (a <= 0.001) return
      gl.useProgram(pr)
      gl.bindBuffer(gl.ARRAY_BUFFER, buf)
      gl.enableVertexAttribArray(loc)
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
      gl.uniform2f(U.res, W, H)
      gl.uniform1f(U.dpr, dpr)
      gl.uniform1f(U.t, t)
      gl.uniform1f(U.a, a)
      gl.uniform1f(U.seed, seed)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },
  }
}

// rendered into <body>: inside the app root Chromium ignores url() in backdrop-filter
export const ExportWave = forwardRef<ExportWaveHandle, { dark?: boolean }>(function ExportWave({ dark }, ref) {
  const [host, setHost] = useState<HTMLElement | null>(null)
  useEffect(() => setHost(document.body), [])
  const root = useRef<HTMLDivElement>(null)
  const sparks = useRef<HTMLCanvasElement>(null)
  const flareCv = useRef<HTMLCanvasElement>(null)
  const flares = useRef<ReturnType<typeof makeFlares> | undefined>(undefined)
  const dispRing = useRef<SVGFEDisplacementMapElement>(null)
  const dispRim = useRef<SVGFEDisplacementMapElement>(null)
  const turbRim = useRef<SVGFETurbulenceElement>(null)
  const raf = useRef(0)

  useImperativeHandle(ref, () => ({
    play(x, y) {
      const el = root.current
      const cv = sparks.current
      if (!el || !cv) return
      cancelAnimationFrame(raf.current)
      const W = window.innerWidth
      const H = window.innerHeight
      const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
      const far = Math.max(Math.hypot(x, y), Math.hypot(W - x, y), Math.hypot(x, H - y), Math.hypot(W - x, H - y))
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      cv.width = Math.round(W * dpr)
      cv.height = Math.round(H * dpr)
      const ctx = cv.getContext("2d")!
      const fc = flareCv.current
      if (fc) {
        // the glow is soft: render it at half resolution
        fc.width = Math.round(W * dpr * 0.5)
        fc.height = Math.round(H * dpr * 0.5)
        if (flares.current === undefined) flares.current = makeFlares(fc)
      }
      const seed = Math.random() * 50
      // glints: an angle around the burst, a lag behind the ring front, a size and a twinkle phase
      const glints = Array.from({ length: 140 }, () => ({
        a: Math.random() * Math.PI * 2,
        lag: Math.random() * 120 - 30,
        s: 0.6 + Math.random() * 1.8,
        ph: Math.random() * Math.PI * 2,
        hue: Math.random() * 360,
      }))
      el.style.setProperty("--wx", `${x}px`)
      el.style.setProperty("--wy", `${y}px`)
      el.dataset.on = "1"
      const t0 = performance.now()
      const slow = (window as unknown as { __xwaveSlow?: number }).__xwaveSlow || 1 // dev: slow-motion for checks
      const frame = (now: number) => {
        const ms = (now - t0) / slow
        const t = ms / DUR
        const tr = clamp(ms / RING)
        const r = easeOut(tr) * (far + 260)
        const w = 70 + 190 * tr // ring thickness grows as it travels
        const ringA = reduce ? 0 : (1 - smooth(0.75, 1, tr)) * smooth(0, 0.06, tr)
        // the rim lights up as the ring reaches the edges, holds, then fades
        const rimA = (reduce ? smooth(0, 0.1, t) : smooth(0.16, 0.42, t)) * (1 - smooth(0.55, 1, t))
        el.style.setProperty("--wr", `${r.toFixed(1)}px`)
        el.style.setProperty("--ww", `${w.toFixed(1)}px`)
        el.style.setProperty("--wa", ringA.toFixed(3))
        el.style.setProperty("--wrim", rimA.toFixed(3))
        el.style.setProperty("--wrot", `${(ms * 0.09) % 360}deg`)
        // refraction strength: inside the ring while it travels, along the edges under the flares
        dispRing.current?.setAttribute("scale", (ringA * 40).toFixed(1))
        dispRim.current?.setAttribute("scale", (rimA * 30).toFixed(1))
        turbRim.current?.setAttribute("baseFrequency", `${(0.016 + 0.005 * Math.sin(ms * 0.0021)).toFixed(5)} ${(0.022 + 0.006 * Math.cos(ms * 0.0017)).toFixed(5)}`)
        flares.current?.draw(W, H, dpr * 0.5, ms / 1000, rimA * 0.95, seed)

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        ctx.clearRect(0, 0, W, H)
        if (!reduce && ringA > 0.01) {
          ctx.globalCompositeOperation = "lighter"
          for (const g of glints) {
            const rr = r - w * 0.35 - g.lag
            if (rr <= 0) continue
            const px = x + Math.cos(g.a) * rr
            const py = y + Math.sin(g.a) * rr
            if (px < -10 || py < -10 || px > W + 10 || py > H + 10) continue
            const tw = 0.5 + 0.5 * Math.sin(ms * 0.02 + g.ph)
            const a = ringA * tw * 0.9
            const rad = g.s * (1 + tw)
            const grd = ctx.createRadialGradient(px, py, 0, px, py, rad * 3)
            grd.addColorStop(0, `hsla(${(g.hue + ms * 0.1) % 360}, 100%, 92%, ${a})`)
            grd.addColorStop(1, "hsla(0,0%,100%,0)")
            ctx.fillStyle = grd
            ctx.beginPath()
            ctx.arc(px, py, rad * 3, 0, Math.PI * 2)
            ctx.fill()
          }
        }
        if (ms < DUR) raf.current = requestAnimationFrame(frame)
        else {
          delete el.dataset.on
          ctx.clearRect(0, 0, W, H)
          flares.current?.draw(W, H, dpr * 0.5, 0, 0, 0)
        }
      }
      raf.current = requestAnimationFrame(frame)
    },
  }))

  if (!host) return null
  return createPortal(
    <div ref={root} className={`xwave ${dark ? "is-dark" : ""}`} aria-hidden="true">
      <svg className="xwave-defs" width="0" height="0" aria-hidden="true">
        <filter id="xwave-ring-refract" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency="0.018 0.026" numOctaves="2" seed="4" result="n" />
          <feDisplacementMap ref={dispRing} in="SourceGraphic" in2="n" scale="0" xChannelSelector="R" yChannelSelector="G" />
        </filter>
        <filter id="xwave-rim-refract" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
          <feTurbulence ref={turbRim} type="fractalNoise" baseFrequency="0.016 0.022" numOctaves="2" seed="9" result="n" />
          <feDisplacementMap ref={dispRim} in="SourceGraphic" in2="n" scale="0" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </svg>
      <div className="xwave-lens" />
      <div className="xwave-refract" />
      <div className="xwave-ring" />
      <canvas ref={flareCv} className="xwave-flares" />
      <canvas ref={sparks} className="xwave-sparks" />
    </div>,
    host,
  )
})
