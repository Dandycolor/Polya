"use client"

/* Post chain: ambient occlusion (N8AO), bloom, chromatic aberration and pixel dither.
   While any of them is on it takes over rendering: scene (tone mapped as usual) → [N8AO] →
   [bloom + chromatic aberration] → [pixel dither] → screen. PNG export renders through the same chain (renderFrame). */

import { useEffect, useMemo, useRef } from "react"
import { useFrame, useThree } from "@react-three/fiber"
import * as THREE from "three"
import { EffectComposer, RenderPass, EffectPass, BloomEffect } from "postprocessing"
import { AberrationEffect } from "@/lib/aberration-effect"
import { N8AOPostPass } from "n8ao"
import { DitherEffect } from "@/lib/dither-effect"

export interface AOSettings {
  enabled: boolean
  intensity: number // 0…6
  radius: number // world units (the scene is ≈ 2 units across)
  falloff: number // 0.1…2
  color: string // shadow colour (black = classic; a tint keeps colourful materials clean)
}
export const AO_DEFAULT: AOSettings = { enabled: false, intensity: 3.5, radius: 0.35, falloff: 0.6, color: "#000000" }

export interface PostSettings {
  bloom: boolean
  bloomIntensity: number // 0…3
  bloomThreshold: number // 0…1 (luminance that starts to glow)
  bloomRadius: number // 0…1
  chroma: boolean
  chromaAmount: number // power 0…1
  chromaMode: "radial" | "linear"
  chromaSteps: number // samples 3…48
  chromaSat: number // 0 = plain smear … 1 = full spectrum
  chromaOpacity: number // 0…1
  chromaX: number // radial centre 0…1 (screen)
  chromaY: number
  chromaAngle: number // linear direction, degrees
  chromaFalloff: number // clean area around the centre 0…1
  dither: boolean
  ditherPx: number // big-pixel size, screen px 1…12
  ditherAmount: number // Bayer pattern strength 0…1
  ditherLevels: number // colour steps per channel for the Original palette 2…16
  ditherPalette: number // index into DITHER_PALETTES
}
export const POST_DEFAULT: PostSettings = { bloom: false, bloomIntensity: 1, bloomThreshold: 0.45, bloomRadius: 0.6, chroma: false, chromaAmount: 0.25, chromaMode: "radial", chromaSteps: 16, chromaSat: 1, chromaOpacity: 1, chromaX: 0.5, chromaY: 0.5, chromaAngle: 0, chromaFalloff: 0.3, dither: false, ditherPx: 4, ditherAmount: 0.55, ditherLevels: 4, ditherPalette: 0 }

/** three tone-maps and sRGB-encodes only for the screen or an XR target (whose texture colour space
    is the output space) — make a buffer pose as one */
function asScreen(t: any) {
  if (!t) return
  t.isXRRenderTarget = true
  t.texture.colorSpace = THREE.SRGBColorSpace
}

/** export hook: render one frame the way the screen does (with the post chain when it is on) */
let chainRender: (() => void) | null = null
export function renderFrame(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
  if (chainRender) chainRender()
  else gl.render(scene, camera)
}

export function AmbientOcclusion({ settings, post = POST_DEFAULT }: { settings: AOSettings; post?: PostSettings }) {
  if (!settings.enabled && !post.bloom && !post.chroma && !post.dither) return null
  return <PostChain ao={settings} post={post} />
}


function PostChain({ ao: aoS, post }: { ao: AOSettings; post: PostSettings }) {
  const { gl, scene, camera, size } = useThree()
  const dpr = useThree((s) => s.viewport.dpr)
  const chain = useMemo(() => {
    const composer = new EffectComposer(gl, { frameBufferType: THREE.HalfFloatType, multisampling: 4 })
    composer.addPass(new RenderPass(scene, camera))
    let ao: N8AOPostPass | null = null
    if (aoS.enabled) {
      const w = Math.floor(size.width * dpr), h = Math.floor(size.height * dpr)
      ao = new N8AOPostPass(scene, camera, w, h)
      ao.configuration.gammaCorrection = false
      ao.configuration.halfRes = false
      // clean, not grainy: more samples, a tight depth-aware denoise, temporal accumulation while still
      ao.configuration.aoSamples = 32
      ao.configuration.denoiseSamples = 8
      ao.configuration.denoiseRadius = 5
      ao.configuration.denoiseIterations = 2
      ao.configuration.accumulate = true
      // ignore the tiny self-occlusion of bumpy surfaces (scans, normal-rich meshes) that reads as dirt
      ao.configuration.biasOffset = 0.02
      ao.configuration.biasMultiplier = 0.4
      composer.addPass(ao)
    }
    let bloom: BloomEffect | null = null
    let chroma: AberrationEffect | null = null
    const effects = []
    if (post.bloom) {
      bloom = new BloomEffect({ mipmapBlur: true, luminanceSmoothing: 0.2 })
      effects.push(bloom)
    }
    let fx: EffectPass | null = null
    if (effects.length) {
      fx = new EffectPass(camera, ...effects)
      composer.addPass(fx)
    }
    // aberration gets its own pass after bloom, so the glow is smeared and split too
    let cfx: EffectPass | null = null
    if (post.chroma) {
      chroma = new AberrationEffect()
      cfx = new EffectPass(camera, chroma)
      composer.addPass(cfx)
    }
    // own pass, last: it re-samples the frame on a coarse grid (mainUv), which can't share a pass
    // with chromatic aberration's offset sampling
    let dither: DitherEffect | null = null
    let dfx: EffectPass | null = null
    if (post.dither) {
      dither = new DitherEffect()
      dfx = new EffectPass(camera, dither)
      composer.addPass(dfx)
    }
    // render the scene display-ready (tone mapped + sRGB, like the normal path): three only does that
    // for the screen or an XR target, so the composer's buffers pose as one
    composer.setSize(size.width, size.height, false)
    asScreen(composer.inputBuffer)
    asScreen(composer.outputBuffer)
    return { composer, ao, bloom, chroma, fx, cfx, dither, dfx }
    // rebuilt (not resized) on size / pixel-ratio / camera change and when a pass is switched
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, scene, camera, size.width, size.height, dpr, aoS.enabled, post.bloom, post.chroma, post.dither])

  // the composer switches the renderer's autoClear off; put it back when the chain goes away,
  // otherwise the normal render never clears and the last frame stays "frozen"
  useEffect(
    () => () => {
      chain.composer.dispose()
      gl.autoClear = true
      gl.setRenderTarget(null)
      gl.clear()
    },
    [chain, gl],
  )
  useEffect(() => {
    if (!chain.ao) return
    const c = chain.ao.configuration
    c.intensity = aoS.intensity
    c.aoRadius = aoS.radius
    c.distanceFalloff = aoS.falloff
    // the chain works on display-ready (sRGB) values: pass the picked colour as-is
    c.color = new THREE.Color().set(aoS.color).convertLinearToSRGB()
  }, [chain, aoS.intensity, aoS.radius, aoS.falloff, aoS.color])
  useEffect(() => {
    if (chain.bloom) {
      chain.bloom.intensity = post.bloomIntensity
      chain.bloom.luminanceMaterial.threshold = post.bloomThreshold
      ;(chain.bloom as any).mipmapBlurPass.radius = 0.2 + post.bloomRadius * 0.75
    }
    if (chain.chroma) {
      chain.chroma.set({
        power: post.chromaAmount,
        steps: post.chromaSteps,
        saturation: post.chromaSat,
        opacity: post.chromaOpacity,
        mode: post.chromaMode,
        x: post.chromaX,
        y: post.chromaY,
        angle: post.chromaAngle,
        falloff: post.chromaFalloff,
      })
    }
  }, [chain, post.bloomIntensity, post.bloomThreshold, post.bloomRadius, post.chromaAmount, post.chromaSteps, post.chromaSat, post.chromaOpacity, post.chromaMode, post.chromaX, post.chromaY, post.chromaAngle, post.chromaFalloff])
  useEffect(() => {
    chain.dither?.set(Math.round(post.ditherPx * dpr), post.ditherAmount, post.ditherLevels, post.ditherPalette)
  }, [chain, dpr, post.ditherPx, post.ditherAmount, post.ditherLevels, post.ditherPalette])

  useEffect(() => {
    chainRender = () => {
      for (const p of [chain.fx, chain.cfx, chain.dfx]) if (p) (p.fullscreenMaterial as any).encodeOutput = false
      chain.composer.render()
    }
    return () => {
      chainRender = null
    }
  }, [chain])

  // priority 1: this frame callback renders instead of the default render
  // N8AO only restarts its accumulation when the camera moves: rotating the model (Rotate panel),
  // swapping geometry or materials left a ghost of the old frame. Watch the scene too.
  const sig = useRef("")
  useFrame((_, delta) => {
    if (chain.ao) {
      let h = 0
      let parts = ""
      scene.traverse((o: any) => {
        if (!o.isMesh || !o.visible || o.userData.kkHelper) return
        const e = o.matrixWorld.elements
        h += e[0] * 1.3 + e[1] * 2.1 + e[2] * 3.7 + e[4] * 5.3 + e[5] * 7.1 + e[8] * 11.3 + e[12] * 13.7 + e[13] * 17.9 + e[14] * 19.1
        parts += o.geometry?.uuid?.slice(0, 4) + (o.material?.uuid?.slice(0, 4) ?? "")
      })
      const k = h.toFixed(5) + parts
      if (k !== sig.current) {
        sig.current = k
        ;(chain.ao as any).needsFrame = true
      }
    }
    // the buffers already hold display (sRGB) values: no second encode at the end
    for (const p of [chain.fx, chain.cfx, chain.dfx]) if (p) (p.fullscreenMaterial as any).encodeOutput = false
    chain.composer.render(delta)
  }, 1)
  return null
}

