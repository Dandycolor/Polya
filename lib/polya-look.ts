/* Pólya "look": the app-level surface tokens the theme editor tunes.
   Every surface is the background colour mixed toward black or white, so the whole UI is one
   family of tints of the ground (Sava's mockup): windows a step darker than the ground, floating
   bars and controls a step lighter, the active tool darker still. On a light ground the mix
   directions flip (ink = black, shade = white).
   The tokens land as CSS variables (--pz-*) on the app root; the Knop windows map their --kn-*
   colours onto them (components/knop-theme.tsx) and app/polya.css styles bars, tray and tiles. */

import type { CSSProperties } from "react"

export interface PolyaLook {
  win: number // windows: −100 (toward shade) … +100 (toward ink), % mix with the ground
  winAlpha: number // window opacity 40…100 %
  blur: number // backdrop blur behind windows, px
  bar: number // floating bars, pills, tray: % toward ink
  ctl: number // controls inside windows (wells, selected tile): % toward ink
  fill: number // slider fill: % toward ink
  active: number // the active tool / pressed button: % toward shade
  border: number // hairline around windows: % toward ink (0 = none)
  shadow: number // window shadow 0…1
  round: boolean // round buttons in the top bar (instead of squircles)
  tileBg: boolean // every library tile on its own plate (off = only the selected one)
  invert: boolean // inverted: windows a step lighter than the ground, controls sunk darker than it
}

export const LOOK_DEFAULT: PolyaLook = {
  win: -40,
  winAlpha: 100,
  blur: 0,
  bar: 13,
  ctl: 18,
  fill: 38,
  active: 55,
  border: 0,
  shadow: 0,
  round: true,
  tileBg: false,
  invert: false,
}

export const LOOK_KEY = "polya:look:v1"

export function loadLook(): PolyaLook {
  try {
    const s = JSON.parse(localStorage.getItem(LOOK_KEY) ?? "null")
    return s && typeof s === "object" ? { ...LOOK_DEFAULT, ...s } : LOOK_DEFAULT
  } catch {
    return LOOK_DEFAULT
  }
}

export function saveLook(l: PolyaLook) {
  try {
    localStorage.setItem(LOOK_KEY, JSON.stringify(l))
  } catch {
    /* private mode */
  }
}

export function lookVars(l: PolyaLook, dark: boolean): CSSProperties {
  const ink = dark ? "#fff" : "#000"
  const shade = dark ? "#000" : "#fff"
  // light grounds show tints much more strongly: soften the "toward ink" steps there
  const k = dark ? 1 : 0.6
  const mix = (a0: number) => {
    const a = a0 > 0 ? a0 * k : a0
    return (
      a === 0 ? "var(--ground)" : `color-mix(in srgb, var(--ground), ${a < 0 ? shade : ink} ${Math.min(100, Math.abs(a))}%)`
    )
  }
  // text follows the real ground, whatever mode the Knop theme is in
  const t = dark ? "255,255,255" : "18,14,22"
  const sink = (a: number) => `color-mix(in srgb, var(--ground), ${shade} ${Math.min(100, a)}%)`
  // inverted: windows (and bars) raised above the ground, controls sunk below it
  const win = l.invert ? mix(Math.abs(l.win) * 0.25) : mix(l.win)
  const bar = l.invert ? win : mix(l.bar)
  const ctl = l.invert ? sink(l.ctl * 0.4) : mix(l.ctl)
  // inverted: the selected segment / hover rises to the fill tone (lighter than the window)
  const ctlHi = l.invert ? mix(l.fill * 0.5) : mix(l.ctl + 8)
  const fill = l.invert ? mix(l.fill * 0.5) : mix(l.fill)
  return {
    "--pz-text": `rgba(${t},${dark ? 0.96 : 0.92})`,
    "--pz-dim": `rgba(${t},${dark ? 0.66 : 0.68})`,
    "--pz-faint": `rgba(${t},${dark ? 0.42 : 0.48})`,
    "--pz-thumb": dark ? "rgba(255,255,255,.92)" : "rgba(18,14,22,.85)",
    "--pz-win-solid": win,
    "--pz-win": l.winAlpha >= 100 ? win : `color-mix(in srgb, ${win}, transparent ${100 - l.winAlpha}%)`,
    "--pz-blur": `${l.blur}px`,
    "--pz-bar": bar,
    "--pz-ctl": ctl,
    "--pz-ctl-hi": ctlHi,
    "--pz-fill": fill,
    "--pz-active": `color-mix(in srgb, var(--ground), #000 ${dark ? l.active : Math.min(100, l.active + 25)}%)`,
    "--pz-border": l.border > 0 ? mix(l.border) : "transparent",
    "--pz-shadow": l.shadow > 0 ? `0 ${Math.round(14 * l.shadow)}px ${Math.round(44 * l.shadow)}px rgba(0,0,0,${(0.4 * l.shadow).toFixed(2)})` : "0 0 0 0 transparent",
  } as CSSProperties
}
