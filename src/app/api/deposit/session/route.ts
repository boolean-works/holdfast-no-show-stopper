import { connection } from "next/server"
import { clientIp, overLimit } from "@/lib/rate-limit"
import { getCheckout, stripeOn } from "@/lib/stripe"

export async function GET(req: Request) {
  await connection()
  if (!stripeOn()) return Response.json({ mode: "sandbox" }, { status: 409 })
  if (overLimit(`cs:${clientIp(req)}`, 20)) return Response.json({ error: "Too many requests" }, { status: 429 })
  const id = new URL(req.url).searchParams.get("id") ?? ""
  if (!/^cs_(test|live)_[A-Za-z0-9]{10,200}$/.test(id)) return Response.json({ error: "Bad request" }, { status: 400 })
  try {
    const s = await getCheckout(id)
    return Response.json({ paid: s.payment_status === "paid", amount: (s.amount_total ?? 0) / 100, currency: s.currency, ref: s.metadata?.ref ?? null })
  } catch {
    return Response.json({ error: "Couldn't read the session from Stripe." }, { status: 502 })
  }
}
