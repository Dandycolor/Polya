"use client"

/* Pólya's Knop panel theme.
   - The shipped theme lives in theme/polya.json (committed).
   - The Theme window (sliders button in the top bar) edits it live with the Knop Theme studio;
     edits are kept in this browser (localStorage). In `pnpm dev` the studio can also write the
     file ("Save to polya.json").
   - Colours of the windows come from the app "look" (lib/polya-look.ts): the --kn-* colour
     variables point at the --pz-* surface tokens on the app root (with the theme's own values as
     fallback where those tokens aren't inherited, e.g. a popover portalled to <body>). */

import { createContext, useContext, useEffect, useState, type CSSProperties, type ReactNode } from "react"
import { KnopScope, ThemeStudio, ensureFont, parseTheme, themeToVars, useThemeLibrary, type KnopTheme, type ThemeLibrary } from "knop/kn"
import themeFile from "@/theme/polya.json"

const BASE: KnopTheme = parseTheme(themeFile)!.theme
const ThemeCtx = createContext<KnopTheme>(BASE)
const LibCtx = createContext<ThemeLibrary | null>(null)
const GroundCtx = createContext<{ ground?: string; setGround: (c: string) => void }>({ setGround: () => {} })

/** The current Knop panel theme. */
export const usePolyaTheme = () => useContext(ThemeCtx)
/** Background colour of the stage — panels use it for Follow background and contrast. */
export const usePolyaGround = () => useContext(GroundCtx).ground
/** The page reports its background colour here. */
export const useSetPolyaGround = () => useContext(GroundCtx).setGround

const PZ_MAP: [string, string][] = [
  ["--kn-panel", "--pz-win"],
  ["--kn-panel-solid", "--pz-win-solid"],
  ["--kn-well", "--pz-ctl"],
  ["--kn-well-hover", "--pz-ctl-hi"],
  ["--kn-slider-fill", "--pz-fill"],
  ["--kn-border", "--pz-border"],
  ["--kn-shadow", "--pz-shadow"],
  ["--kn-blur", "--pz-blur"],
  ["--kn-text", "--pz-text"],
  ["--kn-dim", "--pz-dim"],
  ["--kn-faint", "--pz-faint"],
  ["--kn-thumb", "--pz-thumb"],
]

/** Theme vars for a window / scope, with the colours redirected to the app look tokens. */
export function polyaVars(theme: KnopTheme, ground?: string): CSSProperties {
  const v = themeToVars(theme, { ground }) as Record<string, string>
  const out: Record<string, string> = { ...v, "--kn-panel-sheen": "none" }
  for (const [kn, pz] of PZ_MAP) out[kn] = `var(${pz}, ${v[kn] ?? "transparent"})`
  return out as CSSProperties
}

/** Wrap Knop (kn-*) panels with this. Vars go on a wrapper div; layout is untouched. */
export function KnScope({ children, className, style }: { children: ReactNode; className?: string; style?: CSSProperties }) {
  const theme = usePolyaTheme()
  const ground = usePolyaGround()
  return (
    <KnopScope theme={theme} ground={ground} className={className} style={{ ...polyaVars(theme, ground), ...style }}>
      {children}
    </KnopScope>
  )
}

/** The Knop Theme studio body bound to Pólya's theme (for the Theme window). */
export function PolyaThemeStudio({ children }: { children?: ReactNode }) {
  const lib = useContext(LibCtx)
  const [local, setLocal] = useState(false)
  useEffect(() => setLocal(process.env.NODE_ENV === "development"), [])
  if (!lib) return null
  return (
    <ThemeStudio
      lib={lib}
      fileLabel="polya.json"
      onSaveFile={
        local
          ? async (json) => {
              const r = await fetch("/api/dev/theme", { method: "POST", headers: { "content-type": "application/json" }, body: json })
              if (!r.ok) throw new Error(await r.text())
            }
          : undefined
      }
    >
      {children}
    </ThemeStudio>
  )
}

export function PolyaThemeProvider({ children }: { children: ReactNode }) {
  const lib = useThemeLibrary({ base: BASE, baseName: "polya.json", storageKey: "polya:knop-studio" })
  const [ground, setGround] = useState<string | undefined>(undefined)
  const theme = lib.theme
  // bridged windows read --kn-* vars without a KnopScope, so load the theme's web font here too
  useEffect(() => ensureFont(theme.font), [theme.font])
  return (
    <GroundCtx.Provider value={{ ground, setGround }}>
      <LibCtx.Provider value={lib}>
        <ThemeCtx.Provider value={theme}>{children}</ThemeCtx.Provider>
      </LibCtx.Provider>
    </GroundCtx.Provider>
  )
}
