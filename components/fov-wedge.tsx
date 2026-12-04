"use client"

/* Field-of-view wedge: a slider shaped like the view cone — narrow on the tele end (left), wide on
   the wide-angle end (right). Drag anywhere on it, arrow keys nudge (Shift = ×5). Lens marks under
   it jump to a focal length. */

import { useRef } from "react"

export function FovWedge({
  value,
  min,
  max,
  onChange,
  lenses,
  fovOf,
}: {
  value: number
  min: number
  max: number
  onChange: (v: number) => void
  lenses: { f: number }[]
  fovOf: (f: number) => number
}) {
  const el = useRef<HTMLDivElement>(null)
  // log scale: the tele end gets as much room as the wide end, lens marks spread evenly
  const L = Math.log(max / min)
  const pos = (v: number) => Math.min(1, Math.max(0, Math.log(v / min) / L))
  const k = pos(value)
  const set = (clientX: number) => {
    const r = el.current!.getBoundingClientRect()
    const t = Math.min(1, Math.max(0, (clientX - r.left) / r.width))
    onChange(Math.round(min * Math.exp(t * L) * 2) / 2)
  }
  const mm = Math.round(12 / Math.tan((value * Math.PI) / 360))
  return (
    <div className="fovw">
      <div
        ref={el}
        className="fovw-track"
        role="slider"
        tabIndex={0}
        aria-label="Field of view"
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={`${Math.round(value)}°, about ${mm}mm`}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          set(e.clientX)
        }}
        onPointerMove={(e) => e.buttons & 1 && set(e.clientX)}
        onKeyDown={(e) => {
          const st = e.shiftKey ? 5 : 1
          if (e.key === "ArrowRight" || e.key === "ArrowUp") (e.preventDefault(), onChange(Math.min(max, value + st)))
          if (e.key === "ArrowLeft" || e.key === "ArrowDown") (e.preventDefault(), onChange(Math.max(min, value - st)))
        }}
      >
        <span className="fovw-fill" style={{ width: `${k * 100}%` }} />
        <span className="fovw-label">
          Field of view <b>{Math.round(value)}°</b>
        </span>
      </div>
      <div className="fovw-marks">
        {lenses.map((l) => {
          const f = fovOf(l.f)
          const on = Math.abs(f - value) < 0.3
          return (
            <button
              key={l.f}
              type="button"
              className={on ? "is-on" : ""}
              style={{ left: `${pos(f) * 100}%` }}
              onClick={() => onChange(Math.round(f * 10) / 10)}
              title={`${l.f}mm`}
            >
              {l.f}
            </button>
          )
        })}
      </div>
    </div>
  )
}
