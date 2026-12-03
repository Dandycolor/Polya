"use client"

/* Export wave: an iridescent shock ring bursts out of the Export button, runs across the whole
   window and leaves a glowing rainbow rim around the browser edges that fades out.
   Built from four fixed, click-through layers driven by CSS variables from one rAF loop:
   - lens: backdrop blur + saturation inside the ring, so the UI under it smears like glass
   - ring: a rotating conic rainbow masked to the ring, blurred and screened
   - sparks: a 2D canvas of glints riding the ring
   - rim: the same rainbow masked to the window edges, rising as the ring hits them
   Nothing renders when idle; prefers-reduced-motion gets a short rim flash only. */

import { forwardRef, useImperativeHandle, useRef } from "react"

export type ExportWaveHandle = { play: (x: number, y: number) => void }

const DUR = 2600 // ms, whole effect
const RING = 1050 // ms, ring travel

const easeOut = (t: number) => 1 - Math.pow(1 - t, 3)
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const smooth = (a: number, b: number, t: number) => {
  const x = clamp((t - a) / (b - a))
  return x * x * (3 - 2 * x)
}

export const ExportWave = forwardRef<ExportWaveHandle>(function ExportWave(_, ref) {
  const root = useRef<HTMLDivElement>(null)
  const sparks = useRef<HTMLCanvasElement>(null)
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
        }
      }
      raf.current = requestAnimationFrame(frame)
    },
  }))

  return (
    <div ref={root} className="xwave" aria-hidden="true">
      <div className="xwave-lens" />
      <div className="xwave-ring" />
      <div className="xwave-rim" />
      <canvas ref={sparks} className="xwave-sparks" />
    </div>
  )
})
