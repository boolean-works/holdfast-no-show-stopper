import { connection } from "next/server"
import { verifyWebhook } from "@/lib/stripe"

/** Verifies Stripe's signature on the raw body before reading anything. A real deployment records the events in its store. */
export async function POST(req: Request) {
  await connection()
  const secret = process.env.STRIPE_WEBHOOK_SECRET
  if (!secret) return Response.json({ error: "Not enabled" }, { status: 404 })
  const raw = await req.text()
  if (raw.length > 512_000) return Response.json({ error: "Too large" }, { status: 413 })
  if (!verifyWebhook(raw, req.headers.get("stripe-signature"), secret)) return Response.json({ error: "Bad signature" }, { status: 400 })
  const ev = JSON.parse(raw)
  const handled = ["checkout.session.completed", "charge.refunded"].includes(ev.type)
  return Response.json({ received: true, handled })
}
