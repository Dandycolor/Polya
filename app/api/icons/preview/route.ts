/* Icon preview proxy: serves an Iconify icon as an SVG image from our own origin.
   Loading previews straight from api.iconify.design fails for some visitors (blocked host,
   rate limits, privacy extensions), which left the search grid full of broken images.
   Cached hard on the CDN — icons never change. */

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const icon = searchParams.get("icon") ?? ""
  const m = icon.match(/^([a-z0-9-]+):([a-z0-9-]+)$/i)
  if (!m) return new Response("bad icon", { status: 400 })
  const [, prefix, name] = m
  try {
    const r = await fetch(`https://api.iconify.design/${prefix}/${name}.svg?height=64`, { next: { revalidate: 60 * 60 * 24 * 30 } })
    if (!r.ok) return new Response("not found", { status: 404 })
    const svg = await r.text()
    return new Response(svg, {
      headers: {
        "content-type": "image/svg+xml; charset=utf-8",
        "cache-control": "public, max-age=86400, s-maxage=2592000, immutable",
      },
    })
  } catch {
    return new Response("upstream error", { status: 502 })
  }
}
