# pólya

A 3D material playground in the browser. Build a shape, dress it in a material, light it like a
product shot and export it — no install, everything runs in WebGL.

**Live:** https://polyaapp.vercel.app — deploys from `main`; every branch gets its own preview URL on Vercel.

## Features

### Shapes
- **Primitives** — sphere, cone, torus, knot, capsule and **Blob** (seeded noise blob with base shape, amplitude, frequency, detail and animation).
- **Extrude** — any SVG: icon search, upload, or draw your own; depth, bevel and smoothness, meshed off the main thread.
- **Inflate** — sketch straight in the 3D view: closed loops fill (an inner loop cuts a hole), open strokes become tapered bands. Volume, angle (round dome … sharp crease), plateau, taper, smooth, fill, double-sided.
- **3D brush** — puffy-paint strokes (SDF, smooth-merging) on a camera-facing plane; rotate and keep painting in 3D. Size, puff, melt, steady, taper, pen pressure, undo/redo.
- **3D models** — GLB/GLTF upload or model search; the Stanford Bunny is the default.

### Materials
- **PBR presets** — texture sets with hue shift, plus four procedural ones:
  - **Tortoiseshell** — swirled translucent acetate with presets and pattern controls;
  - **Terrazzo** — stone chips in a binder, sizes, amounts, colours;
  - **Candy** — frosted gradient plastic with inner glow, milky edge and a crisp edge light.
  - **Scratched paint** — a painted coat over polished metal: generated scratches (amount, hairlines, length, width, direction, spread, depth), chips and wear; the metal shows through.
- **Glass** — transmission, IOR, thickness, attenuation, iridescence; double-sided, so inner layers show through.
- **Custom PBR** — colour, roughness, metalness and normal maps, including a **random generative normal map**.
- **Gradient**, **Matcap** (with a rotatable painted light) and **Layered** (gradient over matcap "holes").
- Textures are projected **triplanar** — no UV seams on any shape.

### Light, camera and post
- HDRI presets with direction, key light, ambient fill, HDRI intensity and exposure; a draggable sun.
- **Custom HDRI** — a KeyShot-style light studio: round lights, soft boxes and strips on an equirect map, presets, background gradient, and **"place highlight on model"** — click the model and the light moves so its reflection lands there.
- **Ambient occlusion** with a shadow colour, **bloom**, **spectral aberration** (radial from a point or linear; power, steps, saturation, opacity, falloff) and **pixel dither** (big pixels, ordered Bayer dither, retro and custom palettes).
- **Camera** — perspective with lens presets (14–135 mm) or isometric / axonometric; floor grid.
- **Rotate** rig with presets, snapping and auto-rotate.

### Export
PNG (transparent background) · GLB · STL · OBJ.

### UI
Built on the **[Knopika](https://github.com/Dandycolor/Knop)** design system (a separate package). One family of surfaces: every bar, window and control is the background colour a step lighter or darker. The **Look** window (sliders button) tunes those surfaces and the Knop theme (type, shape, controls) live, saved in the browser. Draggable windows that snap back to their dock, dot-grid backgrounds, UI sounds.

### Panel theme (Knop panels kit)
Panels being moved to the new **Knop panels** kit (`knop/kn`, first one: Camera & post) take their theme from
**`theme/polya.json`**. In `pnpm dev` a floating **Theme studio** sits in the bottom-left corner: tune the theme on the
real panels, then **Save to polya.json** writes the file — commit it. `Alt+K` hides / shows the studio.
On a deployed build add `?studio` to the URL to open the studio for a look (saving to the file only works in dev;
use Export → JSON there). Production without `?studio` always uses the committed file.

## Run locally

Requires Node 20+ and pnpm (`npm i -g pnpm`).

```bash
pnpm install
pnpm dev        # http://localhost:3000
```

Production build: `pnpm build && pnpm start`.

## Stack

Next.js 16 · React 19 · three.js · @react-three/fiber / drei · postprocessing + n8ao · Tailwind 4

## Structure

- `app/page.tsx` — app state and all UI panels
- `components/pbr-viewer.tsx` — the 3D scene (geometry, materials, camera, lighting)
- `components/` — drawers (brush, sketch), custom environment, HDRI editor, post chain
- `components/light-rig.tsx`, `orbit-rig.tsx` — the sun and orbit gizmos
- `lib/` — materials (`*-material.ts`), meshers (`brush/`, `sketch/`, `extrude/`), custom HDRI, rotation store
- `app/polya.css` — app layout on top of `knop/knop.css`

The UI kit comes from the `knop` package (`github:Dandycolor/Knop`, pinned in `package.json`); to take a newer version, change the pin and run `pnpm install`.

Optional: an external models library — see `MODELS_REPO_EXAMPLE.md`.
