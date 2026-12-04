"use client"

/* Field-of-view wedge: a slider shaped like the view cone — narrow, rounded nose on the tele end
   (left), full height on the wide-angle end (right), every corner rounded. The fill is the same
   cone cut at the value, with its own rounded end. Drawn as SVG at the real pixel size (so the
   corners stay round at any width). Drag anywhere (follows the pointer every frame, no easing
   lag), arrow keys nudge (Shift = ×5). Log scale, so the tele end gets as much room as the wide. */

import { useEffect, useLayoutEffect, useRef, useState } from "react"

type P = [number, number]

/** A polygon with rounded corners (radius per corner, clamped to half of the shorter side). */
function roundedPath(pts: P[], radii: number[]) {
  const n = pts.length
  let d = ""
  for (let i = 0; i < n; i++) {
    const p = pts[i]
    const a = pts[(i - 1 + n) % n]
    const b = pts[(i + 1) % n]
    const la = Math.hypot(a[0] - p[0], a[1] - p[1])
    const lb = Math.hypot(b[0] - p[0], b[1] - p[1])
    const r = Math.max(0, Math.min(radii[i], la / 2, lb / 2))
    const p1: P = [p[0] + ((a[0] - p[0]) / (la || 1)) * r, p[1] + ((a[1] - p[1]) / (la || 1)) * r]
    const p2: P = [p[0] + ((b[0] - p[0]) / (lb || 1)) * r, p[1] + ((b[1] - p[1]) / (lb || 1)) * r]
    d += `${i ? "L" : "M"}${p1[0].toFixed(2)} ${p1[1].toFixed(2)} Q${p[0].toFixed(2)} ${p[1].toFixed(2)} ${p2[0].toFixed(2)} ${p2[1].toFixed(2)} `
  }
  return d + "Z"
}

const H = 112
const NOSE = 0.12 // half-height of the narrow end, as a share of H
const R_NOSE = 14
const R_WIDE = 14

export function FovWedge({ value, min, max, onChange }: { value: number; min: number; max: number; onChange: (v: number) => void }) {
  const el = useRef<HTMLDivElement>(null)
  const [W, setW] = useState(240)
  useLayoutEffect(() => {
    const e = el.current
    if (!e) return
    const ro = new ResizeObserver(() => setW(e.clientWidth || 240))
    ro.observe(e)
    setW(e.clientWidth || 240)
    return () => ro.disconnect()
  }, [])

  const L = Math.log(max / min)
  const pos = (v: number) => Math.min(1, Math.max(0, Math.log(v / min) / L))
  // while dragging, draw from the pointer directly; the camera follows through onChange (one per frame)
  const [drag, setDrag] = useState<number | null>(null)
  const k = drag ?? pos(value)
  const pending = useRef<number | null>(null)
  const raf = useRef(0)
  useEffect(() => () => cancelAnimationFrame(raf.current), [])
  const emit = (t: number) => {
    pending.current = t
    if (raf.current) return
    raf.current = requestAnimationFrame(() => {
      raf.current = 0
      if (pending.current != null) onChange(Math.round(min * Math.exp(pending.current * L) * 10) / 10)
    })
  }
  const at = (clientX: number) => {
    const r = el.current!.getBoundingClientRect()
    return Math.min(1, Math.max(0, (clientX - r.left) / r.width))
  }

  const top = (x: number) => H * (0.5 - NOSE) * (1 - x / W)
  const bot = (x: number) => H - top(x)
  const cone = roundedPath(
    [
      [0, top(0)],
      [W, 0],
      [W, H],
      [0, bot(0)],
    ],
    [R_NOSE, R_WIDE, R_WIDE, R_NOSE],
  )
  const fx = Math.max(0, k * W)
  const fill =
    fx > 2
      ? roundedPath(
          [
            [0, top(0)],
            [fx, top(fx)],
            [fx, bot(fx)],
            [0, bot(0)],
          ],
          [R_NOSE, R_WIDE, R_WIDE, R_NOSE],
        )
      : ""
  const mm = Math.round(12 / Math.tan((value * Math.PI) / 360))

  return (
    <div
      ref={el}
      className="fovw"
      role="slider"
      tabIndex={0}
      aria-label="Field of view"
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={Math.round(value)}
      aria-valuetext={`${Math.round(value)}°, about ${mm}mm`}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        const t = at(e.clientX)
        setDrag(t)
        emit(t)
      }}
      onPointerMove={(e) => {
        if (drag == null) return
        const t = at(e.clientX)
        setDrag(t)
        emit(t)
      }}
      onPointerUp={() => setDrag(null)}
      onPointerCancel={() => setDrag(null)}
      onKeyDown={(e) => {
        const st = e.shiftKey ? 5 : 1
        if (e.key === "ArrowRight" || e.key === "ArrowUp") (e.preventDefault(), onChange(Math.min(max, value + st)))
        if (e.key === "ArrowLeft" || e.key === "ArrowDown") (e.preventDefault(), onChange(Math.max(min, value - st)))
      }}
    >
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
        <path d={cone} className="fovw-cone" />
        {fill && <path d={fill} className="fovw-fill" />}
      </svg>
      <span className="fovw-label">Field of view</span>
    </div>
  )
}
