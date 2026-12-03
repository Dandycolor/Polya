"use client"

/* Pólya's Knop panel theme.
   - The theme lives in theme/polya.json (committed). Production always uses the file as is.
   - In `pnpm dev` (or with ?studio in the URL) a floating Theme studio appears over the app:
     tune the theme on the real panels, then "Save to polya.json" writes the file (dev server only).
   - Alt+K hides / shows the studio. */

import { createContext, useContext, useEffect, useState, type CSSProperties, type ReactNode } from "react"
import { KnopScope, ThemeStudioPanel, ensureFont, parseTheme, useThemeLibrary, type KnopTheme } from "knop/kn"
import themeFile from "@/theme/polya.json"

const BASE: KnopTheme = parseTheme(themeFile)!.theme
const ThemeCtx = createContext<KnopTheme>(BASE)
const GroundCtx = createContext<{ ground?: string; setGround: (c: string) => void }>({ setGround: () => {} })

/** The current Knop panel theme (live while the studio is open). */
export const usePolyaTheme = () => useContext(ThemeCtx)
/** Background colour of the stage — panels use it for Follow background and contrast. */
export const usePolyaGround = () => useContext(GroundCtx).ground
/** The page reports its background colour here. */
export const useSetPolyaGround = () => useContext(GroundCtx).setGround

/** Wrap Knop (kn-*) panels with this. Vars go on a wrapper div; layout is untouched. */
export function KnScope({ children, className, style }: { children: ReactNode; className?: string; style?: CSSProperties }) {
  return (
    <KnopScope theme={usePolyaTheme()} ground={usePolyaGround()} className={className} style={style}>
      {children}
    </KnopScope>
  )
}

function Studio({ onTheme }: { onTheme: (t: KnopTheme) => void }) {
  const lib = useThemeLibrary({ base: BASE, baseName: "polya.json", storageKey: "polya:knop-studio" })
  useEffect(() => onTheme(lib.theme), [lib.theme, onTheme])
  const ground = usePolyaGround()
  const local = typeof window !== "undefined" && process.env.NODE_ENV === "development"
  return (
    <ThemeStudioPanel
      lib={lib}
      position="bottom-left"
      offset={76}
      ground={ground}
      fileLabel="polya.json"
      onSaveFile={
        local
          ? async (json) => {
              const r = await fetch("/api/dev/theme", { method: "POST", headers: { "content-type": "application/json" }, body: json })
              if (!r.ok) throw new Error(await r.text())
            }
          : undefined
      }
    />
  )
}

export function PolyaThemeProvider({ children }: { children: ReactNode }) {
  const [studio, setStudio] = useState(false)
  const [live, setLive] = useState<KnopTheme>(BASE)
  const [ground, setGround] = useState<string | undefined>(undefined)
  useEffect(() => {
    setStudio(process.env.NODE_ENV === "development" || new URLSearchParams(location.search).has("studio"))
  }, [])
  const theme = studio ? live : BASE
  // bridged windows read --kn-* vars without a KnopScope, so load the theme's web font here too
  useEffect(() => ensureFont(theme.font), [theme.font])
  return (
    <GroundCtx.Provider value={{ ground, setGround }}>
      <ThemeCtx.Provider value={theme}>
        {children}
        {studio && <Studio onTheme={setLive} />}
      </ThemeCtx.Provider>
    </GroundCtx.Provider>
  )
}
