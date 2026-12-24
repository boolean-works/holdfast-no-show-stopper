import { connection } from "next/server"
import { z } from "zod"
import { CLINIC, SERVICES } from "@/engine/clinic"
import { clientIp, overLimit } from "@/lib/rate-limit"
import { createDepositCheckout, stripeOn } from "@/lib/stripe"

const Body = z.object({ serviceId: z.enum(SERVICES.map((s) => s.id) as [string, ...string[]]), ref: z.string().regex(/^[a-z0-9-]{6,40}$/) })

export async function POST(req: Request) {
  await connection()
  if (!stripeOn()) return Response.json({ mode: "sandbox", error: "Stripe isn't connected on this deployment." }, { status: 409 })
  if (overLimit(`co:${clientIp(req)}`, 10, 10 * 60_000)) return Response.json({ error: "Too many requests" }, { status: 429 })
  const raw = await req.text()
  if (raw.length > 2048) return Response.json({ error: "Too large" }, { status: 413 })
  const b = Body.safeParse(JSON.parse(raw || "{}"))
  if (!b.success) return Response.json({ error: "Bad request" }, { status: 400 })
  const svc = SERVICES.find((s) => s.id === b.data.serviceId)!
  if (!svc.deposit) return Response.json({ error: "No deposit for this treatment" }, { status: 400 })
  try {
    const s = await createDepositCheckout({ amountAud: svc.deposit, ref: b.data.ref, origin: new URL(req.url).origin, clinic: CLINIC.name })
    return Response.json({ url: s.url })
  } catch {
    return Response.json({ error: "Stripe didn't accept the request." }, { status: 502 })
  }
}
