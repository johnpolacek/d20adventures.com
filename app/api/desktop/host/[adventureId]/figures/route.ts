import { NextResponse } from "next/server"
import { deviceFromRequest } from "@/lib/desktop/server"
import { assignStockFigure, clearGuestFigure, commitHeroFigureSheet, commitUploadedHeroFigure, heroFigureSheetLinks, heroFigureUploadLinks, queueFigureBuild } from "@/lib/host/figures"
import { hostedAdventure, hostErrorResponse } from "@/lib/host/server"

// The host assigns a 3D figure to a guest's hero: a stock shelf figure ($0, instant), a cleared standee fallback,
// or a host-local/host-built figure uploaded directly to S3 via presigned PUT links.
export async function POST(request: Request, { params }: { params: Promise<{ adventureId: string }> }) {
  const { device, error } = await deviceFromRequest(request)
  if (error) return error
  try {
    const adventure = await hostedAdventure((await params).adventureId, device.userId)
    const body = (await request.json()) as {
      op?: unknown
      userId?: unknown
      characterId?: unknown
      figureId?: unknown
      hash?: unknown
      files?: unknown
      kind?: unknown
      label?: unknown
      baseId?: unknown
      generator?: unknown
      height?: unknown
      mode?: unknown
      maker?: unknown
      recolor?: unknown
      sheetHash?: unknown
    }
    if (typeof body.userId !== "string" || !body.userId) return NextResponse.json({ error: "Choose a guest." }, { status: 400 })
    const characterId = typeof body.characterId === "string" ? body.characterId : undefined
    if (body.op === "stock") {
      const figure = await assignStockFigure(adventure, body.userId, characterId, body.figureId)
      return NextResponse.json({ ok: true, figure })
    }
    if (body.op === "clear") {
      await clearGuestFigure(adventure, body.userId, characterId)
      return NextResponse.json({ ok: true })
    }
    if (body.op === "queue") {
      const jobId = await queueFigureBuild(adventure, body.userId, characterId, {
        mode: body.mode,
        baseId: body.baseId,
        maker: body.maker,
        recolor: body.recolor,
        sheetHash: body.sheetHash,
      })
      return NextResponse.json({ ok: true, jobId })
    }
    if (body.op === "sheetLinks") {
      const upload = await heroFigureSheetLinks(adventure, body.userId, characterId, body.hash, body.files)
      return NextResponse.json(upload)
    }
    if (body.op === "commitSheet") {
      const preview = await commitHeroFigureSheet(adventure, body.userId, characterId, body.hash)
      return NextResponse.json({ ok: true, preview })
    }
    if (body.op === "links") {
      const upload = await heroFigureUploadLinks(adventure, body.userId, characterId, body.hash, body.files)
      return NextResponse.json(upload)
    }
    if (body.op === "commit") {
      const figure = await commitUploadedHeroFigure(adventure, body.userId, characterId, {
        hash: body.hash,
        kind: body.kind,
        label: body.label,
        baseId: body.baseId,
        generator: body.generator,
        height: body.height,
      })
      return NextResponse.json({ ok: true, figure })
    }
    return NextResponse.json({ error: "Unknown figure operation." }, { status: 400 })
  } catch (e) {
    return hostErrorResponse(e)
  }
}
