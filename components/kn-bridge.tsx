"use client"

/* Bridge from the classic Knopika windows (kk-* markup) to the Knop panel theme (theme/polya.json).
   - knWin(props): adds the `kn-bridge` class and the theme's --kn-* variables to a window;
     app/polya.css remaps the old kk tokens (paper, panel, blk-*, radii, font) onto them,
     so cards, tiles, pills and captions follow the new theme without rewriting their markup.
   - B* controls: drop-in replacements for kk Field / Range / Switch / SwitchRow / Segmented
     with the same props, rendered with the knop/kn controls (label mode, thumb, ticks… from the theme). */

import type { CSSProperties, ReactNode } from "react"
import { KnopScope, SliderRow, Toggle, Segmented, Row, Caption, ColorPicker, HueRow } from "knop/kn"
import { usePolyaTheme, usePolyaGround, polyaVars } from "@/components/knop-theme"

type WinProps = { className?: string; style?: CSSProperties; [k: string]: unknown }

/** Returns a function that turns window props into Knop-themed window props. */
export function useKnWin() {
  const theme = usePolyaTheme()
  const ground = usePolyaGround()
  const vars = { ...polyaVars(theme, ground), "--fz": String(theme.fontSize / 13) } as CSSProperties
  return <P extends WinProps>(p: P): P => ({ ...p, className: `${p.className ?? ""} kn-bridge`, style: { ...vars, ...(p.style ?? {}) } })
}

/** Context for kn controls without adding a layout box. */
function Scope({ children }: { children: ReactNode }) {
  const theme = usePolyaTheme()
  const ground = usePolyaGround()
  return (
    <KnopScope theme={theme} ground={ground} className="kn-bridge-scope" style={polyaVars(theme, ground)}>
      {children}
    </KnopScope>
  )
}

type RangeLike = {
  label: string
  value: number
  min: number
  max: number
  step?: number
  onChange: (v: number) => void
  format?: (v: number) => string
  icon?: string
  hint?: string
  ink?: boolean
  style?: CSSProperties
}

/** Hue sliders (icon "hue", 0–360°) render as Knop HueRow, so every hue control in the product looks the same. */
const isHue = (icon: string | undefined, min: number, max: number) => icon === "hue" && min === 0 && max === 360

export function BField({ label, value, min, max, step = 1, onChange, format, hint, icon }: RangeLike) {
  return (
    <Scope>
      {isHue(icon, min, max) ? (
        <HueRow label={label} hint={hint} value={value} min={min} max={max} step={step} onChange={onChange} />
      ) : (
        <SliderRow label={label} hint={hint} value={value} min={min} max={max} step={step} onChange={onChange} format={format} />
      )}
    </Scope>
  )
}
export const BRange = BField

export function BSwitch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <Scope>
      <Toggle value={on} onChange={onChange} label={label} />
    </Scope>
  )
}

export function BSwitchRow({ title, desc, on, onChange }: { title: string; desc?: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <Scope>
      <Row label={title} hint={desc}>
        <Toggle value={on} onChange={onChange} label={title} />
      </Row>
      {desc && <Caption>{desc}</Caption>}
    </Scope>
  )
}

export function BSegmented<T extends string>({ value, options, onChange }: { value: T; options: { v: T; label: ReactNode; title?: string }[]; onChange: (v: T) => void; className?: string }) {
  return (
    <Scope>
      <Segmented<T> full value={value} onChange={onChange} options={options.map((o) => ({ value: o.v, label: o.label, title: o.title }))} />
    </Scope>
  )
}

/** Drop-in for kk ColorField: label on the left, Knop colour picker (SV field, hue, HEX/RGB/HSL) on the right. */
export function BColorField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <Scope>
      <Row label={label}>
        <ColorPicker value={value} onChange={onChange} label={label} />
      </Row>
    </Scope>
  )
}
