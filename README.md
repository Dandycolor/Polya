# pólya

A 3D material playground in the browser: build a shape (primitives, extruded SVG, sketch inflate,
3D brush, imported GLB/GLTF models), dress it in PBR, matcap, gradient, layered and procedural
materials (tortoiseshell, terrazzo, candy…), light it with HDRI presets or a custom KeyShot-style
light studio, and export PNG / GLB / STL / OBJ. UI built on the Knopika design system.

**Live:** https://v0-material-tool.vercel.app (Vercel, deploys from `main`; every branch gets a preview URL)

## Run locally

Requires Node 20+ and pnpm (`npm i -g pnpm`).

```bash
pnpm install
pnpm dev        # http://localhost:3000
```

Production build: `pnpm build && pnpm start`.

## Stack

Next.js 16 · React 19 · three.js / @react-three/fiber / drei · postprocessing + n8ao · Tailwind 4

## Structure

- `app/page.tsx` — app state and all UI panels
- `components/pbr-viewer.tsx` — the 3D scene (geometry, materials, camera, lighting)
- `components/knopika/` — Knopika UI kit (controls, draggable windows, light/orbit rigs)
- `lib/` — materials (`*-material.ts`), meshers (`brush/`, `sketch/`, `extrude/`), custom HDRI, theme
- `app/knopika.css` — design tokens and component styles

Optional: an external models library — see `MODELS_REPO_EXAMPLE.md`.
