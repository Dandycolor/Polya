"use client"

/* Background switch in the top bar: a round button that unfolds into the ground swatches (like the
   shape tray on the left). The last swatch opens the Knop colour picker with an eyedropper
   (EyeDropper API — Chrome / Edge; hidden where the browser has none). */

import { useEffect, useRef, useState } from "react"
import { ColorFields, KnButton, Popover, useDismiss } from "knop/kn"
import { KnScope } from "@/components/knop-theme"

export const BG_SWATCHES = [
  { hex: "#171717", name: "Night" },
  { hex: "#f6551f", name: "Field" },
  { hex: "#b3c2cd", name: "Fog" },
  { hex: "#f4f1ec", name: "Paper" },
]

export function BgIcon({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className="kk-icon">
      <path
        d="M4 10V8C4 5.79086 5.79086 4 8 4H16C18.2091 4 20 5.79086 20 8V16M12 15L9.24204 11.848C8.84733 11.3969 8.14716 11.392 7.74617 11.8376L4.86744 15.0362C4.309 15.6567 4 16.4619 4 17.2967C4 18.7897 5.21031 20 6.70331 20H16C18.2091 20 20 18.2091 20 16M12 15L14.4735 13.351C14.795 13.1367 15.2113 13.1268 15.5426 13.3256L20 16M12 15L10 16.5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  )
}

function DropperIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M14.5 4.5a2.83 2.83 0 0 1 4 4L16 11l1 1-1.5 1.5-5-5L12 7l1 1 1.5-3.5Z" fill="currentColor" />
      <path d="M11 9 4.6 15.4a2 2 0 0 0-.6 1.4V20h3.2a2 2 0 0 0 1.4-.6L15 13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

type EyeDropperCtor = new () => { open: () => Promise<{ sRGBHex: string }> }

/** Knop colour fields + an eyedropper row. */
export function ColorWithDropper({ value, onChange }: { value: string; onChange: (hex: string) => void }) {
  const [hasDropper, setHasDropper] = useState(false)
  useEffect(() => setHasDropper(typeof window !== "undefined" && "EyeDropper" in window), [])
  const pickFromScreen = async () => {
    try {
      const Ctor = (window as unknown as { EyeDropper: EyeDropperCtor }).EyeDropper
      const r = await new Ctor().open()
      const hex = r.sRGBHex.startsWith("#") ? r.sRGBHex : rgbStrToHex(r.sRGBHex)
      if (hex) onChange(hex.toLowerCase())
    } catch {
      /* cancelled with Esc */
    }
  }
  return (
    <div className="bgsw-picker">
      <ColorFields value={value} onChange={onChange} />
      {hasDropper && (
        <KnButton size="sm" className="bgsw-dropper" onClick={pickFromScreen} title="Pick a colour anywhere on the screen">
          <DropperIcon />
          Pick from screen
        </KnButton>
      )}
    </div>
  )
}

function rgbStrToHex(s: string) {
  const n = s.match(/\d+/g)?.map(Number)
  if (!n || n.length < 3) return null
  return "#" + n.slice(0, 3).map((v) => v.toString(16).padStart(2, "0")).join("")
}

export function BgSwitch({ value, onChange }: { value: string; onChange: (hex: string) => void }) {
  const [open, setOpen] = useState(false)
  const [pick, setPick] = useState(false)
  const pickBtn = useRef<HTMLButtonElement>(null)
  useDismiss(pick, () => setPick(false))
  useEffect(() => {
    if (!open) setPick(false)
  }, [open])
  const v = value.toLowerCase()
  const custom = !BG_SWATCHES.some((s) => s.hex === v)
  return (
    <KnScope className="kn-bridge-scope">
      <div className={`bgsw ${open ? "is-open" : ""}`} aria-label="Background">
        <button type="button" className={`kk-spark bgsw-btn ${open ? "is-on" : ""}`} aria-label="Background" aria-expanded={open} data-tip onClick={() => setOpen((o) => !o)}>
          <BgIcon />
          <span className="tip">Background</span>
        </button>
        <div className="bgsw-list" aria-hidden={!open}>
          {BG_SWATCHES.map((s) => (
            <button
              key={s.hex}
              type="button"
              tabIndex={open ? 0 : -1}
              className={`bgsw-sw ${v === s.hex ? "is-on" : ""}`}
              style={{ ["--c" as string]: s.hex }}
              aria-label={`Background: ${s.name}`}
              title={s.name}
              onClick={() => onChange(s.hex)}
            />
          ))}
          <button
            ref={pickBtn}
            type="button"
            data-kn-anchor
            tabIndex={open ? 0 : -1}
            className={`bgsw-sw bgsw-custom ${custom ? "is-on" : ""}`}
            style={{ ["--c" as string]: "conic-gradient(from 200deg, #ff5a3c, #ffb347, #7ee0b5, #6aa8ff, #c07bff, #ff5a3c)" }}
            aria-label="Custom background colour"
            aria-expanded={pick}
            title="Custom colour"
            onClick={() => setPick((p) => !p)}
          />
        </div>
        <Popover anchor={pickBtn} open={pick} width={248}>
          <ColorWithDropper value={value} onChange={onChange} />
        </Popover>
      </div>
    </KnScope>
  )
}
