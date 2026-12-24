import { connection } from "next/server"
import { z } from "zod"
import { DEMO_START, PRACTITIONERS } from "@/engine/clinic"
import { ics } from "@/engine/ics"
import { clientIp, overLimit } from "@/lib/rate-limit"

/** Stateless: the invite is built from the query, and every piece of text in it comes from fixed constants. */
const Q = z.object({
  id: z.string().regex(/^a\d{1,6}$/),
  start: z.coerce.number().int().min(DEMO_START - 60 * 86_400_000).max(DEMO_START + 400 * 86_400_000),
  end: z.coerce.number().int(),
  p: z.enum(PRACTITIONERS.map((p) => p.id) as [string, ...string[]]),
  seq: z.coerce.number().int().min(0).max(99).optional(),
  cancelled: z.literal("1").optional(),
}).refine((q) => q.end > q.start && q.end - q.start <= 4 * 3_600_000)

export async function GET(req: Request) {
  await connection()
  if (overLimit(`ics:${clientIp(req)}`, 60)) return new Response("Too many requests", { status: 429 })
  const url = new URL(req.url)
  const q = Q.safeParse(Object.fromEntries(url.searchParams))
  if (!q.success) return new Response("Bad request", { status: 400 })
  const body = ics({ id: q.data.id, start: q.data.start, end: q.data.end, practitionerId: q.data.p, sequence: q.data.seq, cancelled: !!q.data.cancelled, origin: url.origin, now: Date.now() })
  return new Response(body, { headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": `attachment; filename="tidewell-${q.data.id}.ics"`, "Cache-Control": "no-store" } })
}
