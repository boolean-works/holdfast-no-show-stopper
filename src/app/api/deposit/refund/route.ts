import { timingSafeEqual } from "node:crypto"
import { connection } from "next/server"
import { z } from "zod"
import { refund, stripeOn } from "@/lib/stripe"

/** Refunds are a back-office action: they need HOLDFAST_ADMIN_TOKEN as well as Stripe, never a public click. */
const Body = z.object({ paymentIntent: z.string().regex(/^pi_[A-Za-z0-9]{10,200}$/), amount: z.number().positive().max(1000) })

export async function POST(req: Request) {
  await connection()
  const token = process.env.HOLDFAST_ADMIN_TOKEN
  if (!stripeOn() || !token) return Response.json({ error: "Not enabled" }, { status: 404 })
  const given = Buffer.from(req.headers.get("x-holdfast-admin") ?? "")
  const want = Buffer.from(token)
  if (given.length !== want.length || !timingSafeEqual(given, want)) return Response.json({ error: "Forbidden" }, { status: 403 })
  const b = Body.safeParse(await req.json().catch(() => null))
  if (!b.success) return Response.json({ error: "Bad request" }, { status: 400 })
  try {
    const r = await refund(b.data.paymentIntent, b.data.amount)
    return Response.json({ id: r.id, status: r.status })
  } catch {
    return Response.json({ error: "Stripe didn't accept the refund." }, { status: 502 })
  }
}
