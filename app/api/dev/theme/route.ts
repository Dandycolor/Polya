/* Dev-only: the Theme studio's "Save to polya.json" writes theme/polya.json.
   Refuses outside `next dev`, so the deployed app can't be used to change files. */
import { writeFile } from "node:fs/promises"
import path from "node:path"
import { parseTheme, exportJson } from "knop/kn/theme"

export async function POST(req: Request) {
  if (process.env.NODE_ENV !== "development") return new Response("Theme saving is only available in `pnpm dev`", { status: 403 })
  const body = await req.text()
  const parsed = parseTheme(body)
  if (!parsed) return new Response("Not valid theme JSON", { status: 400 })
  const file = path.join(process.cwd(), "theme", "polya.json")
  await writeFile(file, `${exportJson(parsed.theme, parsed.name ?? "Pólya")}\n`, "utf8")
  return Response.json({ ok: true })
}
